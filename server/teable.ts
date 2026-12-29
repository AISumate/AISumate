import { ENV } from "./_core/env";
import { delay, staggeredAll } from "./_core/batch";
import { isPlaceholderValue, validHttpUrl } from "@shared/reviewSanitize";
import { proxyImg } from "./imgProxy";

/**
 * Teable API integration module.
 * All calls to Teable happen server-side so the API key is never exposed to the client.
 */

export interface TeableRecord {
  id: string;
  name: string;
  fields: Record<string, unknown>;
  createdTime?: string;
  lastModifiedTime?: string;
}

export interface TeableField {
  id: string;
  name: string;
  type: string;
  description?: string;
}

// --- Type definitions for each data source ---

/** Verified review fields shared by all content tables (Data Flags are internal-only and never surfaced). */
export interface ReviewFields {
  prosEn: string;
  consEn: string;
  costEn: string;
  verdictEn: string;
  prosEs: string;
  consEs: string;
  costEs: string;
  verdictEs: string;
  /** "high" | "medium" | "low" | "" */
  reviewConfidence: string;
}

/**
 * Duncan's hand-written personal review of one tool — the "Blog Title/Post"
 * columns added to the 18 product tables on 2026-08-31. Distinct from
 * ReviewFields, which is the generated Pros/Cons/Cost/Verdict: this is first-
 * person context on a tool he has actually used. Empty on almost every record.
 */
export interface ToolReviewPost {
  blogTitleEn: string;
  blogTitleEs: string;
  blogPostEn: string;
  /** Empty until a Spanish review is written — the client falls back to blogPostEn. */
  blogPostEs: string;
  /**
   * The "Review Published" checkbox. Reviews are written straight into Teable,
   * so without this an unfinished draft would be public from the first
   * keystroke. Unticked reviews are withheld from the payload entirely — the
   * text never reaches the browser, so it can't be read from the network tab.
   */
  reviewPublished: boolean;
}

export interface AiTool extends ReviewFields, ToolReviewPost {
  id: string;
  name: string;
  descriptionEn: string;
  descriptionEs: string;
  category: string;
  url: string;
  affiliateUrl: string;
  iconUrl: string;
  isAffiliate: boolean;
  rating: number;
  isNew: boolean;
  /** Source-record timestamp (lastModifiedTime, else createdTime) for sitemap lastmod. */
  updatedAt?: string;
  /** Curated landing-page gallery — see GenericTool.images. */
  images?: string[];
  /** "AI-first" | "AI-enabled" | "General" | "Resource" | "" — see GenericTool.aiRelevance. */
  aiRelevance: string;
  /** The "Sponsored" checkbox — paid placement, always rendered with a visible badge. */
  sponsored: boolean;
}

export interface GithubRepo {
  id: string;
  name: string;
  repoUrl: string;
  description: string;
  descriptionEn: string;
  descriptionEs: string;
  owner: string;
  language: string;
  stars: number;
  forks: number;
  status: string;
  rating: number;
  isNew: boolean;
  /** Source-record timestamp (lastModifiedTime, else createdTime) for sitemap lastmod. */
  updatedAt?: string;
}

export interface WeeklyViralRepo extends ReviewFields {
  id: string;
  name: string;
  repoUrl: string;
  description: string;
  descriptionEn: string;
  descriptionEs: string;
  owner: string;
  language: string;
  stars: number;
  forks: number;
  starsThisWeek: number;
  weeklyRank: number;
  weekEnding: string;
  whyViral: string;
  iconUrl: string;
  rating: number;
  /** Source-record timestamp (lastModifiedTime, else createdTime) for sitemap lastmod. */
  updatedAt?: string;
}

