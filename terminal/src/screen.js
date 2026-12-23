import fiveYears from "./fiveYears.json" with { type: "json" };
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
  {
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
  const cap = report?.fx
    ? t.cap
    : report?.partial
      ? report.cap
      : quote.E && t.shares
        ? quote.E * t.shares
        : t.cap;
  const updates = {
    ...q,
    ...quote,
    F: divide(cap, 1e9),
    I: num(t.equity) && t.equity <= 0 ? null : (t.roe ?? q.I),
    J: t.grossMargin ?? q.J,
    M: t.net > 0 ? divide(t.free, t.net) : null,
    V: num(t.net) ? (t.net > 0 ? (divide(cap, t.net) ?? q.V) : null) : q.V,
    X: divide(
      q.enterprise ??
        ([cap, t.debt, t.cashBalance].every(num)
          ? cap + t.debt - t.cashBalance
          : null),
      t.ebit ?? t.operating,
    ),
    ps: t.sales > 0 ? divide(cap, t.sales) : null,
    Y: divide(t.free, cap),
  };
  const a = { ...base },
    fresh = new Set();
  for (const [k, v] of Object.entries(updates))
    if (num(v) || typeof v === "string") {
      a[k] = v;
      fresh.add(k);
    }
  const historic = fiveYears[base.D];
  if (
    historic &&
    report?.annual?.end &&
    Math.abs(Date.parse(report.annual.end) - Date.parse(historic.end)) <=
      7 * 86400000
  ) {
    for (const k of ["H", "K", "L"])
      if (!num(a[k]) && num(historic[k])) {
        a[k] = historic[k];
        a.historyEnd = historic.end;
      }
  }
  if (a.Z > 0 && quote.E > 0) {
    a.AB = a.Z / quote.E - 1;
  }
  if (a.target > 0 && quote.E > 0) {
    a.upside = a.target / quote.E - 1;
    fresh.add("upside");
  }
  const test = (inputs, fn) => (inputs.every(num) ? fn(...inputs) : null);
  const quality = [
    test([a.G], (v) => v >= 0.2),
    test([a.I, a.O], (r, d) => r >= 0.15 && d >= 0 && d <= 0.6),
    test([a.M], (v) => v >= 1),
  ];
  const price = [
    test([a.X], (x) => x > 0 && x <= 10),
    test([a.V], (x) => x > 0 && x <= 15),
    test([a.Y], (x) => x >= 0.04),
    test([a.ps], (x) => x > 0 && x <= 2),
  ];
  const health = [
    test([a.AE], (x) => x >= 7),
    test([a.AF], (x) => x >= 3),
    test([a.AG], (x) => x <= -1.78),
  ];
  const count = (arr) => arr.filter((x) => x === true).length;
  const complete = (arr) => arr.every((x) => x !== null);
  const all = [...quality, ...price, ...health];
  const n = all.filter((v) => v !== null).length;
  for (const [i, k] of ["Q", "R", "S"].entries())
    if (quality[i] !== null) {
      a[k] = quality[i] ? "Sí" : "No";
      fresh.add(k);
    }
  if (complete(quality)) {
    a.U = count(quality);
    a.T = ["DÉBIL", "DÉBIL", "BUENA", "EXCELENTE"][a.U];
  }
  if (complete(price)) {
    a.AD = count(price);
    const against = count([
      a.X >= 20 || a.X <= 0,
      a.V >= 30,
      a.Y <= 0.02,
      a.ps >= 5,
    ]);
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
  }
  if (complete(health)) {
    a.AJ = count(health);
    a.AI =
      a.AF < 1.81 ? "DÉBIL" : ["DÉBIL", "DÉBIL", "MIXTA", "EXCELENTE"][a.AJ];
  }
  if (n) {
    a.estimate = count(all);
    if (n < 10) a.partial = n;
  }
  a.A =
    n !== 10
      ? "Incompleto"
      : a.estimate >= 8
        ? "Deep Dive"
        : a.estimate >= 6
          ? "Watchlist"
          : a.estimate >= 4
            ? "Neutral"
            : "Descartada";
  const alarms = [];
  if (report?.stale || report?.quoteStale) {
    alarms.push("Datos guardados");
    a.A = "Incompleto";
    a.outdated = true;
  }
  a.criteria = [...quality, ...price, ...health];

  if (num(a.AF) && a.AF < 1.81) alarms.push("Altman en riesgo");
  if (num(a.AG) && a.AG > -1.78) alarms.push("Revisar Beneish");
  if (num(a.G) && num(a.H) && a.G < a.H) alarms.push("ROIC bajo su media");
  if (num(a.AE) && a.AE <= 3) alarms.push("Piotroski bajo");
  if (a.rsi >= 70) alarms.push("Sobrecompra");
  if (num(a.rsi) && a.rsi <= 30) alarms.push("Sobreventa");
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
    case "ps":
      return band(x > 0 && x <= 2, x >= 5);
    case "V":
      return band(x > 0 && x <= 15, x >= 30);
    case "X":
      return band(x > 0 && x <= 10, x >= 20 || x <= 0);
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
