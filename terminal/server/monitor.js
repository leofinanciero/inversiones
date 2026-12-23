import { finviz } from "./finviz.js";
import { series, yahooReport } from "./series.js";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { companyProfile, marketSnapshot, quotePartial } from "./yahoo.js";
import { qualityHistory, qualityAt } from "./quality.js";
const symbols = JSON.parse(readFileSync("data/sec-symbols.json"));
const filings = JSON.parse(readFileSync("data/filings.json"));
const concepts = {
  sales: [
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "Revenues",
    "SalesRevenueNet",
    "RevenueFromContractWithCustomerIncludingAssessedTax",
  ],
  gross: ["GrossProfit"],
  cost: ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"],
  operating: ["OperatingIncomeLoss"],
  net: ["NetIncomeLoss", "ProfitLoss"],
  cash: [
    "NetCashProvidedByUsedInOperatingActivities",
    "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
  ],
  capex: [
    "PaymentsToAcquirePropertyPlantAndEquipment",
    "PaymentsToAcquireProductiveAssets",
    "PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets",
  ],
  assets: ["Assets"],
  liabilities: ["Liabilities"],
  equity: [
    "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
    "StockholdersEquity",
  ],
};
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
const valid = (x) => Number.isFinite(x);
const diff = (a, b) => (valid(a) && valid(b) ? a - b : null);
const ratio = (a, b) => (valid(a) && valid(b) && b !== 0 ? a / b : null);
export function calculate(values) {
  const {
    sales,
    gross,
    operating,
    net,
    assets,
    liabilities,
    cash,
    capex,
    cap,
    shares,
  } = values;
  const equity = diff(assets, liabilities),
    free = diff(cash, capex) ?? values.freeCash ?? null,
    price = ratio(cap, shares),
    eps = ratio(net, shares),
    book = ratio(equity, shares);
  return {
    ...values,
    equity,
    free,
    price,
    other: diff(operating, net),
    grossMargin: ratio(gross, sales),
    operatingMargin: ratio(operating, sales),
    netMargin: ratio(net, sales),
    roa: ratio(net, assets),
    roe: ratio(net, equity),
    leverage: ratio(liabilities, assets),
    fcfMargin: ratio(free, sales),
    yield: ratio(free, cap),
    eps,
    pe: ratio(price, eps),
    book,
    pb: ratio(price, book),
    ps: ratio(cap, sales),
  };
}
export function statements(doc) {
  const facts = doc.facts["us-gaap"];
  if (!facts) throw Error("GAAP");
  const sets = Object.fromEntries(
    Object.entries(concepts).map(([k, tags]) => [
      k,
      tags.flatMap((tag) =>
        (facts[tag]?.units?.USD || [])
          .filter((v) => /^10-[KQ](\/A)?$/.test(v.form) && valid(v.val))
          .map((v) => ({ ...v, tag })),
      ),
    ]),
  );
  const sort = (a, b) =>
    b.end.localeCompare(a.end) ||
    b.filed.localeCompare(a.filed) ||
    a.start.localeCompare(b.start);
  const flows = [...sets.sales, ...sets.net]
    .filter((v) => v.start && days(v.end, v.start) > 70)
    .sort(sort);
  const annual = flows.find(
    (v) =>
      v.form.startsWith("10-K") &&
      days(v.end, v.start) >= 350 &&
      days(v.end, v.start) < 380,
  );
  if (!annual) throw Error("Sin ejercicio");
  const current = flows.find(
    (v) =>
      v.end > annual.end &&
      days(v.start, annual.end) === 1 &&
      v.form.startsWith("10-Q"),
  );
  const annualLink = (v) =>
    "https://www.sec.gov/Archives/edgar/data/" +
    Number(doc.cik) +
    "/" +
    v.accn.replaceAll("-", "") +
    "/" +
    v.accn +
    "-index.html";
  function build(report) {
    const interim = report !== annual;
    const provenance = {};
    const values = {};
    for (const key of Object.keys(sets)) {
      const list = sets[key];
      const instant = ["assets", "liabilities", "equity"].includes(key);
      const pick = (ref) =>
        list.find(
          (x) =>
            x.accn === ref.accn &&
            x.end === ref.end &&
            (instant || x.start === ref.start),
        );
      const recent = pick(report);
      if (!recent) {
        values[key] = null;
        continue;
      }
      if (interim && !instant) {
        const full = pick(annual);
        const prior = list.find(
          (x) =>
            x.accn === report.accn &&
            x.start === annual.start &&
            Math.abs(days(report.end, x.end) - 365) <= 9,
        );
        values[key] = full && prior ? full.val + recent.val - prior.val : null;
        if (full && prior)
          provenance[key] = [full.tag, recent.tag, prior.tag]
            .filter((k, i, a) => a.indexOf(k) === i)
            .join(" · ");
      } else {
        values[key] = recent.val;
        provenance[key] = recent.tag;
      }
    }
    if (values.gross == null && values.cost != null) {
      values.gross = diff(values.sales, values.cost);
      provenance.gross = "Ingresos − " + provenance.cost;
    }
    if (values.liabilities == null && values.equity != null) {
      values.liabilities = diff(values.assets, values.equity);
      provenance.liabilities = "Activos − " + provenance.equity;
    }
    return {
      end: report.end,
      filed: report.filed,
      form: report.form,
      url: annualLink(report),
      provenance,
      values,
    };
  }
  const shares =
    doc.facts.dei?.EntityCommonStockSharesOutstanding?.units?.shares
      ?.filter((x) => /^10-[QK]/.test(x.form) && x.val > 0)
      .sort((a, b) => b.end.localeCompare(a.end))[0];
  return {
    history: qualityHistory(facts, annual, flows),
    company: doc.entityName,
    annual: build(annual),
    ttm: build(current || annual),
    shares: shares?.val,
    shareDate: shares?.end,
  };
}
let queue = Promise.resolve();
async function edgar(cik) {
  const url =
    "https://data.sec.gov/api/xbrl/companyfacts/CIK" +
    String(cik).padStart(10, "0") +
    ".json";
  const job = queue.then(async () => {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          process.env.SEC_USER_AGENT || "Pulso Local Financial Monitor/1.0",
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw Error("SEC");
    return statements(await res.json());
  });
  queue = job
    .catch(() => {})
    .then(() => new Promise((r) => setTimeout(r, 250)));
  return job;
}
async function stored(id, ttl, load) {
  const path = ".pulso/" + id + ".json";
  let old;
  try {
    old = JSON.parse(readFileSync(path));
  } catch {}
  if (old && Date.now() - old.at < ttl) return old;
  try {
    const data = { ...(await load()), at: Date.now() };
    writeFileSync(path + ".tmp", JSON.stringify(data));
    renameSync(path + ".tmp", path);
    return data;
  } catch {
    return old ? { ...old, stale: true } : null;
  }
}
const pending = new Map();
export function monitor(s, market, fresh = false) {
  const id = s.replaceAll(".", "-");
  if (!pending.has(id))
    pending.set(
      id,
      loadReport(id, market, fresh).finally(() => pending.delete(id)),
    );
  return pending.get(id);
}
async function loadReport(s, market, fresh) {
  const ticker = s.replaceAll(".", "-");
  const cik = symbols[ticker];
  const [yf, snapshot, fv] = await Promise.all([
    series(ticker, fresh),
    stored("quote-v3-" + ticker, fresh ? 0 : 300000, async () => {
      const first = await marketSnapshot(ticker, true).catch(() => null);
      if (first?.cap > 0) return first;
      const second = await quotePartial(ticker).catch(() => null);
      if (!first && !second) throw Error("Cotización no disponible");
      return {
        ...first,
        ...second,
        picks: { ...first?.picks, ...second?.picks },
      };
    }),
    fresh ? finviz(ticker) : null,
  ]);
  const quote = {
    ...snapshot,
    cap: (snapshot?.stale ? fv?.cap : null) ?? snapshot?.cap ?? fv?.cap,
    shares:
      (snapshot?.stale ? fv?.shares : null) ?? snapshot?.shares ?? fv?.shares,
    picks: {
      ...fv?.picks,
      ...Object.fromEntries(
        Object.entries(snapshot?.picks || {}).filter(([, v]) =>
          Number.isFinite(v),
        ),
      ),
    },
  };
  const profile = {
    company: snapshot?.company || fv?.company,
    description: fv?.description || snapshot?.description,
    finviz: !!fv,
    checked: Date.now(),
  };
  if (fresh && !profile.description)
    profile.description = await companyProfile(ticker).catch(() => undefined);
  const sec =
    !yf && Number.isInteger(cik)
      ? await stored("filing-v3-" + cik, fresh ? 0 : 3600000, () => edgar(cik))
      : null;
  const backup = filings[ticker];
  const report = yf
    ? yahooReport(ticker, yf)
    : (sec ?? (backup && { ...backup, stale: true }));
  if (yf && backup) report.company = backup.company;
  if (!report)
    return {
      ...profile,
      picks: quote.picks,
      cap: quote.cap,
      partial: true,
      error: "Sin estados compatibles en USD de Yahoo Finance o EDGAR.",
    };
  let shares = report.fx ? null : quote?.shares || report.shares,
    cap = quote?.cap;
  let marketDate = quote?.date,
    estimated = false;
  if (!cap && shares) {
    const chart = await market(ticker, "1D");
    if (chart.currency === "USD" && !chart.demo && chart.bars?.length) {
      const bar = chart.bars.at(-1);
      cap = bar.close * shares;
      marketDate = bar.time;
      estimated = true;
    }
  }
  const enrich = (r) => ({
    ...r,
    values: calculate({ ...r.values, shares, cap }),
  });
  return {
    ...report,
    ...profile,
    company: profile.company || report.company,
    ...supplement(report, backup, quote, cap),
    annual: enrich(report.annual),
    ttm: enrich(report.ttm),
    estimated,
    marketDate,
    quoteStale: quote?.stale,
    sharesFromSEC: !yf && !quote?.shares,
    marketURL: "https://finance.yahoo.com/quote/" + ticker + "/key-statistics/",
  };
}

export function supplement(report, backup, quote, cap) {
  const picks = { ...qualityAt(report.history, cap), ...quote?.picks };
  const rolling = qualityAt(report.rolling, cap);
  for (const [k, v] of Object.entries(rolling))
    if (Number.isFinite(v)) picks[k] = v;
  const secFields = [];
  if (report.fx) delete picks.enterprise;
  if (
    report.source &&
    backup?.history &&
    Math.abs(Date.parse(backup.annual.end) - Date.parse(report.annual.end)) <=
      7 * 86400000
  ) {
    const sec = qualityAt(backup.history, cap);
    for (const k of ["G", "H", "K", "L", "N", "O", "AE", "AF", "AG"]) {
      if (!Number.isFinite(picks[k]) && Number.isFinite(sec[k])) {
        picks[k] = sec[k];
        secFields.push(k);
      }
    }
  }
  return {
    picks,
    secSupplement: secFields.length
      ? { keys: secFields, date: backup.annual.end, url: backup.annual.url }
      : undefined,
  };
}
