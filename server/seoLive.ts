import { timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Express, Request, Response } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { getCache, invalidateByTag } from "@vercel/functions";
import {
  SEO_SOURCE_KEYS,
  blogEntries,
  blogIndexHtml,
  blogPageHtml,
  buildSitemap,
  canonicalMap,
  categoryPathMap,
  collectSource,
  relatedForLive,
  renderBotHome,
  toolPageHtml,
  type BlogEntry,
  type Entry,
} from "../scripts/prerender";

/**
 * Crawler HTML and the sitemap.
 *
 * scripts/prerender.ts used to be the only place those were built, and Vercel
 * served the files until the next deploy. Visitors never noticed: their routes
 * hit the SPA, which reads Teable. Crawlers were rewritten at static files, so
 * a new blog post 404'd, a new tool stayed out of the sitemap, and a removed
 * or quarantined tool stayed listed.
 *
 * The same builders run here. Each table is cached for an hour (runtime cache
 * on Vercel, so a crawl does not refetch Teable per URL). CDN headers hold the
 * rendered response for the same hour. A removed row drops out on the next
 * refresh because the sitemap is rebuilt from the current fetch, and the
 * fetchers already drop quarantined and unpublished rows.
 *
 * POST /api/seo/revalidate is optional. The hour expires on its own.
 */

export const SEO_FRESH_SECONDS = 3600;
const SEO_MISS_SECONDS = 60;
const SEO_CHUNK_BYTES = 1_500_000;
const CATALOGUE_TAG = "seo-catalogue";
const CDN_TAG = "seo";
const NOT_FOUND_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Not found</title></head><body><p>Not found</p></body></html>';

export type SeoCache = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
};

export type SeoRuntimeOptions = {
  now?: () => number;
  freshSeconds?: number;
  cache?: SeoCache;
  loadTable?: (key: string) => Promise<Entry[]>;
  sourceKeys?: readonly string[];
  readShell?: () => Promise<string>;
  revalidateSecret?: string;
  purgeCdn?: () => Promise<void>;
};

type TableSnapshot = {
  entries: Entry[];
  fetchedAt: number;
  stale: boolean;
};

type Catalogue = {
  entries: Entry[];
  posts: BlogEntry[];
  fetchedAt: number;
  stale: boolean;
};

type TableMeta = {
  chunks: number;
  fetchedAt: number;
};

