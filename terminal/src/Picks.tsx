import { tr, locale } from "./preferences";
import { request, pages as demo } from "./pages.js";
import { useEffect, useState, useMemo } from "react";
import {
  Search,
  Star,
  ChevronLeft,
  ChevronRight,
  Radio,
  Pause,
  Play,
  ArrowUpDown,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ChartCandlestick,
  Newspaper,
} from "lucide-react";
import { mergePick, technical, color } from "./screen.js";
import { buying, matches, orderRows } from "./pickFilters.js";
const options = {
  min: [
    "Puntaje mínimo",
    ...Array.from({ length: 10 }, (_, i) => String(10 - i)),
  ],
  quality: ["Calidad", "EXCELENTE", "BUENA", "DÉBIL"],
  price: [
    "Precio relativo",
    "Descuento",
    "MUY BARATA",
    "BARATA",
    "MIXTA",
    "CARA",
  ],
  health: ["Salud", "Sólida", "EXCELENTE", "MIXTA", "DÉBIL"],
  trend: ["Tendencia", "Alcista", "Mixta", "Bajista"],
  signal: ["Último cruce", "Compra", "Venta"],
  rsi: ["RSI 14", "Bajo", "Medio", "Alto"],
  macd: ["Hist. MACD", "Positivo", "Negativo"],
};
const optionLabel = {
  Descuento: "Barata o muy barata",
  Sólida: "Excelente o mixta",
  Bajo: "≤ 30",
  Medio: "30 a 70 (sin extremos)",
  Alto: "≥ 70",
};
const groups = {
  Resumen: "E change trend rsi T AC AI estimate alert",
  Calidad: "G H I J K L M N O P Q R S T U",
  Precio: "E F V W X Y ps target upside AC AD",
  Salud: "AE AF AG AI AJ alert",
  Técnicos:
    "E change trend signal signalDate rsi hist fast slow ema50 ema200 stoch vol atr",
};
const labels = {
  A: "Balde",
  B: "Puntos",
  E: "Precio",
  F: "Cap. USD B",
  G: "ROIC",
  H: "ROIC 5a",
  I: "ROE",
  J: "Margen bruto",
  K: "Crec. EPS 5a",
  L: "CAGR ventas 5a",
  M: "FCF / utilidad",
  N: "Recompras",
  O: "Deuda / capital",
  P: "Beta 5a",
  Q: "ROIC ≥20%",
  R: "ROE y deuda",
  S: "FCF ≥ utilidad",
  ps: "P/Ventas",
  T: "Calidad",
  U: "Sobre 3",
  V: "P/E",
  W: "PEG",
  X: "EV / EBIT",
  Y: "FCF yield",
  Z: "Valor justo",
  AA: "Analistas",
  AB: "Vs. valor justo",
  AC: "Precio relativo",
  AD: "Sobre 4",
  AE: "Piotroski",
  AF: "Altman Z",
  AG: "Beneish M",
  AH: "Salud global",
  AI: "Salud",
  AJ: "Sobre 3",
  AK: "Alertas originales",
  target: "Objetivo medio",
  upside: "Vs. objetivo",
  change: "Cambio 1D",
  trend: "Tendencia",
  rsi: "RSI 14",
  hist: "Hist. MACD",
  fast: "EMA 9",
  slow: "EMA 21",
  ema50: "EMA 50",
  ema200: "EMA 200",
  stoch: "Estoc. %K",
  vol: "Vol. rel.",
  atr: "ATR 14",
  signal: "Último cruce",
  signalDate: "Fecha cruce",
  alert: "Alertas",
  estimate: "Puntaje est.",
};
const percent = "G H I J K L N O Y AB upside change".split(" ");
const hybrid = "Q R T U AC AD AI AJ estimate alert AB".split(" ");
const money = ["E", "Z", "target"];
const fmt = (k, x) => {
  if (x == null || (typeof x === "number" && !Number.isFinite(x))) return "—";
  if (typeof x === "string") return x;
  if (k === "estimate") return x + "/10";
  if (["B", "AE", "AJ", "AD", "U"].includes(k)) return String(x);
  return (
    (money.includes(k) ? "$" : "") +
    (k === "change" && x > 0 ? "+" : "") +
    (x * (percent.includes(k) ? 100 : 1)).toLocaleString(locale(), {
      maximumFractionDigits: k === "hist" ? 3 : 2,
      minimumFractionDigits: 2,
    }) +
    (percent.includes(k) ? "%" : k === "vol" ? "×" : "")
  );
};
import { ticker, suspended } from "./ticker.js";
const time = (t) => new Date(t).toLocaleTimeString(locale(), { hour12: false });
const batches = [
  "Todos",
  "Deep Dive",
  "Watchlist",
  "Neutral",
  "Descartada",
  "Incompleto",
];
const pageSize = 10;
export default function Picks({
  selected,
  open,
  focus,
  choose,
  navigate,
  news,
  visible,
}) {
  const [extra, Extra] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem("picks-extra") || "[]"),
  );
  const [rows, Rows] = useState<any[]>([]),
    [error, ErrorMsg] = useState(""),
    [query, Q] = useState(""),
    [bucket, B] = useState("Todos"),
    [mode, M] = useState("Resumen"),
    [page, P] = useState(0),
    [auto, Auto] = useState(true),
    [favorites, F] = useState<string[]>(() =>
      JSON.parse(localStorage.getItem("picks-stars") || "[]"),
    ),
    [saved, S] = useState(false),
    [cache, update] = useState<any>({}),
    [sort, Sort] = useState(""),
    [expand, X] = useState(""),
    [help, Help] = useState(false);
  const [criteria, setCriteria] = useState<any>({}),
    [radar, setRadar] = useState<any>({}),
    [syncError, setSyncError] = useState(false);
  function changeCriteria(k, v) {
    P(0);
    setCriteria((old) => ({ ...old, [k]: v }));
  }
  function clear() {
    filter("Todos");
    setCriteria({});
    Sort("");
    X("");
  }
  useEffect(() => {
    if (!auto || !visible) return;
    let active = true,
      timer;
    async function sync() {
      try {
        const r = await request("/api/radar", { cache: "no-store" });
        const body = await r.json();
        if (!body.cache) throw Error();
        if (active) {
          setRadar(body);
          setSyncError(false);
        }
      } catch {
        if (active) setSyncError(true);
      }
      if (active) timer = setTimeout(sync, 30000);
    }
    sync();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [auto, visible]);

  useEffect(() => {
    let stopped = false,
      retry;
    function loadRows() {
      request("/api/picks")
        .then((r) => r.json())
        .then((a) => {
          if (!Array.isArray(a)) throw Error();
          if (!stopped) {
            Rows(a);
            ErrorMsg("");
          }
        })
        .catch(() => {
          if (!stopped) {
            ErrorMsg("Conectando con el radar…");
            retry = setTimeout(loadRows, 10000);
          }
        });
    }
    loadRows();
    return () => {
      stopped = true;
      clearTimeout(retry);
    };
  }, []);
  useEffect(() => {
    localStorage.setItem("picks-stars", JSON.stringify(favorites));
  }, [favorites]);
  useEffect(() => {
    localStorage.setItem("picks-extra", JSON.stringify(extra));
  }, [extra]);
  const universe = useMemo(
    () => [
      ...rows,
      ...[...new Set([...extra, ...(focus ? [selected] : [])])]
        .filter((s) => !rows.some((x) => ticker(x.D) === s))
        .map((s) => ({ D: s, C: "Agregado en Pulso", A: "Personalizado" })),
    ],
    [rows, extra, focus, selected],
  );
  useEffect(() => {
    if ((!focus && !localStorage.getItem("pulso-selected")) || !rows.length)
      return;
    clear();
    const key = rows.find((a) => ticker(a.D) === selected)?.D || selected;
    Q(key);
    X(key);
    if (
      !rows.some((a) => ticker(a.D) === selected) &&
      !extra.includes(selected)
    )
      Extra((old) => [...old, selected]);
    if (mode === "Excel original") M("Resumen");
  }, [focus, rows]);
  const original = mode === "Excel original";
  const keys = groups[mode].split(" ");
  const order = sort.replace(/^-/, "");
  const merged = useMemo(
    () =>
      universe.map((a) => {
        const bg = radar.cache?.[a.D],
          local = cache[a.D];
        const current = local?.quote?.checked >= (bg?.quote?.checked || 0);
        const q = current
          ? local.quote
          : bg?.quote
            ? { ...bg.quote }
            : undefined;
        if (q && local?.quote && local.quote.marketTime === q.marketTime)
          for (const key of ["stoch", "atr", "vol"])
            if (!Number.isFinite(q[key]) && Number.isFinite(local.quote[key]))
              q[key] = local.quote[key];
        const report =
          local?.report?.ttm &&
          (!bg?.report?.ttm ||
            local.report.ttm.end > bg.report.ttm.end ||
            (local.report.ttm.end === bg.report.ttm.end &&
              local.at >= (bg.reportAt || 0)))
            ? local.report
            : bg?.report || local?.report;
        const unavailable =
          !!suspended[a.D] ||
          !q?.checked ||
          q.marketTime < Date.now() / 1000 - 4 * 86400 ||
          Date.now() - q.checked > 900000 ||
          (!current && bg?.failed);
        const merged = mergePick(a, unavailable ? {} : q, report);
        if (unavailable) {
          for (const k of [
            "trend",
            "signal",
            "signalDate",
            "hist",
            "rsi",
            "stoch",
            "atr",
            "vol",
            "fast",
            "slow",
            "ema50",
            "ema200",
            "change",
          ])
            delete merged[k];
          delete merged.estimate;
          merged.A = "Incompleto";
          merged.alert = suspended[a.D]
            ? "Suspendida por fusión"
            : q?.marketTime
              ? "Cotización vencida"
              : "Sin cotización reciente";
        }
        return {
          ...merged,
          C:
            [local?.report?.company, report?.company, a.C].find(
              (name) => name && name !== a.D,
            ) || a.C,
          profile: local?.report || report,
          unavailable,
        };
      }),
    [universe, cache, radar],
  );
  const base = useMemo(() => {
    const q = query.trim().toUpperCase();
    const list = (original ? rows : merged).filter(
      (a) =>
        (bucket === "Todos" || a.A.includes(bucket)) &&
        (!saved || favorites.includes(a.D)) &&
        (!q ||
          a.D.includes(q) ||
          ticker(a.D).includes(q) ||
          a.C.toUpperCase().includes(q)) &&
        (original || matches(a, criteria)),
    );
    const ordered = orderRows(list, sort);
    const preferred = q && ordered.find((a) => ticker(a.D) === ticker(q));
    if (preferred && ticker(preferred.D) === selected && expand === preferred.D)
      return [preferred];
    return preferred
      ? [preferred, ...ordered.filter((a) => a !== preferred)]
      : ordered;
  }, [
    rows,
    merged,
    query,
    bucket,
    saved,
    favorites,
    criteria,
    sort,
    original,
    selected,
    expand,
  ]);
  const pages = Math.max(1, Math.ceil(base.length / pageSize)),
    index = Math.min(page, pages - 1);
  const data = base.slice(index * pageSize, (index + 1) * pageSize);
  const ids = data.map((a) => a.D).join("|");
  useEffect(() => {
    if (!visible || !ids || !auto || original) return;
    const ctrl = new AbortController();
    let stopped = false;
    const get = async (path, s) =>
      (
        await request(
          "/api/" + path + "?symbol=" + encodeURIComponent(ticker(s)),
          { signal: ctrl.signal },
        )
      ).json();
    const push = (s, obj) => {
      if (!stopped) update((old) => ({ ...old, [s]: { ...old[s], ...obj } }));
    };
    async function load(financial) {
      const queue = ids.split("|");
      async function worker() {
        while (queue.length && !stopped) {
          const s = queue.shift();
          try {
            const a = await get(financial ? "monitor" : "chart", s);
            if (financial) push(s, { report: a, at: Date.now() });
            else
              push(s, {
                quote: technical(a),
                unavailable: !!a.demo || !a.bars?.length,
              });
          } catch {
            push(
              s,
              financial
                ? { report: { error: "Sin conexión" } }
                : { quote: {}, unavailable: true },
            );
          }
        }
      }
      await Promise.all([worker(), worker(), worker()]);
    }
    let priceTimer, reportTimer;
    async function poll(financial) {
      await load(financial);
      if (stopped) return;
      if (financial) reportTimer = setTimeout(() => poll(true), 300000);
      else priceTimer = setTimeout(() => poll(false), 20000);
    }
    const start = setTimeout(() => {
      poll(false);
      poll(true);
    }, 300);
    return () => {
      stopped = true;
      ctrl.abort();
      clearTimeout(start);
      clearTimeout(priceTimer);
      clearTimeout(reportTimer);
    };
  }, [ids, auto, original, focus, visible]);
  useEffect(() => {
    if (!visible || !expand || original || !auto || demo) return;
    const abort = new AbortController();
    request("/api/monitor?symbol=" + encodeURIComponent(ticker(expand)), {
      signal: abort.signal,
    })
      .then((r) => r.json())
      .then((report) => {
        if (!abort.signal.aborted)
          update((old) => ({
            ...old,
            [expand]: { ...old[expand], report, at: Date.now() },
          }));
      })
      .catch(() => {});
    return () => abort.abort();
  }, [expand, auto, original, focus, visible]);
  const latest = Math.max(0, ...data.map((a) => a.checked || 0));
  function filter(bucket) {
    B(bucket);
    P(0);
    S(false);
    Q("");
  }
  function changeMode(m) {
    M(m);
  }
  const exact = universe.find((a) => ticker(a.D) === selected);
  const candidate = query.trim().toUpperCase() || selected;
  const exists = universe.find((a) => ticker(a.D) === ticker(candidate));
  useEffect(() => {
    if (!query.trim() || !exists || ticker(exists.D) === selected) return;
    const timer = setTimeout(() => {
      choose(ticker(exists.D));
      X(exists.D);
    }, 450);
    return () => clearTimeout(timer);
  }, [query, exists?.D, selected]);
  function addTicker() {
    const value = ticker(candidate);
    if (!exists) Extra((list) => [...list, value]);
    filter("Todos");
    Q(exists?.D || value);
    changeMode("Resumen");
    choose(value);
    X(value);
  }
  const [filtersOpen, showFilters] = useState(false);
  const [statsOpen, showStats] = useState(false);
  const activeFilters = Object.keys(criteria).filter((k) => criteria[k]);
  const status = demo
    ? "Muestra SEC"
    : syncError
      ? "Sin conexión"
      : !auto
        ? "Vista en pausa"
        : radar.retryAt > Date.now()
          ? "Reintentando"
          : "Escaneo activo";
  return (
    <div className="picks">
      <div className="pickhead">
        <h2>{tr("Radar de activos")}</h2>
        <button
          className="radarStatus"
          aria-expanded={statsOpen}
          onClick={() => showStats(!statsOpen)}
        >
          <Radio />
          {tr(status)}
          {tr(auto && latest ? " · " + time(latest) : "")}
          <ChevronDown />
        </button>
        <div className="grow" />
        <button onClick={() => Help(!help)} className="switch">
          {tr(help ? "Ocultar criterios" : "Criterios y fuentes")}
        </button>
        {!original && (
          <button
            className={auto ? "on" : "switch"}
            onClick={() => Auto(!auto)}
          >
            {auto ? <Pause /> : <Play />}
            {tr(auto ? "Pausar vista" : "Reanudar vista")}
          </button>
        )}
      </div>
      {help && (
        <div className="criteria">
          <p>
            {tr(
              "Las acciones suspendidas o con cotización vencida no generan señales técnicas. Yahoo parcial indica métricas disponibles sin informe US GAAP compatible.",
            )}
          </p>
          <p>
            {tr(
              "Puntaje público de 10 criterios, un punto por cada acierto. Calidad: ROIC anual ≥20 %, ROE ≥15 % con deuda/capital entre 0 y 60 %, y FCF al menos igual a la utilidad positiva. Precio: EV/EBIT positivo ≤10, P/E positivo ≤15, FCF yield ≥4 % y precio/ventas positivo ≤2. EV puede estimarse con capitalización más deuda menos efectivo. Se usa utilidad operativa si falta EBIT.",
            )}
          </p>
          <p>
            {tr(
              "Salud: Piotroski ≥7, Altman ≥3 y Beneish ≤−1.78. Altman por debajo de 1.81 implica salud débil. Modelos aproximados de aplicación limitada a bancos y fondos. Cada bloque requiere todos sus datos. Las fracciones incompletas se excluyen del mínimo. Deep Dive 8–10, Watchlist 6–7, Neutral 4–5 y Descartada 0–3. Estos criterios públicos no reproducen los puntajes propietarios del Excel.",
            )}
          </p>
          <p>
            {tr(
              "* Las métricas de cinco años se complementan con datos históricos de la SEC cuando el cierre corresponde al mismo ejercicio. Si no hay cinco años comparables se muestra un guion. Los estados de Yahoo pueden usar ingresos operativos si faltan las ventas totales. Los puntajes con datos vencidos quedan fuera de los filtros fundamentales.",
            )}
          </p>
          <p>
            {tr(
              "Los estados en otras divisas se expresan en USD al tipo de referencia del BCE o Frankfurter, el mismo para todos los periodos. Para estos activos se exige capitalización cotizada en USD. Las fuentes complementarias aparecen en el desglose de cada activo.",
            )}
          </p>
          <p>
            {tr(
              "Velas diarias de Yahoo Finance. La tendencia es alcista si EMA 9 supera EMA 21, precio supera EMA 50, histograma MACD positivo y RSI <70. Bajista con las relaciones inversas y RSI >30. En los demás casos es mixta. El último cruce es histórico. Verde favorable, rojo desfavorable, ámbar precaución. Las alertas contables requieren revisión.",
            )}
          </p>
          {!demo && (
            <p>
              {tr(
                "El servidor recorre los 1,000 símbolos en lotes aunque cambies de pantalla. Intenta renovar cierres y tendencias cada tres minutos. Las velas completas e informes se consultan en otra cola. La vista prioriza los diez visibles. Pausar vista no detiene el servidor. Las flechas ordenan todos los resultados antes de paginar. Los filtros técnicos exigen consultas válidas de los últimos 15 minutos, que pueden incluir cierres de sesiones anteriores. Precio relativo no es el precio en USD. Descuento agrupa barata y muy barata. Los puntajes parciales se excluyen del mínimo si no tienen diez criterios.",
              )}
            </p>
          )}
        </div>
      )}
      {statsOpen && demo && (
        <p>{tr("21 empresas · Estados históricos SEC y precios simulados.")}</p>
      )}
      {statsOpen && !demo && (
        <div className="coverage">
          <span>
            {tr("Precios recientes ")}
            <b>{radar.ready ?? "—"} / 1,000</b>
          </span>
          <span>
            {tr("Velas completas ")}
            <b>{radar.full ?? "—"}</b>
          </span>
          <span>
            {tr("Conversión a USD ")}
            <b>{radar.foreign ?? 0}</b>
            {tr(" · Complemento SEC")} <b>{radar.supplemented ?? 0}</b> · Yahoo{" "}
            <b>{radar.yahoo ?? 0}</b>
            {tr(" · Estados actualizados ")}
            <b>{radar.financial ?? "—"}</b>
            {tr(" · Yahoo parcial")} <b>{radar.partial ?? "—"}</b>
            {tr(" · Revisados")} <b>{radar.attempted ?? 0}</b>
          </span>
          <span>
            {tr("Con los 10 criterios")}{" "}
            <b>{tr(merged.filter((a) => a.A !== "Incompleto").length)}</b>
          </span>
          <span>
            {tr("Lote ")}
            {Math.ceil((radar.progress || 0) / 20)} / 50
          </span>
          <progress value={radar.progress || 0} max="1000" />
        </div>
      )}
      <div className="pickstats">
        {batches.map((b, i) => (
          <button
            key={b}
            className={bucket === b && !saved ? "selected" : ""}
            onClick={() => filter(b)}
          >
            <small>{tr(b)}</small>
            <strong>
              {(i
                ? merged.filter((x) => x.A.includes(b)).length
                : universe.length
              ).toLocaleString(locale())}
            </strong>
          </button>
        ))}
      </div>
      <div className="pickhead">
        <div className="picksearch">
          <Search size={15} />
          <input
            value={query}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim() && exists) {
                choose(ticker(exists.D));
                X(exists.D);
                Q(exists.D);
              }
            }}
            placeholder={tr("Buscar empresa o ticker")}
            onChange={(e) => {
              Q(e.target.value);

              P(0);
            }}
          />
        </div>
        <button
          className={saved ? "on" : "switch"}
          onClick={() => {
            S(!saved);
            P(0);
            Q("");
            B("Todos");
          }}
        >
          <Star />
          {tr("Favoritos (")}
          {favorites.length})
        </button>
        {!original && (
          <>
            <button
              className={filtersOpen || activeFilters.length ? "on" : "switch"}
              aria-expanded={filtersOpen}
              onClick={() => showFilters(!filtersOpen)}
            >
              <SlidersHorizontal />
              {tr("Filtros")}
              {tr(
                activeFilters.length ? " (" + activeFilters.length + ")" : "",
              )}
            </button>
            <button
              className="on"
              title={tr(
                "≥8, excelente, barata o muy barata, salud excelente o mixta y tendencia alcista",
              )}
              onClick={() => {
                clear();
                setCriteria(buying);
                Sort("-estimate");
                M("Resumen");
              }}
            >
              {tr("Candidatas de compra")}
            </button>
          </>
        )}
        {query && (
          <button
            className="green"
            onClick={() => {
              Q("");
              P(0);
              X("");
            }}
          >
            {tr("Ver todos")}
          </button>
        )}
        {!query && exact ? (
          <button
            onClick={() => {
              filter("Todos");
              Q(exact.D);
              X(exact.D);
              setCriteria({});
            }}
          >
            {tr("Ver ")}
            {selected}
          </button>
        ) : (
          /^[A-Z0-9^][A-Z0-9.^=-]{0,19}$/.test(candidate) &&
          !exists && (
            <button className="green" onClick={addTicker}>
              {tr("+ Agregar ")}
              {candidate}
            </button>
          )
        )}
        {pages > 1 && (
          <>
            {" "}
            <div className="grow" />
            <small>
              {base.length ? index * pageSize + 1 : 0}–
              {Math.min(base.length, (index + 1) * pageSize)}
              {tr(" de ")}
              {base.length}
            </small>
            <button
              className="switch"
              disabled={!index}
              onClick={() => P(index - 1)}
              aria-label={tr("Página anterior")}
            >
              <ChevronLeft />
            </button>
            <button
              className="switch"
              disabled={index === pages - 1}
              onClick={() => P(index + 1)}
              aria-label={tr("Página siguiente")}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {!original && filtersOpen && (
        <div className="pickfilters">
          {Object.entries(options).map(([k, [label, ...choices]]) => (
            <label key={k}>
              {tr(label)}
              <select
                value={criteria[k] || ""}
                onChange={(e) => changeCriteria(k, e.target.value)}
              >
                <option value="">{tr("Cualquiera")}</option>
                {choices.map((v) => (
                  <option value={v} key={v}>
                    {tr(optionLabel[v] || v)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {["minPrice", "maxPrice"].map((k, i) => (
            <label key={k}>
              {tr("Precio ")}
              {tr(i ? "máx." : "mín.")} USD
              <input
                type="number"
                min="0"
                step="any"
                placeholder={tr("Sin límite")}
                value={criteria[k] || ""}
                onChange={(e) => changeCriteria(k, e.target.value)}
              />
            </label>
          ))}
        </div>
      )}
      {!original && activeFilters.length > 0 && (
        <div className="filterSummary">
          {activeFilters.map((k) => (
            <button
              key={k}
              title={tr("Quitar filtro")}
              onClick={() => changeCriteria(k, "")}
            >
              {tr(
                options[k]?.[0] ||
                  (k === "minPrice" ? "Desde USD" : "Hasta USD"),
              )}{" "}
              · {tr(optionLabel[criteria[k]] || criteria[k])} ×
            </button>
          ))}
          <button className="green" onClick={clear}>
            {tr("Limpiar filtros")}
          </button>
        </div>
      )}
      <div className="pickmodes">
        {Object.keys(groups).map((m) => (
          <button
            key={m}
            className={mode === m ? "on" : ""}
            onClick={() => changeMode(m)}
          >
            {tr(m)}
          </button>
        ))}
      </div>
      <div className="pickscroll">
        <table>
          <thead>
            <tr>
              <th>{tr("Activo")}</th>
              {keys.map((k) => (
                <th key={k}>
                  <button
                    title={tr("Ordenar todos los resultados")}
                    onClick={() => {
                      P(0);
                      Sort(sort === "-" + k ? k : "-" + k);
                    }}
                  >
                    {tr(labels[k])}
                    {order === k ? (
                      sort.startsWith("-") ? (
                        " ↓"
                      ) : (
                        " ↑"
                      )
                    ) : (
                      <ArrowUpDown />
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((a) => (
              <PickRow
                key={a.D}
                {...{
                  a,
                  keys,
                  original,
                  open,
                  expanded: expand === a.D,
                  expand: () => {
                    choose(ticker(a.D));
                    X(expand === a.D ? "" : a.D);
                  },
                  navigate,
                  active: ticker(a.D) === selected,
                  star: favorites.includes(a.D),
                  toggle: () =>
                    F(
                      favorites.includes(a.D)
                        ? favorites.filter((x) => x !== a.D)
                        : [...favorites, a.D],
                    ),
                  missing: a.unavailable,
                  news,
                }}
              />
            ))}
          </tbody>
        </table>
        {!data.length && (
          <p>
            {tr(
              error ||
                (!rows.length
                  ? "Abriendo archivo…"
                  : "Sin coincidencias. Cambia la búsqueda o el filtro."),
            )}
          </p>
        )}
      </div>
      <div className="picknote">
        {original ? (
          "Archivo original · 17 dic 2026"
        ) : (
          <>
            <span>{tr("≈ Estimación")}</span>
            <span className="green">{tr("● Favorable")}</span>
            <span className="mid">{tr("● Cautela")}</span>
            <span className="red">{tr("● Desfavorable")}</span>
          </>
        )}
      </div>
    </div>
  );
}
function PickRow({
  a,
  keys,
  original,
  open,
  expanded,
  expand,
  star,
  toggle,
  missing,
  navigate,
  active,
  news,
}) {
  const report = a.report;
  return (
    <>
      <tr className={active ? "picked" : ""}>
        <td>
          <div className="pickname">
            <button onClick={toggle} aria-label={tr("Favorito ") + a.D}>
              <Star
                fill={star ? "#f2c974" : "none"}
                color={star ? "#f2c974" : "#79899e"}
              />
            </button>
            <button
              className="picklabel"
              aria-expanded={expanded}
              onClick={expand}
              title={a.C}
            >
              <b>
                {a.D}{" "}
                {tr(
                  !original && missing
                    ? suspended[a.D]
                      ? "· suspendida"
                      : "· sin actualizar"
                    : "",
                )}{" "}
                {expanded ? <ChevronUp /> : <ChevronDown />}
              </b>
              <small>{a.C}</small>
            </button>
          </div>
        </td>
        {keys.map((k) => {
          const old =
            !original &&
            a.B != null &&
            !a.fresh?.has(k) &&
            a[k] != null &&
            !hybrid.includes(k);
          const mixed =
            !original &&
            !old &&
            hybrid.includes(k) &&
            a[k] != null &&
            a[k] !== "—";
          return (
            <td key={k}>
              <span
                title={tr(
                  a.historyEnd && ["H", "K", "L"].includes(k)
                    ? "Histórico SEC · " + a.historyEnd
                    : old
                      ? "Excel del 17 dic 2026"
                      : mixed
                        ? "Cálculo con criterios públicos."
                        : labels[k],
                )}
                className={
                  k === "estimate" && a.partial ? "" : color(k, a[k], a)
                }
              >
                {tr(
                  k === "estimate" && a.partial
                    ? a.estimate + "/" + a.partial
                    : fmt(k, a[k]),
                )}
                {tr(
                  a.historyEnd && ["H", "K", "L"].includes(k) && a[k] != null
                    ? " *"
                    : old
                      ? " †"
                      : mixed
                        ? " ≈"
                        : "",
                )}
              </span>
            </td>
          );
        })}
      </tr>
      {expanded && (
        <tr className="pickdetail">
          <td colSpan={keys.length + 1}>
            <div>
              <section className="companyBio">
                <strong>
                  {a.D} · {a.C}
                </strong>
                <p>
                  {a.profile?.description ||
                    tr(
                      a.profile || demo
                        ? "Descripción no disponible"
                        : "Consultando descripción…",
                    )}
                </p>
                {!demo && (
                  <small>
                    {a.profile?.finviz && (
                      <a
                        href={
                          "https://finviz.com/quote.ashx?t=" +
                          encodeURIComponent(ticker(a.D))
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Finviz ↗　
                      </a>
                    )}
                    <a
                      href={
                        "https://finance.yahoo.com/quote/" +
                        encodeURIComponent(ticker(a.D)) +
                        "/profile/"
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Yahoo Finance ↗
                    </a>
                    {report?.ttm && (
                      <>
                        　TTM · {report.dates?.sales || report.ttm.end}　
                        {tr("Balance")} ·{" "}
                        {report.dates?.assets || report.ttm.end}
                      </>
                    )}
                  </small>
                )}
              </section>
              <button className="green" onClick={() => open(ticker(a.D))}>
                <ChartCandlestick />
                {tr("Gráfico")}
              </button>
              <button onClick={() => navigate(ticker(a.D), "Monitor")}>
                {tr("Monitor financiero ↗")}
              </button>
              <button onClick={() => navigate(ticker(a.D), "Noticias")}>
                <Newspaper />
                {tr("Noticias")}
              </button>
              {!original && (
                <details className="rowSources">
                  <summary>{tr("Fuentes y puntaje")}</summary>
                  {a.criteria?.map((v, i) => (
                    <span
                      key={i}
                      className={v === null ? "" : v ? "green" : "red"}
                    >
                      {tr(
                        [
                          "ROIC",
                          "ROE y deuda",
                          "FCF / utilidad",
                          "EV / EBIT",
                          "P/E",
                          "FCF yield",
                          "Precio / ventas",
                          "Piotroski",
                          "Altman",
                          "Beneish",
                        ][i],
                      )}{" "}
                      ·{" "}
                      {tr(v === null ? "Sin dato" : v ? "1 punto" : "0 puntos")}
                    </span>
                  ))}
                  {a.historyEnd && (
                    <span>
                      {tr("Histórico 5 años · SEC · ")}
                      {a.historyEnd}
                    </span>
                  )}
                  {report?.ttm?.values?.operatingRevenue && (
                    <span>{tr("Ventas según ingresos operativos")}</span>
                  )}
                  <span>
                    {a.A} {tr(a.B != null ? "· " + a.B + "/10 en Excel" : "")}
                  </span>
                  <span>
                    {tr(
                      a.marketTime
                        ? "Cotización " +
                            new Date(a.marketTime * 1000).toLocaleString(
                              locale(),
                            )
                        : missing
                          ? "Sin cotización actual"
                          : "Sin actualización",
                    )}
                  </span>
                  <a
                    href={
                      "https://finance.yahoo.com/quote/" + ticker(a.D) + "/"
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Yahoo Finance ↗
                  </a>
                  {suspended[a.D] && (
                    <a
                      className="amber"
                      target="_blank"
                      rel="noreferrer"
                      href={suspended[a.D].url}
                    >
                      {tr("Nasdaq · suspensión por fusión ")}
                      {suspended[a.D].date} ↗
                    </a>
                  )}
                  {report?.fx && (
                    <span>
                      {report.fx.currency} → USD · {report.fx.source} ·{" "}
                      {report.fx.date} · 1 {report.fx.currency} ={" "}
                      {Number(report.fx.usd).toPrecision(6)} USD
                    </span>
                  )}
                  {report?.secSupplement && (
                    <a
                      href={report.secSupplement.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      SEC · {report.secSupplement.date} ·{" "}
                      {report.secSupplement.keys
                        .map((k) => labels[k])
                        .join(", ")}{" "}
                      ↗
                    </a>
                  )}
                  {report?.partial && (
                    <span>
                      {tr("Yahoo Finance · métricas parciales ·")}{" "}
                      {new Date(report.checked || report.at).toLocaleString(
                        locale(),
                      )}
                    </span>
                  )}
                  {report?.ttm ? (
                    <>
                      <a href={report.ttm.url} target="_blank" rel="noreferrer">
                        {tr(report.source || "EDGAR")} · TTM {report.ttm.end} ↗
                      </a>
                      <a
                        href={report.annual.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {tr("Anual · ")}
                        {report.annual.end} ↗
                      </a>
                      {tr(
                        (report.stale || report.quoteStale) && "Caché vencida",
                      )}
                    </>
                  ) : (
                    report?.error
                  )}
                  {a.AK && <span>Excel · {a.AK}</span>}
                </details>
              )}
              {!original && active && news?.some((n) => !n.market) && (
                <ul className="briefNews">
                  {news
                    .filter((n) => !n.market)
                    .slice(0, 3)
                    .map((n) => (
                      <li key={n.url}>
                        <time>
                          {tr(
                            new Date(n.time).toLocaleString(locale(), {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            }),
                          )}
                        </time>
                        <span>{n.publisher}</span>
                        <a
                          href={n.url}
                          title={tr(n.title)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {n.title}
                        </a>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
