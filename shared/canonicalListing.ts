import { cleanVerdict, splitReviewItems } from "./reviewSanitize";

/**
 * Which copy of a cross-listed product is the one crawlers should index.
 *
 * The same product is often listed in more than one table. One copy is the
 * canonical; the others point at it and stay out of the sitemap. Identity is
 * the outbound URL (host + path) AND the listing name. Host + path alone is
 * not enough: different products share a homepage (Zapier and Agents by
 * Zapier both use zapier.com) and must each keep a sitemap URL.
 *
 * Rows from rotating surfaces (this week's picks, weekly viral repos, the
 * editors' shortlist) stay real pages but never beat the evergreen copy of
 * the same product. Lifetime deals are not part of this set — that table is
 * not collected for the public sitemap.
 */

export interface CanonicalListing {
  tableKey: string;
  id: string;
  name: string;
  url: string;
  pros: string;
  verdict: string;
}

/** Rotating/promo surfaces: still real pages, but never the canonical copy. */
export const DEMOTED_TABLES = new Set([
  "thisWeeksAiPicks",
  "weeklyViralGithub",
  "sumateTopRecommendations",
  "ltds",
]);

/** Tie-break order when a listing sits in several evergreen tables. */
const CANONICAL_RANK = [
  "tools",
  "llms",
  "github",
  "videoImage",
  "musicVoice",
  "chatbots",
  "freeApis",
  "freeLlmIde",
  "vibeCoding",
  "designerTools",
  "aiInfra",
  "hardware",
  "testingTools",
  "aiSecurity",
  "businessProductivity",
  "mcpProviders",
  "vpsCloud",
  "auSeoTools",
  "aiMedia",
  "aiInfluencers",
  "aiSites",
  "aiDiscord",
];

/** Name identity: case and surrounding whitespace do not make a new product. */
export function listingNameKey(name: string): string {
  return String(name ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Host + path of an http(s) URL, lowercased, www and trailing slash removed.
 * Query and hash are ignored so a tracking parameter does not look like a
 * second product. Empty when the value is not an http(s) URL.
 */
export function urlIdentity(url: string): string {
  const t = String(url ?? "").trim();
  if (!/^https?:\/\//i.test(t)) return "";
  try {
    const u = new URL(t);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const path = u.pathname.replace(/\/+$/, "").toLowerCase();
    return `u:${host}${path}`;
  } catch {
    return "";
  }
}

/**
 * Identity of a listing. Same homepage and same name → one product.
 * Same homepage and a different name → two products. No URL → the name.
 * Empty means "cannot be matched"; that row is always its own canonical.
 */
export function identityKey(e: { name: string; url: string }): string {
  const name = listingNameKey(e.name);
  const urlKey = urlIdentity(e.url);
  if (urlKey && name) return `${urlKey}|${name}`;
  if (urlKey) return urlKey;
  return name ? `n:${name}` : "";
}

/**
 * A path segment reduced to characters that cannot escape a directory or
 * break out of an HTML attribute. Table keys come from our own registry and
 * record ids are already [A-Za-z0-9]+; this is here because the value lands
 * in both a filename and an href.
 */
export function safeSegment(s: string): string {
  return String(s ?? "").replace(/[^A-Za-z0-9_-]/g, "");
}

export function toolPath(e: { tableKey: string; id: string }): string {
  return `/tool/${safeSegment(e.tableKey)}/${safeSegment(e.id)}`;
}

/**
 * Which copy wins. Structural signals first — a demoted surface never wins,
 * then whether the row has a review, then a fixed table order, then the
 * record id — so a canonical does not flip between builds when someone edits
 * a description.
 */
export function betterCanonical(
  a: CanonicalListing,
  b: CanonicalListing
): number {
  const demoted = (e: CanonicalListing) =>
    DEMOTED_TABLES.has(e.tableKey) ? 1 : 0;
  if (demoted(a) !== demoted(b)) return demoted(a) - demoted(b);
  const unreviewed = (e: CanonicalListing) =>
    cleanVerdict(e.verdict) || splitReviewItems(e.pros).length ? 0 : 1;
  if (unreviewed(a) !== unreviewed(b)) return unreviewed(a) - unreviewed(b);
  const rank = (e: CanonicalListing) => {
    const i = CANONICAL_RANK.indexOf(e.tableKey);
    return i === -1 ? CANONICAL_RANK.length : i;
  };
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * "<table>/<id>" -> the canonical path that copy must point at. Only the
 * losing copies appear; a listing with no duplicate is absent and keeps its
 * own path.
 */
export function canonicalMap(entries: CanonicalListing[]): Map<string, string> {
  const groups = new Map<string, CanonicalListing[]>();
  for (const e of entries) {
    const key = identityKey(e);
    if (!key) continue;
    const g = groups.get(key);
    if (g) g.push(e);
    else groups.set(key, [e]);
  }
  const out = new Map<string, string>();
  for (const group of Array.from(groups.values())) {
    if (group.length < 2) continue;
    const winner = [...group].sort(betterCanonical)[0];
    for (const e of group) {
      if (e !== winner) out.set(`${e.tableKey}/${e.id}`, toolPath(winner));
    }
  }
  return out;
}

/** Paths that belong in the sitemap: every listing that is its own canonical. */
export function sitemapToolPaths(entries: CanonicalListing[]): string[] {
  const canonicals = canonicalMap(entries);
  return entries
    .filter(e => !canonicals.has(`${e.tableKey}/${e.id}`))
    .map(e => toolPath(e));
}
