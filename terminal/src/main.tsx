import { tr, locale, DisplayControls, usePreferences } from "./preferences";
import { request, pages, sample, stream, hosted } from "./pages.js";
import { memo, useState as state, useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ChartCandlestick,
  Wallet,
  History,
  Search,
  Bell,
  BellOff,
  SlidersHorizontal,
  Minus,
  Undo2,
  ArrowUpRight,
  ArrowDownRight,
  ShieldCheck,
  Settings2,
  X,
  Play,
  Radio,
  ChevronDown,
  Maximize2,
  ChartNoAxesCombined,
  AudioLines,
} from "lucide-react";
import { ticker } from "./ticker.js";
import Picks from "./Picks";
import Monitor from "./Monitor";
import Chart, { colors, indicatorColor } from "./Chart";
import { defaults, analyze, plan, stats, backtest } from "./quant.js";
import "./style.css";
const names = {
  AAPL: "Apple Inc.",
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  TSLA: "Tesla",
  SPY: "SPDR S&P 500",
  QQQ: "Invesco QQQ",
  "BTC-USD": "Bitcoin",
  "ETH-USD": "Ethereum",
  "EURUSD=X": "EUR/USD",
  "GBPUSD=X": "GBP/USD",
};
const fmt = (x, n = 2) =>
  x === Infinity
    ? "∞"
    : Number.isFinite(x)
      ? x.toLocaleString("en-US", {
          minimumFractionDigits: n,
          maximumFractionDigits: n,
        })
      : "—";
