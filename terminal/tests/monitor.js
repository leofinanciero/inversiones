import { test } from "node:test";
import assert from "node:assert/strict";
import { calculate, statements } from "../server/monitor.js";

test("Las 13 razones y las cuatro partidas calculadas siguen las fórmulas del libro", () => {
  const a = calculate({
    sales: 100,
    gross: 60,
    operating: 45,
    net: 30,
    assets: 150,
    liabilities: 50,
    cash: 50,
    capex: 10,
    cap: 400,
    shares: 10,
  });
  const expected = {
    other: 15,
    equity: 100,
    free: 40,
    price: 40,
    grossMargin: 0.6,
    operatingMargin: 0.45,
    netMargin: 0.3,
    roa: 0.2,
    roe: 0.3,
    leverage: 1 / 3,
    fcfMargin: 0.4,
    yield: 0.1,
    eps: 3,
    pe: 40 / 3,
    book: 10,
    pb: 4,
    ps: 4,
  };
  for (const [key, value] of Object.entries(expected))
    assert.equal(a[key], value, key);
});
test("Sin dato y denominador cero no generan razones artificiales", () => {
  const a = calculate({ net: 0, sales: 0, shares: 100, cap: 10 });
  assert.equal(a.eps, 0);
  for (const key of ["free", "pe", "roa", "netMargin", "equity", "pb"])
    assert.equal(a[key], null, key);
});
test("Doce meses usa el acumulado comparable y el saldo del último cierre", () => {
  const annual = {
    form: "10-K",
    filed: "2026-02-01",
    accn: "001",
    start: "2025-01-01",
    end: "2025-12-31",
    val: 500,
  };
  const q = {
    form: "10-Q",
    filed: "2026-08-01",
    accn: "002",
    start: "2026-01-01",
    end: "2026-06-30",
    val: 260,
  };
  const usd = (...USD) => ({ units: { USD } });
  const doc = {
    cik: 42,
    facts: {
      "us-gaap": {
        Revenues: usd(
          annual,
          { ...q, start: "2025-01-01", end: "2025-06-30", val: 220 },
          { ...q, start: "2026-04-01", val: 125 },
          q,
        ),
        Assets: usd(
          { ...annual, start: undefined, val: 800 },
          { ...q, start: undefined, val: 990 },
        ),
        GrossProfit: usd({ ...annual, val: 200 }, { ...q, val: 120 }),
      },
    },
  };
  const a = statements(doc);
  assert.equal(a.ttm.values.sales, 540);
  assert.equal(a.annual.values.sales, 500);
  assert.equal(a.ttm.values.assets, 990);
  assert.equal(a.ttm.values.gross, null);
});
