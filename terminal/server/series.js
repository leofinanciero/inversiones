import { reference } from "./fx.js";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
const flows = {
  freeCash: "FreeCashFlow",
  operatingCash: "CashFlowFromContinuingOperatingActivities",
  netCommon: "NetIncomeCommonStockholders",
  netContinuing: "NetIncomeIncludingNoncontrollingInterests",
  depreciation: "Depreciation",
  daCombined: "DepreciationAmortizationDepletion",
  taxRate: "TaxRateForCalcs",
  sgaGeneral: "GeneralAndAdministrativeExpense",
  sgaSelling: "SellingAndMarketingExpense",
  cost: "CostOfRevenue",
  revenue: "OperatingRevenue",
  sales: "TotalRevenue",
  gross: "GrossProfit",
  operating: "OperatingIncome",
  net: "NetIncome",
  cash: "OperatingCashFlow",
  capex: "CapitalExpenditure",
  tax: "TaxProvision",
  pretax: "PretaxIncome",
  buybacks: "RepurchaseOfCapitalStock",
  eps: "DilutedEPS",
  da: "DepreciationAndAmortization",
  sga: "SellingGeneralAndAdministration",
  ebit: "EBIT",
};
const balances = {
  assets: "TotalAssets",
  longWithLeases: "LongTermDebtAndCapitalLeaseObligation",
  currentDebt: "CurrentDebtAndCapitalLeaseObligation",
  cashFinancial: "CashFinancial",
  equivalents: "CashEquivalents",
  receivableTotal: "Receivables",
  capitalInvested: "InvestedCapital",
  liabilities: "TotalLiabilitiesNetMinorityInterest",
  equity: "StockholdersEquity",
  debt: "TotalDebt",
  cashBalance: "CashAndCashEquivalents",
  current: "CurrentAssets",
  due: "CurrentLiabilities",
  longDebt: "LongTermDebt",
  retained: "RetainedEarnings",
  ppe: "NetPPE",
  receivables: "AccountsReceivable",
  shares: "OrdinarySharesNumber",
};
const types = [
  ...Object.values({ ...flows, ...balances }).map((k) => "annual" + k),
  ...Object.values(flows).map((k) => "trailing" + k),
  ...Object.values(balances).map((k) => "quarterly" + k),
];
export function decode(doc, s, fx = {}) {
  const currency = doc.timeseries?.result
    ?.find(
      (i) =>
        i.meta?.symbol?.[0] === s && i.meta?.type?.[0] === "annualTotalAssets",
    )
    ?.annualTotalAssets?.filter((x) => Number.isFinite(x?.reportedValue?.raw))
    .sort((a, b) => b.asOfDate.localeCompare(a.asOfDate))[0]?.currencyCode;
  const rate = currency === "USD" ? 1 : fx[currency]?.usd;
  if (!Number.isFinite(rate) || rate <= 0) throw Error("Sin tipo de cambio");

  const records = new Map();
  for (const item of doc.timeseries?.result || []) {
    const key = item.meta?.type?.[0];
    if (item.meta?.symbol?.[0] !== s || !types.includes(key)) continue;
    const isAnnual = key.startsWith("annual"),
      field = Object.entries({ ...flows, ...balances }).find(
        ([, v]) => key.replace(/^(annual|trailing|quarterly)/, "") === v,
      )?.[0];
    for (const point of item[key] || []) {
      const date = point?.asOfDate,
        value = point?.reportedValue?.raw;
      if (
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(value) ||
        point.currencyCode !== currency ||
        (field in flows &&
          !(isAnnual ? ["12M"] : ["TTM", "12M"]).includes(point.periodType))
      )
        continue;
      const id = (isAnnual ? "A" : "T") + date;
      if (!records.has(id)) records.set(id, { end: date, annual: isAnnual });
      const amount = ["taxRate", "shares"].includes(field)
        ? value
        : value * rate;
      records.get(id)[field] = ["capex", "buybacks"].includes(field)
        ? -amount
        : amount;
    }
  }
  for (const r of records.values()) {
    const has = (...xs) => xs.every(Number.isFinite);
    if (!has(r.net) && has(r.netCommon)) {
      r.net = r.netCommon;
      r.netBasis = "NetIncomeCommonStockholders";
    }
    if (!has(r.cash) && has(r.freeCash, r.capex)) r.cash = r.freeCash + r.capex;
    if (!has(r.capex) && has(r.cash, r.freeCash) && r.cash >= r.freeCash)
      r.capex = r.cash - r.freeCash;
    if (!has(r.cash) && has(r.operatingCash)) {
      r.cash = r.operatingCash;
      r.cashBasis = "CashFlowFromContinuingOperatingActivities";
    }
    if (!has(r.da)) r.da = r.depreciation ?? r.daCombined;
    if (!has(r.sga) && has(r.sgaGeneral, r.sgaSelling))
      r.sga = r.sgaGeneral + r.sgaSelling;
    if (!has(r.cashBalance) && has(r.cashFinancial, r.equivalents))
      r.cashBalance = r.cashFinancial + r.equivalents;
    if (!has(r.debt) && has(r.longWithLeases, r.currentDebt))
      r.debt = r.longWithLeases + r.currentDebt;
    if (!has(r.longDebt) && has(r.longWithLeases))
      r.longDebt = r.longWithLeases;
    if (!has(r.gross) && has(r.sales ?? r.revenue, r.cost))
      r.gross = (r.sales ?? r.revenue) - r.cost;
  }
  for (const field of ["receivables"]) {
    const annual = [...records.values()].filter((r) => r.annual);
    if (
      annual.some((r) => r[field] == null) &&
      annual.every((r) => Number.isFinite(r.receivableTotal))
    )
      for (const r of annual) r[field] = r.receivableTotal;
  }
  for (const r of records.values())
    if (r.sales == null && r.revenue != null) {
      r.sales = r.revenue;
      r.operatingRevenue = true;
    }
  for (const r of records.values())
    if (r.assets > 0 && r.liabilities == null && Number.isFinite(r.equity)) {
      r.liabilities = r.assets - r.equity;
      r.estimatedLiabilities = true;
    }
  const rows = [...records.values()].sort(
    (a, b) => b.end.localeCompare(a.end) || Number(a.annual) - Number(b.annual),
  );
  const years = rows.filter(
    (x) =>
      x.annual &&
      x.assets > 0 &&
      Number.isFinite(x.net) &&
      Number.isFinite(x.sales),
  );
  if (!years.length) throw Error("Sin estados anuales USD");
  // Income and cash flows are rolling 12-month amounts. Balance sheet items are point-in-time.
  const latest = { end: years[0].end, annual: true },
    dates = {};
  for (const row of rows) {
    for (const k of [...Object.keys(flows), ...Object.keys(balances)]) {
      if (!Number.isFinite(row[k]) || Number.isFinite(latest[k])) continue;
      latest[k] = row[k];
      dates[k] = row.end;
      if (k === "sales" && row.operatingRevenue) latest.operatingRevenue = true;
      if (k === "liabilities" && row.estimatedLiabilities)
        latest.estimatedLiabilities = true;
      if (["net", "cash"].includes(k) && row[k + "Basis"])
        latest[k + "Basis"] = row[k + "Basis"];
      if (row.end > latest.end) latest.end = row.end;
      if (!row.annual && row.end >= years[0].end) latest.annual = false;
    }
  }
  const growth = {};
  for (const [k, id] of [
    ["sales", "rev1"],
    ["eps", "eps1"],
  ]) {
    const prior = rows.find(
      (r) =>
        Number.isFinite(r[k]) &&
        Math.abs((Date.parse(dates[k]) - Date.parse(r.end)) / 86400000 - 365) <
          12,
    );
    if (prior?.[k] > 0) growth[id] = 100 * (latest[k] / prior[k] - 1);
  }
  const peers = [latest];
  for (let i = 1; i <= 5; i++) {
    const prev = rows.find(
      (r) =>
        r.assets > 0 &&
        Number.isFinite(r.sales) &&
        Number.isFinite(r.net) &&
        Math.abs(
          (Date.parse(latest.end) - Date.parse(r.end)) / 86400000 - i * 365.25,
        ) < 12,
    );
    if (!prev) break;
    peers.push(prev);
  }
  return {
    years,
    latest,
    dates,
    growth,
    rolling: scoreYears(peers.map(year)),
    fx: currency === "USD" ? undefined : fx[currency],
  };
}
let next = 0,
  blocked = 0;
