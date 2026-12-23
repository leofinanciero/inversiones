// Use one reference rate for all periods. Never translate shares or tax rates.
const day = 86400000;
const valid = (date, now) =>
  Number.isFinite(Date.parse(date)) &&
  Date.parse(date) <= now &&
  now - Date.parse(date) < 7 * day;
export function rates(xml, rows, now = Date.now()) {
  const data = {};
  for (const r of rows) {
    if (
      r.base === "USD" &&
      /^[A-Z]{3}$/.test(r.quote) &&
      Number.isFinite(r.rate) &&
      r.rate > 0 &&
      valid(r.date, now)
    )
      data[r.quote] = {
        source: "Frankfurter",
        currency: r.quote,
        date: r.date,
        usd: 1 / r.rate,
      };
  }
  const date = xml.match(/time=['"](\d{4}-\d\d-\d\d)['"]/)?.[1];
  const cross = { EUR: 1 };
  for (const [, code, rate] of xml.matchAll(
    /currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g,
  ))
    if (Number(rate) > 0) cross[code] = Number(rate);
  if (valid(date, now) && cross.USD)
    for (const [currency, rate] of Object.entries(cross))
      data[currency] = { source: "BCE", currency, date, usd: cross.USD / rate };
  delete data.USD;
  return data;
}
let cache,
  until = 0;
export function reference() {
  if (cache && until > Date.now()) return cache;
  until = Date.now() + 3600000;
  const read = async (url, json = false) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(7500) });
    if (!response.ok) throw Error(String(response.status));
    return json ? response.json() : response.text();
  };
  cache = Promise.all([
    read("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml").catch(
      () => "",
    ),
    read("https://api.frankfurter.dev/v2/rates?base=USD", true).catch(() => []),
  ]).then(([xml, rows]) => rates(xml, Array.isArray(rows) ? rows : []));
  return cache;
}
