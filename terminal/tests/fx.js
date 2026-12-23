import { test } from "node:test";
import assert from "node:assert/strict";
import { rates } from "../server/fx.js";
import { decode } from "../server/series.js";
import { supplement } from "../server/monitor.js";
import { mergePick } from "../src/screen.js";
import { compactReport } from "../server/scanner.js";
test("BCE: cruces contra dólar, Frankfurter complementa y caduca", () => {
  const xml =
    "<Cube time='2026-01-02'><Cube currency='USD' rate='1.2'/><Cube currency='JPY' rate='150'/></Cube>";
  const rows = ["JPY", "TWD"].map((quote) => ({
    quote,
    base: "USD",
    rate: 32,
    date: "2026-01-02",
  }));
  const r = rates(xml, rows, Date.parse("2026-01-04"));
  assert.equal(r.JPY.usd, 0.008);
  assert.equal(r.EUR.usd, 1.2);
  assert.equal(r.TWD.usd, 1 / 32);
  assert.deepEqual(rates(xml, rows, Date.parse("2026-01-10")), {});
});
test("Estados en EUR: no convertir acciones ni tasas, no mezclar divisas ni inventar FX", () => {
  const result = Object.entries({
    TotalAssets: 100,
    OrdinarySharesNumber: 10,
    NetIncome: 15,
    OperatingRevenue: 90,
    TaxRateForCalcs: 0.2,
    FreeCashFlow: 20,
    CapitalExpenditure: -3,
    TotalDebt: 5,
  }).map(([k, raw]) => {
    const key = "annual" + k;
    return {
      meta: { symbol: ["TEST"], type: [key] },
      [key]: [
        {
          asOfDate: "2025-12-31",
          periodType: "12M",
          currencyCode: k === "TotalDebt" ? "USD" : "EUR",
          reportedValue: { raw },
        },
      ],
    };
  });
  const d = { timeseries: { result } };
  assert.throws(() => decode(d, "TEST"));
  const r = decode(d, "TEST", { EUR: { usd: 1.25 } }).latest;
  assert.deepEqual(
    [r.assets, r.net, r.shares, r.taxRate, r.debt, r.cash],
    [125, 18.75, 10, 0.2, undefined, 28.75],
  );
});
test("ADR: se mantiene la capitalización cotizada tanto en radar como en detalle", () => {
  const report = {
    fx: { currency: "JPY" },
    annual: {},
    ttm: { values: { cap: 100, net: 10, shares: 400 } },
  };
  for (const r of [report, compactReport(report)])
    assert.equal(mergePick({ D: "TEST" }, { E: 5 }, r).V, 10);
});
test("SEC solo completa huecos del mismo ejercicio y no sustituye un cero real", () => {
  const report = {
    source: "Yahoo Finance",
    history: { base: {}, G: 0 },
    annual: { end: "2025-12-31" },
  };
  const backup = {
    history: { base: {}, G: 0.3, AE: 7 },
    annual: { end: "2025-12-27" },
  };
  const a = supplement(report, backup, null, 100);
  assert.equal(a.picks.G, 0);
  assert.equal(a.picks.AE, 7);
  backup.annual.end = "2024-12-31";
  assert.equal(supplement(report, backup, null, 100).picks.AE, undefined);
});