export interface LlmModel extends ReviewFields, ToolReviewPost {
  id: string;
  name: string;
  summaryEn: string;
  summaryEs: string;
  providerType: string;
  url: string;
  affiliateUrl: string;
  iconUrl: string;
  isAffiliate: boolean;
  rating: number;
  isNew: boolean;
  /** Source-record timestamp (lastModifiedTime, else createdTime) for sitemap lastmod. */
  updatedAt?: string;
  /** Curated landing-page gallery — see GenericTool.images. */
  images?: string[];
  /** "AI-first" | "AI-enabled" | "General" | "Resource" | "" — see GenericTool.aiRelevance. */
  aiRelevance: string;
  /** The "Sponsored" checkbox — paid placement, always rendered with a visible badge. */
  sponsored: boolean;
}

export interface LtdDeal extends ReviewFields {
  id: string;
  name: string;
  website: string;
  summaryEn: string;
  summaryEs: string;
  dealUrl: string;
  platform: string;
  status: string;
  iconUrl: string;
  rating: number;
  isNew: boolean;
}

export interface GenericTool extends ReviewFields, ToolReviewPost {
  id: string;
  name: string;
  descriptionEn: string;
  descriptionEs: string;
  url: string;
  affiliateUrl: string;
  iconUrl: string;
  category: string;
  isAffiliate: boolean;
  rating: number;
  isNew: boolean;
  /** Source-record timestamp (lastModifiedTime, else createdTime) for sitemap lastmod. */
  updatedAt?: string;
  /**
   * Content-language flags (currently only populated on AI Influencers via
   * its "English"/"Spanish" checkbox columns) — the CHANNEL's own broadcast
   * language, independent of the site's EN/ES UI toggle which still governs
   * which of descriptionEn/descriptionEs is shown.
   */
  isEnglishContent: boolean;
  isSpanishContent: boolean;
  /**
   * Curated gallery for the tool landing page - from an optional Images
   * column (one image URL per line; whitespace-separated also accepted).
   * Empty until the column exists in Teable; the landing page then prefers
   * these over the automatic homepage screenshot.
   */
  images?: string[];
  /**
   * Honest AI-relevance label from the classification audit (2026-08-31):
   * "AI-first" | "AI-enabled" | "General" | "Resource" | "" (unclassified).
   * The client shows a badge for the first two and an "AI only" filter.
   */
  aiRelevance: string;
  /** The "Sponsored" checkbox — paid placement, always rendered with a visible badge. */
  sponsored: boolean;
  /** Popularity metric (currently only populated on AI Influencers via its "Subscribers" column). */
  popularity: number;
  /** Curated rank (currently only populated on AI Influencers and Sumate Top Recommendations via their "Rank" column). */
  rank: number;
  /** Blog-post fields (currently only populated on AI Media). */
  slug: string;
  bodyEn: string;
  /** Empty until a "Body - ES" column exists in Teable — client falls back to bodyEn. */
  bodyEs: string;
  author: string;
  tags: string[];
  readingTimeMinutes: number;
  publishedDate: string;
}

// --- Cache with stale-on-error ---

type CachedData<T> = {
  data: T[];
  timestamp: number;
};

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const caches = new Map<string, CachedData<unknown>>();

/**
 * Serve fresh cache when valid; otherwise fetch. If the fetch fails and we
 * hold stale data, serve the stale data instead of caching an empty result —
 * a Teable outage must never blank the site for the TTL window.
 */
async function withCache<T>(
  key: string,
  fetcher: () => Promise<T[]>
): Promise<T[]> {
  const cached = caches.get(key) as CachedData<T> | undefined;
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }
  try {
    const data = await fetcher();
    caches.set(key, { data, timestamp: Date.now() });
    return data;
  } catch (error) {
    console.error(
      `[Teable] Fetch failed for "${key}"${cached ? " — serving stale cache" : ""}:`,
      error
    );
    return cached ? cached.data : [];
  }
}

// --- Field helpers ---

function str(f: Record<string, unknown>, key: string): string {
  const v = f[key];
  if (v === null || v === undefined) return "";
  return String(v);
}

/** Like str(), but placeholder values ("Unknown", "N/A", …) are treated as empty. */
function cleanStr(f: Record<string, unknown>, key: string): string {
  const v = str(f, key);
  return isPlaceholderValue(v) ? "" : v;
}

/** Only real http(s) URLs pass — "Unknown"/"N/A" in a URL cell must not become a link. */
const validUrl = validHttpUrl;

