export const buying = {
  min: "8",
  quality: "EXCELENTE",
  price: "Descuento",
  health: "Sólida",
  trend: "Alcista",
};
export function matches(a, f) {
  if (
    (a.unavailable || a.outdated) &&
    (f.min || f.health || f.price || f.quality)
  )
    return false;
  if (
    f.min &&
    (!(a.estimate >= Number(f.min)) || (a.partial && a.partial < 10))
  )
    return false;
  if (f.quality && a.T !== f.quality) return false;
  if (
    f.price &&
    (f.price === "Descuento"
      ? !["BARATA", "MUY BARATA"].includes(a.AC)
      : a.AC !== f.price)
  )
    return false;
  if (
    f.health &&
    (f.health === "Sólida"
      ? !["EXCELENTE", "MIXTA"].includes(a.AI)
      : a.AI !== f.health)
  )
    return false;
  if (f.trend || f.signal || f.rsi || f.macd || f.minPrice || f.maxPrice) {
    if (!a.checked || Date.now() - a.checked > 900000 || a.unavailable)
      return false;
    if (f.trend && f.trend !== a.trend) return false;
    if (f.signal && f.signal !== a.signal) return false;
    if (
      f.rsi &&
      (!Number.isFinite(a.rsi) ||
        (f.rsi === "Bajo"
          ? a.rsi > 30
          : f.rsi === "Alto"
            ? a.rsi < 70
            : a.rsi <= 30 || a.rsi >= 70))
    )
      return false;
    if (f.macd && (f.macd === "Positivo" ? !(a.hist > 0) : !(a.hist < 0)))
      return false;
    if (f.minPrice && !(a.E >= Number(f.minPrice))) return false;
    if (f.maxPrice && !(a.E <= Number(f.maxPrice))) return false;
  }
  return true;
}
export function orderRows(list, sort) {
  if (!sort) return list;
  const key = sort.replace(/^-/, "");
  const sign = sort.startsWith("-") ? -1 : 1;
  return [...list].sort((a, b) => {
    if (
      key === "estimate" &&
      !!a.partial !== !!b.partial &&
      a.estimate != null &&
      b.estimate != null
    )
      return a.partial ? 1 : -1;
    const x = a[key],
      y = b[key];
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return (
      sign *
        (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) ||
      a.D.localeCompare(b.D)
    );
  });
}