const date = (x) =>
  new Date(x * 1000).toLocaleString(locale(), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
const compact = (x) =>
  Number.isFinite(+x)
    ? Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(x)
    : "—";
const toggle = (a, v) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
const get = (s, k = "chart") =>
  request("/api/" + k + "?symbol=" + encodeURIComponent(s))
    .then((r) => r.json())
    .catch(() => ({ error: "Sin conexión" }));
function persist(k, init) {
  if (!pages && ["levels", "orders", "alerts"].includes(k)) k = "market-" + k;
  const [v, set] = state<any>(
    () => JSON.parse(localStorage.getItem(k) || "null") ?? init,
  );
  useEffect(() => localStorage.setItem(k, JSON.stringify(v)), [v, k]);
  return [v, set];
}
const Strip = memo(
  function Strip({ select, s }: { select: (a: string) => void; s: string }) {
    usePreferences();
    const [quotes, Q] = state<any>({});
    useEffect(() => {
      let stop = false;
      function update() {
        Object.keys(names)
          .slice(0, 7)
          .concat("EURUSD=X")
          .forEach(async (key) => {
            const data = await get(key);
            if (!stop && data.bars) Q((old) => ({ ...old, [key]: data }));
          });
      }
      update();
      const id = setInterval(update, 60000);
      return () => {
        stop = true;
        clearInterval(id);
      };
    }, []);
    return (
      <div className="strip">
        {Object.entries(quotes)
          .sort(
            ([a], [b]) =>
              Object.keys(names).indexOf(a) - Object.keys(names).indexOf(b),
          )
          .map(([key, data]: any) => {
            const c = data.bars.slice(-26).map((x) => x.close),
              min = Math.min(...c),
              v = c.at(-1),
              diff = 100 * (v / c.at(-2) - 1);
            return (
              <button
                key={key}
                title={tr(
                  data.demo
                    ? "Histórico"
                    : pages
                      ? "Simulación"
                      : "Yahoo · diario",
                )}
                onClick={() => select(key)}
                className={key === s ? "chosen" : ""}
              >
                <span>
                  <b>{tr(key.replace("-USD", "").replace("=X", ""))}</b>{" "}
                  <small className={diff >= 0 ? "green" : "red"}>
                    {diff >= 0 ? "+" : ""}
                    {fmt(diff)}%
                  </small>
                  <strong>
                    {fmt(v, key.includes("=") ? 5 : 2)}
                    {data.demo ? " *" : ""}
                  </strong>
                  <small className="watchname">{names[key]}</small>
                </span>
                <svg viewBox="0 0 64 32" width="64" height="32">
                  <polyline
                    fill="none"
                    stroke={
                      diff >= 0
                        ? "light-dark(#007358, #25d7a6)"
                        : "light-dark(#bb1642, #ff687c)"
                    }
                    strokeWidth="1.6"
                    points={c
                      .map(
                        (x, i) =>
                          i * 2.5 +
                          "," +
                          (29 - (25 * (x - min)) / (Math.max(...c) - min || 1)),
                      )
                      .join(" ")}
                  />
                </svg>
              </button>
            );
          })}
      </div>
    );
  },
  (a, b) => a.s === b.s,
);
function Summary({ daily, price, current, info, selectPeriod }) {
  const a = daily.bars || [],
    end = a.at(-1),
    d = new Date((end?.time || 0) * 1000),
    now = current ?? end?.close;
  const since = (time) => a.findLast((x) => x.time < time)?.close;
  const returns = [
    [
      "1 mes",
      Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth() - 1,
        Math.min(
          d.getUTCDate(),
          new Date(
            Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0),
          ).getUTCDate(),
        ) + 1,
      ),
    ],
    ["YTD", Date.UTC(d.getUTCFullYear(), 0, 1)],
    [
      "1 año",
      Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate() + 1),
    ],
  ];
  const year = a.filter((x) => x.time >= end.time - 364 * 86400);
  const hi = Math.max(...year.map((x) => x.high)),
    lo = Math.min(...year.map((x) => x.low));
  return (
    <div className="overview">
      {returns.map(([label, ms]: [string, number]) => {
        const v = (now / since(ms / 1000) - 1) * 100;
        return (
          <button
            className="returnSummary"
            key={label}
            onClick={() => selectPeriod(label)}
          >
            <small>{tr(label)}</small>
            <b className={!Number.isFinite(v) ? "" : v >= 0 ? "green" : "red"}>
              {v > 0 ? "+" : ""}
              {fmt(v)}%
            </b>
          </button>
        );
      })}
      <div className="yearbar">
        <small>{tr("Rango 52 semanas")}</small>
        <div>
          <b>{price(lo)}</b>
          <div>
            <em
              style={{
                left:
                  Math.min(
                    100,
                    Math.max(0, (100 * (now - lo)) / (hi - lo) || 0),
                  ) + "%",
              }}
            />
          </div>
          <b>{price(hi)}</b>
        </div>
      </div>
      <div>
        <small>{tr("Volumen diario")}</small>
        <b>{end?.volume ? compact(end.volume) : "—"}</b>
      </div>
      {info.MarketCapitalization && (
        <div>
          <small>{tr("Capitalización")}</small>
          <b>{compact(info.MarketCapitalization)}</b>
        </div>
      )}
    </div>
  );
}
function pairs(obj) {
  return Object.entries(obj).map(([k, v]: any) => (
    <div className="pair" key={k}>
      <span>{tr(k)}</span>
      <b>{tr(v ?? "—")}</b>
    </div>
  ));
}
let audio: AudioContext;
function App() {
  const prefs = usePreferences();
  const [s, S] = state(() => localStorage.getItem("pulso-selected") || "AAPL"),
    [focus, focusPicks] = state(() =>
      localStorage.getItem("pulso-selected") ? 1 : 0,
    ),
    [t, T] = state("1D"),
    [period, Period] = state("Reciente"),
    [resetView, reset] = state(0),
    [data, D] = state<any>({}),
    [modal, M] = state(""),
    [query, Q] = state(""),
    [hover, H] = state<any>(),
    [draw, W] = state(false),
    [full, F] = state(false),
    [tab, B] = state(
      location.search === "?monitor" ? "Monitor" : "Indicadores",
    ),
    [months, Y] = state(6),
    [notice, N] = state(""),
    [sound, A] = state(false),
    [info, I] = state<any>({}),
    [feed, setFeed] = state<any>({}),
    [channel, setChannel] = state("Todos"),
    [daily, J] = state<any>({}),
    [offline, O] = state(false);
  const [p, P] = persist("params", defaults),
    [filters, U] = persist("filters", []),
    [shown, V] = persist("shown", ["EMA9", "EMA21", "Volumen"]),
    [levels, G] = persist("levels", {}),
    [orders, R] = persist("orders", []),
    [alerts, Z] = persist("alerts", []);
  const key = s + "|" + t,
    lines = useMemo(() => levels[key] || [], [levels, key]);
  function selectPeriod(v) {
    if (v !== "Reciente" && t !== "1D") {
      D({});
      T("1D");
    }
    H(null);
    Period(v);
    reset((n) => n + 1);
  }
  function select(a, fromPicks = false) {
    a = ticker(a);
    localStorage.setItem("pulso-selected", a);
    if (!fromPicks) focusPicks((n) => n + 1);

    if (a !== s) {
      D({});
      H(null);
      I({});
      J({});
    }
    S(a);
    M("");
    Q("");
  }
  useEffect(() => {
    D({});
    H(null);
    W(false);
    let stop = false,
      id;
    function connect() {
      const ws = new WebSocket(stream.href);
      ws.onopen = () => ws.send(key);
      ws.onmessage = (e) => {
        if (!stop) {
          O(false);
          D(JSON.parse(e.data));
        }
      };
      ws.onclose = () => {
        if (!stop) {
          O(true);
          id = setTimeout(() => {
            socket = connect();
          }, 3500);
        }
      };
      return ws;
    }
    if (pages) {
      O(false);
      D(sample(s));
      return;
    }
    let socket = connect();
    let ping = setInterval(() => {
      if (socket.readyState === 1) socket.send("ping");
    }, 60000);
    return () => {
      stop = true;
      clearTimeout(id);
      clearInterval(ping);
      socket.close();
    };
  }, [key]);
  useEffect(() => {
    let ignore = false;
    J({});
    get(s).then((x) => !ignore && J(x));
    return () => {
      ignore = true;
    };
  }, [s]);

  useEffect(() => {
    let active = true;

    let retry;
    async function load() {
      const result = await get(s, "info");
      if (active) {
        I(result);
        if (result.error === "Sin conexión") retry = setTimeout(load, 15000);
      }
    }
    load();
    const timer = setInterval(load, 3600000);
    return () => {
      clearTimeout(retry);
      active = false;
      clearInterval(timer);
    };
  }, [s, focus, tab === "Fundamentales"]);
  useEffect(() => {
    if (!["Noticias", "PICKS"].includes(tab)) return;
    let active = true;
    setFeed({});
    setChannel("Todos");
    async function refresh() {
      const result = await get(s, "news");
      if (active)
        setFeed((old) =>
          result.error
            ? { ...old, error: result.error }
            : { ...result, symbol: s },
        );
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [s, tab]);
  const rows: any[] = useMemo(
    () => analyze(data.bars || [], p, filters),
    [data, p, filters],
  );
  const x = rows.at(-1) || {},
    h = hover || x,
    prev = rows.at(-2),
    diff = 100 * (x.close / prev?.close - 1),
    fx = s.includes("="),
    price = (v) => fmt(v, fx ? 5 : 2);
  const signals = useMemo(() => rows.filter((b) => b.signal).reverse(), [rows]),
    last = signals[0],
    dir = x.last || Math.sign(x.EMA9 - x.EMA21) || 1;
  const [visible, setVisible] = state<any>(null);
  const inView = signals.filter(
    (v) => !visible || (v.time >= visible.start && v.time <= visible.end),
  );
  const buys = inView.filter((v) => v.signal > 0).length;
  const closed = orders.filter((o) => o.pnl != null),
    open = orders.filter((o) => o.pnl == null),
    st = stats(
      closed
        .slice()
        .reverse()
        .map((o) => o.pnl),
      p.Capital,
    );
  const available = Math.max(
      0,
      p.Capital + st.profit - open.reduce((a, o) => a + o.qty * o.entry, 0),
    ),
    trade = plan(x, dir, p, available);
  const o = info.o || {},
    technical = Math.round(
      50 +
        10 *
          [
            (x.close - x.EMA50) / x.ATR,
            (x.EMA9 - x.EMA21) / x.ATR,
            (x.RSI - 50) / 20,
            ((x.MACD - x.Señal) / x.ATR) * 4,
            (x.close - x.SMA) / x.ATR,
          ].reduce((a, b) => a + (Number.isFinite(b) ? Math.tanh(b) : 0), 0),
    );
  const health = [
    info.rev?.[0],
    info.eps?.[0],
    parseFloat(o.ProfitMargin),
    parseFloat(o.ReturnOnEquityTTM),
  ].filter(Number.isFinite);
  const score = health.length
    ? Math.round(
        0.65 * technical +
          (35 * health.filter((y) => y > 0).length) / health.length,
      )
    : technical;
  const bt = useMemo(
    () =>
      backtest(
        analyze((t === "1D" ? data : daily).bars || [], p, filters),
        p,
        months,
      ),
    [data, daily, p, filters, months, t],
  );
  function alertUser(msg) {
    N(msg);
    Z((a) => [{ msg, time: new Date().toISOString() }, ...a].slice(0, 100));
    if (sound && audio) {
      const tone = audio.createOscillator(),
        g = audio.createGain();
      g.gain.value = 0.06;
      tone.connect(g).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + 0.22);
    }
  }
  const seen = useRef("");
  useEffect(() => {
    const id = key + JSON.stringify([filters, p]);
    if (!x.time || data.demo) {
      seen.current = "";
      return;
    }
    if (
      seen.current.startsWith(id + "@") &&
      last?.time > Number(seen.current.split("@").at(-1))
    )
      alertUser(
        s +
          " " +
          t +
          " · " +
          (dir > 0 ? "Compra" : "Venta") +
          " " +
          price(last.close),
      );
    seen.current = id + "@" + (last?.time || 0);
  }, [rows]);
  function close(order, v, reason) {
    R((a) =>
      a.map((b) =>
        b.id === order.id
          ? { ...b, exit: v, pnl: (v - b.entry) * b.d * b.qty, reason }
          : b,
      ),
    );
    alertUser(
      order.s + " · " + reason + " " + fmt(v, order.s.includes("=") ? 5 : 2),
    );
  }
  useEffect(() => {
    if (!x.close || offline || data.demo) return;
    for (const b of open.filter((b) => b.s === s && !b.demo)) {
      if (b.d * (x.close - b.sl) <= 0) close(b, x.close, "Stop");
      else if (b.d * (x.close - b.tp) >= 0) close(b, x.close, "Objetivo");
    }
  }, [data]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => N(""), 5000);
      return () => clearTimeout(id);
    }
  }, [notice]);
  const monitored = [
    ...new Set<string>(
      open.filter((b) => !b.demo && b.s !== s).map((b) => b.s),
    ),
  ].join("|");
  useEffect(() => {
    if (!monitored) return;
    let stopped = false;
    async function monitor() {
      for (const symbol of monitored.split("|")) {
        const snapshot = await get(symbol),
          v = snapshot.bars?.at(-1)?.close;
        if (!v || snapshot.demo || stopped) continue;
        for (const b of open.filter((b) => !b.demo && b.s === symbol)) {
          if (b.d * (v - b.sl) <= 0) close(b, v, "Stop");
          else if (b.d * (v - b.tp) >= 0) close(b, v, "Objetivo");
        }
      }
    }
    monitor();
    const id = setInterval(monitor, 21000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [monitored, orders, sound]);
  function inputs(keys) {
    return (
      <div className="fields">
        {keys.map((k) => (
          <label key={k}>
            {tr(
              {
                Riesgo: "Riesgo %",
                Multiplicador: "Stop × ATR",
                Objetivo: "Beneficio / riesgo",
                Mínimo: "Vol. mín. ×",
                Capital: "Capital USD",
              }[k] || k,
            )}
            <input
              type="number"
              step="any"
              defaultValue={p[k]}
              onBlur={(e) => (e.target.value = p[k])}
              onChange={(e) => {
                let v = +e.target.value;
                if (v >= 0 && Number.isFinite(v))
                  P({
                    ...p,
                    [k]: [
                      "Multiplicador",
                      "Objetivo",
                      "Riesgo",
                      "Capital",
                      "Mínimo",
                      "Desviaciones",
                    ].includes(k)
                      ? Math.max(0.01, Math.min(k === "Riesgo" ? 100 : 1e10, v))
                      : Math.min(500, Math.max(1, Math.round(v))),
                  });
              }}
            />
          </label>
        ))}
      </div>
    );
  }
  const long = dir > 0,
    tone = long ? "green" : "red",
    tabs = [
      "Indicadores",
      "Señales",
      "Fundamentales",
      "Simulador",
      "Backtesting",
      "Alertas",
      "Noticias",
      "Monitor",
      "PICKS",
    ];
  function go(v) {
    B(v);
    setTimeout(
      () =>
        document
          .querySelector("section")
          ?.scrollIntoView({ behavior: "smooth" }),
      20,
    );
  }
  const Icon = long ? ArrowUpRight : ArrowDownRight;
  return (
    <>
      {pages && (
        <div
          style={{
            background: "#513705",
            color: "#ffdf99",
            padding: "10px",
            textAlign: "center",
            position: "sticky",
            top: 0,
            zIndex: 50,
          }}
        >
          <a style={{ textDecoration: "underline" }} href="./terminal.html">
            ← Terminal
          </a>{" "}
          {tr(
            "· Precios, señales y resultados ficticios · Informes históricos SEC",
          )}
        </div>
      )}
      {hosted && !pages && (
        <div
          style={{
            textAlign: "center",
            padding: 8,
            background: "light-dark(#f0f5fa, #152336)",
          }}
        >
          <a href="../" style={{ color: "light-dark(#007358, #45e1b4)" }}>
            {tr("← Inicio")}
          </a>{" "}
          ·{" "}
          {tr(
            offline
              ? "Reconectando…"
              : data.error
                ? "Proveedor sin datos"
                : !data.at
                  ? "Iniciando servidor, puede tardar un minuto…"
                  : "Datos de mercado con posible retraso · Operaciones simuladas",
          )}
        </div>
      )}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          background: "light-dark(#fff, #101b2a)",
          borderBottom: "1px solid light-dark(#ced8e6, #26374b)",
        }}
      >
        <a
          href="https://x.com/leofinanciero"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 12px",
            color: "light-dark(#142033, #e7eef7)",
            fontWeight: 600,
            fontSize: ".93rem",
          }}
        >
          <span aria-hidden="true" style={{ fontSize: "1.29rem" }}>
            𝕏
          </span>{" "}
          @leofinanciero{" "}
          <span style={{ color: "light-dark(#007358, #45e1b4)" }}>
            {tr("Conectar en X ↗")}
          </span>
        </a>
      </div>
      <header>
        <div className="brand">
          <Activity size={30} strokeWidth={3} />
          Pulso
        </div>
        {[
          [ChartCandlestick, "Terminal"],
          [ChartNoAxesCombined, "Monitor"],
          [SlidersHorizontal, "PICKS"],
          [Wallet, "Simulador"],
          [History, "Backtesting"],
        ].map(([I, v]: any) => (
          <button
            key={v}
            className={
              v === tab ||
              (v === "Terminal" &&
                tab !== "Monitor" &&
                tab !== "PICKS" &&
                !tabs.slice(3, 5).includes(tab))
                ? "active"
                : ""
            }
            onClick={() =>
              v === "Terminal"
                ? B("Indicadores")
                : v === "Monitor" || v === "PICKS"
                  ? B(v)
                  : go(v)
            }
          >
            <I />
            {tr(v)}
          </button>
        ))}
        <div className="grow" />
        {tab === "PICKS" ? (
          <select
            className="otherViews"
            aria-label={tr("Otras vistas")}
            value=""
            onChange={(e) => {
              if (e.target.value) go(e.target.value);
            }}
          >
            <option value="">{tr("Otras vistas")}</option>
            {tabs
              .filter(
                (v) =>
                  !["PICKS", "Monitor", "Simulador", "Backtesting"].includes(v),
              )
              .map((v) => (
                <option value={v} key={v}>
                  {tr(v)}
                </option>
              ))}
          </select>
        ) : (
          <button
            className="search"
            aria-label={tr("Buscar activo")}
            onClick={() => M("Buscar activo")}
          >
            <Search />
            {tr(" Buscar activo")}
          </button>
        )}
        <DisplayControls />
        <button
          title={tr("Alertas sonoras")}
          onClick={() => {
            audio ??= new AudioContext();
            audio.resume();
            A(!sound);
            N(sound ? "Sonido desactivado" : "Sonido activado");
          }}
        >
          {sound ? <Bell className="green" /> : <BellOff />}
        </button>
        <span className="avatar">P</span>
      </header>
      {tab !== "PICKS" && <Strip select={select} s={s} />}
      <main
        className={tab === "Monitor" || tab === "PICKS" ? "monitorOpen" : ""}
      >
        <article className={full ? "full" : ""}>
          <div className="titlebar">
            <button onClick={() => M("Buscar activo")}>
              <div className="coin">
                {tr(
                  s === "AAPL" && navigator.platform.includes("Mac")
                    ? ""
                    : s[0],
                )}
              </div>
              <div>
                <h2>
                  {s}
                  <ChevronDown size={16} />
                </h2>
                <small>
                  {names[s] || data.name} · {data.currency || "—"}
                </small>
              </div>
            </button>
            <h1>{price(x.close)}</h1>
            <b className={diff >= 0 ? "green" : "red"}>
              {diff >= 0 ? "+" : ""}
              {price(x.close - prev?.close)} ({fmt(diff)}%)
            </b>
            <span
              className={"status " + (data.demo || offline ? "amber" : "green")}
            >
              <Radio />
              {tr(
                offline
                  ? "Desconectado"
                  : data.demo
                    ? "Histórico · 1D"
                    : data.at
                      ? pages
                        ? "Simulación"
                        : "Yahoo · " +
                          (data.marketTime
                            ? date(data.marketTime)
                            : "hora sin confirmar")
                      : data.error
                        ? "Sin datos"
                        : "Conectando",
              )}
            </span>
          </div>
          <Summary
            daily={t === "1D" ? data : daily}
            price={price}
            current={x.close}
            info={o}
            selectPeriod={selectPeriod}
          />
          <div className="tools">
            {(pages ? ["1D"] : ["1m", "5m", "15m", "1h", "4h", "1D", "1W"]).map(
              (v) => (
                <button
                  key={v}
                  className={v === (data.t || t) ? "on" : ""}
                  onClick={() => {
                    Period("Reciente");
                    reset((n) => n + 1);
                    if (v !== t) {
                      D({});
                      H(null);
                      T(v);
                    }
                  }}
                >
                  {tr(v)}
                </button>
              ),
            )}
            <i />
            <button onClick={() => M("Indicadores y reglas")}>
              <SlidersHorizontal />
              {tr("Indicadores")}
            </button>
            <button
              title={tr("Dibujar nivel horizontal")}
              className={draw ? "on" : ""}
              onClick={() => W(!draw)}
            >
              <Minus />
            </button>
            <button
              title={tr("Quitar último nivel")}
              onClick={() => G({ ...levels, [key]: lines.slice(0, -1) })}
            >
              <Undo2 />
            </button>
            <button
              className="ml-auto"
              title={tr("Ampliar")}
              onClick={() => F(!full)}
            >
              <Maximize2 />
            </button>
          </div>
          <div className="legend">
            {tr(
              data.error ||
                (data.demo && t !== "1D"
                  ? "Sin " + t + " · histórico diario"
                  : draw
                    ? "Haz clic en el gráfico para fijar un nivel"
                    : x.time
                      ? date(h.time) + " UTC"
                      : "Cargando…"),
            )}{" "}
            {["open", "high", "low", "close", "volume"].map((k, i) => (
              <span key={k}>
                {tr("OHLCV"[i])} <b>{i === 4 ? compact(h[k]) : price(h[k])}</b>
              </span>
            ))}
          </div>
          <div className="legend">
            {shown.map((k) => (
              <span style={{ color: indicatorColor(k, prefs.light) }} key={k}>
                ━ {tr(k.startsWith("EMA") ? "EMA " + p[k] : k)}{" "}
                {tr(k === "Volumen" ? fmt(h[k]) + "×" : price(h[k]))}
              </span>
            ))}
          </div>
          <div className="periods">
            {["Reciente", "1 mes", "YTD", "1 año", "5 años", "10 años"].map(
              (v) => (
                <button
                  key={v}
                  className={period === v ? "on" : ""}
                  onClick={() => selectPeriod(v)}
                >
                  {tr(v)}
                </button>
              ),
            )}
            <button
              className="counts"
              onClick={() => {
                F(false);
                go("Señales");
              }}
              title={tr("Ver historial de señales")}
            >
              <span className="green">
                ▲ {buys} {tr(buys === 1 ? "compra" : "compras")}
              </span>
              <span className="red">
                ▼ {inView.length - buys}{" "}
                {tr(inView.length - buys === 1 ? "venta" : "ventas")}
              </span>
            </button>
          </div>
          {visible && period !== "Reciente" && visible.partial && (
            <small className="hint">
              {tr("Historial parcial desde ")}
              {date(rows[0]?.time)} UTC.
            </small>
          )}
          {x.time && !inView.length && (
            <div className="hint">
              {tr(
                signals.length
                  ? "Sin señales en el tramo visible."
                  : filters.length
                    ? "Ningún cruce cumple los filtros activos."
                    : "Sin cruces confirmados en el histórico disponible.",
              )}
              <button
                onClick={() =>
                  signals.length
                    ? (Period("Reciente"), reset((n) => n + 1))
                    : M("Indicadores y reglas")
                }
              >
                {tr(signals.length ? "Localizar señales" : "Revisar reglas")}
              </button>
            </div>
          )}
          <Chart
            period={period}
            onVisible={setVisible}
            key={
              key +
              period +
              resetView +
              JSON.stringify([filters, p.EMA9, p.EMA21])
            }
            {...{ rows, shown, p, lines, draw, fx, t: data.t }}
            onHover={H}
            onLine={(v) => {
              G({ ...levels, [key]: [...lines, v] });
              W(false);
            }}
          />
        </article>
        <aside>
          <article>
            <h3>
              <AudioLines className="green" />
              {tr(" Lectura de mercado")}
              <button
                className="ml-auto"
                onClick={() => M("Indicadores y reglas")}
              >
                <Settings2 />
              </button>
            </h3>
            <div className="signal">
              <div>
                <small>
                  {tr(last ? "Última señal" : "Tendencia estimada")}
                </small>
                <h1 className={last ? tone : ""}>
                  <Icon />
                  {tr(
                    last
                      ? long
                        ? "Compra"
                        : "Venta"
                      : x.EMA9 > x.EMA21
                        ? "Alcista"
                        : x.EMA9 < x.EMA21
                          ? "Bajista"
                          : "Sin datos",
                  )}
                </h1>
                <small>
                  {tr(last ? date(last.time) : "Sin cruce confirmado")}
                </small>
              </div>
              <div
                className="ring"
                style={{
                  background:
                    "conic-gradient(#2dd4aa " +
                    score +
                    "%,light-dark(#ced8e6, #293344) 0)",
                }}
              >
                <div>
                  {x.time ? score : "—"}
                  <small>/ 100</small>
                </div>
              </div>
            </div>
            {pairs({
              "Sesgo alcista": health.length
                ? "Técnico + fundamental"
                : "Solo técnico",
              RSI: fmt(x.RSI),
              MACD: fmt(x.MACD),
              "Volumen relativo": fmt(x.Volumen) + "×",
            })}
          </article>
          <article>
            <h3>
              <ShieldCheck className="green" />
              {tr("Gestión de riesgo")}{" "}
              <button
                className="ml-auto"
                onClick={() => M("Gestión de riesgo")}
              >
                <Settings2 />
              </button>
            </h3>
            {inputs(["Capital", "Riesgo"])}
            {pairs({
              "Entrada actual": price(trade.entry),
              "Stop loss": <span className="red">{price(trade.sl)}</span>,
              ["Take profit · 1:" + p.Objetivo]: (
                <span className="green">{price(trade.tp)}</span>
              ),
              Unidades: fmt(trade.qty, 5),
              "Pérdida prevista":
                "$" + fmt(trade.qty * Math.abs(trade.sl - trade.entry)),
            })}
            <button
              className="primary"
              disabled={
                !last ||
                !trade.qty ||
                offline ||
                data.currency !== "USD" ||
                Math.min(trade.sl, trade.tp) <= 0
              }
              onClick={() => {
                R([
                  { ...trade, s, id: Date.now(), demo: data.demo },
                  ...orders,
                ]);
                go("Simulador");
                N("Operación simulada abierta");
              }}
            >
              <Play size={16} />
              {tr("Ejecutar en simulador")}
            </button>
            {tr(
              data.currency &&
                data.currency !== "USD" &&
                "Solo se simulan activos en USD.",
            )}
          </article>
        </aside>
        <section>
          {tab !== "PICKS" && (
            <nav>
              {tabs.map((v) => (
                <button
                  key={v}
                  className={tab === v ? "active" : ""}
                  onClick={() => B(v)}
                >
                  {tr(v)}
                  {tr(v === "Simulador" && " (" + open.length + ")")}
                </button>
              ))}
            </nav>
          )}
          {tab === "PICKS" && (
            <Picks
              selected={s}
              news={feed.symbol === s ? feed.items : undefined}
              focus={focus}
              choose={(a) => select(a, true)}
              navigate={(a, v) => {
                select(a);
                go(v);
              }}
              open={(a) => {
                select(a);
                B("Indicadores");
                selectPeriod("1 año");
                window.scrollTo(0, 0);
              }}
            />
          )}
          {tab === "Monitor" && (
            <Monitor
              key={s + ":" + focus}
              symbol={s}
              search={() => M("Buscar activo")}
            />
          )}
          {tab === tabs[0] && (
            <div className="metrics">
              {Object.keys(colors).map((k) => (
                <div key={k}>
                  {tr(k.startsWith("EMA") ? "EMA " + p[k] : k)}
                  <strong>
                    {price(x[k])}
                    {tr(k === "Volumen" ? "×" : "")}
                  </strong>
                </div>
              ))}
            </div>
          )}
          {tab === tabs[1] && (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Fecha UTC",
                      "Señal",
                      "Entrada",
                      "Stop",
                      "Objetivo",
                      "Unidades",
                    ].map((v) => (
                      <th key={v}>{tr(v)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {signals.map((v) => {
                    const b = plan(v, v.signal, p);
                    return (
                      <tr key={v.time}>
                        <td>{date(v.time)}</td>
                        <td className={v.signal > 0 ? "green" : "red"}>
                          {tr(v.signal > 0 ? "Compra" : "Venta")}
                        </td>
                        <td>{price(b.entry)}</td>
                        <td>{price(b.sl)}</td>
                        <td>{price(b.tp)}</td>
                        <td>{fmt(b.qty, 6)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!signals.length && (
                <div className="pad">
                  {tr("No hay cruces confirmados")}{" "}
                  {tr(
                    filters.length
                      ? "con estos filtros: " + filters.join(", ")
                      : "para estos periodos",
                  )}
                  .{" "}
                  <button
                    className="green"
                    onClick={() => M("Indicadores y reglas")}
                  >
                    {tr("Revisar reglas")}
                  </button>
                </div>
              )}
            </div>
          )}
          {tab === tabs[2] && (
            <div className="pad">
              <div className="pair">
                <b>
                  {s} ·{" "}
                  {tr(
                    info.count == null
                      ? info.error || "Consultando informes…"
                      : info.count + " de 11 campos",
                  )}
                </b>
              </div>
              {info.updated && (
                <p>
                  {tr(info.stale ? "Caché vencida" : "Consulta")} ·{" "}
                  {new Date(info.updated).toLocaleString(locale())}
                  {tr(" · Fecha de resultados estimada")}
                </p>
              )}
              {info.error && info.count != null && (
                <p className="amber">{tr(info.error)}</p>
              )}
              <div className="metrics reports">
                {Object.entries({
                  PERatio: "P/E",
                  ForwardPE: "Forward P/E",
                  PriceToBookRatio: "P/B",
                  EVToEBITDA: "EV/EBITDA",
                  DividendYield: "Dividendo",
                  MarketCapitalization: "Cap. bursátil",
                  rev0: "Ingresos trim. interanual",
                  rev1:
                    info.version === 2
                      ? "Ingresos TTM interanual"
                      : "Ingresos anual",
                  eps0: "EPS trim. interanual",
                  eps1: info.version === 2 ? "EPS TTM interanual" : "EPS anual",
                  calendar: "Próximo informe",
                }).map(([k, label]) => {
                  const v = o[k];
                  return (
                    <div key={k}>
                      {tr(label)}
                      <strong>
                        {tr(
                          v == null
                            ? "—"
                            : k === "calendar"
                              ? v
                              : k === "MarketCapitalization"
                                ? compact(v)
                                : k === "DividendYield"
                                  ? fmt(v * 100) + "%"
                                  : fmt(v) + (/^(rev|eps)/.test(k) ? "%" : ""),
                        )}
                      </strong>
                      <small>{tr(info.sources?.[k] || "Sin dato")}</small>
                    </div>
                  );
                })}
              </div>
              <button className="green" onClick={() => B("Noticias")}>
                {tr("Ver noticias de ")}
                {s} →
              </button>
            </div>
          )}
          {tab === "Noticias" && (
            <div className="pad">
              <div className="pair">
                <b>
                  {tr("Noticias · ")}
                  {s}
                </b>
                <span>
                  {tr(
                    feed.at
                      ? "Consulta " +
                          new Date(feed.at).toLocaleTimeString(locale())
                      : "Consultando…",
                  )}{" "}
                  {tr("· cada 30 s")}
                </span>
              </div>
              <div className="flex gap-3 flex-wrap my-3">
                {[
                  "Todos",
                  ...(feed.sources || ["Yahoo Finance", "Google Noticias"]),
                ].map((k) => (
                  <button
                    key={k}
                    className={channel === k ? "on" : ""}
                    onClick={() => setChannel(k)}
                  >
                    {tr(k)}
                    {tr(
                      feed.items
                        ? " · " +
                            feed.items.filter((n) =>
                              k === "Todos" ? !n.market : n.feed === k,
                            ).length
                        : "",
                    )}
                  </button>
                ))}
              </div>
              <p>
                {tr(
                  "Todos reúne noticias del activo. CNBC y MarketWatch cubren el mercado general. TradingView, Finviz y MarketScreener se consultan vía Google Noticias. Puede haber demoras o artículos de pago.",
                )}
              </p>
              {feed.error ||
                feed.failed?.map((k) => (
                  <p key={k} className="amber">
                    {tr(k)}
                    {tr(" sin conexión")}
                  </p>
                ))}
              {feed.items
                ?.filter((n) =>
                  channel === "Todos" ? !n.market : n.feed === channel,
                )
                .map((n) => (
                  <a
                    className="headline"
                    href={n.url}
                    key={n.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <small>
                      {new Date(n.time).toLocaleString(locale())} ·{" "}
                      {n.publisher} · {n.feed}
                      {n.via ? tr(" vía ") + n.via : ""}
                      {tr(n.market ? " · Mercado general" : "")}
                    </small>
                    <strong>{n.title}</strong>
                  </a>
                ))}
              {feed.items &&
                !feed.items.some((n) =>
                  channel === "Todos" ? !n.market : n.feed === channel,
                ) && <p>{tr("Sin noticias recientes para este filtro.")}</p>}
            </div>
          )}
          {tab === tabs[3] && (
            <div className="pad">
              <div className="metrics">
                {pairs({
                  "Disponible USD": fmt(available),
                  "PnL realizado": fmt(st.profit),
                  Aciertos: fmt(st.win) + "%",
                  "Drawdown máx.": fmt(st.dd) + "%",
                  Cerradas: st.count,
                })}
              </div>
              {orders.map((b) => (
                <div className="pair" key={b.id}>
                  <button onClick={() => select(b.s)}>
                    {b.s} · {tr(b.d > 0 ? "Long" : "Short")}{" "}
                    {tr(b.demo ? "· Demo" : "")}
                  </button>
                  {fmt(b.qty, 5)} × {fmt(b.entry, 5)}
                  {b.pnl != null ? (
                    b.reason + " · " + fmt(b.pnl) + " USD"
                  ) : b.s === s &&
                    x.close &&
                    (b.demo || !data.demo) &&
                    !offline ? (
                    <button
                      className="green"
                      onClick={() => close(b, x.close, "Manual")}
                    >
                      {tr("Cerrar · ")}
                      {fmt((x.close - b.entry) * b.qty * b.d)} USD
                    </button>
                  ) : (
                    "Abierta"
                  )}
                </div>
              ))}
              <p>
                {tr(
                  "SL y TP se comprueban sobre el último precio recibido mientras la pestaña permanece abierta y conectada. Demo con cierre manual.",
                )}
              </p>
            </div>
          )}
          {tab === tabs[4] && (
            <div className="pad">
              <div className="flex gap-4">
                {[6, 12].map((m) => (
                  <button
                    key={m}
                    className={months === m ? "on" : ""}
                    onClick={() => Y(m)}
                  >
                    {tr(m)}
                    {tr(" meses")}
                  </button>
                ))}
                <span>
                  {tr("Velas diarias · sin costes")}{" "}
                  {tr((t === "1D" ? data : daily).demo ? "· Histórico" : "")}
                </span>
              </div>
              {bt && (
                <div className="metrics">
                  {pairs({
                    Estrategia: fmt(bt.ret) + "%",
                    "Buy & Hold": fmt(bt.hold) + "%",
                    Operaciones: bt.count,
                    "Profit factor": fmt(bt.pf),
                    "Drawdown máx.": fmt(bt.dd) + "%",
                  })}
                </div>
              )}
            </div>
          )}
          {tab === tabs[5] && (
            <div className="pad">
              <button
                className="green"
                onClick={() => {
                  const a = document.createElement("a");
                  a.href =
                    "data:application/json," +
                    encodeURIComponent(
                      JSON.stringify(
                        alerts.map(({ msg, time }) => ({
                          time,
                          discord: { content: msg },
                          telegram: { chat_id: "CHAT_ID", text: msg },
                        })),
                        null,
                        2,
                      ),
                    );
                  a.download = "alertas.json";
                  a.click();
                }}
              >
                {tr("Exportar JSON para webhooks · Telegram / Discord")}
              </button>
              {alerts.map((a, i) => (
                <p key={i}>
                  {a.time} · {tr(a.msg)}
                </p>
              ))}
            </div>
          )}
        </section>
      </main>
      <footer>
        {tr(
          "Uso educativo, análisis y simulación. Las señales no garantizan rendimientos ni constituyen asesoría financiera automatizada. Yahoo puede tener retraso. * Histórico.",
        )}{" "}
        <a href="https://www.tradingview.com/">
          TradingView Lightweight Charts™
        </a>
      </footer>
      {notice && <div className="toast">{tr(notice)}</div>}
      {modal && (
        <div className="shade" onClick={() => M("")}>
          <aside onClick={(e) => e.stopPropagation()}>
            <h3>
              {tr(modal)}
              <button className="ml-auto" onClick={() => M("")}>
                <X />
              </button>
            </h3>
            {modal === "Buscar activo" ? (
              <>
                <input
                  placeholder={tr("Ticker de Yahoo, ej. AMD")}
                  autoFocus
                  value={query}
                  onChange={(e) => Q(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      /^[A-Z0-9^][A-Z0-9.^=-]{0,19}$/.test(query)
                    )
                      select(query);
                  }}
                />
                {Object.entries(names)
                  .filter(([k, n]) => (k + n).toUpperCase().includes(query))
                  .map(([k, n]) => (
                    <button
                      className="pair w-full"
                      key={k}
                      onClick={() => select(k)}
                    >
                      {tr(k)}
                      <small>{tr(n)}</small>
                    </button>
                  ))}
                <p>{tr("Presiona Enter para consultar otro ticker.")}</p>
              </>
            ) : modal === "Gestión de riesgo" ? (
              inputs(["Capital", "Riesgo", "Multiplicador", "Objetivo"])
            ) : (
              <>
                <h4>{tr("Confirmaciones del cruce EMA")}</h4>
                <p>
                  {signals.length}
                  {tr(" señales en ")}
                  {rows.length}
                  {tr(" velas · EMA ")}
                  {p.EMA9} / {p.EMA21}
                </p>
                {p.EMA9 >= p.EMA21 && (
                  <p className="amber">
                    {tr(
                      "El periodo de la EMA rápida debe ser menor que el de la lenta.",
                    )}
                  </p>
                )}
                {filters.includes("Volumen") &&
                  !rows.some((v) => v.volume > 0) && (
                    <p className="amber">
                      {tr(
                        "Este activo no publica volumen. Desactiva este filtro para ver cruces.",
                      )}
                    </p>
                  )}
                {filters.length > 0 && (
                  <button className="green" onClick={() => U([])}>
                    {tr("Usar solo cruce EMA")}
                  </button>
                )}
                {["RSI", "MACD", "Volumen"].map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={filters.includes(k)}
                      onChange={() => U(toggle(filters, k))}
                    />{" "}
                    {tr(k)}{" "}
                  </label>
                ))}
                <p>
                  {tr(
                    "Salida de zona RSI en las últimas 5 velas, MACD a favor y volumen mínimo relativo. La señal opuesta indica cierre y reversión.",
                  )}
                </p>
                <h4>{tr("Mostrar en gráfico")}</h4>
                <div className="fields">
                  {Object.keys(colors)
                    .filter((k) => !["D", "Señal", "Base", "Baja"].includes(k))
                    .map((k) => (
                      <label key={k}>
                        <input
                          type="checkbox"
                          checked={shown.includes(k)}
                          onChange={() => V(toggle(shown, k))}
                        />{" "}
                        {tr(k)}
                      </label>
                    ))}
                </div>
                <h4>{tr("Periodos y niveles")}</h4>
                {inputs(Object.keys(defaults).slice(0, -4))}
                <button
                  className="primary"
                  onClick={() => {
                    P({
                      ...defaults,
                      ...Object.fromEntries(
                        Object.keys(defaults)
                          .slice(-4)
                          .map((k) => [k, p[k]]),
                      ),
                    });
                    U([]);
                    M("");
                  }}
                >
                  {tr("Restablecer estrategia")}
                </button>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
