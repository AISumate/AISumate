export type StarFill = "full" | "half" | "empty";

/**
 * Five stars for an editorial rating. A fractional part of 0.5 or more
 * fills the next star halfway (4.5 → four full and one half).
 */
export function starFill(rating: number): StarFill[] {
  const safe = Number.isFinite(rating) ? Math.max(0, Math.min(5, rating)) : 0;
  const full = Math.floor(safe);
  const half = safe - full >= 0.5 && full < 5;
  return Array.from({ length: 5 }, (_, i) => {
    if (i < full) return "full";
    if (i === full && half) return "half";
    return "empty";
  });
}