const active = new Map();
export function series(s, fresh = false) {
  if (!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(s)) return Promise.resolve(null);
  if (active.has(s)) return active.get(s);
  const job = load(s, fresh).finally(() => active.delete(s));
  active.set(s, job);
  return job;
}
async function load(s, fresh) {
  const file = ".pulso/yf4-" + s + ".json";
  let old;
  try {
    old = JSON.parse(readFileSync(file));
  } catch {}
  if (!fresh && old?.dates && Date.now() - old.at < 86400000) return old;
  const fallback = old ? { ...old, stale: true } : null;
  const start = Math.max(next, Date.now());
  if (blocked > Date.now() || start > Date.now() + 15000) return fallback;
  next = start + 1500;
  await wait(Math.max(0, start - Date.now()));
  if (blocked > Date.now()) return fallback;
  try {
    const url =
      "https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/" +
      s +
      "?symbol=" +
      s +
      "&type=" +
      types.join(",") +
      "&period1=" +
      Math.floor(Date.now() / 1000 - 7 * 365.25 * 86400) +
      "&period2=" +
      Math.ceil(Date.now() / 1000);
    const r = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(10000),
    });
    if ([429, 403].includes(r.status))
      blocked =
        Date.now() +
        Math.max(300000, Number(r.headers.get("retry-after")) * 1000 || 0);
    if (!r.ok) throw Error(String(r.status));
    const result = {
      ...decode(await r.json(), s, await reference()),
      at: Date.now(),
    };
    writeFileSync(file + ".tmp", JSON.stringify(result));
    renameSync(file + ".tmp", file);
    return result;
  } catch (e) {
    console.warn("Yahoo estados", s, e.message);
    return fallback;
  }
}

