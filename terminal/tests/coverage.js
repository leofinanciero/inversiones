import test from "node:test";
import assert from "node:assert/strict";
import { decode, yahooReport } from "../server/series.js";
import { technical, mergePick } from "../src/screen.js";
import { qualityAt, scoreYears } from "../server/quality.js";
import { compactReport } from "../server/scanner.js";
import { matches } from "../src/pickFilters.js";
const item = (name, raw, asOfDate = "2025-12-31", currencyCode = "USD") => ({
  meta: { symbol: ["ABC"], type: [name] },
  [name]: [
    {
      reportedValue: { raw },
      asOfDate,
      currencyCode,
      periodType: name.startsWith("trailing") ? "TTM" : "12M",
    },
  ],
});
test("Yahoo: moneda, ticker, capex y fechas independientes de flujos TTM y balance", () => {
  const result = [
    item("annualOperatingRevenue", 100),
    item("annualTotalAssets", 80),
    item("annualNetIncome", 10),
    item("annualCapitalExpenditure", -3),
    item("annualTotalDebt", 30, undefined, "EUR"),
    item("trailingNetIncome", 13, "2026-03-31"),
    item("trailingTotalRevenue", 110, "2026-03-31"),
  ];
  const read = () => decode({ timeseries: { result } }, "ABC");
  assert.throws(() => decode({ timeseries: { result } }, "XYZ"));
  assert.equal(read().latest.sales, 110);
  assert.equal(read().years[0].sales, 100);
  assert.equal(read().dates.sales, "2026-03-31");
  assert.equal(read().dates.assets, "2025-12-31");
  assert.equal(read().latest.debt, undefined);
  assert.equal(read().latest.capex, 3);
  result.push(item("quarterlyTotalAssets", 90, "2026-03-31"));
  assert.equal(yahooReport("ABC", read()).ttm.values.net, 13);
});
test("Los diez criterios y las tres categorías coinciden para radar y detalle", () => {
  const r = {
    ttm: {
      values: {
        shares: 10,
        roe: 0.15,
        net: 10,
        free: 10,
        operating: 10,
        sales: 50,
      },
    },
    annual: {},
    picks: { G: 0.2, O: 0.6, AE: 7, AF: 3, AG: -1.78, enterprise: 100 },
  };
  for (const report of [r, compactReport(r)]) {
    const x = mergePick({ D: "ABC" }, { E: 10 }, report);
    assert.deepEqual(
      [x.U, x.AD, x.AJ, x.estimate, x.A],
      [3, 4, 3, 10, "Deep Dive"],
    );
    assert.deepEqual([x.M, x.V, x.X, x.Y, x.ps], [1, 10, 10, 0.1, 2]);
    assert.ok(matches(x, { min: 10 }));
  }
  delete r.picks.AG;
  const y = mergePick({ D: "ABC" }, { E: 10 }, r);
  assert.equal(y.partial, 9);
  assert.equal(y.AI, undefined);
  assert.ok(!matches(y, { min: 1 }));
  r.ttm.values.net = -1;
  r.ttm.values.free = -5;
  const z = mergePick({ D: "ABC" }, { E: 10 }, r);
  assert.equal(z.M, undefined);
  assert.equal(z.V, undefined);
  assert.equal(mergePick({ D: "XYZ" }).estimate, undefined);
});
test("Técnicos sobre una rampa de 250 cierres y volumen uniforme", () => {
  const bars = Array.from({ length: 250 }, (_, i) => ({
    time: 1600000000 + i * 86400,
    close: i + 1,
    high: i + 2,
    low: i,
    volume: 30,
  }));
  const x = technical({ bars });
  assert.deepEqual(
    [x.fast, x.slow, x.ema50, x.ema200, x.atr, x.vol, x.rsi],
    [246, 240, 225.5, 150.5, 2, 1, 100],
  );
  assert.ok(Math.abs(x.hist) < 1e-8);
  assert.ok(Math.abs(x.stoch - 1400 / 15) < 1e-8);
  assert.equal(technical({ bars: bars.slice(0, 10) }).trend, null);
});
test("Piotroski, Altman, Beneish, ROIC medio y crecimiento de cinco años", () => {
  const years = Array.from({ length: 6 }, (_, i) => ({
    end: 2025 - i + "-12-31",
    net: i ? 5 : 10,
    assets: 100,
    sales: 100,
    operating: 12,
    lev: i ? 0.3 : 0.2,
    liquidity: i ? 1 : 2,
    shares: 10,
    margin: i ? 0.3 : 0.4,
    turn: i ? 0.8 : 1,
    working: 10,
    retained: 20,
    op: 10,
    liab: 50,
    receivables: 1,
    aq: 1,
    dep: 1,
    sga: 1,
    accruals: 0,
    debtShare: 1,
    roic: 0.2,
    eps: 1,
    buybacks: 5,
  }));
  const q = qualityAt(scoreYears(years), 100);
  assert.equal(q.AE, 9);
  assert.equal(q.N, 0.05);
  assert.equal(q.K, 0);
  assert.equal(q.L, 0);
  assert.equal(q.H, 0.2);
  assert.ok(Math.abs(q.AF - 2.93) < 1e-9);
  assert.ok(
    Math.abs(
      q.AG -
        (-4.84 + 0.92 + 0.528 * 0.75 + 0.404 + 0.892 + 0.115 - 0.172 - 0.327),
    ) < 1e-8,
  );
});
test("Datos de 5 años solo del mismo ejercicio y excluye respaldo vencido", () => {
  const r = { annual: { end: "2026-09-30" }, stale: true };
  const x = mergePick({ D: "AAPL" }, {}, r);
  assert.ok(x.H > 0 && x.L > 0 && x.K > 0);
  assert.equal(matches({ ...x, estimate: 10 }, { min: 7 }), false);
  assert.equal(
    mergePick({ D: "AAPL" }, {}, { annual: { end: "2027-09-30" } }).H,
    undefined,
  );
});