/**
 * Curated gallery URLs from the optional "Images" column — one URL per line
 * (any whitespace separates). Shared by every mapper so the three tables that
 * support a gallery can't drift apart.
 */
function imageUrls(f: Record<string, unknown>): string[] {
  // Capped so one over-filled cell can't bloat the table's JSON for every
  // client — the landing page shows 6, the crawler twin uses the first.
  // Proxied so visitors load them from our own origin (CDN-cached, private).
  return str(f, "Images")
    .split(/\s+/)
    .map(validUrl)
    .filter(Boolean)
    .slice(0, 12)
    .map(proxyImg);
}

/**
 * The personal-review columns. Shared by every mapper so the tables can't
 * drift; cleanStr keeps "N/A"-style placeholders from becoming a review.
 */
function blogPostFields(f: Record<string, unknown>): ToolReviewPost {
  const published = bool(f, "Review Published");
  if (!published) {
    return {
      blogTitleEn: "",
      blogTitleEs: "",
      blogPostEn: "",
      blogPostEs: "",
      reviewPublished: false,
    };
  }
  return {
    blogTitleEn: cleanStr(f, "Blog Title - EN"),
    blogTitleEs: cleanStr(f, "Blog Title - ES"),
    blogPostEn: cleanStr(f, "Blog Post - EN"),
    blogPostEs: cleanStr(f, "Blog Post - ES"),
    reviewPublished: true,
  };
}

