import { createServer } from "node:http";
import express, { type Express } from "express";
import { describe, expect, it } from "vitest";
import { SEO_SOURCE_KEYS, type Entry } from "../scripts/prerender";
import {
  SEO_FRESH_SECONDS,
  chunkItems,
  createSeoRuntime,
  registerSeoRoutes,
  type SeoCache,
} from "./seoLive";

const SHELL = `<!doctype html><html><head><title>aisumate</title></head><body><div id="root"></div></body></html>`;

function entry(overrides: Partial<Entry> & Pick<Entry, "tableKey" | "id" | "name">): Entry {
  return {
    desc: "",
    url: "",
    category: "",
    rating: 0,
    pros: "",
    cons: "",
    cost: "",
    verdict: "",
    images: [],
    iconUrl: "",
    review: "",
    reviewTitle: "",
    sponsored: false,
    updatedAt: "",
    slug: "",
    body: "",
    author: "",
    publishedDate: "",
    stars: 0,
    forks: 0,
    language: "",
    ...overrides,
  };
}

function memoryCache(): SeoCache {
  const store = new Map<string, { value: string; expiresAt: number }>();
  return {
    async get(key) {
      const hit = store.get(key);
      if (!hit || hit.expiresAt <= Date.now()) return null;
      return JSON.parse(hit.value) as unknown;
    },
    async set(key, value, ttlSeconds) {
      store.set(key, {
        value: JSON.stringify(value),
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    },
    async delete(key) {
      store.delete(key);
    },
    async clear() {
      store.clear();
    },
  };
}

async function withServer(
  app: Express,
  run: (base: string) => Promise<void>
): Promise<void> {
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => resolve());
    server.on("error", reject);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("no port");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(err => (err ? reject(err) : resolve()));
    });
  }
}

describe("chunkItems", () => {
  it("splits a list so each chunk stays under the byte cap", () => {
    const items = ["aaaa", "bbbb", "cccc"];
    const chunks = chunkItems(items, Buffer.byteLength(JSON.stringify(["aaaa", "bbbb"])));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.flat()).toEqual(items);
    for (const chunk of chunks) {
      expect(Buffer.byteLength(JSON.stringify(chunk))).toBeLessThanOrEqual(
        Buffer.byteLength(JSON.stringify(["aaaa", "bbbb"]))
      );
    }
  });
});

