"use client";

import { useCallback, useEffect, useState } from "react";

type Item = {
  id: string;
  title: string;
  gender: string;
  category: string;
  price: number;
  sizes: string[];
};

type Catalog = {
  items: Item[];
  total: number;
  nextOffset: number | null;
  consent: boolean;
  hasPhoto: boolean;
  limitLeft: number;
};

type Result = {
  tryonId: string;
  title: string;
  size: string;
  price: number;
  image: string;
};

const categories: Record<string, string> = {
  "": "Все",
  top: "Верх",
  bottom: "Низ",
  dress: "Платья",
  outerwear: "Верхняя одежда",
};

type TgBackButton = {
  show: () => void;
  hide: () => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        initData: string;
        setHeaderColor?: (color: string) => void;
        setBackgroundColor?: (color: string) => void;
        BackButton?: TgBackButton;
      };
    };
  }
}

function money(value: number) {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₽`;
}

async function call(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  const initData = window.Telegram?.WebApp?.initData;
  if (initData) headers.set("x-telegram-init-data", initData);
  const response = await fetch(path, { ...init, headers });
  const type = response.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Не получилось");
    return data;
  }
  if (!response.ok) throw new Error("Не получилось");
  return response;
}

export function Shop() {
  const [gender, setGender] = useState<"women" | "men">("women");
  const [category, setCategory] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [limitLeft, setLimitLeft] = useState<number | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [size, setSize] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [ordered, setOrdered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const load = useCallback(async (offset: number) => {
    const params = new URLSearchParams({
      gender,
      category,
      offset: String(offset),
      limit: "8",
    });
    return (await call(`/api/catalog?${params}`)) as Catalog;
  }, [gender, category]);

  useEffect(() => {
    const boot = () => {
      const app = window.Telegram?.WebApp;
      if (!app) return false;
      app.ready();
      app.expand();
      app.setHeaderColor?.("bg_color");
      app.setBackgroundColor?.("secondary_bg_color");
      return true;
    };
    if (boot()) return;
    const timer = window.setInterval(() => {
      if (boot()) window.clearInterval(timer);
    }, 50);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const back = window.Telegram?.WebApp?.BackButton;
    if (!back) return;
    const close = () => {
      if (result) {
        setResult(null);
        return;
      }
      setItem(null);
      setSize("");
      setError("");
    };
    if (item || result) {
      back.show();
      back.onClick(close);
    } else {
      back.hide();
    }
    return () => back.offClick(close);
  }, [item, result]);

  useEffect(() => {
    let live = true;
    setError("");
    load(0)
      .then((data) => {
        if (!live) return;
        setItems(data.items);
        setNextOffset(data.nextOffset);
        setConsent(data.consent);
        setHasPhoto(data.hasPhoto);
        setLimitLeft(data.limitLeft);
      })
      .catch((reason: Error) => {
        if (live) setError(reason.message);
      });
    return () => {
      live = false;
    };
  }, [load]);

  async function agree() {
    setBusy(true);
    setError("");
    try {
      await call("/api/consent", { method: "POST" });
      setConsent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    } finally {
      setBusy(false);
    }
  }

  async function tryOn(file?: File) {
    if (!item || !size) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const body = new FormData();
      body.set("garmentId", item.id);
      body.set("size", size);
      if (file) body.set("photo", file);
      const data = await call("/api/tryon", { method: "POST", body });
      const imageResponse = (await call(`/api/result/${data.tryonId}`)) as Response;
      const image = URL.createObjectURL(await imageResponse.blob());
      setResult({ ...data, image });
      setLimitLeft(data.limitLeft);
      setHasPhoto(true);
      setOrdered(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    } finally {
      setBusy(false);
    }
  }

  async function order() {
    if (!result) return;
    setBusy(true);
    setError("");
    try {
      await call("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tryonId: result.tryonId, name, phone }),
      });
      setOrdered(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    } finally {
      setBusy(false);
    }
  }

  if (consent === null) {
    return (
      <main className="app">
        <h1 className="nav-title">Магазин</h1>
        {error ? <p className="error">{error}</p> : <p className="note">Загрузка…</p>}
      </main>
    );
  }

  if (!consent) {
    return (
      <main className="app">
        <h1 className="nav-title">Магазин</h1>
        <p className="note">
          Примерьте вещь на своём фото. Фото используется только для примерки и удаляется через 24 часа.
        </p>
        {error ? <p className="error">{error}</p> : null}
        <button className="btn" disabled={busy} onClick={agree}>Согласен</button>
      </main>
    );
  }

  if (busy && !result) {
    return (
      <main className="app wait">
        <h1 className="nav-title">Примеряю</h1>
        <p className="note">Обычно это занимает 10–40 секунд. Не закрывайте окно.</p>
      </main>
    );
  }

  if (result && item) {
    return (
      <main className="app">
        <button className="back" onClick={() => setResult(null)}>Назад</button>
        <div className="result">
          <img src={result.image} alt={result.title} />
        </div>
        <div className="block">
          <h2>{result.title}</h2>
          <p className="nav-sub">Размер {result.size} · {money(result.price)}</p>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {ordered ? (
          <p className="note">Заказ отправлен менеджеру.</p>
        ) : (
          <>
            <label className="field">
              <span>Имя</span>
              <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            </label>
            <label className="field">
              <span>Телефон</span>
              <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="tel" />
            </label>
            <button className="btn" disabled={busy} onClick={order}>Заказать</button>
          </>
        )}
        <button
          className="linkish more"
          onClick={() => {
            setResult(null);
            setItem(null);
            setSize("");
          }}
        >
          Другая вещь
        </button>
      </main>
    );
  }

  if (item) {
    return (
      <main className="app">
        <button className="back" onClick={() => { setItem(null); setSize(""); setError(""); }}>Назад</button>
        <div className="hero">
          <img src={`/api/media/${item.id}`} alt={item.title} />
        </div>
        <div className="block">
          <h2>{item.title}</h2>
          <p className="nav-sub">{money(item.price)}</p>
          <p className="section-label">Размер</p>
          <div className="sizes">
            {item.sizes.map((value) => (
              <button key={value} className={value === size ? "size on" : "size"} onClick={() => setSize(value)}>
                {value}
              </button>
            ))}
          </div>
          {error ? <p className="error">{error}</p> : null}
          <p className="note">
            Встаньте прямо, при хорошем свете, в полный рост: голова и ступни в кадре. Высота фото от 1000 пикселей.
          </p>
          {hasPhoto ? (
            <button className="btn" disabled={!size || busy} onClick={() => tryOn()}>
              Примерить на прошлое фото
            </button>
          ) : null}
          <label className={hasPhoto ? "linkish" : "btn"}>
            {hasPhoto ? "Другое фото" : "Выбрать фото и примерить"}
            <input
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={!size || busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void tryOn(file);
              }}
            />
          </label>
        </div>
      </main>
    );
  }

  return (
    <main className="app">
      <h1 className="nav-title">Магазин</h1>
      <p className="nav-sub">{limitLeft === null ? "" : `Примерок сегодня: ${limitLeft}`}</p>
      <div className="segment">
        {(["women", "men"] as const).map((value) => (
          <button key={value} className={gender === value ? "on" : ""} onClick={() => setGender(value)}>
            {value === "women" ? "Женское" : "Мужское"}
          </button>
        ))}
      </div>
      <div className="tabs">
        {Object.entries(categories).map(([value, label]) => (
          <button key={value} className={category === value ? "on" : ""} onClick={() => setCategory(value)}>
            {label}
          </button>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}
      {items.length === 0 ? <p className="note">В этом разделе пока нет вещей.</p> : null}
      <div className="section">
        {items.map((entry) => (
          <button key={entry.id} className="cell" onClick={() => { setItem(entry); setSize(""); setError(""); }}>
            <img src={`/api/media/${entry.id}`} alt="" />
            <span className="cell-body">
              <span className="cell-title">{entry.title}</span>
              <span className="cell-sub">{money(entry.price)}</span>
            </span>
            <span className="chevron" />
          </button>
        ))}
      </div>
      {nextOffset !== null ? (
        <button className="linkish more" onClick={() => {
          if (nextOffset === null) return;
          load(nextOffset)
            .then((data) => {
              setItems((current) => [...current, ...data.items]);
              setNextOffset(data.nextOffset);
            })
            .catch((reason: Error) => setError(reason.message));
        }}>
          Показать ещё
        </button>
      ) : null}
    </main>
  );
}