test("Comprueba las combinaciones financieramente posibles de aciertos, grupos y filtros", () => {
  for (let mask = 0; mask < 1024; mask++) {
    const yes = (i) => !!(mask & (1 << i));
    // Con cap=100, el FCF se fija para el yield y la utilidad para el P/E.
    const net = yes(4) ? 10 : 2,
      free = yes(5) ? 12 : 1;
    const report = {
      picks: {
        G: yes(0) ? 0.25 : 0.08,
        O: 0.5,
        enterprise: yes(3) ? 90 : 300,
        AE: yes(7) ? 7 : 4,
        AF: yes(8) ? 3 : 1.5,
        AG: yes(9) ? -2 : -1,
      },
      ttm: {
        values: {
          cap: 100,
          roe: yes(1) ? 0.2 : 0.05,
          free,
          net,
          ebit: 10,
          sales: yes(6) ? 60 : 10,
        },
      },
    };
    // Independiza FCF/utilidad de FCF yield y de P/E mediante valores factibles.
    if (yes(2) && !yes(5) && yes(4)) continue;
    if (!yes(2) && yes(5) && !yes(4)) {
      report.ttm.values.free = 4;
      report.ttm.values.net = 5;
    } else if (yes(2) && !yes(5)) {
      report.ttm.values.net = 1;
    } else if (!yes(2) && yes(5)) {
      report.ttm.values.net = 15;
    }
    const a = mergePick({ D: "TEST" }, {}, report);
    const expected = mask.toString(2).split("1").length - 1;
    assert.equal(a.estimate, expected, mask.toString(2));
    assert.equal(a.U + a.AD + a.AJ, expected);
    assert.equal(matches(a, { min: 8 }), expected >= 8);
    assert.equal(
      a.A,
      expected >= 8
        ? "Deep Dive"
        : expected >= 6
          ? "Watchlist"
          : expected >= 4
            ? "Neutral"
            : "Descartada",
    );
  }
});