import { scoreYears } from "./quality.js";
const ratio = (x, y) =>
  Number.isFinite(x) && Number.isFinite(y) && y !== 0 ? x / y : null;
const calc = (fields, fn) =>
  fields.every(Number.isFinite) ? fn(...fields) : null;
function year(r) {
  const {
    assets,
    net,
    end,
    sales,
    debt,
    equity,
    current,
    due,
    cashBalance,
    longDebt,
    ppe,
    da,
  } = r;
  const capital = calc([debt, equity], (d, e) => d + e);
  const rate = ratio(r.tax, r.pretax) ?? r.taxRate;
  return {
    end,
    assets,
    net,
    sales,
    debt,
    capital,
    liab: r.liabilities,
    op: r.ebit ?? r.operating,
    operating: r.cash,
    cash: cashBalance,
    retained: r.retained,
    working: calc([current, due], (a, b) => a - b),
    shares: r.shares,
    eps: r.eps,
    buybacks: r.buybacks,
    roic: calc([r.operating, rate, capital, cashBalance], (op, t, c, b) =>
      t >= 0 && t <= 1 && c > b ? (op * (1 - t)) / (c - b) : null,
    ),
    margin: ratio(r.gross, sales),
    liquidity: ratio(current, due),
    turn: ratio(sales, assets),
    lev: ratio(longDebt, assets),
    receivables: ratio(r.receivables, sales),
    aq: calc([assets, current, ppe], (a, c, p) => (a - c - p) / a),
    dep: calc([da, ppe], (d, p) => ratio(d, d + p)),
    sga: ratio(r.sga, sales),
    debtShare: calc([due, longDebt], (d, l) => (d + l) / assets),
    accruals: calc([net, r.cash], (n, c) => (n - c) / assets),
  };
}
export function yahooReport(s, data) {
  const { latest, years, at, stale } = data;
  const snapshot = (r) => ({
    end: r.end,
    form: r.annual ? "Anual" : "TTM",
    url: "https://finance.yahoo.com/quote/" + s + "/financials/",
    values: r,
    provenance: {
      ...flows,
      ...balances,
      net: r.netBasis || flows.net,
      cash: r.cashBasis || flows.cash,
      liabilities: r.estimatedLiabilities
        ? "TotalAssets − StockholdersEquity"
        : "TotalLiabilitiesNetMinorityInterest",
      sales: r.operatingRevenue ? "OperatingRevenue" : "TotalRevenue",
    },
  });
  return {
    source: "Yahoo Finance",
    fx: data.fx,
    at,
    stale,
    company: s,
    annual: snapshot(years[0]),
    ttm: snapshot(latest),
    shares: latest.shares ?? years[0].shares,
    shareDate: latest.shares ? latest.end : years[0].end,
    history: scoreYears(years.map(year)),
    rolling: data.rolling,
    dates: data.dates,
  };
}
