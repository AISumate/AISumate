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
 *   • privacy.html / terms.html / about.html / contact.html — static twins
 *                       of those pages, from the same shared modules the
 *                       React pages render.
 *   • directory-static/category|best — category and best-of pages for crawlers.
 *   • llms.txt        — text/plain index of the real sections.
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
  // Full rows, on purpose. Public tRPC lists are paged and slim; sitemap and
  // the static tool pages need every record, and they only run at build time.
  fetchGenericTools,
  fetchAllTools,
  fetchLlmModels,
  fetchGithubRepos,
  fetchWeeklyViralGithubRepos,
} from "../server/teable";
import { PRIVACY, TERMS, type LegalDoc } from "../shared/legalContent";
import { ABOUT, CONTACT, type InfoDoc } from "../shared/sitePages";
import {
  canonicalMap,
  toolPath,
  type CanonicalListing,
} from "../shared/canonicalListing";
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
import { SITE_ORIGIN } from "../shared/site";
import { safeSegment } from "../shared/canonicalListing";
import {
  buildDirectoryPages,
  listingPath,
  type DirectoryListing,
  type DirectoryPageModel,
} from "../shared/directoryPages";
import {
  assembleSitemap,
  buildSitemapXml,
  latestSitemapDate,
  sitemapDate,
} from "../shared/sitemapDoc";
import {
  blogJsonLd,
  directoryJsonLd,
  toolJsonLd,
  type Crumb,
} from "../shared/structuredData";

const SITE_URL = SITE_ORIGIN;
const OUT = path.resolve(process.cwd(), "dist/public");
const INDEX_HTML = path.join(OUT, "index.html");
const APP_HTML = path.join(OUT, "app.html");
const SEO_HTML = path.join(OUT, "seo.html");
const START = "<!--seo-prerender-start-->";
const END = "<!--seo-prerender-end-->";
const LD_START = "<!--seo-jsonld-start-->";
const LD_END = "<!--seo-jsonld-end-->";

interface Entry extends CanonicalListing {
  desc: string;
  category: string;
  rating: number;
  cons: string;
  cost: string;
  /** Curated gallery from the Teable "Images" column (may be empty). */
  images: string[];
  iconUrl: string;
  /** Hand-written personal review (Teable "Blog Post - EN"); usually empty. */
  review: string;
  reviewTitle: string;
  /** Paid placement — the static twin must carry the marking too. */
  sponsored: boolean;
  /** ISO timestamp from the source record, when Teable sent one. */
  updatedAt: string;
  /** AI Media columns. Empty on every other table. */
  slug: string;
  body: string;
  author: string;
  publishedDate: string;
  stars: number;
  forks: number;
  language: string;
}

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * A JSON-LD script block. The values come from Teable, so every less-than sign
 * is written as its < escape: a closing script tag inside a tool name or
 * verdict can then never end the block early. JSON.stringify drops undefined
 * fields.
 */
function ldScript(data: unknown): string {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${json}</script>`;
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
    updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : "",
    slug: item.slug || "",
    body: item.bodyEn || "",
    author: item.author || "",
    publishedDate: item.publishedDate || "",
    stars: typeof item.stars === "number" ? item.stars : 0,
    forks: typeof item.forks === "number" ? item.forks : 0,
    language: item.language || "",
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

export const SEO_SOURCE_KEYS: readonly string[] = SOURCES.map(
  source => source.key
);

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
.crumbs{font-size:13px;color:var(--tobacco);margin:0 0 12px}.crumbs a{color:var(--tobacco)}
.note{font-size:13px;color:var(--tobacco)}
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
<footer>
<p class="note">Affiliate links may be added to some sites, which provides funding to keep this site alive.</p>
<p><a href="/">aisumate</a> — AI Productivity Tools Directory · <a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
</footer>
</div>
</body>
</html>`;
}

/* Canonical de-duplication lives in shared/canonicalListing.ts so the sitemap
 * and its tests use one definition: same homepage AND same name. */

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

/** schema.org type for a listing, by table. Anything not named is software. */
const LD_ITEM_TYPE: Record<string, string> = {
  github: "SoftwareSourceCode",
  weeklyViralGithub: "SoftwareSourceCode",
  hardware: "Product",
  vpsCloud: "Service",
  aiInfluencers: "Thing",
  aiSites: "Thing",
  aiDiscord: "Thing",
  aiMedia: "Thing",
};

