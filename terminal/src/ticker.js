const aliases = {
  "SENE.A": "SENEA",
  "RSKI.A": "RSKIA",
  "BCOM.F": "BCOMF",
  "XTGR.F": "XTGRF",
};
export function ticker(s) {
  return aliases[s] ?? s.replaceAll(".", "-");
}

// Original companies, not the acquiring tickers. Do not substitute acquirer prices.
export const suspended = {
  MKTX: {
    date: "2026-12-21",
    url: "https://www.nasdaqtrader.com/TraderNews.aspx?id=ECA2026-940",
  },
  IRDM: {
    date: "2026-12-18",
    url: "https://www.nasdaqtrader.com/TraderNews.aspx?id=ECA2026-941",
  },
};