export function chunkItems<T>(items: T[], maxBytes: number): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let size = 2;
  for (const item of items) {
    const itemBytes = Buffer.byteLength(JSON.stringify(item), "utf8");
    const next = current.length === 0 ? itemBytes + 2 : size + 1 + itemBytes;
    if (current.length > 0 && next > maxBytes) {
      chunks.push(current);
      current = [item];
      size = itemBytes + 2;
      continue;
    }
    current.push(item);
    size = next;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function vercelSeoCache(): SeoCache {
  const cache = getCache({ namespace: "aisumate-seo" });
  return {
    get: key => cache.get(key),
    set: (key, value, ttlSeconds) =>
      cache.set(key, value, {
        ttl: ttlSeconds,
        tags: [CATALOGUE_TAG],
        name: key,
      }),
    delete: key => cache.delete(key),
    clear: () => cache.expireTag(CATALOGUE_TAG),
  };
}

function isMeta(value: unknown): value is TableMeta {
  if (!value || typeof value !== "object") return false;
  const meta = value as { chunks?: unknown; fetchedAt?: unknown };
  return typeof meta.chunks === "number" && typeof meta.fetchedAt === "number";
}

function isEntryArray(value: unknown): value is Entry[] {
  return Array.isArray(value);
}

// Bump when the cached listing shape changes, so a deploy does not keep
// serving an hour-old snapshot that lacks the new fields.
const CACHE_SHAPE = "v2";

function metaKey(key: string): string {
  return `table:${CACHE_SHAPE}:${key}:meta`;
}

function chunkKey(key: string, index: number): string {
  return `table:${CACHE_SHAPE}:${key}:chunk:${index}`;
}

function lockKey(key: string): string {
  return `lock:${CACHE_SHAPE}:${key}`;
}

async function readTable(
  cache: SeoCache,
  key: string
): Promise<{ entries: Entry[]; fetchedAt: number } | null> {
  const meta = await cache.get(metaKey(key));
  if (!isMeta(meta)) return null;
  const entries: Entry[] = [];
  for (let index = 0; index < meta.chunks; index++) {
    const part = await cache.get(chunkKey(key, index));
    if (!isEntryArray(part)) return null;
    entries.push(...part);
  }
  return { entries, fetchedAt: meta.fetchedAt };
}

async function writeTable(
  cache: SeoCache,
  key: string,
  snapshot: { entries: Entry[]; fetchedAt: number },
  ttlSeconds: number
): Promise<void> {
  const chunks = chunkItems(snapshot.entries, SEO_CHUNK_BYTES);
  for (let index = 0; index < chunks.length; index++) {
    const bytes = Buffer.byteLength(JSON.stringify(chunks[index]), "utf8");
    if (bytes > 1_900_000) {
      console.warn(
        `[seo] table "${key}" chunk ${index} is ${bytes} bytes; the runtime cache limit is 2MB`
      );
    }
    await cache.set(chunkKey(key, index), chunks[index], ttlSeconds);
  }
  await cache.set(
    metaKey(key),
    { chunks: chunks.length, fetchedAt: snapshot.fetchedAt },
    ttlSeconds
  );
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

function deploymentOrigin(): string {
  const host = process.env.VERCEL_URL ?? "";
  if (!host) return "";
  if (host.startsWith("http://") || host.startsWith("https://")) return host;
  return `https://${host}`;
}

async function readShippedShell(): Promise<string> {
  const candidates = [
    path.resolve(process.cwd(), "api/app-shell.html"),
    path.resolve(process.cwd(), "dist/public/app.html"),
    path.resolve(process.cwd(), "dist/public/index.html"),
  ];
  for (const file of candidates) {
    if (existsSync(file)) return readFileSync(file, "utf8");
  }
  const origin = deploymentOrigin();
  if (!origin) throw new Error("seo shell missing");
  const headers: Record<string, string> = {};
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (bypass) headers["x-vercel-protection-bypass"] = bypass;
  const response = await fetch(`${origin}/app.html`, { headers });
  if (!response.ok) throw new Error(`seo shell fetch failed: ${response.status}`);
  return response.text();
}

async function purgeCdnTag(): Promise<void> {
  try {
    await invalidateByTag(CDN_TAG);
  } catch (error) {
    console.warn("[seo] CDN purge failed", error);
  }
}

function secretMatches(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function bearer(header: string | undefined): string {
  if (!header) return "";
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match?.[1] ?? "";
}

function applyFresh(res: Response, seconds: number, catalogue: Catalogue): void {
  // No stale-while-revalidate: the request that crosses the hour must wait for
  // the new body. Otherwise a crawler that fetches once can keep the old copy
  // until its next visit, which is longer than an hour.
  const staleIfError = seconds >= SEO_FRESH_SECONDS ? 86_400 : SEO_MISS_SECONDS;
  const cdn = `s-maxage=${seconds}, stale-if-error=${staleIfError}`;
  res.setHeader("Cache-Control", `public, max-age=0, ${cdn}`);
  res.setHeader("Vercel-CDN-Cache-Control", `public, ${cdn}`);
  res.setHeader("Vercel-Cache-Tag", CDN_TAG);
  res.setHeader(
    "X-Seo-Catalogue-At",
    new Date(catalogue.fetchedAt).toISOString()
  );
  if (catalogue.stale) res.setHeader("X-Seo-Catalogue-Stale", "1");
}

function applyMiss(res: Response): void {
  const cdn = `s-maxage=${SEO_MISS_SECONDS}, stale-if-error=${SEO_MISS_SECONDS}`;
  res.setHeader("Cache-Control", `public, max-age=0, ${cdn}`);
  res.setHeader("Vercel-CDN-Cache-Control", `public, ${cdn}`);
  res.setHeader("Vercel-Cache-Tag", CDN_TAG);
}

function sendUnavailable(res: Response): void {
  res.setHeader("Cache-Control", "no-store");
  res.status(503).type("text/plain; charset=utf-8").send("Temporarily unavailable");
}

function isSafeToken(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value);
}

function isBlogSlug(value: string): boolean {
  return /^[A-Za-z0-9-]+$/.test(value);
}

function routeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export type SeoRuntime = {
  freshSeconds: number;
  sourceKeys: readonly string[];
  catalogue: () => Promise<Catalogue>;
  loadOne: (key: string) => Promise<TableSnapshot>;
  shellHtml: () => Promise<string>;
  revalidate: (authorization: string | undefined) => Promise<200 | 401 | 404>;
};

export function createSeoRuntime(options: SeoRuntimeOptions = {}): SeoRuntime {
  const now = options.now ?? (() => Date.now());
  const freshSeconds = options.freshSeconds ?? SEO_FRESH_SECONDS;
  const freshMs = freshSeconds * 1000;
  const cache = options.cache ?? vercelSeoCache();
  const loadTable = options.loadTable ?? collectSource;
  const sourceKeys = options.sourceKeys ?? SEO_SOURCE_KEYS;
  const readShell = options.readShell ?? readShippedShell;
  const revalidateSecret =
    options.revalidateSecret ?? process.env.SEO_REVALIDATE_SECRET ?? "";
  const purgeCdn = options.purgeCdn ?? purgeCdnTag;

  let generation = 0;
  let inflightCatalogue: Promise<Catalogue> | null = null;
  const inflightTables = new Map<string, Promise<TableSnapshot>>();
  let shell: string | null = null;

  function isFresh(fetchedAt: number): boolean {
    return now() - fetchedAt < freshMs;
  }

  async function loadOne(key: string): Promise<TableSnapshot> {
    const cached = await readTable(cache, key);
    if (cached && isFresh(cached.fetchedAt)) {
      return { ...cached, stale: false };
    }
    const pending = inflightTables.get(key);
    if (pending) return pending;
    const started = generation;
    const task = fetchTable(key, cached, started).finally(() => {
      inflightTables.delete(key);
    });
    inflightTables.set(key, task);
    return task;
  }

  async function fetchTable(
    key: string,
    previous: { entries: Entry[]; fetchedAt: number } | null,
    started: number
  ): Promise<TableSnapshot> {
    const held = await cache.get(lockKey(key));
    if (held && started === generation) {
      for (let attempt = 0; attempt < 16; attempt++) {
        await delay(500);
        const ready = await readTable(cache, key);
        if (ready && isFresh(ready.fetchedAt)) {
          return { ...ready, stale: false };
        }
      }
    }
    if (started === generation) {
      await cache.set(lockKey(key), now(), 45);
    }
    try {
      let entries: Entry[] = [];
      let failed = false;
      try {
        entries = await loadTable(key);
      } catch (error) {
        failed = true;
        console.warn(`[seo] table "${key}" failed`, error);
      }
      if (started !== generation) {
        return {
          entries: entries.length ? entries : (previous?.entries ?? []),
          fetchedAt: now(),
          stale: true,
        };
      }
      // A failed or empty refetch must not wipe a table we already cached.
      // Refreshing fetchedAt backs off for an hour instead of retrying Teable
      // on every crawler hit.
      if (!entries.length && previous && previous.entries.length > 0) {
        const fetchedAt = now();
        await writeTable(
          cache,
          key,
          { entries: previous.entries, fetchedAt },
          freshSeconds
        );
        return { entries: previous.entries, fetchedAt, stale: true };
      }
      const fetchedAt = now();
      await writeTable(cache, key, { entries, fetchedAt }, freshSeconds);
      return { entries, fetchedAt, stale: failed };
    } finally {
      if (started === generation) await cache.delete(lockKey(key));
    }
  }

  async function assemble(): Promise<Catalogue> {
    const groups: Entry[][] = [];
    let oldest = now();
    let stale = false;
    for (const key of sourceKeys) {
      const table = await loadOne(key);
      groups.push(table.entries);
      if (table.fetchedAt < oldest) oldest = table.fetchedAt;
      if (table.stale) stale = true;
    }
    const entries = groups.flat();
    if (
      sourceKeys.includes("tools") &&
      !entries.some(entry => entry.tableKey === "tools" && entry.id)
    ) {
      throw new Error("tools catalogue empty");
    }
    return {
      entries,
      posts: blogEntries(entries),
      fetchedAt: oldest,
      stale,
    };
  }

  function catalogue(): Promise<Catalogue> {
    if (inflightCatalogue) return inflightCatalogue;
    inflightCatalogue = assemble().finally(() => {
      inflightCatalogue = null;
    });
    return inflightCatalogue;
  }

  async function revalidate(
    authorization: string | undefined
  ): Promise<200 | 401 | 404> {
    if (!revalidateSecret) return 404;
    const provided = bearer(authorization);
    if (!provided || !secretMatches(provided, revalidateSecret)) return 401;
    generation += 1;
    inflightCatalogue = null;
    inflightTables.clear();
    await cache.clear();
    await purgeCdn();
    return 200;
  }

  return {
    freshSeconds,
    sourceKeys,
    catalogue,
    loadOne,
    revalidate,
    async shellHtml(): Promise<string> {
      if (shell) return shell;
      shell = await readShell();
      return shell;
    },
  };
}

let singleton: SeoRuntime | null = null;

/**
 * Public paths and /api/seo/* both, because a Vercel rewrite selects this
 * function while Express may see either the browser path or the destination.
 */
function seoDispatchPath(query: Request["query"]): string | null {
  if (query.__seo === "sitemap") return "/sitemap.xml";
  if (query.__seo === "home") return "/";
  if (
    query.__seo === "tool" &&
    typeof query.table === "string" &&
    typeof query.id === "string"
  ) {
    return `/tool/${encodeURIComponent(query.table)}/${encodeURIComponent(query.id)}`;
  }
  if (query.__seo === "blog" && typeof query.slug === "string") {
    return `/blog/${encodeURIComponent(query.slug)}`;
  }
  if (query.__seo === "blogIndex") return "/blog";
  return null;
}

export function registerSeoRoutes(app: Express, runtime?: SeoRuntime): void {
  const seo = runtime ?? (singleton ??= createSeoRuntime());
  // The only serverless file is api/index.js, which Vercel invokes for /api.
  // A rewrite to /api/seo/... never reaches it (platform 404, rewrites do not
  // chain). Destinations are /api?__seo=... and this restores the public path
  // before routing. The dev server uses the same app for the SPA, so those
  // public paths stay off unless this process is a Vercel function.
  app.use((req, _res, next) => {
    const dispatched = seoDispatchPath(req.query);
    if (dispatched) req.url = dispatched;
    next();
  });
  const onVercel = process.env.VERCEL === "1";
  const sitemapPaths = onVercel
    ? ["/sitemap.xml", "/api/seo/sitemap"]
    : ["/api/seo/sitemap"];
  const homePaths = onVercel ? ["/", "/api/seo/home"] : ["/api/seo/home"];
  const toolPaths = onVercel
    ? ["/tool/:table/:id", "/api/seo/tool/:table/:id"]
    : ["/api/seo/tool/:table/:id"];
  const blogIndexPaths = onVercel
    ? ["/blog", "/api/seo/blog"]
    : ["/api/seo/blog"];
  const blogPaths = onVercel
    ? ["/blog/:slug", "/api/seo/blog/:slug"]
    : ["/api/seo/blog/:slug"];
  const revalidateLimit = rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: (req: { ip?: string }) => ipKeyGenerator(req.ip ?? ""),
    message: { error: "Too many revalidate requests." },
  });

  app.get(sitemapPaths, (_req, res) => {
    void sendSitemap(seo, res);
  });
  app.get(homePaths, (_req, res) => {
    void sendHome(seo, res);
  });
  app.get(toolPaths, (req, res) => {
    void sendTool(seo, req, res);
  });
  app.get(blogIndexPaths, (_req, res) => {
    void sendBlogIndex(seo, res);
  });
  app.get(blogPaths, (req, res) => {
    void sendBlog(seo, req, res);
  });
  app.post("/api/seo/revalidate", revalidateLimit, (req, res) => {
    void sendRevalidate(seo, req, res);
  });
}