describe("seo routes", () => {
  const alpha = entry({
    tableKey: "tools",
    id: "recWinner",
    name: "Alpha",
    url: "https://alpha.example/app",
    desc: "A writing tool",
    category: "Writing",
  });
  const duplicate = entry({
    tableKey: "thisWeeksAiPicks",
    id: "recLoser",
    name: "Alpha",
    url: "https://alpha.example/app?utm=weekly",
    desc: "A writing tool",
  });
  const post = entry({
    tableKey: "aiMedia",
    id: "recPost",
    name: "Weekly notes",
    slug: "weekly-notes",
    body: "The long form body.",
    desc: "Notes from the week",
    author: "Ada",
    publishedDate: "2026-12-01",
  });

  function harness(secret = "") {
    const calls: string[] = [];
    const tables = new Map<string, Entry[]>([
      ["tools", [alpha]],
      ["thisWeeksAiPicks", [duplicate]],
      ["aiMedia", [post]],
    ]);
    let clock = Date.parse("2026-12-12T00:00:00.000Z");
    let purges = 0;
    const runtime = createSeoRuntime({
      now: () => clock,
      cache: memoryCache(),
      sourceKeys: ["tools", "thisWeeksAiPicks", "aiMedia"],
      loadTable: async key => {
        calls.push(key);
        return tables.get(key) ?? [];
      },
      readShell: async () => SHELL,
      revalidateSecret: secret,
      purgeCdn: async () => {
        purges += 1;
      },
    });
    const app = express();
    registerSeoRoutes(app, runtime);
    return { app, calls, tables, runtime, purges: () => purges, advance: (ms: number) => { clock += ms; } };
  }

  it("does not collect lifetime deals", () => {
    expect(SEO_SOURCE_KEYS).not.toContain("ltds");
    expect(SEO_SOURCE_KEYS[0]).toBe("tools");
    expect(SEO_SOURCE_KEYS).toContain("aiMedia");
    expect(SEO_FRESH_SECONDS).toBe(3600);
  });

  it("serves a deduped sitemap and keeps the affiliate link on the tool page", async () => {
    const { app, calls } = harness();
    await withServer(app, async base => {
      const sitemap = await fetch(`${base}/api/seo/sitemap`);
      const xml = await sitemap.text();
      expect(sitemap.status).toBe(200);
      expect(sitemap.headers.get("content-type")).toContain("application/xml");
      expect(sitemap.headers.get("cache-control")).toContain("s-maxage=3600");
      expect(sitemap.headers.get("x-seo-catalogue-at")).toBe(
        "2026-12-12T00:00:00.000Z"
      );
      expect(xml).toContain("https://www.aisumate.com/tool/tools/recWinner");
      expect(xml).toContain("https://www.aisumate.com/blog/weekly-notes");
      expect(xml).not.toContain("thisWeeksAiPicks");
      expect(xml).toContain("https://www.aisumate.com/</loc>");
      expect(xml).toContain("https://www.aisumate.com/privacy");

      const page = await fetch(`${base}/api/seo/tool/tools/recWinner`);
      const html = await page.text();
      expect(page.status).toBe(200);
      expect(html).toContain('href="https://alpha.example/app"');
      expect(html).toContain('rel="sponsored nofollow noopener noreferrer"');
      expect(html).toContain("A writing tool");

      const loser = await fetch(`${base}/api/seo/tool/thisWeeksAiPicks/recLoser`);
      const loserHtml = await loser.text();
      expect(loser.status).toBe(200);
      expect(loserHtml).toContain(
        'rel="canonical" href="https://www.aisumate.com/tool/tools/recWinner"'
      );
    });
    expect(calls.filter(key => key === "tools")).toHaveLength(1);
  });

  it("renders a new blog slug from the catalogue and 404s when it is absent", async () => {
    const { app, tables, advance, calls } = harness();
    await withServer(app, async base => {
      tables.set("aiMedia", []);
      const missing = await fetch(`${base}/api/seo/blog/weekly-notes`);
      expect(missing.status).toBe(404);
      expect(missing.headers.get("cache-control")).toContain("s-maxage=60");

      tables.set("aiMedia", [post]);
      advance(SEO_FRESH_SECONDS * 1000 + 1);
      const created = await fetch(`${base}/api/seo/blog/weekly-notes`);
      const html = await created.text();
      expect(created.status).toBe(200);
      expect(html).toContain("The long form body.");
      expect(html).toContain("https://www.aisumate.com/blog/weekly-notes");
    });
    expect(calls.filter(key => key === "aiMedia").length).toBeGreaterThan(1);
    expect(calls).not.toContain("ltds");
  });

  it("drops a removed tool after the cache window without a revalidate secret", async () => {
    const beta = entry({
      tableKey: "tools",
      id: "recBeta",
      name: "Beta",
      url: "https://beta.example",
      desc: "Another tool",
    });
    const { app, tables, advance, calls } = harness();
    tables.set("tools", [alpha, beta]);
    await withServer(app, async base => {
      const first = await fetch(`${base}/api/seo/sitemap`);
      expect(await first.text()).toContain("/tool/tools/recWinner");
      const before = calls.length;

      tables.set("tools", [beta]);
      const cached = await fetch(`${base}/api/seo/sitemap`);
      expect(await cached.text()).toContain("/tool/tools/recWinner");
      expect(calls.length).toBe(before);

      advance(SEO_FRESH_SECONDS * 1000 + 1);
      const refreshed = await fetch(`${base}/api/seo/sitemap`);
      const xml = await refreshed.text();
      expect(refreshed.status).toBe(200);
      expect(xml).not.toContain("recWinner");
      expect(xml).toContain("/tool/tools/recBeta");
      const gone = await fetch(`${base}/api/seo/tool/tools/recWinner`);
      expect(gone.status).toBe(404);
    });
  });

  it("keeps the last good table when a refetch comes back empty", async () => {
    const { app, tables, advance, calls } = harness();
    await withServer(app, async base => {
      expect((await fetch(`${base}/api/seo/sitemap`)).status).toBe(200);
      const before = calls.length;
      tables.set("tools", []);
      advance(SEO_FRESH_SECONDS * 1000 + 1);
      const refreshed = await fetch(`${base}/api/seo/sitemap`);
      const xml = await refreshed.text();
      expect(refreshed.status).toBe(200);
      expect(xml).toContain("/tool/tools/recWinner");
      expect(refreshed.headers.get("x-seo-catalogue-stale")).toBe("1");
      const mid = calls.length;
      const again = await fetch(`${base}/api/seo/sitemap`);
      expect(again.status).toBe(200);
      expect(calls.length).toBe(mid);
      expect(before).toBeLessThan(mid);
    });
  });

  it("returns 503 for an empty tools catalogue, then backs off for the hour", async () => {
    const calls: string[] = [];
    let clock = Date.parse("2026-12-12T00:00:00.000Z");
    const runtime = createSeoRuntime({
      now: () => clock,
      cache: memoryCache(),
      sourceKeys: ["tools"],
      loadTable: async key => {
        calls.push(key);
        return [];
      },
      readShell: async () => SHELL,
      revalidateSecret: "",
      purgeCdn: async () => undefined,
    });
    const app = express();
    registerSeoRoutes(app, runtime);
    await withServer(app, async base => {
      const first = await fetch(`${base}/api/seo/sitemap`);
      expect(first.status).toBe(503);
      expect(first.headers.get("cache-control")).toContain("no-store");
      const second = await fetch(`${base}/api/seo/sitemap`);
      expect(second.status).toBe(503);
      expect(calls).toEqual(["tools"]);
      clock += SEO_FRESH_SECONDS * 1000 + 1;
      const third = await fetch(`${base}/api/seo/sitemap`);
      expect(third.status).toBe(503);
      expect(calls).toEqual(["tools", "tools"]);
    });
  });

  it("shares one table load across parallel catalogue builds", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    let started = 0;
    const runtime = createSeoRuntime({
      cache: memoryCache(),
      sourceKeys: ["tools"],
      loadTable: async () => {
        started += 1;
        await gate;
        return [alpha];
      },
      readShell: async () => SHELL,
    });
    const pending = Promise.all([runtime.catalogue(), runtime.catalogue()]);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(started).toBe(1);
    release();
    const [left, right] = await pending;
    expect(left.entries.map(item => item.id)).toEqual(["recWinner"]);
    expect(right.entries.map(item => item.id)).toEqual(["recWinner"]);
  });

  it("hides revalidate until a secret is set, then refreshes on the next read", async () => {
    const off = harness();
    await withServer(off.app, async base => {
      const hidden = await fetch(`${base}/api/seo/revalidate`, { method: "POST" });
      expect(hidden.status).toBe(404);
      expect(off.purges()).toBe(0);
    });

    const on = harness("correct-horse");
    await withServer(on.app, async base => {
      await fetch(`${base}/api/seo/sitemap`);
      const before = on.calls.length;
      const wrong = await fetch(`${base}/api/seo/revalidate`, {
        method: "POST",
        headers: { authorization: "Bearer nope" },
      });
      expect(wrong.status).toBe(401);
      expect(on.calls.length).toBe(before);

      const ok = await fetch(`${base}/api/seo/revalidate`, {
        method: "POST",
        headers: { authorization: "Bearer correct-horse" },
      });
      expect(ok.status).toBe(200);
      expect(on.purges()).toBe(1);
      await fetch(`${base}/api/seo/sitemap`);
      expect(on.calls.length).toBeGreaterThan(before);
    });
  });

  it("follows the Vercel rewrite query onto the public sitemap path", async () => {
    const prev = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const { runtime } = harness();
      const app = express();
      registerSeoRoutes(app, runtime);
      await withServer(app, async base => {
        const sitemap = await fetch(`${base}/api?__seo=sitemap`);
        const xml = await sitemap.text();
        expect(sitemap.status).toBe(200);
        expect(xml).toContain("https://www.aisumate.com/tool/tools/recWinner");
        const home = await fetch(`${base}/api?__seo=home`);
        expect(home.status).toBe(200);
        expect(await home.text()).toContain('href="/tool/tools/recWinner"');
        const tool = await fetch(
          `${base}/api?__seo=tool&table=tools&id=recWinner`
        );
        expect(tool.status).toBe(200);
        expect(await tool.text()).toContain('href="https://alpha.example/app"');
        const blog = await fetch(`${base}/api?__seo=blog&slug=weekly-notes`);
        expect(blog.status).toBe(200);
        expect(await blog.text()).toContain("The long form body.");
      });
    } finally {
      if (prev === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prev;
    }
  });

  it("puts the catalogue links on the bot homepage", async () => {
    const { app } = harness();
    await withServer(app, async base => {
      const home = await fetch(`${base}/api/seo/home`);
      const html = await home.text();
      expect(home.status).toBe(200);
      expect(html).toContain('href="/tool/tools/recWinner"');
      expect(html).toContain("Alpha");
      expect(html).toContain('<div id="root">');
    });
  });

  it("404s unknown slugs and junk params without loading unrelated tables", async () => {
    const { app, calls } = harness();
    await withServer(app, async base => {
      const junk = await fetch(`${base}/api/seo/tool/not-a-table/recWinner`);
      expect(junk.status).toBe(404);
      const missing = await fetch(`${base}/api/seo/tool/tools/recMissing`);
      expect(missing.status).toBe(404);
      expect(calls.every(key => key === "tools")).toBe(true);
    });
  });
});