function num(f: Record<string, unknown>, key: string): number {
  const v = f[key];
  if (v === null || v === undefined) return 0;
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

function bool(f: Record<string, unknown>, key: string): boolean {
  const v = f[key];
  if (v === null || v === undefined) return false;
  const s = String(v).toLowerCase().trim();
  return s === "true" || s === "1" || s === "yes";
}

/** Try multiple possible field name variants for logo URL */
function logoUrl(f: Record<string, unknown>): string {
  return validUrl(
    str(f, "LogoUrl") ||
      str(f, "LogoURL") ||
      str(f, "Logo Url") ||
      str(f, "Logo URL") ||
      ""
  );
}

/** Try multiple possible field name variants for affiliate URL */
function affiliateUrl(f: Record<string, unknown>): string {
  return validUrl(
    str(f, "AffiliateUrl") ||
      str(f, "AffiliateURL") ||
      str(f, "Affiliate URL") ||
      str(f, "Affiliate Url") ||
      ""
  );
}

/** Try multiple possible field name variants for outbound URL */
function outboundUrl(f: Record<string, unknown>): string {
  return validUrl(
    str(f, "OutboundUrl") ||
      str(f, "Outbound URL") ||
      str(f, "Website") ||
      str(f, "Repository URL") ||
      str(f, "URL") ||
      ""
  );
}

/**
 * Derive a favicon URL from a tool's website so no logo has to be curated by
 * hand. Google's favicon service resolves icons for any registered domain.
 */
export function deriveFaviconUrl(siteUrl: string): string {
  if (!siteUrl) return "";
  try {
    const { hostname } = new URL(siteUrl);
    if (!hostname) return "";
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`;
  } catch {
    return "";
  }
}

/** Manually curated logo wins; otherwise fall back to the site's favicon. */
function iconUrlFor(f: Record<string, unknown>, siteUrl: string): string {
  // Proxied so visitors load icons from our own origin (CDN-cached, private).
  return proxyImg(logoUrl(f) || deriveFaviconUrl(siteUrl));
}

/**
 * Records flagged `Review Status = Quarantine` (identity/URL under review)
 * never reach the public site — same idea as the AI Media "Published" gate.
 */
function notQuarantined(r: TeableRecord): boolean {
  return str(r.fields ?? {}, "Review Status") !== "Quarantine";
}

/** Map the verified review columns. Data Flags stay server-side by design. */
function reviewFields(f: Record<string, unknown>): ReviewFields {
  return {
    prosEn: cleanStr(f, "Pros - EN"),
    consEn: cleanStr(f, "Cons - EN"),
    costEn: cleanStr(f, "Cost - EN"),
    verdictEn: cleanStr(f, "Verdict - EN"),
    prosEs: cleanStr(f, "Pros - ES"),
    consEs: cleanStr(f, "Cons - ES"),
    costEs: cleanStr(f, "Cost - ES"),
    verdictEs: cleanStr(f, "Verdict - ES"),
    reviewConfidence: str(f, "Review Confidence").toLowerCase().trim(),
  };
}

const NEW_BADGE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** When the record last changed, for sitemap lastmod. Not a content field. */
function recordStamp(record: TeableRecord): string {
  return record.lastModifiedTime || record.createdTime || "";
}

/**
 * Check if a Teable record was created within the "New" badge window.
 * Teable's own createdTime is the source of truth — the InputDate field was
 * once bulk-stamped across whole tables, so it's only a last-resort fallback.
 */
function isNewRecord(record: TeableRecord): boolean {
  const inputDate =
    str(record.fields, "InputDate") ||
    str(record.fields, "Input Date") ||
    str(record.fields, "inputDate");
  const createdTime =
    record.createdTime ||
    str(record.fields, "Created Time") ||
    str(record.fields, "Created") ||
    str(record.fields, "Date Added") ||
    str(record.fields, "Date Created") ||
    inputDate;
  if (!createdTime) return false;
  const created = new Date(createdTime).getTime();
  if (isNaN(created)) return false;
  return Date.now() - created < NEW_BADGE_WINDOW_MS;
}

// --- Fetching ---

/** Retry a fetch with exponential backoff on 429 responses. */
// Teable rate-limits bursts with 429 AND, under heavier concurrency (e.g. a
// cold serverless instance fetching all ~24 tables at once), 503. Retry both,
// plus transient 502/504, honouring Retry-After when present. Without this a
// single rate-limited response bubbles up as a thrown error and the section
// renders empty.
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 5
): Promise<Response> {
  let lastResponse: Response | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, options);
    if (!RETRYABLE_STATUS.has(response.status)) return response;
    lastResponse = response;
    if (attempt === maxRetries) break;
    // Prefer the server's Retry-After (seconds) if it sent one; else exponential backoff.
    const retryAfter = Number(response.headers.get("retry-after"));
    const backoffMs =
      Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 8000)
        : Math.min(500 * Math.pow(2, attempt), 8000);
    console.warn(
      `[Teable] ${response.status}, retrying in ${backoffMs}ms (attempt ${attempt + 1}/${maxRetries + 1}) for ${url}`
    );
    await delay(backoffMs);
  }
  return lastResponse!;
}

/**
 * Fetch every record of a table, paginating past the 1000-record limit.
 * Throws on failure so callers can distinguish "empty table" from "Teable is
 * down" — withCache relies on this to serve stale data instead of caching [].
 */
async function fetchAllRecords(tableId: string): Promise<TeableRecord[]> {
  const apiUrl = ENV.teableApiUrl;
  const apiKey = ENV.teableApiKey;

  if (!apiUrl || !tableId || !apiKey) {
    console.warn("[Teable] Missing configuration for table:", tableId);
    return [];
  }

  const allRecords: TeableRecord[] = [];
  // Teable caps personal access tokens at 100 records per request and answers
  // 400 above that, which emptied every list on the site (2026-12-12).
  const pageSize = 100;
  let skip = 0;
  let hasMore = true;

  while (hasMore) {
    const url = `${apiUrl}/table/${tableId}/record?take=${pageSize}&skip=${skip}&fieldKeyType=name&cellFormat=text`;
    const response = await fetchWithRetry(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Teable API returned ${response.status} for table ${tableId}`
      );
    }

    const data = (await response.json()) as {
      records: (TeableRecord & {
        createdTime?: string;
        fields: Record<string, unknown>;
      })[];
    };
    const records: TeableRecord[] = (data.records ?? []).map(r => ({
      id: r.id,
      name: r.name,
      fields: r.fields,
      createdTime: r.createdTime,
      lastModifiedTime: r.lastModifiedTime,
    }));
    allRecords.push(...records);

    if (records.length < pageSize) {
      hasMore = false;
    } else {
      skip += pageSize;
    }
  }

  return allRecords;
}