async function sendSitemap(seo: SeoRuntime, res: Response): Promise<void> {
  try {
    const catalogue = await seo.catalogue();
    const canonicals = canonicalMap(catalogue.entries);
    applyFresh(res, seo.freshSeconds, catalogue);
    res
      .status(200)
      .type("application/xml; charset=utf-8")
      .send(buildSitemap(catalogue.entries, catalogue.posts, canonicals));
  } catch (error) {
    console.error("[seo] sitemap failed", error);
    sendUnavailable(res);
  }
}

async function sendHome(seo: SeoRuntime, res: Response): Promise<void> {
  try {
    const catalogue = await seo.catalogue();
    const html = renderBotHome(await seo.shellHtml(), catalogue.entries);
    applyFresh(res, seo.freshSeconds, catalogue);
    res.status(200).type("text/html; charset=utf-8").send(html);
  } catch (error) {
    console.error("[seo] home failed", error);
    sendUnavailable(res);
  }
}

async function sendTool(
  seo: SeoRuntime,
  req: Request,
  res: Response
): Promise<void> {
  const table = routeParam(req.params.table);
  const id = routeParam(req.params.id);
  try {
    if (!isSafeToken(table) || !isSafeToken(id) || !seo.sourceKeys.includes(table)) {
      applyMiss(res);
      res.status(404).type("text/html; charset=utf-8").send(NOT_FOUND_HTML);
      return;
    }
    const rows = await seo.loadOne(table);
    const entry = rows.entries.find(item => item.id === id);
    if (!entry) {
      applyMiss(res);
      res.status(404).type("text/html; charset=utf-8").send(NOT_FOUND_HTML);
      return;
    }
    const catalogue = await seo.catalogue();
    const canonicals = canonicalMap(catalogue.entries);
    applyFresh(res, seo.freshSeconds, catalogue);
    res
      .status(200)
      .type("text/html; charset=utf-8")
      .send(
        toolPageHtml(
          entry,
          canonicals.get(`${entry.tableKey}/${entry.id}`),
          categoryPathMap(catalogue.entries),
          relatedForLive(entry, catalogue.entries)
        )
      );
  } catch (error) {
    console.error("[seo] tool page failed", error);
    sendUnavailable(res);
  }
}

