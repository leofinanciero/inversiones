export const lower = ["leverage", "pe", "pb", "ps"];
export function rankings(key, values) {
  const scores = values.map((v) => {
    const x = v?.[key];
    if (
      !Number.isFinite(x) ||
      (["pe", "pb", "ps"].includes(key) && x <= 0) ||
      (key === "roe" && v.equity <= 0)
    )
      return null;
    return lower.includes(key) ? -x : x;
  });
  const valid = scores.filter(Number.isFinite),
    best = Math.max(...valid),
    worst = Math.min(...valid);
  return scores.map((x) =>
    best === worst || x == null
      ? ""
      : x === best
        ? "best"
        : x === worst
          ? "worst"
          : "",
  );
}
export function windowFor(rows, period, width) {
  const n = rows.length;
  if (!n) return { from: 0, to: 1, partial: false };
  const last = new Date(rows[n - 1].time * 1000);
  if (period === "Reciente") {
    const events = rows
      .map((b, i) => (b.signal ? i : -1))
      .filter((i) => i >= 0);
    const from = Math.max(
      0,
      Math.min(
        n - (width < 600 ? 65 : 120),
        (events.at(-2) ?? events.at(-1) ?? n) - 8,
      ),
    );
    return { from, to: n + 5, partial: false };
  }
  if (period === "YTD") last.setUTCMonth(0, 1);
  else if (period === "1 mes") {
    const day = last.getUTCDate();
    last.setUTCDate(0);
    last.setUTCDate(Math.min(day, last.getUTCDate()));
  } else last.setUTCFullYear(last.getUTCFullYear() - parseInt(period));
  last.setUTCHours(0, 0, 0, 0);
  const start = +last / 1000;
  return {
    from: Math.max(
      0,
      rows.findIndex((x) => x.time >= start),
    ),
    to: n + 1,
    partial: rows[0].time > start + 7 * 86400,
  };
}
