/**
 * Fisher-Yates shuffle: returns a new array in uniformly random order (every
 * item equally likely in every position). The input array is not changed.
 */
export function shuffle(items, random = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The homepage's random arrangement, drawn once per page load (id -> position).
// Kept at module level so re-renders, Strict Mode's double effects and SPA
// navigation back to "/" all show the same order; a full refresh draws a new one.
let sessionRank = null;

/** `vehicles` reordered by this page load's random arrangement, matched by id. */
export function inSessionOrder(vehicles) {
  if (!sessionRank) sessionRank = new Map(shuffle(vehicles.map((v) => v.id)).map((id, i) => [id, i]));
  const rank = (v) => sessionRank.get(v.id) ?? Number.MAX_SAFE_INTEGER;
  return [...vehicles].sort((a, b) => rank(a) - rank(b));
}
