"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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
  categories: { slug: string; title: string }[];
  currency: string;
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

function CategoryTabs({
  tabs,
  category,
  onPick,
}: {
  tabs: { slug: string; title: string }[];
  category: string;
  onPick: (value: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const sync = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({
      left: el.scrollLeft > 2,
      right: max - el.scrollLeft > 2,
    });
  }, []);

  useEffect(() => {
    sync();
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    window.addEventListener("resize", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, [sync]);

  return (
    <div className={`tabs-wrap${edges.left ? " fade-left" : ""}${edges.right ? " fade-right" : ""}`}>
      <div className="tabs" ref={scroller} onScroll={sync}>
        <button className={category === "" ? "on" : ""} onClick={() => onPick("")}>Все</button>
        {tabs.map((tab) => (
          <button key={tab.slug} className={category === tab.slug ? "on" : ""} onClick={() => onPick(tab.slug)}>
            {tab.title}
          </button>
        ))}
      </div>
    </div>
  );
}

function money(value: number, currency: string) {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ${currency}`;
}

function Photo({ src, alt }: { src: string; alt: string }) {
  const [on, setOn] = useState(false);
  return (
    <span className={on ? "photo on" : "photo"}>
      <img src={src} alt={alt} onLoad={() => setOn(true)} />
    </span>
  );
}

function CatalogSkeleton() {
  return (
    <div className="catalog">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="card ghost" key={index}>
          <div className="bone" />
          <div className="bone-line" />
          <div className="bone-line short" />
        </div>
      ))}
    </div>
  );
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
  const [gender, setGender] = useState<"men" | "women">("men");
  const [category, setCategory] = useState("");
  const [tabs, setTabs] = useState<{ slug: string; title: string }[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [nextPhoto, setNextPhoto] = useState<File | null>(null);
  const [limitLeft, setLimitLeft] = useState<number | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [size, setSize] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [ordered, setOrdered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [ready, setReady] = useState(false);
  const [nativeBack, setNativeBack] = useState(false);
  const [fitting, setFitting] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [currency, setCurrency] = useState("₽");
  const [checkout, setCheckout] = useState(false);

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
    if (!document.querySelector("script[data-tg-webapp]")) {
      const script = document.createElement("script");
      script.src = "https://telegram.org/js/telegram-web-app.js";
      script.dataset.tgWebapp = "1";
      document.head.appendChild(script);
    }
    let stopped = false;
    const started = Date.now();
    const tick = () => {
      if (stopped) return;
      const app = window.Telegram?.WebApp;
      const host = window.location.hostname;
      const local = host === "localhost" || host === "127.0.0.1";
      if (app) {
        app.ready();
        app.expand();
        app.setHeaderColor?.("bg_color");
        app.setBackgroundColor?.("secondary_bg_color");
      }
      if (local || app?.initData || Date.now() - started > 2000) {
        setReady(true);
        return;
      }
      window.setTimeout(tick, 50);
    };
    tick();
    return () => {
      stopped = true;
    };
  }, []);

  useEffect(() => {
    const back = window.Telegram?.WebApp?.BackButton;
    setNativeBack(Boolean(back && window.Telegram?.WebApp?.initData));
    if (!back) return;
    const close = () => {
      if (result) {
        setResult(null);
        return;
      }
      if (checkout) {
        setCheckout(false);
        setError("");
        return;
      }
      setItem(null);
      setSize("");
      setNextPhoto(null);
      setError("");
    };
    if (item || result) {
      back.show();
      back.onClick(close);
    } else {
      back.hide();
    }
    return () => back.offClick(close);
  }, [item, result, checkout]);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [item?.id, result?.tryonId, gender, category, fitting, checkout, consent]);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    setError("");
    setListLoading(true);
    load(0)
      .then((data) => {
        if (!live) return;
        setItems(data.items);
        setNextOffset(data.nextOffset);
        setTabs(data.categories ?? []);
        setConsent(data.consent);
        setHasPhoto(data.hasPhoto);
        setLimitLeft(data.limitLeft);
        if (data.currency) setCurrency(data.currency);
      })
      .catch((reason: Error) => {
        if (live) setError(reason.message);
      })
      .finally(() => {
        if (live) setListLoading(false);
      });
    return () => {
      live = false;
    };
  }, [load, ready]);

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
    const photo = file ?? nextPhoto ?? undefined;
    if (file) setNextPhoto(file);
    if (!item || !size) {
      if (!size) setError("Выберите размер");
      return;
    }
    setBusy(true);
    setFitting(true);
    setError("");
    setResult(null);
    try {
      const body = new FormData();
      body.set("garmentId", item.id);
      body.set("size", size);
      if (photo) body.set("photo", photo);
      const data = await call("/api/tryon", { method: "POST", body });
      const imageResponse = (await call(`/api/result/${data.tryonId}`)) as Response;
      const image = URL.createObjectURL(await imageResponse.blob());
      setResult({ ...data, image });
      setLimitLeft(data.limitLeft);
      setHasPhoto(true);
      setNextPhoto(null);
      setOrdered(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    } finally {
      setBusy(false);
      setFitting(false);
    }
  }

  function goBack() {
    if (result) {
      setResult(null);
      return;
    }
    if (checkout) {
      setCheckout(false);
      setError("");
      return;
    }
    setItem(null);
    setSize("");
    setNextPhoto(null);
    setError("");
  }

  async function order() {
    if (!item || (!result && !size)) return;
    setBusy(true);
    setError("");
    try {
      await call("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result
          ? { tryonId: result.tryonId, name, phone }
          : { garmentId: item.id, size, name, phone }),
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

  if (fitting) {
    return (
      <main className="app wait">
        <div className="wait-card">
          <div className="spinner" />
          <h1 className="nav-title">Примеряю</h1>
          <p className="note">Обычно это занимает 10–40 секунд. Не закрывайте окно.</p>
        </div>
      </main>
    );
  }

  if (result && item) {
    return (
      <main className="app">
        {nativeBack ? null : <button className="back" type="button" onClick={goBack}>‹ Назад</button>}
        <div className="result">
          <img src={result.image} alt={result.title} />
        </div>
        <div className="block">
          <h2>{result.title}</h2>
          <p className="nav-sub">Размер {result.size} · {money(result.price, currency)}</p>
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
      <main className="app detail">
        {nativeBack ? null : <button className="back" type="button" onClick={goBack}>‹ Назад</button>}
        <div className="hero">
          <img src={`/api/media/${item.id}`} alt={item.title} />
        </div>
        <div className="block">
          <h2>{item.title}</h2>
          <p className="nav-sub">{money(item.price, currency)}</p>
          <p className="section-label">Размер</p>
          <div className="sizes">
            {item.sizes.map((value) => (
              <button key={value} className={value === size ? "size on" : "size"} onClick={() => setSize(value)}>
                {value}
              </button>
            ))}
          </div>
          {error ? <p className="error">{error}</p> : null}
          {checkout ? (
            ordered ? (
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
            )
          ) : (
            <>
              <p className="note">
                Встаньте прямо, при хорошем свете, в полный рост: голова и ступни в кадре. Высота фото от 1000 пикселей.
              </p>
              {hasPhoto || nextPhoto ? (
                <button className="btn" disabled={!size || busy} onClick={() => tryOn()}>
                  Примерить на прошлое фото
                </button>
              ) : null}
              <label className={hasPhoto || nextPhoto ? "linkish" : "btn"}>
                {hasPhoto || nextPhoto ? "Другое фото" : "Выбрать фото и примерить"}
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void tryOn(file);
                  }}
                />
              </label>
              <p className="or">или</p>
              <button className="linkish" disabled={!size || busy} onClick={() => { setError(""); setOrdered(false); setCheckout(true); }}>
                Заказать без примерки
              </button>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="app">
      <h1 className="nav-title">Магазин</h1>
      <p className="nav-sub">{limitLeft === null ? "" : `Примерок сегодня: ${limitLeft}`}</p>
      <div className="segment">
        {(["men", "women"] as const).map((value) => (
          <button key={value} className={gender === value ? "on" : ""} onClick={() => setGender(value)}>
            {value === "men" ? "Мужское" : "Женское"}
          </button>
        ))}
      </div>
      <CategoryTabs tabs={tabs} category={category} onPick={setCategory} />
      {error ? <p className="error">{error}</p> : null}
      {listLoading ? <CatalogSkeleton /> : null}
      {!listLoading && items.length === 0 ? <p className="note">В этом разделе пока нет вещей.</p> : null}
      {!listLoading ? (
        <div className="catalog">
          {items.map((entry) => (
            <button key={entry.id} className="card" onClick={() => { setItem(entry); setSize(""); setNextPhoto(null); setCheckout(false); setOrdered(false); setError(""); }}>
              <Photo src={`/api/media/${entry.id}`} alt="" />
              <span className="card-title">{entry.title}</span>
              <span className="card-sub">{money(entry.price, currency)}</span>
            </button>
          ))}
        </div>
      ) : null}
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
