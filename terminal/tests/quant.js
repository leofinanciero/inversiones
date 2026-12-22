import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults as p,
  analyze,
  plan,
  hit,
  stats,
  backtest,
} from "../src/quant.js";
const bars = Array.from({ length: 500 }, (_, i) => {
  let close = 100 + Math.sin(i / 12) * 10;
  return {
    time: 1700000000 + i * 86400,
    close,
    open: close,
    high: close + 1,
    low: close - 1,
    volume: 100,
  };
});
test("Indicadores y alternancia sin anticipación", () => {
  const a = analyze(bars, p),
    signals = a.filter((x) => x.signal);
  assert.ok(signals.length > 5);
  signals
    .slice(1)
    .forEach((x, i) => assert.equal(x.signal, -signals[i].signal));
  assert.deepEqual(a.slice(0, 300), analyze(bars.slice(0, 300), p));
  assert.equal(a.at(-1).Volumen, 1);
  assert.ok(Number.isFinite(a.at(-1).EMA200));
  assert.equal(
    analyze(bars, { ...p, Mínimo: 2 }, ["Volumen"]).filter((x) => x.signal)
      .length,
    0,
  );
});
test("Stop, objetivo, límite de riesgo, huecos y doble toque", () => {
  for (const d of [1, -1]) {
    const b = plan({ close: 100, ATR: 2 }, d, p);
    assert.ok(b.qty * 3 <= 100);
    assert.equal(b.tp, 100 + 6 * d);
    assert.equal(hit(b, { open: 100, high: 110, low: 90 }), b.sl);
    assert.equal(
      hit(b, { open: 100 - 5 * d, high: 110, low: 90 }),
      100 - 5 * d,
    );
  }
});
test("Drawdown realizado y prueba diaria", () => {
  const result = stats([100, -110, 50], 1000);
  assert.equal(result.dd, 10);
  assert.equal(result.profit, 40);
  assert.ok(
    backtest(analyze(bars, p), p, 12).count >
      backtest(analyze(bars, p), p, 6).count,
  );
});
