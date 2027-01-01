// Reviewed light/dark pairs and artwork credits are in docs/team-logo-sources.md.
// Emerald picks use the same variant as the dark header.
const localDark = new Set([
  26, 30, 120, 135, 145, 201, 264, 265, 277, 2199, 2306, 2433, 2439, 2628, 2751,
]);
const standardOnly = new Set([58, 62, 326]); // South Florida, Hawaiʻi, Texas State

// Local PNGs are 128px, the largest share-card request. Only the CDN needs a size in its URL.
export function teamLogoSrc(id: number, dark: boolean, px = 64): string {
  // Tulsa's CFBD standard mark includes a flag. Keep the script on both grounds.
  if (dark ? localDark.has(id) : id === 202) return `/team-logos/${id}.png`;
  const variant = dark && !standardOnly.has(id) ? "logos-dark" : "logos";
  return `https://cdn.collegefootballdata.com/${variant}/${px}/${id}.png`;
}
