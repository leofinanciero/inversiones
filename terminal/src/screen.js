import { analyze, defaults } from "./quant.js";
const num = Number.isFinite;
const divide = (a, b) => (num(a) && num(b) && b !== 0 ? a / b : null);
export function technical(snapshot) {
  if (!snapshot?.bars?.length || snapshot.demo) return {};
  const rows = analyze(snapshot.bars, defaults);
  const x = rows.at(-1);
  const previous = rows.at(-2);
  const hist = x.MACD - x.Señal;
  const trend = [x.EMA9 - x.EMA21, x.close - x.EMA50, hist];
  const momentum =
    trend.every(num) && num(x.RSI)
      ? trend.every((n) => n > 0) && x.RSI < 70
        ? "Alcista"
        : trend.every((n) => n < 0) && x.RSI > 30
          ? "Bajista"
          : "Mixta"
      : null;
  let event = rows.findLast((r) => r.signal);
  if (snapshot.closeOnly) {
    const cross = rows.findLast(
      (r, i) =>
        i > 0 &&
        r.EMA9 !== r.EMA21 &&
        (r.EMA9 - r.EMA21) * (rows[i - 1].EMA9 - rows[i - 1].EMA21) <= 0,
    );
    if (cross)
      event = { ...cross, signal: Math.sign(cross.EMA9 - cross.EMA21) };
  }
  return {
    E: x.close,
    change: previous?.close ? x.close / previous.close - 1 : null,
    trend: momentum,
    rsi: x.RSI,
    hist,
    fast: x.EMA9,
    slow: x.EMA21,
    ema50: x.EMA50,
    ema200: x.EMA200,
    vol: x.Volumen,
    atr: x.ATR,
    stoch: x.Estocástico,
    signal: event ? (event.signal > 0 ? "Compra" : "Venta") : null,
    signalDate: event
      ? new Date(event.time * 1000).toISOString().slice(0, 10)
      : null,
    marketTime: snapshot.marketTime || x.time,
    checked: snapshot.at,
  };
}
export function mergePick(base, quote = {}, report) {
  const t = report?.ttm?.values || {},
    q = report?.picks || {};
  const cap = report?.partial
    ? report.cap
    : quote.E && t.shares
      ? quote.E * t.shares
      : t.cap;
  const updates = {
    ...q,
    ...quote,
    F: divide(cap, 1e9),
    I: t.roe ?? q.I,
    J: t.grossMargin ?? q.J,
    M: divide(t.free, t.net),
    V: divide(cap, t.net) ?? q.V,
    X: divide(q.enterprise, t.operating),
    Y: divide(t.free, cap),
  };
  const a = { ...base },
    fresh = new Set();
  for (const [k, v] of Object.entries(updates))
    if (num(v) || typeof v === "string") {
      a[k] = v;
      fresh.add(k);
    }
  if (a.Z > 0 && quote.E > 0) {
    a.AB = a.Z / quote.E - 1;
  }
  if (a.target > 0 && quote.E > 0) {
    a.upside = a.target / quote.E - 1;
    fresh.add("upside");
  }
  const price = [
    num(a.X) && a.X > 0 && a.X <= 10,
    num(a.AB) && a.AB >= 0.2,
    num(a.Y) && a.Y >= 0.04,
    ["Undervalued", "Bargain"].includes(a.AA),
  ];
  const against = [
    num(a.X) && (a.X >= 20 || a.X < 0),
    a.AB <= -0.2,
    num(a.Y) && a.Y <= 0.02,
    a.AA === "Overvalued",
  ].filter(Boolean).length;
  const lens = (yes) => (yes ? "Sí" : "No");
  if (num(a.G) && num(a.H)) a.Q = lens(a.G >= 0.2 && a.H >= 0.2);
  if (num(a.I) && num(a.O)) a.R = lens(a.I >= 0.15 && a.O <= 0.6);
  const count = (arr) => arr.filter(Boolean).length;
  const available = [a.Q, a.R, a.S, a.X, a.AB, a.Y, a.AA, a.AE, a.AF, a.AG].map(
    (x) => x != null && x !== "N/D",
  );
  const coverage = count(available);
  if (base.B != null || (base.A === "Personalizado" && coverage > 0)) {
    a.U = count([a.Q === "Sí", a.R === "Sí", a.S === "Sí"]);
    a.T = ["DÉBIL", "DÉBIL", "BUENA", "EXCELENTE"][a.U];
    a.AD = count(price);
    a.AC =
      a.AD < against
        ? "CARA"
        : a.AD === against
          ? "MIXTA"
          : a.AD >= 3
            ? "MUY BARATA"
            : a.AD === 2
              ? "BARATA"
              : "MIXTA";
    a.AJ = count([a.AE >= 7, a.AF >= 3, a.AG <= -1.78]);
    a.AI =
      a.AF < 1.81 ? "DÉBIL" : ["DÉBIL", "DÉBIL", "MIXTA", "EXCELENTE"][a.AJ];
    a.estimate = a.U + a.AD + a.AJ;
    if (base.A === "Personalizado") {
      a.partial = coverage;
      if (!available.slice(0, 3).every(Boolean)) {
        delete a.T;
        delete a.U;
      }
      if (!available.slice(3, 7).every(Boolean)) {
        delete a.AC;
        delete a.AD;
      }
      if (!available.slice(7).every(Boolean)) {
        delete a.AI;
        delete a.AJ;
      }
    }
  }
  const alarms = [];
  if (num(a.AF) && a.AF < 1.81) alarms.push("Altman en riesgo");
  if (num(a.AG) && a.AG > -1.78) alarms.push("Revisar Beneish");
  if (num(a.G) && num(a.H) && a.G < a.H) alarms.push("ROIC bajo su media");
  if (a.AE <= 3) alarms.push("Piotroski bajo");
  if (a.rsi >= 70) alarms.push("Sobrecompra");
  if (a.rsi <= 30) alarms.push("Sobreventa");
  if (a.O > 0.6) alarms.push("Deuda elevada");
  a.alert = alarms.join(" · ") || "—";
  return { ...a, fresh, report };
}
export function color(k, x, a) {
  if (x == null || (typeof x === "number" && !num(x))) return "";
  if (
    [
      "A",
      "T",
      "AC",
      "AI",
      "trend",
      "signal",
      "Q",
      "R",
      "S",
      "AA",
      "AH",
    ].includes(k)
  ) {
    if (
      /Deep Dive|EXCELENTE|BARATA|Alcista|Compra|^Sí$|Bargain|Undervalued|Great|Excellent/.test(
        x,
      )
    )
      return "pos";
    if (/Descartada|DÉBIL|CARA|Bajista|Venta|^No$|Overvalued|Weak/.test(x))
      return "neg";
    return "mid";
  }
  const band = (good, bad) => (good ? "pos" : bad ? "neg" : "mid");
  switch (k) {
    case "estimate":
    case "B":
      return band(x >= 8, x <= 4);
    case "G":
    case "H":
      return band(x >= 0.2, x < 0.1);
    case "I":
      return band(x >= 0.15, x < 0.1);
    case "J":
      return band(x >= 0.4, x < 0);
    case "X":
      return band(x > 0 && x <= 10, x >= 20 || x < 0);
    case "Y":
      return band(x >= 0.04, x <= 0.02);
    case "AB":
    case "upside":
      return band(x >= 0.2, x <= -0.2);
    case "O":
      return band(x <= 0.4, x > 0.6);
    case "M":
      return band(x >= 1, x < 0.5);
    case "AE":
      return band(x >= 7, x <= 3);
    case "AF":
      return band(x >= 3, x < 1.81);
    case "AG":
      return x <= -1.78 ? "pos" : "mid";
    case "stoch":
      return band(x > 50 && x < 80, x < 20);
    case "rsi":
      return x >= 70 || x <= 30 ? "mid" : x >= 50 ? "pos" : "neg";
    case "fast":
      return band(x > a.slow, x < a.slow);
    case "slow":
    case "ema50":
    case "ema200":
      return band(a.E > x, a.E < x);
    case "change":
    case "hist":
    case "K":
    case "L":
    case "N":
      return band(x > 0, x < 0);
    case "alert":
    case "AK":
      return x === "—" ? "" : "mid";
    default:
      return "";
  }
}
