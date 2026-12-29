import LoadingNotice from "./LoadingNotice";
import { tr, locale } from "./preferences";
import { request, pages, sample } from "./pages.js";
import { rankings, lower } from "./view.js";
import { useState, useEffect } from "react";
import { ExternalLink, ChevronDown, ChartNoAxesCombined } from "lucide-react";
const labels = {
  sales: "Ingresos",
  gross: "Utilidad bruta",
  operating: "Utilidad operativa",
  other: "Impuestos y otros (neto)",
  net: "Utilidad neta",
  assets: "Activos",
  liabilities: "Pasivos",
  equity: "Patrimonio",
  cash: "Flujo operativo",
  capex: "Gasto de capital",
  free: "Flujo libre (FCF)",
  cap: "Capitalización",
  shares: "Acciones en circulación",
  price: "Precio implícito",
  grossMargin: "Margen bruto",
  operatingMargin: "Margen operativo",
  netMargin: "Margen neto",
  roa: "Rendimiento de activos · ROA",
  roe: "Rendimiento del capital · ROE",
  leverage: "Pasivos / activos",
  fcfMargin: "Margen de flujo libre",
  yield: "Rendimiento FCF",
  eps: "Utilidad por acción · EPS",
  pe: "Precio / utilidad · P/E",
  book: "Valor contable por acción",
  pb: "Precio / valor contable · P/B",
  ps: "Precio / ventas · P/S",
};
const formulas = {
  other: "Utilidad operativa − utilidad neta",
  equity: "Activos − pasivos",
  free: "Flujo operativo − gasto de capital",
  price: "Capitalización / acciones",
  grossMargin: "Utilidad bruta / ingresos",
  operatingMargin: "Utilidad operativa / ingresos",
  netMargin: "Utilidad neta / ingresos",
  roa: "Utilidad neta / activos",
  roe: "Utilidad neta / patrimonio",
  leverage: "Pasivos totales / activos",
  fcfMargin: "Flujo libre / ingresos",
  yield: "Flujo libre / capitalización",
  eps: "Utilidad neta / acciones",
  pe: "Precio implícito / EPS",
  book: "Patrimonio / acciones",
  pb: "Precio implícito / valor contable por acción",
  ps: "Capitalización / ingresos",
};
const groups = [
  [
    "Resultados",
    "sales gross operating other net",
    "grossMargin operatingMargin netMargin",
  ],
  ["Balance general", "assets liabilities equity", "roa roe leverage"],
  ["Flujo de efectivo", "cash capex free", "fcfMargin yield"],
  ["Mercado", "cap shares price", "eps pe book pb ps"],
];
const percent =
  "grossMargin operatingMargin netMargin roa roe leverage fcfMargin yield".split(
    " ",
  );
const money = "eps price book".split(" ");
const multiple = ["pe", "pb", "ps"];
const format = (v, n = 2) =>
  v.toLocaleString(locale(), {
    minimumFractionDigits: n,
    maximumFractionDigits: n,
  });