function crumbHtml(crumbs: Crumb[]): string {
  return `<nav class="crumbs" aria-label="Breadcrumb">${crumbs
    .map((crumb, index) =>
      index === crumbs.length - 1
        ? `<span>${esc(crumb.name)}</span>`
        : `<a href="${esc(crumb.path)}">${esc(crumb.name)}</a>`
    )
    .join(" / ")}</nav>`;
}

function ldScripts(blocks: unknown[]): string {
  return blocks.map(block => ldScript(block)).join("");
}

export function categoryPathMap(entries: Entry[]): Map<string, string> {
  return new Map(
    directoryPagesFor(entries)
      .filter(page => page.kind === "category")
      .map(page => [page.label, page.path])
  );
}

export function relatedForLive(entry: Entry, entries: Entry[]): Entry[] {
  return relatedFor(entry, entries);
}

function relatedFor(entry: Entry, entries: Entry[]): Entry[] {
  const key = entry.category || "";
  return entries
    .filter(
      row =>
        row.id !== entry.id &&
        row.tableKey === entry.tableKey &&
        (key ? row.category === key : true)
    )
    .sort(
      (a, b) =>
        (b.rating || 0) - (a.rating || 0) || a.name.localeCompare(b.name)
    )
    .slice(0, 3);
}

function repoStatsHtml(e: Entry): string {
  if (e.tableKey !== "github" && e.tableKey !== "weeklyViralGithub") return "";
  const bits: string[] = [];
  if (e.stars > 0) bits.push(`★ ${e.stars.toLocaleString("en-US")} stars`);
  if (e.forks > 0) bits.push(`${e.forks.toLocaleString("en-US")} forks`);
  if (e.language) bits.push(esc(e.language));
  return bits.length ? `<p class="meta">${bits.join(" · ")}</p>` : "";
}

function toolPageHtml(
  e: Entry,
  canonicalOverride?: string,
  categoryPaths?: Map<string, string>,
  related: Entry[] = []
): string {
  const href = safeUrl(e.url);
  const stars = e.rating > 0 ? `★ ${e.rating}/5 · ` : "";
  const { shot, ogImage } = toolImage(e);
  const title = `${e.name} — aisumate`;
  const metaDesc =
    cleanReviewText(e.desc) ||
    `${e.name} on aisumate, the AI tools directory.`;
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

  // Structured data: SoftwareApplication (or the table's type), plus a Review
  // when the page has written review content or an editorial rating. The
  // rating is reviewRating — the same "★ n/5" printed above — and never
  // aggregateRating. It is a market-position scale (1 = Indie, 5 = Market Leader).
  const pros = splitReviewItems(e.pros);
  const cons = splitReviewItems(e.cons);
  const paths = categoryPaths;
  const categoryPath = e.category ? paths?.get(e.category) : undefined;
  const crumbs: Crumb[] = [{ name: "aisumate", path: "/" }];
  if (e.category && categoryPath) crumbs.push({ name: e.category, path: categoryPath });
  crumbs.push({ name: e.name, path: canonicalPath });
  const ld = ldScripts(
    toolJsonLd({
      title,
      description: metaDescription(metaDesc),
      pagePath: canonicalPath,
      name: e.name,
      itemType: LD_ITEM_TYPE[e.tableKey] ?? "SoftwareApplication",
      itemDescription: cleanDesc || undefined,
      itemUrl: href || undefined,
      rating: e.rating,
      verdict: cleanedVerdict || undefined,
      pros,
      cons,
      handwrittenReview: cleanReviewText(e.review) || undefined,
      breadcrumbs: crumbs,
    })
  );

  const relatedHtml = related.length
    ? `<h2>Related</h2><ul>${related
        .map(
          row =>
            `<li><a href="${esc(toolPath(row))}">${esc(row.name)}</a></li>`
        )
        .join("")}</ul>`
    : "";
  const categoryLink =
    e.category && categoryPath
      ? `<p><a href="${esc(categoryPath)}">${esc(e.category)}</a></p>`
      : "";

  const body =
    crumbHtml(crumbs) +
    `<p><a href="/">Back to the directory</a></p>` +
    `<h1>${esc(e.name)}</h1>` +
    `<p class="meta">${stars}${e.category ? `<span class="pill">${esc(e.category)}</span>` : ""}${e.sponsored ? `<span class="pill">Sponsored</span>` : ""}</p>` +
    repoStatsHtml(e) +
    categoryLink +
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
      : "") +
    relatedHtml;

  return staticShell({
    title,
    metaDesc,
    canonicalPath,
    body,
    head: head + ld + "\n",
  });
}