// --- Generic tool tables (identical schema, one mapper) ---

function mapGenericTool(record: TeableRecord): GenericTool {
  const f = record.fields ?? {};
  const out = outboundUrl(f);
  return {
    id: record.id,
    name: str(f, "Name") || record.name || "Untitled",
    descriptionEn: cleanStr(f, "Summary - EN") || cleanStr(f, "Summary"),
    descriptionEs: cleanStr(f, "Summary - ES") || cleanStr(f, "Summary"),
    url: out,
    affiliateUrl: affiliateUrl(f),
    iconUrl: iconUrlFor(f, out),
    category: cleanStr(f, "Category"),
    isAffiliate: bool(f, "Affiliate"),
    rating: num(f, "Rating 1-5"),
    isNew: isNewRecord(record),
    updatedAt: recordStamp(record),
    images: imageUrls(f),
    aiRelevance: cleanStr(f, "AI Relevance"),
    sponsored: bool(f, "Sponsored"),
    ...blogPostFields(f),
    isEnglishContent: bool(f, "English"),
    isSpanishContent: bool(f, "Spanish"),
    popularity: num(f, "Subscribers"),
    rank: num(f, "Rank"),
    slug: cleanStr(f, "Slug"),
    bodyEn: cleanStr(f, "Body - EN"),
    bodyEs: cleanStr(f, "Body - ES"),
    author: cleanStr(f, "Author"),
    tags: str(f, "Tags")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean),
    readingTimeMinutes: num(f, "Reading Time"),
    publishedDate: normalizeDate(f["InputDate"]),
    ...reviewFields(f),
  };
}

/**
 * Registry of all generic tool tables. Adding a new section is one line here
 * (plus its env var); the fetcher, router, global search, and total count all
 * derive from this list.
 */
export const GENERIC_TABLES = [
  {
    key: "videoImage",
    label: "Video & Image",
    tableId: () => ENV.teableVideoImageTableId,
  },
  {
    key: "musicVoice",
    label: "Music & Voice",
    tableId: () => ENV.teableMusicVoiceTableId,
  },
  {
    key: "chatbots",
    label: "Chatbots & Agents",
    tableId: () => ENV.teableChatbotsTableId,
  },
  {
    key: "freeApis",
    label: "Free APIs",
    tableId: () => ENV.teableFreeApisTableId,
  },
  {
    key: "freeLlmIde",
    label: "Free LLM & IDE",
    tableId: () => ENV.teableFreeLlmIdeTableId,
  },
  {
    key: "vibeCoding",
    label: "Vibe Coding",
    tableId: () => ENV.teableVibeCodingTableId,
  },
  {
    key: "designerTools",
    label: "Designer Tools",
    tableId: () => ENV.teableDesignerToolsTableId,
  },
  {
    key: "aiInfra",
    label: "AI Infrastructure",
    tableId: () => ENV.teableAiInfraTableId,
  },
  {
    key: "hardware",
    label: "Hardware & Computers",
    tableId: () => ENV.teableHardwareTableId,
  },
  {
    key: "testingTools",
    label: "Testing Tools",
    tableId: () => ENV.teableTestingToolsTableId,
  },
  {
    key: "aiSecurity",
    label: "AI Security",
    tableId: () => ENV.teableAiSecurityTableId,
  },
  {
    key: "businessProductivity",
    label: "Business Productivity",
    tableId: () => ENV.teableBusinessProductivityTableId,
  },
  {
    key: "mcpProviders",
    label: "MCP Providers",
    tableId: () => ENV.teableMcpProvidersTableId,
  },
  {
    key: "vpsCloud",
    label: "VPS & Cloud",
    tableId: () => ENV.teableVpsCloudTableId,
  },
  {
    key: "aiMedia",
    label: "AI Media",
    tableId: () => ENV.teableAiMediaTableId,
  },
  {
    key: "aiInfluencers",
    label: "AI Influencers",
    tableId: () => ENV.teableAiInfluencersTableId,
  },
  {
    key: "aiSites",
    label: "AI Sites",
    tableId: () => ENV.teableAiSitesTableId,
  },
  {
    key: "aiDiscord",
    label: "AI Discord",
    tableId: () => ENV.teableAiDiscordTableId,
  },
  {
    key: "auSeoTools",
    label: "AU SEO Tools",
    tableId: () => ENV.teableAuSeoToolsTableId,
  },
  {
    key: "sumateTopRecommendations",
    label: "Sumate Top Recommendations",
    tableId: () => ENV.teableSumateTopRecommendationsTableId,
  },
  {
    key: "thisWeeksAiPicks",
    label: "This Week's AI Picks",
    tableId: () => ENV.teableThisWeeksAiPicksTableId,
  },
] as const;

