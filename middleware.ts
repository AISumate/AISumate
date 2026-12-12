import { isListingTable } from "./shared/listingTables";

interface RouteManifest {
  complete?: boolean;
  categories?: string[];
  best?: string[];
}

const manifests = new Map<string, RouteManifest>();

async function loadManifest(request: Request): Promise<RouteManifest | null> {
  const origin = new URL(request.url).origin;
  const cached = manifests.get(origin);
  if (cached) return cached;
  try {
    const headers = new Headers();
    const cookie = request.headers.get("cookie");
    if (cookie) headers.set("cookie", cookie);
    const response = await fetch(new URL("/route-manifest.json", origin), { headers });
    if (!response.ok) return null;
    const data = (await response.json()) as RouteManifest;
    if (data.complete) manifests.set(origin, data);
    return data;
  } catch {
    return null;
  }
}

function notFound(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page not found — aisumate</title><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="font-family:system-ui,sans-serif;background:#000;color:#fff;margin:0"><main style="max-width:40rem;margin:0 auto;padding:4rem 1.25rem"><h1>Page not found</h1><p><a href="/" style="color:#ff6b2c">aisumate</a></p></main></body></html>`;
  return new Response(html, {
    status: 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-robots-tag": "noindex",
      "cache-control": "public, max-age=300",
    },
  });
}

/**
 * Real HTTP 404s for junk listing tables and for category/best slugs that
 * were not generated. Tool record ids are not rejected here: a build-time
 * list would 404 a listing added to the catalogue after the last deploy,
 * and those pages are served live from the app.
 */
export default async function middleware(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  const tool = /^\/tool\/([^/]+)\/([^/]+)$/.exec(path);
  if (tool) {
    if (!isListingTable(tool[1])) return notFound();
    return;
  }

  const category = /^\/category\/([a-z0-9-]+)$/.exec(path);
  const best = /^\/best\/([a-z0-9-]+)$/.exec(path);
  if (!category && !best) return;

  const manifest = await loadManifest(request);
  if (!manifest?.complete) return;
  const allowed = new Set(category ? manifest.categories ?? [] : manifest.best ?? []);
  const slug = (category ?? best)?.[1] ?? "";
  if (!allowed.has(slug)) return notFound();
}

export const config = {
  matcher: ["/tool/:path*", "/category/:path*", "/best/:path*"],
};