function writeToolPages(
  entries: Entry[],
  canonicals: Map<string, string>,
  categoryPaths: Map<string, string>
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
      toolPageHtml(
        e,
        canonicals.get(`${e.tableKey}/${e.id}`),
        categoryPaths,
        relatedFor(e, entries)
      ),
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
    "\n" +
    ldScripts(
      blogJsonLd({
        description: metaDescription(metaDesc),
        pagePath: canonicalPath,
        headline: e.name,
        datePublished: /^\d{4}-\d{2}-\d{2}/.test(e.publishedDate)
          ? e.publishedDate
          : undefined,
        author: e.author || undefined,
        section: e.category || undefined,
        image: ogImage || undefined,
      })
    ) +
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
    crumbHtml([
      { name: "aisumate", path: "/" },
      { name: e.name, path: canonicalPath },
    ]) +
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

export function blogIndexHtml(posts: BlogEntry[]): string {
  const items = [...posts]
    .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
    .map(post => {
      const date = post.publishedDate
        ? ` <time datetime="${esc(post.publishedDate.slice(0, 10))}">${esc(post.publishedDate.slice(0, 10))}</time>`
        : "";
      const desc = post.desc ? ` — ${esc(post.desc)}` : "";
      return `<li><a href="/blog/${esc(post.slug)}"><strong>${esc(post.name)}</strong></a>${date}${desc}</li>`;
    })
    .join("");
  const ld = ldScript({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Blog — aisumate",
    url: `${SITE_URL}/blog`,
    isPartOf: { "@type": "WebSite", name: "aisumate", url: `${SITE_URL}/` },
  });
  return staticShell({
    title: "Blog — aisumate",
    metaDesc: "Long-form comparisons and reports on AI models and tools.",
    canonicalPath: "/blog",
    body:
      `<p><a href="/">Back to the directory</a></p>` +
      `<h1>Blog</h1>` +
      `<p>Long-form comparisons and reports on AI models and tools.</p>` +
      (items ? `<ul>${items}</ul>` : `<p>No posts are published yet.</p>`),
    head: ld + "\n",
  });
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

function infoHtml(doc: InfoDoc, canonicalPath: string): string {
  const body =
    `<h1>${esc(doc.title)}</h1>` +
    `<p>${linkifyEmail(esc(doc.intro))}</p>` +
    doc.sections
      .map(
        s =>
          `<h2>${esc(s.heading)}</h2>` +
          s.paragraphs.map(p => `<p>${linkifyEmail(esc(p))}</p>`).join("")
      )
      .join("") +
    (doc.links.length
      ? `<p>${doc.links
          .map(l => `<a href="${esc(l.href)}">${esc(l.label)}</a>`)
          .join(" · ")}</p>`
      : "");
  return staticShell({
    title: `${doc.title} — aisumate`,
    metaDesc: doc.intro,
    canonicalPath,
    body,
  });
}

/** The contact address is public copy; make it a mailto in the static twin. */
function linkifyEmail(escaped: string): string {
  const email = "hello@aisumate.com";
  return escaped.replaceAll(email, `<a href="mailto:${email}">${email}</a>`);
}

/* --------------------------------- catalog --------------------------------- */

/** Blog posts for the crawler home page, newest first, each linked by name. */
function blogLinksHtml(posts: BlogEntry[]): string {
  if (!posts.length) return "";
  const items = [...posts]
    .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
    .map(p => {
      const desc = p.desc ? ` — ${esc(metaDescription(p.desc, 160))}` : "";
      const date = p.publishedDate
        ? ` <time datetime="${esc(p.publishedDate.slice(0, 10))}">${esc(p.publishedDate.slice(0, 10))}</time>`
        : "";
      return `<li><a href="/blog/${esc(p.slug)}"><strong>${esc(p.name)}</strong></a>${date}${desc}</li>`;
    })
    .join("");
  return `<section><h2>From the aisumate blog</h2><ul>${items}</ul></section>`;
}

function buildCatalogHtml(
  entries: Entry[],
  roundedTotal: string,
  posts: BlogEntry[],
  categories: DirectoryPageModel[],
  best: DirectoryPageModel[]
): string {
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
  const categoryPath = new Map(categories.map(page => [page.label, page.path]));

  const sections = cats
    .map(cat => {
      const items = byCat
        .get(cat)!
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(e => {
          const href = listingPath({ tableKey: e.tableKey, id: e.id });
          if (!href) return "";
          const desc = e.desc ? ` — ${esc(metaDescription(e.desc, 110))}` : "";
          return `<li><a href="${esc(href)}"><strong>${esc(e.name)}</strong></a>${desc}</li>`;
        })
        .join("");
      const path = categoryPath.get(cat);
      const heading = path
        ? `<h2><a href="${esc(path)}">${esc(cat)}</a></h2>`
        : `<h2>${esc(cat)}</h2>`;
      return `<section>${heading}<ul>${items}</ul></section>`;
    })
    .join("");

  const catNav = categories
    .map(page => `<a href="${esc(page.path)}">${esc(page.label)}</a>`)
    .join("");
  const bestNav = best
    .map(page => `<a href="${esc(page.path)}">${esc(page.h1)}</a>`)
    .join("");

  // Visible directory. Not display:none, not the hidden attribute — crawlers
  // were discounting the old hidden block.
  return (
    `${START}` +
    `<main id="directory">` +
    `<style>${DIRECTORY_CSS}</style>` +
    `<div class="wrap">` +
    `<h1>aisumate — AI Productivity Tools Directory</h1>` +
    // The name is spelled out in plain sentences on purpose: Google corrects
    // "aisumate" to an unrelated word, and text that uses the name as a name
    // is one of the signals that it is one. Keep these sentences true.
    `<p>aisumate (aisumate.com, also written AI Sumate) is a directory of AI tools. We find the tools so you don't have to: browse ${roundedTotal} AI tools, each rated and reviewed by aisumate in English and Spanish.</p>` +
    `<p>aisumate also publishes a weekly AI news roundup and a weekly newsletter of new tools added to the directory. Contact aisumate at hello@aisumate.com.</p>` +
    `<p class="note">Affiliate links may be added to some sites, which provides funding to keep this site alive.</p>` +
    (catNav ? `<h2>Browse by category</h2><nav class="nav" aria-label="Categories">${catNav}</nav>` : "") +
    (bestNav ? `<h2>Best of the directory</h2><nav class="nav" aria-label="Best of">${bestNav}</nav>` : "") +
    blogLinksHtml(posts) +
    `<h2>The aisumate directory, by category</h2>` +
    sections +
    `</div></main>` +
    `${END}`
  );
}

const DIRECTORY_CSS = `
#directory{background:#000;color:#fff;font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.55}
#directory a{color:#ff6b2c}
#directory .wrap{max-width:960px;margin:0 auto;padding:40px 20px 56px}
#directory h1{font-size:32px;letter-spacing:-0.02em;margin:0 0 12px}
#directory h2{font-size:20px;margin:28px 0 8px}
#directory .nav{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 4px}
#directory .nav a{border:1px solid #ff6b2c;border-radius:999px;padding:4px 12px;text-decoration:none;font-size:14px;font-weight:600}
#directory li{margin:4px 0}
#directory .note{color:#a3a3a3;font-size:14px}
`.trim();

/* -------------------------------- llms.txt --------------------------------- */

/**
 * llms.txt — a plain-text map of the site for AI crawlers and assistants
 * (llmstxt.org format: title, summary, then link sections). Individual tool
 * pages are not listed; the sitemap carries those.
 */
function buildLlmsTxt(
  entries: Entry[],
  posts: BlogEntry[],
  categories: DirectoryPageModel[],
  best: DirectoryPageModel[]
): string {
  // One line, and no markdown link syntax: a title containing "](http…)["
  // would otherwise read as a link of ours to AI crawlers that trust this file.
  const line = (s: string) =>
    String(s ?? "")
      .replace(/[[\]()<>]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const out: string[] = [
    "# aisumate",
    "",
    "> aisumate (aisumate.com, also written AI Sumate) is a directory of AI tools. Each listing is rated and reviewed by aisumate in English and Spanish, with pros, cons, cost notes and a verdict.",
    "",
    "The site name is \"aisumate\". It is not related to similarly spelled products.",
    "",
    "## Main pages",
    "",
    `- [Directory](${SITE_URL}/): every tool, grouped by category`,
    `- [Sitemap](${SITE_URL}/sitemap.xml): the URL of every tool page and blog post`,
    `- [Blog](${SITE_URL}/blog): long-form comparisons and reports`,
    `- [About](${SITE_URL}/about)`,
    `- [Contact](${SITE_URL}/contact)`,
    `- [Privacy policy](${SITE_URL}/privacy)`,
    `- [Terms of use](${SITE_URL}/terms)`,
  ];

  if (posts.length) {
    out.push("", "## Blog", "");
    for (const p of [...posts].sort((a, b) =>
      b.publishedDate.localeCompare(a.publishedDate)
    )) {
      const desc = p.desc ? `: ${line(metaDescription(p.desc, 200))}` : "";
      out.push(`- [${line(p.name)}](${SITE_URL}/blog/${p.slug})${desc}`);
    }
  }

  if (categories.length) {
    out.push("", "## Category pages", "");
    for (const page of categories) {
      out.push(
        `- [${line(page.h1)}](${SITE_URL}${page.path}): ${page.listings.length} listings`
      );
    }
  }

  if (best.length) {
    out.push("", "## Best of the directory", "");
    for (const page of best) {
      out.push(`- [${line(page.h1)}](${SITE_URL}${page.path})`);
    }
  }

  if (entries.length) {
    const counts = new Map<string, number>();
    const seen = new Set<string>();
    for (const e of entries) {
      const k = e.name.toLowerCase().trim();
      if (seen.has(k)) continue;
      seen.add(k);
      const cat = e.category || "Other";
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    out.push("", "## Categories", "");
    for (const [cat, n] of Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1]
    )) {
      out.push(`- ${line(cat)}: ${n} listing${n === 1 ? "" : "s"}`);
    }
  }

  out.push(
    "",
    "## How to read the listings",
    "",
    "- Ratings run from 1 (Indie) to 5 (Market Leader). They describe market position and are editorial opinions, not quality scores.",
    "- Pros, cons, cost notes and verdicts are opinions based on research at the time of review. Verify pricing on the tool's own site.",
    "- Some outbound links may be affiliate links, and sponsored listings are marked \"Sponsored\". Neither changes a rating or review.",
    "- Tool pages live at /tool/{table}/{id}; category pages at /category/{slug}; best-of pages at /best/{slug}; blog posts at /blog/{slug}.",
    "",
    "## Contact",
    "",
    "- hello@aisumate.com",
    ""
  );
  return out.join("\n");
}

/* --------------------------------- jsonld ---------------------------------- */

function roundedCount(count: number): string {
  return `${(Math.floor(count / 100) * 100).toLocaleString()}+`;
}

function buildJsonLd(count: number): string {
  const description =
    count > 0
      ? `Discover ${roundedCount(count)} AI productivity tools, rated and reviewed in English and Spanish.`
      : "Discover AI productivity tools, rated and reviewed in English and Spanish.";
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "aisumate",
      alternateName: [
        "AI Sumate",
        "aisumate.com",
        "AI Productivity Tools Directory",
      ],
      url: `${SITE_URL}/`,
      description,
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "aisumate",
      alternateName: ["AI Sumate", "aisumate.com"],
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/aisumate-logo-192.png`,
      email: "hello@aisumate.com",
      description:
        "aisumate is a directory of AI tools, rated and reviewed in English and Spanish.",
    },
  ];
  return (
    `${LD_START}` +
    `<script type="application/ld+json">${JSON.stringify(data)}</script>` +
    `${LD_END}`
  );
}

function toDirectoryListing(e: Entry): DirectoryListing {
  return {
    tableKey: e.tableKey,
    id: e.id,
    name: e.name,
    description: e.desc,
    descriptionEs: "",
    category: e.category,
    rating: e.rating,
    updatedAt: e.updatedAt,
  };
}

function directoryPageHtml(page: DirectoryPageModel): string {
  const items = page.listings
    .map(item => {
      const href = listingPath(item);
      if (!href) return "";
      const stars = item.rating > 0 ? ` <span class="pill">★ ${item.rating}/5</span>` : "";
      const desc = item.description
        ? ` — ${esc(metaDescription(item.description, 140))}`
        : "";
      return `<li><a href="${esc(href)}"><strong>${esc(item.name)}</strong></a>${stars}${desc}</li>`;
    })
    .join("");
  const crumbs: Crumb[] = [
    { name: "aisumate", path: "/" },
    { name: page.h1, path: page.path },
  ];
  const related = page.relatedPath
    ? `<p><a href="${esc(page.relatedPath)}">${esc(page.relatedLabel || page.relatedPath)}</a></p>`
    : "";
  const ld = ldScripts(
    directoryJsonLd({
      name: page.h1,
      description: page.description,
      pagePath: page.path,
      items: page.listings
        .map(item => ({ name: item.name, path: listingPath(item) }))
        .filter(item => item.path),
      breadcrumbs: crumbs,
    })
  );
  const body =
    crumbHtml(crumbs) +
    `<h1>${esc(page.h1)}</h1>` +
    `<p>${esc(page.description)}</p>` +
    related +
    `<ul>${items}</ul>`;
  return staticShell({
    title: page.title,
    metaDesc: page.description,
    canonicalPath: page.path,
    body,
    head: ld + "\n",
  });
}

function writeDirectoryPages(pages: DirectoryPageModel[]): number {
  let written = 0;
  for (const page of pages) {
    if (!/^[a-z0-9-]+$/.test(page.slug)) continue;
    const kind = page.kind;
    const dir = path.join(OUT, "directory-static", kind);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `${page.slug}.html`), directoryPageHtml(page), "utf8");
    written++;
  }
  return written;
}

/* --------------------------------- sitemap --------------------------------- */

function directoryPagesFor(entries: Entry[]): DirectoryPageModel[] {
  if (!entries.length) return [];
  const built = buildDirectoryPages(entries.map(toDirectoryListing));
  return [...built.categories, ...built.best];
}

function buildSitemap(
  entries: Entry[],
  posts: BlogEntry[],
  canonicals: Map<string, string>,
  pages: DirectoryPageModel[] = directoryPagesFor(entries)
): string {
  const toolDates = entries.map(entry => sitemapDate(entry.updatedAt));
  const postDates = posts.map(post => sitemapDate(post.publishedDate));
  const pageDates = pages.map(page => page.lastmod);
  const assembled = assembleSitemap({
    homeLastmod: latestSitemapDate([...toolDates, ...postDates, ...pageDates]),
    legal: [
      { loc: `${SITE_URL}/blog` },
      { loc: `${SITE_URL}/about` },
      { loc: `${SITE_URL}/contact` },
      { loc: `${SITE_URL}/privacy`, lastmod: sitemapDate(PRIVACY.en.updated) },
      { loc: `${SITE_URL}/terms`, lastmod: sitemapDate(TERMS.en.updated) },
    ],
    pages: [
      ...posts.map(post => ({
        loc: `${SITE_URL}/blog/${post.slug}`,
        lastmod: sitemapDate(post.publishedDate),
      })),
      ...pages.map(page => ({
        loc: `${SITE_URL}${page.path}`,
        lastmod: page.lastmod,
      })),
    ],
    tools: entries.map(entry => ({
      loc: `${SITE_URL}${toolPath(entry)}`,
      lastmod: sitemapDate(entry.updatedAt),
      // Duplicate listings canonicalise elsewhere. A segment that would not
      // produce a file is not a live URL either.
      exclude:
        canonicals.has(`${entry.tableKey}/${entry.id}`) ||
        !safeSegment(entry.tableKey) ||
        !safeSegment(entry.id),
    })),
  });
  return buildSitemapXml(assembled);
}

function writeManifest(
  entries: Entry[],
  posts: BlogEntry[],
  pages: DirectoryPageModel[],
  complete: boolean
) {
  const tools = entries
    .map(entry => {
      const table = safeSegment(entry.tableKey);
      const id = safeSegment(entry.id);
      return table && id ? `${table}/${id}` : "";
    })
    .filter(Boolean);
  writeFileSync(
    path.join(OUT, "route-manifest.json"),
    JSON.stringify({
      complete,
      tools,
      blogs: posts.map(post => post.slug),
      categories: pages.filter(page => page.kind === "category").map(page => page.slug),
      best: pages.filter(page => page.kind === "best").map(page => page.slug),
    })
  );
}

/* ----------------------------------- main ---------------------------------- */

/**
 * Bot homepage: the built app shell plus the visible catalogue. The shell keeps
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
  const posts = blogEntries(entries);
  const pages = directoryPagesFor(entries);
  const catalog = buildCatalogHtml(
    entries,
    roundedCount(entries.length),
    posts,
    pages.filter(page => page.kind === "category"),
    pages.filter(page => page.kind === "best")
  );
  return html.replace('<div id="root">', `${catalog}<div id="root">`);
}

/** Remove any previously-injected block so re-runs stay idempotent. */
function strip(html: string, start: string, end: string): string {
  const re = new RegExp(`${start}[\\s\\S]*?${end}`, "g");
  return html.replace(re, "");
}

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
  writeFileSync(
    path.join(OUT, "about.html"),
    infoHtml(ABOUT.en, "/about"),
    "utf8"
  );
  writeFileSync(
    path.join(OUT, "contact.html"),
    infoHtml(CONTACT.en, "/contact"),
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

  // Fetched before the homepage HTML so both shells can link every post.
  const posts = await collectBlog();
  const directoryPages = entries.length
    ? (() => {
        const built = buildDirectoryPages(entries.map(toDirectoryListing));
        return [...built.categories, ...built.best];
      })()
    : [];
  const categories = directoryPages.filter(page => page.kind === "category");
  const best = directoryPages.filter(page => page.kind === "best");
  const categoryPaths = new Map(categories.map(page => [page.label, page.path]));
  const catalog = entries.length
    ? buildCatalogHtml(entries, roundedCount(entries.length), posts, categories, best)
    : "";

  // app.html — human shell. The catalogue is in <noscript> so a browser with
  // JavaScript still gets the app, and one without it gets the same links.
  const humanHtml = shell.replace("</head>", `${jsonld}</head>`);
  const humanDocument = catalog
    ? humanHtml.replace(
        '<div id="root">',
        `<noscript>${catalog}</noscript><div id="root">`
      )
    : humanHtml;
  writeFileSync(APP_HTML, humanDocument, "utf8");
  writeFileSync(
    path.resolve(process.cwd(), "api/app-shell.html"),
    humanDocument,
    "utf8"
  );

  // seo.html — the same catalogue, visible, for crawlers.
  const botHtml = catalog
    ? humanHtml.replace('<div id="root">', `${catalog}<div id="root">`)
    : humanHtml;
  writeFileSync(SEO_HTML, botHtml, "utf8");

  writeFileSync(
    path.join(OUT, "llms.txt"),
    buildLlmsTxt(entries, posts, categories, best),
    "utf8"
  );

  const blogPages = writeBlogPages(posts);
  const directoryCount = writeDirectoryPages(directoryPages);
  let toolPages = 0;
  const canonicals = canonicalMap(entries);
  const sitemapUrls = entries.length
    ? entries.length -
      canonicals.size +
      posts.length +
      directoryPages.length +
      5
    : 0;
  if (entries.length) {
    toolPages = writeToolPages(entries, canonicals, categoryPaths);
    // Generate once so a broken sitemap fails the build. The file itself is
    // deleted below: a /sitemap.xml on disk is served before rewrites and
    // would freeze the live route until the next deploy.
    const xml = buildSitemap(entries, posts, canonicals, directoryPages);
    if (!xml.includes(`${SITE_URL}/</loc>`)) {
      throw new Error("[prerender] sitemap generator returned no home URL");
    }
  }
  writeManifest(entries, posts, directoryPages, entries.length > 0);
  const sitemapFile = path.join(OUT, "sitemap.xml");
  if (existsSync(sitemapFile)) rmSync(sitemapFile);
  // Home, tool, and blog crawler HTML is served live. Category pages stay
  // as directory-static files because those routes are still rewritten there.
  rmSync(path.join(OUT, "seo.html"), { force: true });
  rmSync(path.join(OUT, "tools-static"), { recursive: true, force: true });
  rmSync(path.join(OUT, "blog-static"), { recursive: true, force: true });

  if (existsSync(INDEX_HTML)) rmSync(INDEX_HTML);

  console.log(
    `[prerender] app.html ${kb(humanDocument)} KB · ` +
      `catalogue HTML ${kb(botHtml)} KB (not shipped) · ` +
      `${toolPages} tool pages (${canonicals.size} canonicalised to a duplicate, not shipped) · ` +
      `${blogPages} blog pages (not shipped) · ${directoryCount} directory pages · ` +
      `sitemap live (${sitemapUrls ? `${sitemapUrls} URLs` : "no catalogue at build"}) · ` +
      `about/contact/privacy/terms static · llms.txt · removed index.html.`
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