export type GenericTableKey = (typeof GENERIC_TABLES)[number]["key"];

export async function fetchGenericTools(
  key: GenericTableKey
): Promise<GenericTool[]> {
  const table = GENERIC_TABLES.find(t => t.key === key);
  if (!table) return [];
  return withCache(key, async () => {
    const records = await fetchAllRecords(table.tableId());
    // "Published" (currently only on AI Media) gates drafts from the public site;
    // a no-op filter on every other table, which never has this column.
    const tools = records
      .filter(
        r => r.fields["Published"] === undefined || bool(r.fields, "Published")
      )
      .filter(notQuarantined)
      .map(mapGenericTool);
    tools.sort((a, b) => a.name.localeCompare(b.name));
    return tools;
  });
}

// Named fetchers kept as the stable public API (routers and tests use them).
export const fetchVideoImageTools = () => fetchGenericTools("videoImage");
export const fetchMusicVoiceTools = () => fetchGenericTools("musicVoice");
export const fetchChatbotsTools = () => fetchGenericTools("chatbots");
export const fetchFreeApisTools = () => fetchGenericTools("freeApis");
export const fetchFreeLlmIdeTools = () => fetchGenericTools("freeLlmIde");
export const fetchVibeCodingTools = () => fetchGenericTools("vibeCoding");
export const fetchDesignerTools = () => fetchGenericTools("designerTools");
export const fetchAiInfraTools = () => fetchGenericTools("aiInfra");
export const fetchHardwareTools = () => fetchGenericTools("hardware");
export const fetchTestingTools = () => fetchGenericTools("testingTools");
export const fetchAiSecurityTools = () => fetchGenericTools("aiSecurity");
export const fetchBusinessProductivityTools = () =>
  fetchGenericTools("businessProductivity");
export const fetchMcpProvidersTools = () => fetchGenericTools("mcpProviders");
export const fetchVpsCloudTools = () => fetchGenericTools("vpsCloud");
export const fetchAiMediaTools = () => fetchGenericTools("aiMedia");
export const fetchAiInfluencersTools = () => fetchGenericTools("aiInfluencers");
export const fetchAiSitesTools = () => fetchGenericTools("aiSites");
export const fetchAiDiscordTools = () => fetchGenericTools("aiDiscord");
export const fetchAuSeoTools = () => fetchGenericTools("auSeoTools");
export const fetchSumateTopRecommendations = () =>
  fetchGenericTools("sumateTopRecommendations");
export const fetchThisWeeksAiPicks = () =>
  fetchGenericTools("thisWeeksAiPicks");

// --- Tools (main table) ---

