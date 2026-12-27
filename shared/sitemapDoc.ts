import { SITE_ORIGIN } from "./site";

export interface SitemapEntry {
  loc: string;
  /** YYYY-MM-DD. Omitted when the page has no known change date. */
  lastmod?: string;
}

/** Calendar date for a sitemap lastmod, or undefined when the source is empty or unparseable. */
export function sitemapDate(raw: string | undefined | null): string | undefined {
  const text = String(raw ?? "").trim();
  if (!text) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().slice(0, 10);
}

export function latestSitemapDate(
  dates: Array<string | undefined>
): string | undefined {
  const valid = dates.filter((d): d is string => Boolean(d));
  if (!valid.length) return undefined;
  return valid.reduce((max, d) => (d > max ? d : max));
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sitemap document. `exclude` listings are duplicate URLs that canonicalise
 * elsewhere — they stay out so the file only names the URL we want indexed.
 * lastmod is the date passed in, never the build date.
 */
export function assembleSitemap(parts: {
  homeLastmod?: string;
  legal: SitemapEntry[];
  pages: SitemapEntry[];
  tools: Array<SitemapEntry & { exclude?: boolean }>;
}): SitemapEntry[] {
  const home: SitemapEntry = { loc: `${SITE_ORIGIN}/` };
  if (parts.homeLastmod) home.lastmod = parts.homeLastmod;
  const tools = parts.tools
    .filter(tool => !tool.exclude)
    .map(({ loc, lastmod }) => (lastmod ? { loc, lastmod } : { loc }));
  return [home, ...parts.legal, ...parts.pages, ...tools];
}

export function buildSitemapXml(entries: SitemapEntry[]): string {
  const body = entries
    .map(entry => {
      const lastmod = entry.lastmod
        ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>`
        : "";
      return `  <url><loc>${escapeXml(entry.loc)}</loc>${lastmod}</url>`;
    })
    .join("\n");
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${body}\n` +
    `</urlset>\n`
  );
}
