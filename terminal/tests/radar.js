import { test } from "node:test";
import assert from "node:assert/strict";
import { fromSpark } from "../server/scanner.js";
import { matches, buying, orderRows } from "../src/pickFilters.js";
import { ticker } from "../src/ticker.js";
test("Cierres por lotes generan señales sin inventar máximos, mínimos ni volumen", () => {
  const close = Array.from(
    { length: 450 },
    (_, i) => 100 + Math.cos(i / 10) * 10,
  );
  const a = fromSpark({
    meta: { regularMarketTime: 1 },
    timestamp: close.map((_, i) => i * 86400),
    indicators: { quote: [{ close }] },
  });
  assert.ok(
    a.signal && a.trend && Number.isFinite(a.rsi) && Number.isFinite(a.hist),
  );
  for (const k of ["vol", "atr", "stoch"]) assert.equal(k in a, false);
  assert.equal(a.E, close.at(-1));
});
test("Filtrar y ordenar mil activos antes de paginar", () => {
  const rows = Array.from({ length: 1000 }, (_, i) => ({
    D: String(i),
    estimate: i === 999 ? 10 : 8,
    T: "EXCELENTE",
    AC: "BARATA",
    AI: "MIXTA",
    trend: "Alcista",
    signal: i === 999 ? "Compra" : "Venta",
    E: i,
    checked: Date.now(),
    rsi: 55,
    hist: 2,
  }));
  const a = rows.at(-1);
  assert.equal(
    orderRows(
      rows.filter((r) => matches(r, buying)),
      "-estimate",
    )[0].D,
    "999",
  );
  assert.deepEqual(
    rows.filter((r) =>
      matches(r, {
        ...buying,
        signal: "Compra",
        rsi: "Medio",
        macd: "Positivo",
        minPrice: 999,
        maxPrice: 999,
      }),
    ),
    [a],
  );
  for (const patch of [
    { unavailable: true },
    { checked: 1 },
    { estimate: 7 },
    { partial: 8 },
    { T: "DÉBIL" },
    { AC: "CARA" },
    { AI: "DÉBIL" },
    { trend: "Mixta" },
  ])
    assert.equal(matches({ ...a, ...patch }, buying), false);
});
test("Símbolos del archivo y de mercado", () => {
  assert.deepEqual(
    ["SENE.A", "RSKI.A", "BCOM.F", "XTGR.F", "MOG.A", "BTC-USD"].map(ticker),
    ["SENEA", "RSKIA", "BCOMF", "XTGRF", "MOG-A", "BTC-USD"],
  );
});

import { publicTable } from "../server/yahoo.js";
import { mergePick } from "../src/screen.js";
test("Yahoo parcial verifica ticker y columna actual, evita ceros ficticios y respeta unidades", () => {
  const doc =
    "<title>Demo (TEST)</title><div>Currency in USD</div><table><tr><td>Market Cap</td><td>1.12B</td><td>4B</td></tr><tr><td>Trailing P/E</td><td>17.3</td><td>20</td></tr><tr><td>PEG Ratio (current)</td><td>--</td><td>2</td></tr><tr><td>Return on Equity (ttm)</td><td>15%</td></tr></table>";
  assert.throws(() => publicTable(doc, "OTHER"));
  const data = publicTable(doc, "TEST");
  const x = mergePick({ D: "TEST", W: 1.5 }, {}, { ...data, partial: true });
  assert.equal(x.V, 17.3);
  assert.equal(x.I, 0.15);
  assert.equal(x.F, 1.12);
  assert.equal(x.W, 1.5);
  assert.ok(!x.fresh.has("W"));
  assert.equal(publicTable(doc.replace("USD", "EUR"), "TEST").cap, undefined);
});
