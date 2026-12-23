// Annual US-GAAP facts only. Do not turn unreported facts into zeroes.
const fin = Number.isFinite;
const div = (x, y) => (fin(x) && fin(y) && y !== 0 ? x / y : null);
const calc = (args, fn) => (args.every(fin) ? fn(...args) : null);
const subtract = (a, b) => calc([a, b], (a, b) => a - b);
export function qualityHistory(facts, annual, flows) {
  const years = [
    ...new Set(
      flows
        .filter(
          (v) =>
            v.form.startsWith("10-K") &&
            v.end <= annual.end &&
            Math.abs(
              (Date.parse(v.end) - Date.parse(v.start)) / 86400000 - 364,
            ) < 15,
        )
        .map((v) => v.end),
    ),
  ].slice(0, 6);
  const series = years.map((end) => {
    function read(tags, instant = false, unit = "USD") {
      for (const name of tags.split(" ")) {
        const items = facts[name]?.units?.[unit] || [];
        const point = items.findLast(
          (x) =>
            x.end === end &&
            x.form.startsWith("10-K") &&
            fin(x.val) &&
            (instant
              ? !x.start
              : Math.abs(
                  (Date.parse(x.end) - Date.parse(x.start)) / 86400000 - 364,
                ) < 15),
        );
        if (point) return point.val;
      }
      return null;
    }
    const balance = (k) => read(k, true);
    const sales = read(
      "RevenueFromContractWithCustomerExcludingAssessedTax Revenues SalesRevenueNet",
    );
    const net = read("NetIncomeLoss ProfitLoss"),
      op = read("OperatingIncomeLoss"),
      tax = read("IncomeTaxExpenseBenefit");
    const assets = balance("Assets"),
      reportedLiab = balance("Liabilities"),
      equity =
        balance(
          "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest StockholdersEquity",
        ) ?? subtract(assets, reportedLiab);
    const liab = reportedLiab ?? subtract(assets, equity);
    const current = balance("AssetsCurrent"),
      due = balance("LiabilitiesCurrent");
    const longDebt = balance(
      "LongTermDebtNoncurrent LongTermDebtAndCapitalLeaseObligationsNoncurrent",
    );
    const shortDebt = balance(
      "DebtCurrent LongTermDebtCurrent ShortTermBorrowings",
    );
    const debt =
      balance("LongTermDebtAndCapitalLeaseObligations") ??
      calc([shortDebt, longDebt], (a, b) => a + b);
    const cash = balance(
      "CashAndCashEquivalentsAtCarryingValue CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
    );
    const da = read("Depreciation DepreciationDepletionAndAmortization");
    const ppe = balance("PropertyPlantAndEquipmentNet");
    const gp =
      read("GrossProfit") ??
      subtract(
        sales,
        read("CostOfRevenue CostOfGoodsAndServicesSold CostOfGoodsSold"),
      );
    const operating = read("NetCashProvidedByUsedInOperatingActivities");
    const capital = calc([debt, equity], (a, b) => a + b);
    const rate = div(
      tax,
      calc([net, tax], (a, b) => a + b),
    );
    const nopat = calc([op, rate], (x, r) =>
      r >= 0 && r <= 1 ? x * (1 - r) : null,
    );
    return {
      end,
      sales,
      assets,
      net,
      liab,
      op,
      operating,
      capital,
      debt,
      cash,
      retained: balance("RetainedEarningsAccumulatedDeficit"),
      working: subtract(current, due),
      shares:
        read("CommonStockSharesOutstanding", true, "shares") ??
        read("WeightedAverageNumberOfSharesOutstandingBasic", false, "shares"),
      eps: read("EarningsPerShareDiluted", false, "USD/shares"),
      buybacks: read("PaymentsForRepurchaseOfCommonStock"),
      roic: div(nopat, subtract(capital, cash)),
      margin: div(gp, sales),
      liquidity: div(current, due),
      turn: div(sales, assets),
      lev: div(longDebt, assets),
      receivables: div(
        balance(
          "AccountsReceivableNetCurrent AccountsNotesAndLoansReceivableNetCurrent",
        ),
        sales,
      ),
      aq: div(
        calc([assets, current, ppe], (a, c, p) => a - c - p),
        assets,
      ),
      dep: div(
        da,
        calc([da, ppe], (a, b) => a + b),
      ),
      sga: div(read("SellingGeneralAndAdministrativeExpense"), sales),
      debtShare: div(
        calc([due, longDebt], (x, y) => x + y),
        assets,
      ),
      accruals: div(subtract(net, operating), assets),
    };
  });
  return scoreYears(series);
}
export function scoreYears(series) {
  const [a, b, c] = series;
  if (!a) return {};
  const result = { G: a.roic, O: div(a.debt, a.capital), base: a };
  if (
    series.length >= 6 &&
    series
      .slice(1, 6)
      .every(
        (y, i) =>
          Math.abs(
            (Date.parse(series[i].end) - Date.parse(y.end)) / 86400000 - 365,
          ) < 15,
      ) &&
    Math.abs(
      (Date.parse(a.end) - Date.parse(series[5].end)) / 86400000 - 1826,
    ) < 20
  ) {
    const five = series.slice(0, 5);
    result.H = calc(
      five.map((x) => x.roic),
      (...v) => v.reduce((s, x) => s + x, 0) / 5,
    );
    result.L =
      series[5].sales > 0 && a.sales > 0
        ? (a.sales / series[5].sales) ** 0.2 - 1
        : null;
    result.K = calc(
      five.map((x, i) =>
        series[i + 1].eps > 0
          ? div(subtract(x.eps, series[i + 1].eps), series[i + 1].eps)
          : null,
      ),
      (...v) => v.reduce((s, x) => s + x, 0) / 5,
    );
  }
  if (
    !b ||
    Math.abs((Date.parse(a.end) - Date.parse(b.end)) / 86400000 - 365) > 10
  )
    return result;
  const roa = div(a.net, b.assets),
    prev =
      c &&
      Math.abs((Date.parse(b.end) - Date.parse(c.end)) / 86400000 - 365) < 15
        ? div(b.net, c.assets)
        : null;
  result.AE = calc(
    [
      roa,
      prev,
      a.operating,
      a.net,
      a.lev,
      b.lev,
      a.liquidity,
      b.liquidity,
      a.shares,
      b.shares,
      a.margin,
      b.margin,
      a.turn,
      b.turn,
    ],
    () =>
      [
        roa > 0,
        a.operating > 0,
        roa > prev,
        a.operating > a.net,
        a.lev < b.lev,
        a.liquidity > b.liquidity,
        a.shares <= b.shares,
        a.margin > b.margin,
        a.turn > b.turn,
      ].filter(Boolean).length,
  );
  result.AG = calc(
    [
      div(a.receivables, b.receivables),
      div(b.margin, a.margin),
      div(a.aq, b.aq),
      div(a.sales, b.sales),
      div(b.dep, a.dep),
      div(a.sga, b.sga),
      a.accruals,
      div(a.debtShare, b.debtShare),
    ],
    (ds, gm, aq, sg, de, sa, ta, lv) =>
      -4.84 +
      0.92 * ds +
      0.528 * gm +
      0.404 * aq +
      0.892 * sg +
      0.115 * de -
      0.172 * sa +
      4.679 * ta -
      0.327 * lv,
  );
  return result;
}
export function qualityAt(history, cap) {
  const { base: a, ...metrics } = history || {};
  if (!a) return {};
  return {
    ...metrics,
    N: div(a.buybacks, cap),
    AF: calc(
      [
        div(a.working, a.assets),
        div(a.retained, a.assets),
        div(a.op, a.assets),
        div(cap, a.liab),
        a.turn,
      ],
      (w, r, e, m, s) => 1.2 * w + 1.4 * r + 3.3 * e + 0.6 * m + s,
    ),
  };
}
