export const validSymbol = (symbol) => /^[A-Z0-9^][A-Z0-9.^=-]{0,19}$/.test(symbol);

const normalize = (value) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function rankAssets(assets, query) {
  const text = normalize(query);
  const words = text.split(/\s+/);
  const seen = new Set();
  return assets.flatMap((asset) => {
    const symbol = normalize(asset.symbol);
    const name = normalize(asset.name);
    const score = !text ? 0
      : symbol === text ? 0
      : name === text ? 1
      : symbol.startsWith(text) ? 2
      : name.startsWith(text) ? 3
      : words.every((word) => (symbol + " " + name).includes(word)) ? 4
      : asset.market ? 5 : -1;
    if (score < 0 || seen.has(symbol)) return [];
    seen.add(symbol);
    return [{ asset, score }];
  }).sort((a, b) => a.score - b.score).slice(0, 9).map(({ asset }) => asset);
}