export async function fetchAllTools(): Promise<AiTool[]> {
  return withCache("tools", async () => {
    const records = await fetchAllRecords(ENV.teableTableId);
    const tools = records.filter(notQuarantined).map(record => {
      const f = record.fields ?? {};
      const out = outboundUrl(f);
      return {
        id: record.id,
        name: str(f, "Name") || record.name || "Untitled",
        descriptionEn: cleanStr(f, "Summary - EN") || cleanStr(f, "Summary"),
        descriptionEs: cleanStr(f, "Summary - ES") || cleanStr(f, "Summary"),
        category: cleanStr(f, "Category"),
        url: out,
        affiliateUrl: affiliateUrl(f),
        iconUrl: iconUrlFor(f, out),
        isAffiliate: bool(f, "Affiliate"),
        rating: num(f, "Rating 1-5"),
        isNew: isNewRecord(record),
        updatedAt: recordStamp(record),
        images: imageUrls(f),
        aiRelevance: cleanStr(f, "AI Relevance"),
        sponsored: bool(f, "Sponsored"),
        ...blogPostFields(f),
        ...reviewFields(f),
      };
    });
    tools.sort((a, b) => a.name.localeCompare(b.name));
    return tools;
  });
}

// --- GitHub Repos ---

export async function fetchGithubRepos(): Promise<GithubRepo[]> {
  return withCache("github", async () => {
    const records = await fetchAllRecords(ENV.teableGithubTableId);
    const repos = records.map(record => {
      const f = record.fields ?? {};
      return {
        id: record.id,
        name: str(f, "Name") || record.name || "Untitled",
        repoUrl: validUrl(str(f, "Repository URL")),
        description: cleanStr(f, "Description"),
        descriptionEn:
          cleanStr(f, "Summary - EN") || cleanStr(f, "Description"),
        descriptionEs:
          cleanStr(f, "Summary - ES") || cleanStr(f, "Description"),
        owner: str(f, "Owner"),
        language: cleanStr(f, "Language"),
        stars: num(f, "Stars"),
        forks: num(f, "Forks"),
        status: cleanStr(f, "Status"),
        rating: num(f, "Rating 1-5"),
        isNew: isNewRecord(record),
        updatedAt: recordStamp(record),
      };
    });
    repos.sort((a, b) => b.stars - a.stars);
    return repos;
  });
}

// --- Weekly Viral GitHub Repos (curated trending highlight, refreshed weekly) ---

export async function fetchWeeklyViralGithubRepos(): Promise<
  WeeklyViralRepo[]
> {
  return withCache("weeklyViralGithub", async () => {
    const records = await fetchAllRecords(ENV.teableWeeklyViralGithubTableId);
    const repos = records.map(record => {
      const f = record.fields ?? {};
      const repoUrl = validUrl(str(f, "Repository URL"));
      const description = cleanStr(f, "Description");
      return {
        id: record.id,
        name: str(f, "Name") || record.name || "Untitled",
        repoUrl,
        description,
        descriptionEn: cleanStr(f, "Summary - EN") || description,
        descriptionEs: cleanStr(f, "Summary - ES") || description,
        owner: str(f, "Owner"),
        language: cleanStr(f, "Language"),
        stars: num(f, "Stars"),
        forks: num(f, "Forks"),
        starsThisWeek: num(f, "Stars This Week"),
        weeklyRank: num(f, "Weekly Rank"),
        weekEnding: normalizeDate(f["Week Ending"]),
        whyViral: cleanStr(f, "Why Viral"),
        iconUrl: iconUrlFor(f, repoUrl),
        rating: num(f, "Rating 1-5"),
        updatedAt: recordStamp(record),
        ...reviewFields(f),
      };
    });
    // Latest Week Ending first (missing dates last), then Weekly Rank
    // ascending (1 = most viral; unranked rows sink to the bottom).
    repos.sort((a, b) => {
      const aWeek = a.weekEnding || "";
      const bWeek = b.weekEnding || "";
      if (aWeek !== bWeek) {
        if (!aWeek) return 1;
        if (!bWeek) return -1;
        return aWeek < bWeek ? 1 : -1;
      }
      const ar = a.weeklyRank || Infinity;
      const br = b.weeklyRank || Infinity;
      return ar !== br ? ar - br : b.starsThisWeek - a.starsThisWeek;
    });
    return repos;
  });
}

// --- LLMs ---

