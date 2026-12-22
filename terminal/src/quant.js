export const defaults = {
  EMA9: 9,
  EMA21: 21,
  EMA50: 50,
  EMA200: 200,
  SMA: 20,
  RSI: 14,
  Inferior: 30,
  Superior: 70,
  MACD: 12,
  Lenta: 26,
  Señal: 9,
  Estocástico: 14,
  Suavizado: 3,
  Bollinger: 20,
  Desviaciones: 2,
  ATR: 14,
  Volumen: 20,
  Mínimo: 1,
  Capital: 10000,
  Riesgo: 1,
  Multiplicador: 1.5,
  Objetivo: 2,
};
const avg = (a) => a.reduce((p, x) => p + x, 0) / a.length;
function ema(a, n, w = false) {
  let prev,
    sum = 0,
    count = 0;
  return a.map((x) => {
    if (!Number.isFinite(x)) return NaN;
    if (++count <= n) {
      sum += x;
      return (prev = count === n ? sum / n : NaN);
    }
    return (prev += (x - prev) * (w ? 1 / n : 2 / (1 + n)));
  });
}
const roll = (a, n, fn = avg) =>
  a.map((_, i) => (i < n - 1 ? NaN : fn(a.slice(i - n + 1, i + 1))));
export function analyze(b, p, filters = []) {
  const c = b.map((x) => x.close),
    delta = c.map((x, i) => x - c[i - 1]);
  const up = ema(
      delta.map((x) => Math.max(x, 0)),
      p.RSI,
      true,
    ),
    dn = ema(
      delta.map((x) => Math.max(-x, 0)),
      p.RSI,
      true,
    );
  const fast = ema(c, p.MACD),
    slow = ema(c, p.Lenta),
    mac = fast.map((x, i) => x - slow[i]);
  const mid = roll(c, p.Bollinger),
    sd = roll(c, p.Bollinger, (a) => {
      const m = avg(a);
      return Math.sqrt(avg(a.map((x) => (x - m) ** 2))) * p.Desviaciones;
    });
  const k = roll(b, p.Estocástico, (a) => {
    let l = Math.min(...a.map((x) => x.low)),
      h = Math.max(...a.map((x) => x.high));
    return (100 * (a.at(-1).close - l)) / (h - l);
  });
  const vol = roll(
    b.map((x) => x.volume),
    p.Volumen,
  );
  const series = {
    EMA9: ema(c, p.EMA9),
    EMA21: ema(c, p.EMA21),
    EMA50: ema(c, p.EMA50),
    EMA200: ema(c, p.EMA200),
    SMA: roll(c, p.SMA),
    RSI: up.map((x, i) => (x + dn[i] === 0 ? 50 : (100 * x) / (x + dn[i]))),
    MACD: mac,
    Señal: ema(mac, p.Señal),
    Estocástico: k,
    D: roll(k, p.Suavizado),
    Bollinger: mid.map((x, i) => x + sd[i]),
    Base: mid,
    Baja: mid.map((x, i) => x - sd[i]),
    ATR: ema(
      b.map(
        ({ high, low }, i) =>
          Math.max(high, c[i - 1] ?? high) - Math.min(low, c[i - 1] ?? low),
      ),
      p.ATR,
      true,
    ),
    Volumen: b.map((x, i) => (vol[i - 1] > 0 ? x.volume / vol[i - 1] : NaN)),
  };
  let last = 0,
    pending = 0;
  return b.map((bar, i) => {
    const v = Object.fromEntries(
      Object.entries(series).map(([key, a]) => [key, a[i]]),
    );
    const dir = Math.sign(v.EMA9 - v.EMA21);
    const previous =
      v.EMA9 === v.EMA21 ? NaN : series.EMA9[i - 1] - series.EMA21[i - 1];
    if (dir * previous <= 0) pending = dir;
    const ok =
      dir &&
      pending === dir &&
      v.ATR > 0 &&
      filters.every((f) =>
        f === "RSI"
          ? Array.from({ length: 5 }, (_, j) => i - j).some((t) =>
              dir > 0
                ? series.RSI[t - 1] <= p.Inferior && series.RSI[t] > p.Inferior
                : series.RSI[t - 1] >= p.Superior && series.RSI[t] < p.Superior,
            )
          : f === "Volumen"
            ? v.Volumen >= p.Mínimo
            : dir * (v.MACD - v.Señal) > 0,
      );
    const signal =
      ok && dir !== last && Number.isFinite(series.EMA21[i - 1]) ? dir : 0;
    if (signal) {
      last = signal;
      pending = 0;
    }
    return { ...bar, ...v, signal, last };
  });
}
export function plan(x, d, p, capital = p.Capital) {
  const distance = x.ATR * p.Multiplicador,
    entry = x.close;
  return {
    entry,
    d,
    sl: entry - d * distance,
    tp: entry + d * distance * p.Objetivo,
    qty:
      Math.floor(
        Math.min((capital * p.Riesgo) / 100 / distance, capital / entry) * 1e6,
      ) / 1e6,
  };
}
export function hit(o, x) {
  const long = o.d > 0;
  if (long ? x.low <= o.sl : x.high >= o.sl)
    return long ? Math.min(x.open, o.sl) : Math.max(x.open, o.sl);
  if (long ? x.high >= o.tp : x.low <= o.tp) return o.tp;
}
export function stats(a, capital) {
  let eq = capital,
    peak = eq,
    dd = 0,
    g = 0,
    l = 0,
    w = 0;
  for (const x of a) {
    eq += x;
    peak = Math.max(peak, eq);
    dd = Math.max(dd, (100 * (peak - eq)) / peak);
    if (x > 0) {
      g += x;
      w++;
    } else l -= x;
  }
  return {
    profit: eq - capital,
    dd,
    win: (w * 100) / (a.length || 1),
    count: a.length,
    pf: l ? g / l : g ? Infinity : 0,
  };
}
export function backtest(rows, p, months) {
  if (!rows.length) return;
  const start = new Date(rows.at(-1).time * 1000);
  start.setUTCMonth(start.getUTCMonth() - months);
  const a = rows.filter((x) => x.time * 1000 >= +start);
  let pos,
    eq = p.Capital;
  const pnl = [];
  function close(price) {
    const v = (price - pos.entry) * pos.d * pos.qty;
    eq += v;
    pnl.push(v);
    pos = null;
  }
  a.forEach((x, i) => {
    const prev = a[i - 1];
    if (prev?.signal) {
      if (pos) close(x.open);
      if (eq > 0) pos = plan({ ...prev, close: x.open }, prev.signal, p, eq);
    }
    if (pos) {
      const price = hit(pos, x);
      if (price != null) close(price);
    }
  });
  if (pos) close(a.at(-1).close);
  return {
    ...stats(pnl, p.Capital),
    hold: 100 * (a.at(-1).close / a[0].open - 1),
    ret: 100 * (eq / p.Capital - 1),
  };
}