async function sendBlogIndex(seo: SeoRuntime, res: Response): Promise<void> {
  try {
    const catalogue = await seo.catalogue();
    applyFresh(res, seo.freshSeconds, catalogue);
    res
      .status(200)
      .type("text/html; charset=utf-8")
      .send(blogIndexHtml(catalogue.posts));
  } catch (error) {
    console.error("[seo] blog index failed", error);
    sendUnavailable(res);
  }
}

async function sendBlog(
  seo: SeoRuntime,
  req: Request,
  res: Response
): Promise<void> {
  const slug = routeParam(req.params.slug);
  try {
    if (!isBlogSlug(slug) || !seo.sourceKeys.includes("aiMedia")) {
      applyMiss(res);
      res.status(404).type("text/html; charset=utf-8").send(NOT_FOUND_HTML);
      return;
    }
    const rows = await seo.loadOne("aiMedia");
    const post = blogEntries(rows.entries).find(item => item.slug === slug);
    if (!post) {
      applyMiss(res);
      res.status(404).type("text/html; charset=utf-8").send(NOT_FOUND_HTML);
      return;
    }
    applyFresh(
      res,
      seo.freshSeconds,
      {
        entries: rows.entries,
        posts: [],
        fetchedAt: rows.fetchedAt,
        stale: rows.stale,
      }
    );
    res.status(200).type("text/html; charset=utf-8").send(blogPageHtml(post));
  } catch (error) {
    console.error("[seo] blog page failed", error);
    sendUnavailable(res);
  }
}

async function sendRevalidate(
  seo: SeoRuntime,
  req: Request,
  res: Response
): Promise<void> {
  const status = await seo.revalidate(req.get("authorization"));
  if (status === 200) {
    res.status(200).json({ ok: true });
    return;
  }
  if (status === 401) {
    res.status(401).json({ ok: false });
    return;
  }
  res.status(404).type("text/plain; charset=utf-8").send("Not found");
}