export async function fetchLlmModels(): Promise<LlmModel[]> {
  return withCache("llms", async () => {
    const records = await fetchAllRecords(ENV.teableLlmTableId);
    const models = records.filter(notQuarantined).map(record => {
      const f = record.fields ?? {};
      const out = outboundUrl(f);
      return {
        id: record.id,
        name: str(f, "Name") || record.name || "Untitled",
        summaryEn: cleanStr(f, "Summary - EN") || cleanStr(f, "Summary"),
        summaryEs: cleanStr(f, "Summary - ES") || cleanStr(f, "Summary"),
        providerType: cleanStr(f, "Provider Type"),
        url: out,
        affiliateUrl: affiliateUrl(f),
        iconUrl: iconUrlFor(f, out),
        isAffiliate: bool(f, "Affiliate"),
        rating: num(f, "Rating 1-5"),
        isNew: isNewRecord(record),
        updatedAt: recordStamp(record),
        images: imageUrls(f),
        aiRelevance: cleanStr(f, "AI Relevance"),
        sponsored: bool(f, "Sponsored"),
        ...blogPostFields(f),
        ...reviewFields(f),
      };
    });
    models.sort((a, b) => a.name.localeCompare(b.name));
    return models;
  });
}

// --- Date helper ---

/** Normalize Teable date cells (text, ISO, or epoch ms) to an ISO string. */
function normalizeDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === "") return "";
  const asNumber = Number(raw);
  const date =
    !isNaN(asNumber) && asNumber > 0
      ? new Date(asNumber)
      : new Date(String(raw));
  if (isNaN(date.getTime())) return "";
  return date.toISOString();
}

// --- LTDs (Lifetime Deals) ---

export async function fetchLtdDeals(): Promise<LtdDeal[]> {
  return withCache("ltds", async () => {
    const records = await fetchAllRecords(ENV.teableLtdTableId);
    const deals = records.map(record => {
      const f = record.fields ?? {};
      const website = validUrl(str(f, "Website"));
      return {
        id: record.id,
        name: str(f, "Name") || record.name || "Untitled",
        website,
        summaryEn: cleanStr(f, "Summary - EN") || cleanStr(f, "Summary"),
        summaryEs: cleanStr(f, "Summary - ES") || cleanStr(f, "Summary"),
        dealUrl: validUrl(str(f, "Deal URL")),
        platform: cleanStr(f, "Platform"),
        status: cleanStr(f, "Status"),
        iconUrl: iconUrlFor(f, website),
        rating: num(f, "Rating 1-5"),
        isNew: isNewRecord(record),
        ...reviewFields(f),
      };
    });
    deals.sort((a, b) => a.name.localeCompare(b.name));
    return deals;
  });
}

// --- Total count across all tables ---

export async function fetchTotalToolCount(): Promise<number> {
  const tasks: (() => Promise<{ length: number }>)[] = [
    () => fetchAllTools(),
    () => fetchGithubRepos(),
    () => fetchWeeklyViralGithubRepos(),
    () => fetchLlmModels(),
    // LTDs intentionally excluded — the LTDs tab is hidden from the site for now.
    // "This Week's AI Picks" is also excluded: it re-lists tools that already
    // live in the other tables (a curated shortlist, not new inventory), so
    // counting it would inflate the headline "tools indexed" figure.
    ...GENERIC_TABLES.filter(t => t.key !== "thisWeeksAiPicks").map(
      t => () => fetchGenericTools(t.key)
    ),
  ];
  const results = await staggeredAll(tasks, 3, 200);
  return results.reduce((sum, arr) => sum + arr.length, 0);
}

// --- Fields metadata (diagnostics, server-side use only) ---

export async function fetchTableFields(): Promise<TeableField[]> {
  const apiUrl = ENV.teableApiUrl;
  const tableId = ENV.teableTableId;
  const apiKey = ENV.teableApiKey;

  if (!apiUrl || !tableId || !apiKey) {
    return [];
  }

  try {
    const url = `${apiUrl}/table/${tableId}/field`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      console.error(`[Teable] Fields API returned ${response.status}`);
      return [];
    }

    const data = (await response.json()) as TeableField[];
    return data ?? [];
  } catch (error) {
    console.error("[Teable] Failed to fetch fields:", error);
    return [];
  }
}
