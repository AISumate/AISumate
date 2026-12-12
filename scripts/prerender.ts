/**
 * Build-time prerender for SEO.
 *
 * The site is a client-rendered SPA, so crawlers reading raw HTML would see an
 * empty shell. This runs AFTER `vite build` and produces static files that
 * vercel.json routes to crawlers (humans keep the SPA):
 *
 *   • app.html        — the lean human shell + small JSON-LD.
 *   • seo.html        — shell + the full catalogue as text, every entry linked
 *                       to its internal /tool/<table>/<id> page (crawl graph).
 *   • tools-static/<table>/<id>.html — a static twin of every listing's page.
 *                       Crawlers are no longer sent here; server/seoLive.ts
 *                       renders /tool/<table>/<id> for them. Humans get the SPA.
 *   • privacy.html / terms.html — static twins of the legal pages, from the
 *                       same shared/legalContent.ts the React pages render.
 *   • The sitemap is not shipped. server/seoLive.ts builds it on request.
 *
 * Best-effort: if Teable is unreachable at build time it ships the shell and
 * legal pages without the catalogue, and never blocks a deploy.
 */
import "dotenv/config";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import path from "node:path";
import {
  GENERIC_TABLES,
  // Full rows, on purpose. Public tRPC lists are paged and slim. The sitemap
  // and the crawler pages need every record. This script runs at build time;
  // server/seoLive.ts calls the same collectors when a crawler asks.
  fetchGenericTools,
  fetchAllTools,
  fetchLlmModels,
  fetchGithubRepos,
  fetchWeeklyViralGithubRepos,
} from "../server/teable";
import { PRIVACY, TERMS, type LegalDoc } from "../shared/legalContent";
import { metaDescription } from "../shared/metaDescription";
import { isLandingTable } from "../shared/simpleTables";
import {
  cleanReviewText,
  cleanVerdict,
  splitReviewItems,
} from "../shared/reviewSanitize";
import { blogSlug } from "../shared/blogSlug";
import { mshotsUrl } from "../shared/screenshot";
import { proxyImg } from "../server/imgProxy";

const SITE_URL = "https://www.aisumate.com";
const OUT = path.resolve(process.cwd(), "dist/public");
const INDEX_HTML = path.join(OUT, "index.html");
const APP_HTML = path.join(OUT, "app.html");
const SEO_HTML = path.join(OUT, "seo.html");
const START = "<!--seo-prerender-start-->";
const END = "<!--seo-prerender-end-->";
const LD_START = "<!--seo-jsonld-start-->";
const LD_END = "<!--seo-jsonld-end-->";

