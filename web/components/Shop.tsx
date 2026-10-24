"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AppRoot,
  Button,
  Caption,
  Input,
  Modal,
  Placeholder,
  Section,
  SegmentedControl,
  Spinner,
  Subheadline,
  Text,
  Title,
} from "@telegram-apps/telegram-ui";

import "@telegram-apps/telegram-ui/dist/styles.css";

type SizeOption = { label: string; caption: string; chest: string; waist: string; hips: string };

type Item = {
  id: string;
  title: string;
  gender: string;
  category: string;
  price: number;
  sizes: SizeOption[];
};

type Catalog = {
  items: Item[];
  total: number;
  nextOffset: number | null;
  categories: { slug: string; title: string; fitHint?: string }[];
  currency: string;
  delivery?: string;
  consent: boolean;
  hasPhoto: boolean;
  limitLeft: number;
};

type CartLine = {
  garmentId: string;
  title: string;
  price: number;
  size: string;
  tryonId?: string;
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

function Frame({ children }: { children: ReactNode }) {
  return <AppRoot className="shop-root" platform="ios">{children}</AppRoot>;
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
  const [fade, setFade] = useState("fade-right");
  const update = useCallback(() => {
    const node = scroller.current;
    if (!node) return;
    const left = node.scrollLeft > 4;
    const right = node.scrollLeft + node.clientWidth < node.scrollWidth - 4;
    setFade([left ? "fade-left" : "", right ? "fade-right" : ""].filter(Boolean).join(" "));
  }, []);
  useEffect(() => {
    update();
    const node = scroller.current;
    node?.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      node?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [tabs, update]);
  return (
    <div className={`tabs-wrap ${fade}`}>
      <div className="tabs" ref={scroller}>
        <button type="button" className={category === "" ? "on" : ""} onClick={() => onPick("")}>Все</button>
        {tabs.map((tab) => (
          <button type="button" key={tab.slug} className={category === tab.slug ? "on" : ""} onClick={() => onPick(tab.slug)}>{tab.title}</button>
        ))}
      </div>
    </div>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 7h15l-1.5 9h-12L5 4H2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="9" cy="20" r="1.4" fill="currentColor" />
      <circle cx="18" cy="20" r="1.4" fill="currentColor" />
    </svg>
  );
}

function readCart(): CartLine[] {
  try {
    const parsed = JSON.parse(localStorage.getItem("ys-cart") || "[]") as CartLine[];
    return Array.isArray(parsed) ? parsed.filter((line) => line?.garmentId && line.size && line.title) : [];
  } catch {
    return [];
  }
}

function triesLeft(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `Осталась ${count} примерка`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `Осталось ${count} примерки`;
  return `Осталось ${count} примерок`;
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
  const [tabs, setTabs] = useState<{ slug: string; title: string; fitHint?: string }[]>([]);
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
  const [delivery, setDelivery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [photoPick, setPhotoPick] = useState(false);
  const [pastUrl, setPastUrl] = useState("");
  const [pastReady, setPastReady] = useState(false);
  const [chart, setChart] = useState(false);
  const [quick, setQuick] = useState<Item | null>(null);
  const [quickSize, setQuickSize] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [nativeBack, setNativeBack] = useState(false);
  const [fitting, setFitting] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [currency, setCurrency] = useState("₽");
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
      if (fitting) return;
      if (result) {
        setResult(null);
        return;
      }
      if (chart) {
        setChart(false);
        return;
      }
      if (quick) {
        setQuick(null);
        return;
      }
      if (photoPick) {
        setPhotoPick(false);
        setError("");
        return;
      }
      if (cartOpen) {
        setCartOpen(false);
        setError("");
        return;
      }
      setItem(null);
      setSize("");
      setChart(false);
      setError("");
    };
    if (item || result || cartOpen || quick) {
      back.show();
      back.onClick(close);
    } else {
      back.hide();
    }
    return () => back.offClick(close);
  }, [item, result, cartOpen, photoPick, chart, quick, fitting]);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [item?.id, gender, category, cartOpen, consent]);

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
        setDelivery(data.delivery || "");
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

  useEffect(() => {
    setCart(readCart());
    setCartReady(true);
  }, []);

  useEffect(() => {
    if (!photoPick) return;
    let live = true;
    let url = "";
    setPastReady(false);
    void (async () => {
      try {
        const response = await call("/api/photo");
        if (!live) return;
        if (!(response instanceof Response)) {
          setPastReady(true);
          return;
        }
        const blob = await response.blob();
        const decoded = await createImageBitmap(blob);
        decoded.close();
        url = URL.createObjectURL(blob);
        if (!live) return;
        setPastUrl(url);
        setPastReady(true);
      } catch {
        if (!live) return;
        setHasPhoto(false);
        setPastReady(true);
      }
    })();
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
      setPastUrl("");
      setPastReady(false);
    };
  }, [photoPick]);

  useEffect(() => {
    if (!cartReady) return;
    localStorage.setItem("ys-cart", JSON.stringify(cart));
  }, [cart, cartReady]);

  function addLine(line: CartLine) {
    setCart((current) => {
      const previous = current.find((entry) => entry.garmentId === line.garmentId && entry.size === line.size);
      const rest = current.filter((entry) => entry !== previous);
      return [...rest, { ...line, tryonId: line.tryonId || previous?.tryonId }];
    });
    setCartOpen(true);
    setPhotoPick(false);
    setResult(null);
    setError("");
    setOrdered(false);
  }

  async function tryOn(file?: File) {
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
      if (file) body.set("photo", file);
      const data = await call("/api/tryon", { method: "POST", body });
      const imageResponse = (await call(`/api/result/${data.tryonId}`)) as Response;
      const image = URL.createObjectURL(await imageResponse.blob());
      setResult({ ...data, image });
      setLimitLeft(data.limitLeft);
      setHasPhoto(true);
      setPhotoPick(true);
      setOrdered(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    } finally {
      setBusy(false);
      setFitting(false);
    }
  }

  function showCart() {
    setOrdered(false);
    setError("");
    setChart(false);
    setPhotoPick(false);
    setCartOpen(true);
  }

  function goBack() {
    if (fitting) return;
    if (result) {
      setResult(null);
      return;
    }
    if (chart) {
      setChart(false);
      return;
    }
    if (quick) {
      setQuick(null);
      return;
    }
    if (photoPick) {
      setPhotoPick(false);
      setError("");
      return;
    }
    if (cartOpen) {
      setCartOpen(false);
      setError("");
      return;
    }
    setItem(null);
    setSize("");
    setChart(false);
    setError("");
  }

  async function order() {
    if (!cart.length) return;
    setBusy(true);
    setError("");
    try {
      await call("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          phone,
          items: cart.map((line) => ({ garmentId: line.garmentId, size: line.size, tryonId: line.tryonId })),
        }),
      });
      setCart([]);
      setOrdered(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не получилось");
    } finally {
      setBusy(false);
    }
  }

  if (consent === null) {
    return (
      <Frame>
        <Placeholder header="Магазин" description={error || "Загрузка…"}>
          {error ? null : <Spinner size="m" />}
        </Placeholder>
      </Frame>
    );
  }

  if (!consent) {
    return (
      <Frame>
        <Placeholder
          header="Магазин"
          description="Примерьте вещь на своём фото. Фото используется только для примерки и удаляется через 24 часа."
          action={<Button size="l" stretched loading={busy} onClick={agree}>Согласен</Button>}
        >
          {error ? <Text className="shop-error">{error}</Text> : null}
        </Placeholder>
      </Frame>
    );
  }

  if (cartOpen) {
    const total = cart.reduce((sum, line) => sum + line.price, 0);
    return (
      <Frame>
        <div className="app">
          {nativeBack ? null : <div className="shop-back"><Button mode="plain" size="s" onClick={goBack}>Назад</Button></div>}
          <Section className="shop-card">
            <div className="shop-block">
              <Title level="3">Корзина</Title>
              {ordered ? <Caption className="shop-note">Заказ отправлен менеджеру.</Caption> : null}
              {!cart.length && !ordered ? <Caption className="shop-note">Пока пусто.</Caption> : null}
              {cart.map((line) => (
                <div className="cart-line" key={`${line.garmentId}-${line.size}`}>
                  <button type="button" className="cart-open" onClick={() => {
                    const known = items.find((entry) => entry.id === line.garmentId);
                    const open = (entry: Item) => {
                      setItem(entry);
                      setSize(line.size);
                      setCartOpen(false);
                      setPhotoPick(false);
                      setChart(false);
                      setOrdered(false);
                      setResult(null);
                      setError("");
                    };
                    if (known) {
                      open(known);
                      return;
                    }
                    void call(`/api/catalog?id=${encodeURIComponent(line.garmentId)}`)
                      .then((data) => open(data.item as Item))
                      .catch((reason: Error) => setError(reason.message));
                  }}>
                    <img src={`/api/media/${line.garmentId}`} alt="" />
                    <span className="cart-copy">
                      <span className="cart-name">{line.title}</span>
                      <span className="cart-meta">Размер {line.size}</span>
                      <span className="cart-price">{money(line.price, currency)}</span>
                    </span>
                  </button>
                  <button type="button" className="cart-remove" aria-label="Убрать" onClick={() => setCart((current) => current.filter((entry) => entry !== line))}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M10 11v6M14 11v6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ))}
              {cart.length ? <Text weight="1" className="cart-total">Итого {money(total, currency)}</Text> : null}
              {delivery ? <Caption className="shop-note">{delivery}</Caption> : null}
            </div>
          </Section>
          {cart.length ? (
            <Section className="shop-card">
              <div className="shop-block">
                <Title level="3">Доставка</Title>
                <Caption className="shop-note">Телефон и адрес получит менеджер</Caption>
                {error ? <Text className="shop-error">{error}</Text> : null}
                <Input className="shop-field" header="Телефон" placeholder="Телефон" value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="tel" />
                <Input className="shop-field" header="Адрес" placeholder="Адрес" value={address} onChange={(event) => setAddress(event.target.value)} autoComplete="street-address" />
                <div className="shop-actions">
                  <Button size="l" stretched loading={busy} onClick={order}>Заказать</Button>
                </div>
              </div>
            </Section>
          ) : null}
        </div>
      </Frame>
    );
  }

  if (item) {
    return (
      <Frame>
        <div className="app detail">
        {nativeBack ? null : (
          <div className="shop-top">
            <Button mode="plain" size="s" onClick={goBack}>Назад</Button>
            <button type="button" className="icon-btn" aria-label="Корзина" onClick={showCart}>
              <CartIcon />
              {cart.length ? <span className="badge">{cart.length}</span> : null}
            </button>
          </div>
        )}
        <div className="hero">
          {nativeBack ? (
            <button type="button" className="icon-btn hero-cart" aria-label="Корзина" onClick={showCart}>
              <CartIcon />
              {cart.length ? <span className="badge">{cart.length}</span> : null}
            </button>
          ) : null}
          <img src={`/api/media/${item.id}`} alt={item.title} />
        </div>
        <Section className="shop-card">
          <div className="shop-block">
          <Title level="3">{item.title}</Title>
          <Text weight="1">{money(item.price, currency)}</Text>
          <div className="size-block">
            <div className="size-head">
              <Subheadline>Размер</Subheadline>
              <Button mode="plain" size="s" onClick={() => setChart(true)}>Таблица размеров</Button>
            </div>
            <div className="sizes">
              {item.sizes.map((value) => (
                <button key={value.label} className={value.label === size ? "size on" : "size"} onClick={() => { setSize(value.label); setError(""); }}>
                  <span>{value.label}</span>
                  {value.caption ? <small>{value.caption}</small> : null}
                </button>
              ))}
            </div>
            <Caption className="shop-note">
              {size
                ? `В заказ уйдёт размер ${size}${item.sizes.find((value) => value.label === size)?.caption ? ` · RU ${item.sizes.find((value) => value.label === size)?.caption}` : ""}`
                : "Выберите размер — он попадёт в примерку и в заказ"}
            </Caption>
          </div>
          <Modal className="shop-sheet" open={chart} onOpenChange={setChart} header={<Modal.Header>Таблица размеров</Modal.Header>}>
            <div className="sheet-scroll">
              <table className="size-table">
                <tbody>
                  <tr>
                    <th>Размер</th>
                    {item.sizes.map((value) => <td key={value.label}>{value.label}</td>)}
                  </tr>
                  {([
                    ["RU", "caption"],
                    ["Обхват груди, см", "chest"],
                    ["Обхват талии, см", "waist"],
                    ["Обхват бёдер, см", "hips"],
                  ] as const).map(([title, key]) => (
                    <tr key={key}>
                      <th>{title}</th>
                      {item.sizes.map((value) => <td key={value.label}>{value[key] || "—"}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Modal>
          {delivery ? <Caption className="shop-note">{delivery}</Caption> : null}
          {error ? <Text className="shop-error">{error}</Text> : null}
          <input
            ref={fileRef}
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void tryOn(file);
            }}
          />
          <div className="shop-actions">
            <Button size="l" stretched disabled={busy} onClick={() => {
              if (!size) {
                setError("Выберите размер");
                return;
              }
              setError("");
              setResult(null);
              setPhotoPick(true);
            }}>
              Примерить
            </Button>
            <Button size="l" stretched mode="bezeled" disabled={busy} onClick={() => {
              if (!size) {
                setError("Выберите размер");
                return;
              }
              addLine({ garmentId: item.id, title: item.title, price: item.price, size });
            }}>
              Заказать без примерки
            </Button>
          </div>
          <Modal
            className="shop-sheet"
            open={photoPick}
            onOpenChange={(open) => {
              if (open || fitting) return;
              setPhotoPick(false);
              setResult(null);
              setError("");
            }}
            header={<Modal.Header>{result ? result.title : "Примерка"}</Modal.Header>}
          >
            <div className="sheet-scroll">
              {fitting ? (
                <div className="wait-card">
                  <Spinner size="m" />
                  <div className="shop-name">Примеряю</div>
                  <p className="note">Обычно это занимает 10–40 секунд.<br />Не закрывайте окно.</p>
                </div>
              ) : result ? (
                <>
                  <img className="sheet-result" src={result.image} alt={result.title} />
                  <Text weight="1">{`Размер ${result.size} · ${money(result.price, currency)}`}</Text>
                  {error ? <Text className="shop-error">{error}</Text> : null}
                  <div className="shop-actions">
                    <Button size="l" stretched onClick={() => addLine({ garmentId: item.id, title: result.title, price: result.price, size: result.size, tryonId: result.tryonId })}>
                      В корзину
                    </Button>
                  </div>
                </>
              ) : hasPhoto && !pastReady ? (
                <div className="past-loading">
                  <Spinner size="l" />
                </div>
              ) : (
                <>
                  {pastUrl ? <img className="past" src={pastUrl} alt="Прошлое фото" /> : null}
                  {tabs.find((tab) => tab.slug === item.category)?.fitHint ? <Caption className="shop-note">{tabs.find((tab) => tab.slug === item.category)?.fitHint}</Caption> : null}
                  {error ? <Text className="shop-error">{error}</Text> : null}
                  <div className="shop-actions">
                    {pastUrl ? <Button size="l" stretched loading={busy} onClick={() => tryOn()}>На это фото</Button> : null}
                    <Button size="l" stretched mode={pastUrl ? "bezeled" : "filled"} disabled={busy} onClick={() => fileRef.current?.click()}>
                      {pastUrl ? "Загрузить новое" : "Загрузить фото"}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </Modal>
          </div>
        </Section>
        </div>
      </Frame>
    );
  }

  return (
    <Frame>
    <div className="app">
      <Section className="shop-card shop-head">
        <div className="shop-block">
          <div className="shop-bar">
            <div>
              <div className="shop-name">Магазин</div>
              {limitLeft !== null ? <div className="shop-limit">{triesLeft(limitLeft)}</div> : null}
            </div>
            <button type="button" className="icon-btn" aria-label="Корзина" onClick={showCart}>
              <CartIcon />
              {cart.length ? <span className="badge">{cart.length}</span> : null}
            </button>
          </div>
          <SegmentedControl>
            <SegmentedControl.Item selected={gender === "men"} onClick={() => { setGender("men"); setCategory(""); }}>Мужское</SegmentedControl.Item>
            <SegmentedControl.Item selected={gender === "women"} onClick={() => { setGender("women"); setCategory(""); }}>Женское</SegmentedControl.Item>
          </SegmentedControl>
        </div>
      </Section>
      <CategoryTabs tabs={tabs} category={category} onPick={setCategory} />
      {error ? <Text className="shop-error">{error}</Text> : null}
      {listLoading ? <CatalogSkeleton /> : null}
      {!listLoading && items.length === 0 ? <Caption className="shop-note">В этом разделе пока нет вещей.</Caption> : null}
      {!listLoading ? (
        <div className="catalog">
          {items.map((entry) => (
            <button key={entry.id} className="card" onClick={() => { setItem(entry); setSize(""); setPhotoPick(false); setChart(false); setOrdered(false); setError(""); }}>
              <span className="card-photo">
                <Photo src={`/api/media/${entry.id}`} alt="" />
                <span
                  className="card-cart"
                  role="button"
                  aria-label="В корзину"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setQuick(entry);
                    setQuickSize(entry.sizes.length === 1 ? entry.sizes[0].label : "");
                  }}
                >
                  <CartIcon />
                </span>
              </span>
              <span className="card-price">{money(entry.price, currency)}</span>
              <span className="card-title">{entry.title}</span>
            </button>
          ))}
        </div>
      ) : null}
      <Modal className="shop-sheet" open={Boolean(quick)} onOpenChange={(open) => { if (!open) setQuick(null); }} header={<Modal.Header>{quick?.title || "Размер"}</Modal.Header>}>
        {quick ? (
          <div className="sheet-scroll">
            <div className="sizes">
              {quick.sizes.map((value) => (
                <button key={value.label} type="button" className={value.label === quickSize ? "size on" : "size"} onClick={() => setQuickSize(value.label)}>
                  <span>{value.label}</span>
                  {value.caption ? <small>{value.caption}</small> : null}
                </button>
              ))}
            </div>
            <div className="shop-actions">
              <Button size="l" stretched onClick={() => {
                if (!quickSize) return;
                const line = { garmentId: quick.id, title: quick.title, price: quick.price, size: quickSize };
                setQuick(null);
                addLine(line);
              }}>
                {quickSize ? "В корзину" : "Выберите размер"}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
      {nextOffset !== null ? (
        <div className="shop-pad">
        <Button size="l" stretched mode="bezeled" onClick={() => {
          if (nextOffset === null) return;
          load(nextOffset)
            .then((data) => {
              setItems((current) => [...current, ...data.items]);
              setNextOffset(data.nextOffset);
            })
            .catch((reason: Error) => setError(reason.message));
        }}>
          Показать ещё
        </Button>
        </div>
      ) : null}
    </div>
    </Frame>
  );
}
