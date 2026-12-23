import test from "node:test";
import assert from "node:assert/strict";
import { parseFinviz } from "../server/finviz.js";
import { combine } from "../server/fundamentals.js";
import { decode } from "../server/series.js";
test("Finviz valida empresa, escalas, porcentajes y perfil", () => {
  const html =
    '<title>ABC - ABC Stock Price and Quote</title><div class="quote_profile-bio">A &amp; B</div>' +
    Object.entries({
      "Market Cap": "1.25B",
      "Sales Y/Y TTM": "-3.50%",
      ROE: "15%",
      "P/E": "-",
    })
      .map(
        ([k, v]) =>
          '<td><div class="snapshot-td-label">' +
          k +
          "</div></td><td><b>" +
          v +
          "</b></td>",
      )
      .join("");
  assert.throws(() => parseFinviz(html, "XYZ"));
  const f = parseFinviz(html, "ABC");
  assert.equal(f.info.MarketCapitalization, 1.25e9);
  assert.equal(f.info.rev1, -3.5);
  assert.equal(f.picks.I, 0.15);
  assert.equal(f.description, "A & B");
  assert.equal(f.info.PERatio, undefined);
});
test("TTM conserva el balance reciente, compara doce meses equivalentes y excluye 3M", () => {
  const result = Object.entries({
    annualTotalAssets: 50,
    annualTotalRevenue: 90,
    annualNetIncome: 10,
    trailingTotalRevenue: 120,
    quarterlyTotalAssets: 62,
  }).map(([k, raw]) => {
    const pt = (date, n, periodType) => ({
      reportedValue: { raw: n },
      asOfDate: date,
      currencyCode: "USD",
      periodType,
    });
    return {
      meta: { symbol: ["ABC"], type: [k] },
      [k]: k.startsWith("annual")
        ? [pt("2025-12-31", raw, "12M")]
        : k.startsWith("quarterly")
          ? [pt("2026-03-31", raw, "3M")]
          : [
              pt("2026-09-30", 99, "3M"),
              pt("2026-06-30", raw, "TTM"),
              pt("2025-06-30", 100, "TTM"),
            ],
    };
  });
  const d = decode({ timeseries: { result } }, "ABC");
  assert.equal(d.latest.sales, 120);
  assert.equal(d.latest.assets, 62);
  assert.equal(d.dates.net, "2025-12-31");
  assert.equal(Math.round(d.growth.rev1), 20);
  assert.equal(d.growth.eps1, undefined);
});
test("Datos nuevos por campo y respaldo identificado sin reciclar crecimientos fiscales", () => {
  const a = combine({ PERatio: 21 }, { info: { PERatio: 30, rev1: 7 } }, null, {
    o: { eps1: 10 },
  });
  assert.equal(a.o.PERatio, 21);
  assert.equal(a.sources.rev1, "Finviz");
  assert.equal(a.o.eps1, undefined);
  const b = combine({ PERatio: 19 }, null, null, a);
  assert.equal(b.o.PERatio, 19);
  assert.match(b.sources.rev1, /caché/);
  assert.equal(combine(null, null, null, b).stale, true);
});