interface Entry {
  tableKey: string;
  id: string;
  name: string;
  desc: string;
  url: string;
  category: string;
  rating: number;
  pros: string;
  cons: string;
  cost: string;
  verdict: string;
  /** Curated gallery from the Teable "Images" column (may be empty). */
  images: string[];
  iconUrl: string;
  /** Hand-written personal review (Teable "Blog Post - EN"); usually empty. */
  review: string;
  reviewTitle: string;
  /** Paid placement — the static twin must carry the marking too. */
  sponsored: boolean;
  /** AI Media columns. Empty on every other table. */
  slug: string;
  body: string;
  author: string;
  publishedDate: string;
}

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Only allow http(s) links through — never javascript:/data: etc. */
function safeUrl(u: string): string {
  const t = String(u ?? "").trim();
  return /^https?:\/\//i.test(t) ? t : "";
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function normalize(
  item: any,
  tableKey: string,
  fallbackCategory: string
): Entry {
  return {
    tableKey,
    id: String(item.id ?? ""),
    name: item.name || item.title || "",
    desc:
      item.descriptionEn ||
      item.summaryEn ||
      item.description ||
      item.whyViral ||
      "",
    url: item.url || item.repoUrl || item.dealUrl || item.website || "",
    category:
      item.category ||
      item.providerType ||
      item.topic ||
      item.platform ||
      fallbackCategory ||
      "",
    rating: typeof item.rating === "number" ? item.rating : 0,
    pros: item.prosEn || "",
    cons: item.consEn || "",
    cost: item.costEn || "",
    verdict: item.verdictEn || "",
    images: Array.isArray(item.images) ? item.images.filter(Boolean) : [],
    iconUrl: item.iconUrl || "",
    review: item.blogPostEn || "",
    reviewTitle: item.blogTitleEn || "",
    sponsored: Boolean(item.sponsored),
    slug: item.slug || "",
    body: item.bodyEn || "",
    author: item.author || "",
    publishedDate: item.publishedDate || "",
  };
}

/**
 * The review is Markdown in Teable. The static twin is crawler-only plain
 * HTML, so strip the markers and emit paragraphs rather than pull in a
 * renderer — the words are what needs to be indexed, not the formatting.
 */
function reviewHtml(title: string, body: string): string {
  const text = String(body ?? "").trim();
  if (!text) return "";
  const paras = text
    .split(/\n{2,}/)
    .map(p =>
      p
        .replace(/^[#>\-*\s]+/, "")
        .replace(/\*\*/g, "")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean)
    .map(p => `<p>${esc(p)}</p>`)
    .join("");
  return `<h2>Our review</h2>${title ? `<h3>${esc(title)}</h3>` : ""}${paras}`;
}

type SourceJob = {
  key: string;
  label: string;
  load: () => Promise<unknown[]>;
};

/**
 * Same catalogue the build walks. Lifetime deals are intentionally absent —
 * that tab is hidden and must not enter the sitemap. Quarantine and unpublished
 * AI Media drafts are dropped inside the fetchers, not here.
 */
const SOURCES: SourceJob[] = [
  { key: "tools", label: "AI Tools", load: fetchAllTools },
  { key: "llms", label: "LLMs", load: fetchLlmModels },
  { key: "github", label: "GitHub Repos", load: fetchGithubRepos },
  {
    key: "weeklyViralGithub",
    label: "GitHub Repos",
    load: fetchWeeklyViralGithubRepos,
  },
  ...GENERIC_TABLES.map(table => ({
    key: table.key,
    label: table.label,
    load: () => fetchGenericTools(table.key),
  })),
];

export const SEO_SOURCE_KEYS: readonly string[] = SOURCES.map(source => source.key);

async function loadSource(source: SourceJob): Promise<Entry[]> {
  try {
    const rows = await source.load();
    return rows
      .map(row => normalize(row, source.key, source.label))
      .filter(entry => entry.name && entry.id);
  } catch {
    return [];
  }
}

/** One table. Unknown keys are empty so a bad URL cannot wander the catalogue. */
export async function collectSource(key: string): Promise<Entry[]> {
  const source = SOURCES.find(item => item.key === key);
  if (!source) return [];
  return loadSource(source);
}

async function collect(): Promise<Entry[]> {
  // The first four tables are independent. The generic ones run one at a time
  // so a cold build does not burst Teable's rate limit.
  const head = await Promise.all(SOURCES.slice(0, 4).map(loadSource));
  const tail: Entry[][] = [];
  for (const source of SOURCES.slice(4)) {
    tail.push(await loadSource(source));
  }
  return [...head.flat(), ...tail.flat()];
}

/* ------------------------------ shared chrome ------------------------------ */

const STATIC_CSS = `
:root{--bone:#F4EFE6;--ink:#1A1A1A;--tobacco:#8B6F47;--terracotta:#C8501E}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bone);color:var(--ink);line-height:1.6}
.wrap{max-width:720px;margin:0 auto;padding:32px 20px 64px}
a{color:var(--terracotta)}
header a{font-weight:800;font-size:22px;text-decoration:none;color:var(--ink)}header a b{color:var(--terracotta)}
h1{font-size:28px;margin:24px 0 4px;border-left:4px solid var(--terracotta);padding-left:12px}
h2{font-size:18px;margin:24px 0 8px}
.meta{color:var(--tobacco);font-size:13px;margin:0 0 16px;padding-left:16px}
.pill{display:inline-block;border:1px solid var(--terracotta);color:var(--terracotta);border-radius:999px;padding:1px 10px;font-size:12px;font-weight:600}
ul{padding-left:20px}li{margin:4px 0}
.visit{display:inline-block;background:var(--terracotta);color:#F4EFE6;font-weight:700;padding:10px 22px;border-radius:999px;text-decoration:none;margin-top:16px}
.shot{display:block;width:100%;max-width:560px;height:auto;margin:20px 0;border-radius:12px;border:1px solid rgba(26,26,26,.12)}
footer{margin-top:48px;font-size:12px;color:var(--tobacco)}footer a{color:var(--tobacco)}
`.trim();

function staticShell(opts: {
  title: string;
  metaDesc: string;
  canonicalPath: string;
  body: string;
  /** Extra <head> markup (og:/twitter: cards on tool pages). */
  head?: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(opts.title)}</title>
<meta name="description" content="${esc(metaDescription(opts.metaDesc))}" />
<link rel="canonical" href="${SITE_URL}${esc(opts.canonicalPath)}" />
<link rel="icon" href="/favicon.ico" sizes="any" />
${opts.head ?? ""}<style>${STATIC_CSS}</style>
</head>
<body>
<div class="wrap">
<header><a href="/"><b>ai</b>sumate</a></header>
${opts.body}
<footer><a href="/">aisumate</a> — AI Productivity Tools Directory · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></footer>
</div>
</body>
</html>`;
}

/* ------------------------- canonical de-duplication ------------------------ */

/**
 * The same product is often listed in more than one table — a music tool sits
 * in both "AI Tools" and "Music & Voice", and the weekly picks / viral strips
 * re-list rows that already live elsewhere. Every copy used to get a static
 * page canonicalising to itself and its own sitemap entry, so crawlers saw
 * ~180 duplicate URLs and had to pick a winner themselves (Search Console
 * reports these as "duplicate without user-selected canonical"). Now one copy
 * is the canonical; the others point at it and stay out of the sitemap.
 */

/** Rotating/promo surfaces: still real pages, but never the canonical copy. */
const DEMOTED_TABLES = new Set([
  "thisWeeksAiPicks",
  "weeklyViralGithub",
  "sumateTopRecommendations",
  "ltds",
]);

/** Tie-break order when a listing sits in several evergreen tables. */
const CANONICAL_RANK = [
  "tools", "llms", "github", "videoImage", "musicVoice", "chatbots",
  "freeApis", "freeLlmIde", "vibeCoding", "designerTools", "aiInfra",
  "hardware", "testingTools", "aiSecurity", "businessProductivity",
  "mcpProviders", "vpsCloud", "auSeoTools", "aiMedia", "aiInfluencers",
  "aiSites", "aiDiscord",
];

/**
 * Identity of a listing: its outbound URL (host + path, normalised), because
 * two rows for the same product point at the same site. Falls back to the
 * name. Empty means "cannot be matched" — such a row is always its own
 * canonical, which is the safe direction to fail in.
 */
function identityKey(e: Entry): string {
  const raw = safeUrl(e.url);
  if (raw) {
    try {
      const u = new URL(raw);
      const host = u.hostname.replace(/^www\./, "").toLowerCase();
      return `u:${host}${u.pathname.replace(/\/+$/, "").toLowerCase()}`;
    } catch {
      /* unparseable — fall through to the name */
    }
  }
  const n = e.name.trim().toLowerCase();
  return n ? `n:${n}` : "";
}

/**
 * A path segment reduced to characters that cannot escape a directory or
 * break out of an HTML attribute — the same reasoning as blogSlug(). Table
 * keys come from our own registry and Teable record ids are already
 * [A-Za-z0-9]+, so in practice this changes nothing; it is here because the
 * value lands in both `writeFileSync` and a `href`, and a single bad record
 * should not be able to write outside dist/public.
 */
function safeSegment(s: string): string {
  return String(s ?? "").replace(/[^A-Za-z0-9_-]/g, "");
}

function toolPath(e: Entry): string {
  return `/tool/${safeSegment(e.tableKey)}/${safeSegment(e.id)}`;
}

/**
 * Which copy wins. Structural signals first — a demoted surface never wins,
 * then a fixed table order, then the record id — so a canonical does not flip
 * between builds when someone edits a description. "Has a review" is the one
 * content signal, kept as a coarse boolean for the same reason.
 */
function betterCanonical(a: Entry, b: Entry): number {
  const demoted = (e: Entry) => (DEMOTED_TABLES.has(e.tableKey) ? 1 : 0);
  if (demoted(a) !== demoted(b)) return demoted(a) - demoted(b);
  const unreviewed = (e: Entry) =>
    cleanVerdict(e.verdict) || splitReviewItems(e.pros).length ? 0 : 1;
  if (unreviewed(a) !== unreviewed(b)) return unreviewed(a) - unreviewed(b);
  const rank = (e: Entry) => {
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
function canonicalMap(entries: Entry[]): Map<string, string> {
  const groups = new Map<string, Entry[]>();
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

/* ------------------------------- tool pages -------------------------------- */

function reviewList(label: string, raw: string): string {
  // splitReviewItems is what ToolLanding uses — it drops verification notes
  // ("unverified", "unable to verify", "domain parked") clause by clause.
  const items = splitReviewItems(raw);
  if (!items.length) return "";
  return `<h2>${esc(label)}</h2><ul>${items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
}

/**
 * Share card + hero image for a listing.
 *
 * Curated images (Teable "Images" column) win; landing tables otherwise fall
 * back to the automatic homepage screenshot, mirroring what ToolLanding.tsx
 * shows humans. Simple tables (channels, Discord servers, repos) get no
 * screenshot — a shot of a discord.gg invite is noise — so their card falls
 * back to the tool's icon and a small summary card.
 */
/**
 * The server hands out images/iconUrl as same-origin "/api/img?..." proxy
 * paths (see server/imgProxy.ts). Absolutize those for og: tags (crawlers
 * need absolute URLs); still refuse anything that is neither our proxy nor
 * a plain http(s) URL.
 */
function safeImgUrl(u: string): string {
  const t = String(u ?? "").trim();
  if (t.startsWith("/api/img?")) return `${SITE_URL}${t}`;
  return safeUrl(t);
}

function toolImage(e: Entry): { shot: string; ogImage: string } {
  const curated = e.images.map(safeImgUrl).filter(Boolean);
  const href = safeUrl(e.url);
  // The auto screenshot goes through our own /api/img like every other image:
  // s.wordpress.com/robots.txt carries "Disallow: /mshots/v1/", so a raw mshots
  // URL is a resource Googlebot is forbidden to fetch. Proxied, it becomes a
  // same-origin URL our own robots.txt allows (and the edge caches it).
  const auto =
    isLandingTable(e.tableKey) && href
      ? safeImgUrl(proxyImg(mshotsUrl(href, 1200)))
      : "";
  const shot = curated[0] || auto;
  return { shot, ogImage: shot || safeImgUrl(e.iconUrl) };
}

function toolPageHtml(e: Entry, canonicalOverride?: string): string {
  const href = safeUrl(e.url);
  const stars = e.rating > 0 ? `★ ${e.rating}/5 · ` : "";
  const { shot, ogImage } = toolImage(e);
  const title = `${e.name} — aisumate`;
  const metaDesc =
    cleanReviewText(e.desc) ||
    `${e.name} on aisumate, the human-curated AI tools directory.`;
  // A duplicate listing points at the copy that owns the content; og:url
  // follows the canonical so shares consolidate on the same URL too.
  const canonicalPath = canonicalOverride ?? toolPath(e);

  // Per-listing share card, so a pasted link previews as the tool rather than
  // as the site. esc() does not escape "'", so every value sits in "quotes".
  const head =
    `<meta property="og:type" content="website" />` +
    `<meta property="og:site_name" content="aisumate" />` +
    `<meta property="og:title" content="${esc(title)}" />` +
    `<meta property="og:description" content="${esc(metaDescription(metaDesc))}" />` +
    `<meta property="og:url" content="${SITE_URL}${esc(canonicalPath)}" />` +
    (ogImage ? `<meta property="og:image" content="${esc(ogImage)}" />` : "") +
    `<meta name="twitter:card" content="${shot ? "summary_large_image" : "summary"}" />` +
    `<meta name="twitter:title" content="${esc(title)}" />` +
    `<meta name="twitter:description" content="${esc(metaDescription(metaDesc))}" />` +
    (ogImage ? `<meta name="twitter:image" content="${esc(ogImage)}" />` : "") +
    "\n";

  const cleanDesc = cleanReviewText(e.desc);
  const cleanedVerdict = cleanVerdict(e.verdict);
  const costParts = splitReviewItems(e.cost);

  const body =
    `<h1>${esc(e.name)}</h1>` +
    `<p class="meta">${stars}${e.category ? `<span class="pill">${esc(e.category)}</span>` : ""}${e.sponsored ? `<span class="pill">Sponsored</span>` : ""}</p>` +
    (shot
      ? `<img class="shot" src="${esc(shot)}" alt="${esc(e.name)} homepage" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />`
      : "") +
    (cleanDesc ? `<p>${esc(cleanDesc)}</p>` : "") +
    reviewList("Pros", e.pros) +
    reviewList("Cons", e.cons) +
    // Cost is chips on the page; join the surviving clauses back into a
    // sentence here, so a wholly-unverified cost renders nothing at all.
    (costParts.length
      ? `<h2>Cost</h2><p>${esc(costParts.join("; "))}</p>`
      : "") +
    (cleanedVerdict
      ? `<h2>Verdict</h2><p><em>${esc(cleanedVerdict)}</em></p>`
      : "") +
    reviewHtml(e.reviewTitle, e.review) +
    (href
      ? `<a class="visit" href="${esc(href)}" rel="sponsored nofollow noopener noreferrer">Visit ${esc(e.name)}</a>`
      : "");

  return staticShell({ title, metaDesc, canonicalPath, body, head });
}

function writeToolPages(
  entries: Entry[],
  canonicals: Map<string, string>
): number {
  let written = 0;
  for (const e of entries) {
    // Must use the same segments as toolPath(), or the canonical and the
    // sitemap would point at a filename that was never written.
    const table = safeSegment(e.tableKey);
    const id = safeSegment(e.id);
    if (!table || !id) continue;
    const dir = path.join(OUT, "tools-static", table);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path.join(dir, `${id}.html`),
      toolPageHtml(e, canonicals.get(`${e.tableKey}/${e.id}`)),
      "utf8"
    );
    written++;
  }
  return written;
}

/* -------------------------------- blog posts ------------------------------- */

interface BlogEntry {
  slug: string;
  name: string;
  desc: string;
  body: string;
  author: string;
  category: string;
  publishedDate: string;
  iconUrl: string;
}

/**
 * The long-form posts in the AI Media table. Their bodies never reached the
 * crawler before — normalize() only carries the summary — so search engines
 * saw a 40-word teaser of a 12,000-word article. These twins carry the text.
 */
/** Long-form AI Media posts. A row with no body is a listing, not a post. */
export function blogEntries(entries: Entry[]): BlogEntry[] {
  return entries
    .filter(entry => entry.tableKey === "aiMedia" && entry.body.trim())
    .map(entry => ({
      slug: blogSlug(entry.slug, entry.id),
      name: entry.name,
      desc: entry.desc,
      body: entry.body,
      author: entry.author,
      category: entry.category,
      publishedDate: entry.publishedDate,
      iconUrl: entry.iconUrl,
    }));
}

async function collectBlog(): Promise<BlogEntry[]> {
  return blogEntries(await collectSource("aiMedia"));
}

function blogPageHtml(e: BlogEntry): string {
  const title = `${e.name} — aisumate`;
  const metaDesc = e.desc || e.name;
  const canonicalPath = `/blog/${e.slug}`;
  const ogImage = safeUrl(e.iconUrl);

  const head =
    `<meta property="og:type" content="article" />` +
    `<meta property="og:site_name" content="aisumate" />` +
    `<meta property="og:title" content="${esc(title)}" />` +
    `<meta property="og:description" content="${esc(metaDescription(metaDesc))}" />` +
    `<meta property="og:url" content="${SITE_URL}${esc(canonicalPath)}" />` +
    (ogImage ? `<meta property="og:image" content="${esc(ogImage)}" />` : "") +
    (e.publishedDate
      ? `<meta property="article:published_time" content="${esc(e.publishedDate)}" />`
      : "") +
    `<meta name="twitter:card" content="summary_large_image" />` +
    `<meta name="twitter:title" content="${esc(title)}" />` +
    `<meta name="twitter:description" content="${esc(metaDescription(metaDesc))}" />` +
    "\n";

  // Markdown in, plain paragraphs out — same reasoning as reviewHtml().
  const paras = e.body
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => {
      const heading = /^(#{2,6})\s+(.*)$/.exec(p.split("\n")[0]);
      if (heading) return `<h2>${esc(heading[2].replace(/\*\*/g, ""))}</h2>`;
      return `<p>${esc(
        p
          .replace(/^[#>\-*\s]+/, "")
          .replace(/\*\*/g, "")
          .replace(/\s+/g, " ")
      )}</p>`;
    })
    .join("");

  const body =
    `<h1>${esc(e.name)}</h1>` +
    `<p class="meta">${[
      e.category,
      e.author && `By ${e.author}`,
      e.publishedDate.slice(0, 10),
    ]
      .filter(Boolean)
      .map(s => esc(String(s)))
      .join(" · ")}</p>` +
    paras;

  return staticShell({ title, metaDesc, canonicalPath, body, head });
}

function writeBlogPages(posts: BlogEntry[]): number {
  const dir = path.join(OUT, "blog-static");
  mkdirSync(dir, { recursive: true });
  let written = 0;
  for (const p of posts) {
    // Per-post try/catch, like collect()'s per-table one: a single unwritable
    // filename must skip that post, not fail the deploy.
    try {
      writeFileSync(path.join(dir, `${p.slug}.html`), blogPageHtml(p), "utf8");
      written++;
    } catch (err) {
      console.warn(`[prerender] skipped blog post "${p.slug}":`, err);
    }
  }
  return written;
}

/* ------------------------------- legal pages ------------------------------- */

function legalHtml(doc: LegalDoc, canonicalPath: string): string {
  const body =
    `<h1>${esc(doc.title)}</h1>` +
    `<p class="meta">Last updated: ${esc(doc.updated)}</p>` +
    `<p>${esc(doc.intro)}</p>` +
    doc.sections
      .map(
        s =>
          `<h2>${esc(s.heading)}</h2>` +
          s.paragraphs.map(p => `<p>${esc(p)}</p>`).join("")
      )
      .join("");
  return staticShell({
    title: `${doc.title} — aisumate`,
    metaDesc: doc.intro,
    canonicalPath,
    body,
  });
}

/* --------------------------------- catalog --------------------------------- */

function buildCatalogHtml(entries: Entry[], roundedTotal: string): string {
  // Dedupe by name for DISPLAY (a tool can live in several tables) — the kept
  // entry's internal page is the link target. Tool pages exist for every entry.
  const seen = new Set<string>();
  const deduped = entries.filter(e => {
    const k = e.name.toLowerCase().trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const byCat = new Map<string, Entry[]>();
  for (const e of deduped) {
    const cat = e.category || "Other";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(e);
  }
  const cats = Array.from(byCat.keys()).sort((a, b) => a.localeCompare(b));

  const sections = cats
    .map(cat => {
      const items = byCat
        .get(cat)!
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(e => {
          const desc = e.desc ? ` — ${esc(metaDescription(e.desc, 110))}` : "";
          return `<li><a href="/tool/${esc(e.tableKey)}/${esc(e.id)}"><strong>${esc(e.name)}</strong></a>${desc}</li>`;
        })
        .join("");
      return `<section><h2>${esc(cat)}</h2><ul>${items}</ul></section>`;
    })
    .join("");

  return (
    `${START}` +
    `<div id="seo" hidden>` +
    `<h1>aisumate — AI Productivity Tools Directory</h1>` +
    `<p>Browse ${roundedTotal} human-curated AI tools, rated and reviewed in English and Spanish.</p>` +
    sections +
    `</div>` +
    `${END}`
  );
}

/* --------------------------------- jsonld ---------------------------------- */

function roundedCount(count: number): string {
  return `${(Math.floor(count / 100) * 100).toLocaleString()}+`;
}

function buildJsonLd(count: number): string {
  const description =
    count > 0
      ? `Discover ${roundedCount(count)} human-curated AI productivity tools, rated and reviewed in English and Spanish.`
      : "Discover human-curated AI productivity tools, rated and reviewed in English and Spanish.";
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "aisumate",
      alternateName: "AI Productivity Tools Directory",
      url: `${SITE_URL}/`,
      description,
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "aisumate",
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/aisumate-logo-192.png`,
    },
  ];
  return (
    `${LD_START}` +
    `<script type="application/ld+json">${JSON.stringify(data)}</script>` +
    `${LD_END}`
  );
}

/** Drop a previous injection so the live route can refresh counts and links. */
function strip(html: string, start: string, end: string): string {
  const re = new RegExp(`${start}[\\s\\S]*?${end}`, "g");
  return html.replace(re, "");
}

/**
 * Bot homepage: the built app shell plus the hidden catalogue. The shell keeps
 * the asset URLs from this deploy; the catalogue is the part that goes stale.
 */
export function renderBotHome(shell: string, entries: Entry[]): string {
  const jsonld = buildJsonLd(entries.length);
  let html = strip(shell, LD_START, LD_END);
  html = strip(html, START, END);
  if (!html.includes("</head>") || !html.includes('<div id="root">')) {
    throw new Error("seo shell is missing </head> or #root");
  }
  html = html.replace("</head>", `${jsonld}</head>`);
  if (!entries.length) return html;
  return html.replace(
    '<div id="root">',
    `${buildCatalogHtml(entries, roundedCount(entries.length))}<div id="root">`
  );
}

/* --------------------------------- sitemap --------------------------------- */

function buildSitemap(
  entries: Entry[],
  posts: BlogEntry[],
  canonicals: Map<string, string>
): string {
  const today = new Date().toISOString().slice(0, 10);
  const urls: string[] = [
    `${SITE_URL}/`,
    `${SITE_URL}/privacy`,
    `${SITE_URL}/terms`,
    ...posts.map(p => `${SITE_URL}/blog/${p.slug}`),
    // Only canonical URLs belong in a sitemap — listing a page that
    // canonicalises elsewhere asks the crawler to index a URL we have just
    // told it to ignore.
    ...entries
      .filter(e => !canonicals.has(`${e.tableKey}/${e.id}`))
      .map(e => `${SITE_URL}${toolPath(e)}`),
  ];
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map(u => `  <url><loc>${esc(u)}</loc><lastmod>${today}</lastmod></url>`)
      .join("\n") +
    `\n</urlset>\n`
  );
}

/* ----------------------------------- main ---------------------------------- */

const kb = (s: string) => Math.round(Buffer.byteLength(s) / 1024);

async function main() {
  if (!existsSync(INDEX_HTML)) {
    console.warn(
      `[prerender] ${INDEX_HTML} not found — run \`vite build\` first. Skipping.`
    );
    return;
  }
  let shell = readFileSync(INDEX_HTML, "utf8");
  shell = strip(shell, START, END);
  shell = strip(shell, LD_START, LD_END);

  // Legal static pages never depend on Teable — always written.
  writeFileSync(
    path.join(OUT, "privacy.html"),
    legalHtml(PRIVACY.en, "/privacy"),
    "utf8"
  );
  writeFileSync(
    path.join(OUT, "terms.html"),
    legalHtml(TERMS.en, "/terms"),
    "utf8"
  );

  // Best-effort catalogue: a failure here means no catalogue, never a broken build.
  let entries: Entry[] = [];
  try {
    entries = await collect();
  } catch (err) {
    console.warn(
      "[prerender] Teable fetch failed — shipping shell without catalogue.",
      err
    );
  }

  const jsonld = buildJsonLd(entries.length);

  // app.html — lean human shell + JSON-LD. ALWAYS written (it's the "/" target).
  // api/app-shell.html is the same shell for the live crawler homepage, which
  // has to inject a fresh catalogue without a redeploy. Gitignored.
  const humanHtml = shell.replace("</head>", `${jsonld}</head>`);
  writeFileSync(APP_HTML, humanHtml, "utf8");
  writeFileSync(
    path.resolve(process.cwd(), "api/app-shell.html"),
    humanHtml,
    "utf8"
  );

  // seo.html — shell + catalogue when we have it (identical to app.html if not).
  const botHtml = entries.length
    ? humanHtml.replace(
        '<div id="root">',
        `${buildCatalogHtml(entries, roundedCount(entries.length))}<div id="root">`
      )
    : humanHtml;
  writeFileSync(SEO_HTML, botHtml, "utf8");

  // Static twins remain so a build can be inspected. Crawlers are routed to
  // server/seoLive.ts instead, which rebuilds from Teable on a one-hour cache.
  const posts = await collectBlog();
  const blogPages = writeBlogPages(posts);
  let toolPages = 0;
  const canonicals = canonicalMap(entries);
  const sitemapUrls = entries.length
    ? entries.length - canonicals.size + posts.length + 3
    : 0;
  if (entries.length) {
    toolPages = writeToolPages(entries, canonicals);
    // Generate once so a broken sitemap fails the build. The file itself is
    // deleted below: a /sitemap.xml on disk is served before rewrites and
    // would freeze the live route until the next deploy. Vite also copies
    // the stub in client/public/sitemap.xml; that has to go too.
    const xml = buildSitemap(entries, posts, canonicals);
    if (!xml.includes(`${SITE_URL}/</loc>`)) {
      throw new Error("[prerender] sitemap generator returned no home URL");
    }
  }
  const sitemapFile = path.join(OUT, "sitemap.xml");
  if (existsSync(sitemapFile)) rmSync(sitemapFile);
  // These copies are frozen at build time. Crawlers are routed to the live
  // route; shipping the files as well would leave a second, stale URL.
  rmSync(path.join(OUT, "seo.html"), { force: true });
  rmSync(path.join(OUT, "tools-static"), { recursive: true, force: true });
  rmSync(path.join(OUT, "blog-static"), { recursive: true, force: true });

  // Remove index.html so "/" resolves through the vercel.json UA rewrite
  // (a filesystem index.html is served before rewrites run).
  if (existsSync(INDEX_HTML)) rmSync(INDEX_HTML);

  console.log(
    `[prerender] app.html ${kb(humanHtml)} KB · ` +
      `catalogue HTML ${kb(botHtml)} KB (not shipped) · ` +
      `${toolPages} tool pages (${canonicals.size} canonicalised to a duplicate, not shipped) · ` +
      `${blogPages} blog pages (not shipped) · ` +
      `sitemap live (${sitemapUrls ? `${sitemapUrls} URLs` : "no catalogue at build"}) · ` +
      `privacy/terms static · removed index.html.`
  );
}

export {
  blogPageHtml,
  buildSitemap,
  canonicalMap,
  toolPageHtml,
};
export type { BlogEntry, Entry };

// Importing this module from the server must not prerender. tsx sets argv[1]
// to this file; the bundled API entry does not end in prerender.ts.
const prerenderArg = process.argv[1] ?? "";
if (/(?:^|[/\\])prerender\.ts$/.test(prerenderArg)) {
  main();
}