export default function Monitor({
  symbol,
  search,
}: {
  symbol: string;
  search: () => void;
}) {
  const [compare, C] = useState(false);
  const [data, set] = useState<any>(),
    [annual, A] = useState(false),
    [millions, M] = useState(true),
    [details, D] = useState(false);
  useEffect(() => {
    let live = true;
    async function refresh() {
      try {
        const r = await request(
          "/api/monitor?symbol=" + encodeURIComponent(symbol),
        );
        const a = await r.json();
        if (live) set(a);
      } catch {
        if (live) set({ error: "No se pudo conectar con el servidor local." });
      }
    }
    refresh();
    const timer = setInterval(refresh, 300000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [symbol]);
  const r = annual ? data?.annual : data?.ttm,
    v = r?.values;
  const show = (k, x = v?.[k]) => {
    if (!Number.isFinite(x)) return "—";
    if (percent.includes(k)) return format(x * 100) + " %";
    if (multiple.includes(k)) return format(x) + "×";
    if (money.includes(k)) return "$" + format(x);
    return format(x / (millions ? 1e6 : 1), millions ? 2 : 0);
  };
  const tone = (k) => (v[k] < 0 ? "red" : formulas[k] ? "green" : "");
  const row = (k) => (
    <div className="finrow" key={k}>
      <div>
        {tr(labels[k])}
        {!annual && data.dates?.[k] && data.dates[k] !== r.end && (
          <small className="amber">{data.dates[k]}</small>
        )}
        {details && (
          <small>
            {tr(
              formulas[k] ||
                r.provenance?.[k] ||
                (k === "shares" && data.sharesFromSEC
                  ? "SEC · EntityCommonStockSharesOutstanding"
                  : k === "shares" || k === "cap"
                    ? "Yahoo Finance"
                    : "Sin concepto disponible"),
            )}
          </small>
        )}
      </div>
      <b className={tone(k)}>{show(k)}</b>
    </div>
  );
  const bars = ["sales", "gross", "operating", "net"];
  const max = Math.max(...bars.map((k) => Math.abs(v?.[k] || 0)), 1);
  const share = v?.leverage;
  return (
    <div className="monitor">
      <div className="monhead">
        <button onClick={search}>
          <ChartNoAxesCombined className="green" />
          <h2>
            {symbol}
            <ChevronDown />
          </h2>
        </button>
        <div className="grow">
          <h2>{tr("Monitor financiero")}</h2>
          <small>{data?.company}</small>
        </div>
        <button
          className={compare ? "on" : "switch green"}
          onClick={() => C(!compare)}
        >
          {tr(compare ? "Vista individual" : "+ Comparar empresas")}
        </button>
        <div className="switch">
          <button className={!annual ? "on" : ""} onClick={() => A(false)}>
            TTM · {tr("Últimos 12 meses")}
          </button>
          <button className={annual ? "on" : ""} onClick={() => A(true)}>
            {tr("Ejercicio fiscal")}
          </button>
        </div>
        {!compare && (
          <button className="switch" onClick={() => M(!millions)}>
            {tr(millions ? "Millones USD" : "USD")} ⇄
          </button>
        )}
        <button
          className={details ? "on" : "switch"}
          onClick={() => D(!details)}
        >
          {tr(details ? "Ocultar fórmulas" : "Ver fórmulas")}
        </button>
      </div>
      {compare ? (
        <Compare {...{ symbol, data, annual, details, show }} />
      ) : !r ? (
        <p>{data?.error ? tr(data.error) : <LoadingNotice label="Consultando EDGAR y Yahoo Finance…" />}</p>
      ) : (
        <>
          <div className="monmeta">
            <span>
              {!annual && "TTM · "}
              {tr("Cierre ")}
              <b>{r.end}</b> · {tr(data.source || "EDGAR")}{" "}
              {r.filed && tr(" · Publicado ") + r.filed}{" "}
              {data.fx && (
                <span>
                  {" "}
                  · {data.fx.currency}
                  {tr(" a USD · ")}
                  {data.fx.source} {data.fx.date}
                  {tr(
                    " · Tipo de referencia actual. Datos por acción omitidos para evitar confundir ADR y acciones locales.",
                  )}
                </span>
              )}
              {tr(v.operatingRevenue && " · Ingresos operativos")}
            </span>
            <span>
              {tr(
                millions ? "Millones de USD y de acciones" : "USD y acciones",
              )}
              {tr(" · Precio, EPS y valor contable en USD por acción")}
            </span>
            <span>
              {tr("Mercado")}{" "}
              {tr(
                data.marketDate
                  ? new Date(data.marketDate * 1000).toLocaleString(locale())
                  : "sin fecha",
              )}
            </span>
          </div>
          {!annual && data.dates && (
            <p>
              {tr("Ingresos")} TTM · {data.dates.sales}　{tr("Balance")} ·{" "}
              {data.dates.assets}
              {data.finviz && "　Yahoo Finance + Finviz"}　{tr("Consulta")} ·{" "}
              {new Date(data.checked).toLocaleString(locale())}
            </p>
          )}
          {(data.stale || data.quoteStale) && (
            <p className="amber">
              {tr("Actualización pendiente. Se muestran datos guardados.")}
            </p>
          )}
          {Object.keys(labels).some((k) => !Number.isFinite(v[k])) && (
            <p className="amber">
              {tr(
                "El guion indica datos no disponibles o divisiones sin resultado.",
              )}
            </p>
          )}
          <div className="moncols">
            {[1, 2].map((i) => (
              <div className="monpanel" key={i}>
                <h3>
                  {tr(i === 1 ? "Estados financieros" : "Razones financieras")}
                </h3>
                {groups.map((g) => (
                  <div key={g[0]}>
                    <h4>
                      {tr(g[0] === "Mercado" && i === 2 ? "Valuación" : g[0])}
                    </h4>
                    {g[i].split(" ").map(row)}
                  </div>
                ))}
              </div>
            ))}
            <div className="moncharts">
              <div className="monpanel">
                <h3>{tr("Estado de resultados")}</h3>
                {bars.map((k, i) => (
                  <div key={k} className="monbar">
                    <div className="flex justify-between gap-2">
                      {tr(labels[k])}
                      <b>{show(k)}</b>
                    </div>
                    <div>
                      <div
                        style={{
                          width: (Math.abs(v[k] || 0) * 100) / max + "%",
                          background:
                            v[k] < 0
                              ? "#ff7286"
                              : ["#65aaff", "#6a96e1", "#9881ed", "#31ddb1"][i],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="monpanel">
                <h3>{tr("Composición del balance")}</h3>
                {Number.isFinite(share) && share >= 0 && share <= 1 ? (
                  <div
                    className="monring"
                    style={{
                      background:
                        "conic-gradient(#65aaff " +
                        share * 100 +
                        "%,#31ddb1 0)",
                    }}
                  >
                    <div>
                      <small>{tr("Activos")}</small>
                      <b>{tr(show("assets"))}</b>
                    </div>
                  </div>
                ) : (
                  <p>{tr("Sin desglose proporcional disponible")}</p>
                )}
                {["liabilities", "equity"].map((k, i) => (
                  <div className="finrow" key={k}>
                    <span style={{ color: i ? "#31ddb1" : "#65aaff" }}>
                      ● {tr(labels[k])}
                    </span>
                    <b>
                      {Number.isFinite(share)
                        ? format(100 * (i ? 1 - share : share)) + " %"
                        : "—"}
                    </b>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="monlinks">
            <b>{tr("Fuentes")}</b>
            {[
              data.annual,
              ...(!annual && r.end !== data.annual.end ? [r] : []),
            ].map((x) => (
              <a key={x.url} href={x.url} target="_blank" rel="noreferrer">
                {tr(data.source || "EDGAR")} · {x.form} · {x.end}
                <ExternalLink size={13} />
              </a>
            ))}
            <a href={data.marketURL} target="_blank" rel="noreferrer">
              Yahoo Finance
              <ExternalLink size={13} />
            </a>
          </div>
          <small>
            {tr(
              !data.source && !annual && r.end !== data.annual.end
                ? "Flujos de 12 meses = último ejercicio + acumulado actual − acumulado comparable anterior. "
                : "",
            )}
            {tr(
              "El balance usa saldos al cierre. La valuación usa los datos de mercado actuales para ambos periodos. El EPS de la plantilla usa acciones en circulación.",
            )}{" "}
            {tr(
              data.sharesFromSEC
                ? "Acciones según EDGAR al " + data.shareDate + ". "
                : "",
            )}
            {tr(
              data.estimated
                ? "Capitalización estimada con el último precio y las acciones disponibles."
                : "",
            )}
          </small>
        </>
      )}
    </div>
  );
}

function Compare({ symbol, data, annual, details, show }) {
  const [peers, setPeers] = useState<string[]>(() =>
    (
      JSON.parse(localStorage.getItem("peers") || "null") ??
      ["NVDA", "MSFT", "AAPL"].filter((v) => v !== symbol).slice(0, 2)
    ).filter((v) => v !== symbol),
  );
  const [query, Q] = useState(""),
    [reports, save] = useState<any>({});
  const tickers = [symbol, ...peers];
  useEffect(() => {
    let active = true;
    localStorage.setItem("peers", JSON.stringify(peers));
    function load() {
      peers.forEach(async (s) => {
        try {
          const report = await (
            await request("/api/monitor?symbol=" + encodeURIComponent(s))
          ).json();
          if (active) save((old) => ({ ...old, [s]: report }));
        } catch {
          if (active)
            save((old) => ({ ...old, [s]: { error: "Sin conexión" } }));
        }
      });
    }
    load();
    const id = setInterval(load, 300000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [peers]);
  function add(text) {
    const next = text
      .toUpperCase()
      .trim()
      .split(/[,\s]+/)
      .filter((s) => /^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(s) && s !== symbol);
    setPeers([...new Set([...peers, ...next])]);
    Q("");
  }
  const companies = tickers.map((s) => (s === symbol ? data : reports[s]));
  const snapshots = companies.map((d) => (annual ? d?.annual : d?.ttm));
  const values = snapshots.map((d) => d?.values);
  return (
    <>
      <form
        className="peerForm"
        onSubmit={(e) => {
          e.preventDefault();
          add(query);
        }}
      >
        <input
          placeholder={tr("Ticker o lista, ej. TSLA, META")}
          value={query}
          onChange={(e) => Q(e.target.value)}
          aria-label={tr("Empresas para comparar")}
        />
        <button type="submit" className="on" disabled={!query.trim()}>
          {tr("+ Agregar")}
        </button>
        {["AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "AMZN", "META"]
          .filter((s) => !tickers.includes(s))
          .map((s) => (
            <button type="button" key={s} onClick={() => add(s)}>
              + {s}
            </button>
          ))}
      </form>
      <div className="compareKey">
        <span className="green">{tr("▲ Mejor")}</span>
        <span className="red">{tr("▼ Peor")}</span>
        {tr(
          " ↑ Mayor es mejor · ↓ Menor es mejor · USD por acción para EPS y valor contable",
        )}
      </div>
      <div className="compareScroll">
        <table className="compareTable">
          <thead>
            <tr>
              <th>{tr("Indicador · 13 ratios")}</th>
              {tickers.map((s, i) => (
                <th key={s}>
                  <div>
                    <b>{s}</b>
                    {i > 0 && (
                      <button
                        aria-label={tr("Quitar ") + s}
                        onClick={() => setPeers(peers.filter((x) => x !== s))}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  {snapshots[i] ? (
                    <a href={snapshots[i].url} target="_blank" rel="noreferrer">
                      {!annual && "TTM · "}
                      {snapshots[i].end} ↗
                      {!annual &&
                        companies[i]?.dates?.assets &&
                        companies[i].dates.assets !== snapshots[i].end && (
                          <small>
                            {tr("Balance")} · {companies[i].dates.assets}
                          </small>
                        )}
                    </a>
                  ) : (
                    <small title={tr(companies[i]?.error)}>
                      {tr(
                        companies[i]?.error ? "Sin cobertura" : "Consultando…",
                      )}
                    </small>
                  )}
                  {(companies[i]?.stale || companies[i]?.quoteStale) && (
                    <small className="amber">{tr(" Caché vencida")}</small>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map(([label, , keys]) => (
            <tbody key={label}>
              <tr className="groupTitle">
                <th>{tr(label === "Mercado" ? "Valuación" : label)}</th>
                <td colSpan={tickers.length} />
              </tr>
              {keys.split(" ").map((k) => {
                const ranks = rankings(k, values);
                return (
                  <tr key={k}>
                    <th title={tr(formulas[k])}>
                      {tr(labels[k])} {lower.includes(k) ? "↓" : "↑"}
                      {details && <small>{tr(formulas[k])}</small>}
                    </th>
                    {values.map((v, i) => (
                      <td className={ranks[i]} key={tickers[i]}>
                        {tr(
                          ranks[i] === "best"
                            ? "▲ "
                            : ranks[i] === "worst"
                              ? "▼ "
                              : "",
                        )}
                        {v ? show(k, v[k] ?? null) : "—"}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <p>
        {tr(
          "Comparación relativa entre las empresas seleccionadas. Se excluyen múltiplos no positivos y ROE con patrimonio no positivo. Los empates totales quedan neutros. EPS y valor contable dependen del número de acciones. Cada columna indica su cierre fiscal.",
        )}
      </p>
    </>
  );
}
