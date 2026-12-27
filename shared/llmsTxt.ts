/**
 * llms.txt for the site root (https://llmstxt.org).
 *
 * Built from the real directory sections and, when the catalogue is available
 * at build time, the real blog post URLs. No invented sections.
 */

import { translations } from "../client/src/lib/i18n";
import {
  DIRECTORY_SECTIONS,
  directoryPath,
  directorySection,
} from "./directorySections";
import { AFFILIATE_DISCLOSURE } from "./sitePages";
import { CONTACT_EMAIL, SITE_URL } from "./site";
import { metaDescription } from "./metaDescription";

export interface LlmsPost {
  slug: string;
  name: string;
  desc?: string;
}

export interface LlmsListing {
  name: string;
  category: string;
}

function link(path: string): string {
  if (path.startsWith("http")) return path;
  return `${SITE_URL}${path}`;
}

function line(s: string): string {
  return String(s ?? "")
    .replace(/[[\]()<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sectionLink(id: string): string {
  const section = directorySection(id);
  const label = section
    ? translations.en[section.labelKey as keyof typeof translations.en]
    : id;
  const blurb = section
    ? translations.en[section.blurbKey as keyof typeof translations.en]
    : "";
  return `- [${label}](${link(directoryPath(id))}): ${blurb}`;
}

export function buildLlmsTxt(
  posts: LlmsPost[],
  entries: LlmsListing[] = []
): string {
  const categories = DIRECTORY_SECTIONS.filter(s => s.id !== "aiMedia")
    .map(s => sectionLink(s.id))
    .join("\n");

  const blogIndex = sectionLink("aiMedia");
  const blogPosts = posts
    .filter(p => p.slug && p.name)
    .map(p => {
      const desc = p.desc ? `: ${line(metaDescription(p.desc, 200))}` : "";
      return `- [${line(p.name)}](${link(`/blog/${p.slug}`)})${desc}`;
    })
    .join("\n");

  const disclosure = AFFILIATE_DISCLOSURE.en.join(" ");

  const categoryCounts: string[] = [];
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
    categoryCounts.push("", "## Category counts", "");
    for (const [cat, n] of Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1]
    )) {
      categoryCounts.push(`- ${line(cat)}: ${n} listing${n === 1 ? "" : "s"}`);
    }
  }

  return [
    "# aisumate",
    "",
    "> aisumate (aisumate.com, also written AI Sumate) is a directory of AI tools. Each listing is rated and reviewed by aisumate in English and Spanish, with pros, cons, cost notes and a verdict.",
    "",
    'The site name is "aisumate". It is not related to similarly spelled products.',
    "",
    "aisumate is an informational directory: it lists, describes, rates and reviews third-party AI tools. It is not the maker of the tools listed, it does not sell them, and listing a tool is not an endorsement. The directory is bilingual (English and Spanish). Tool pages live at /tool/<section>/<id>.",
    "",
    disclosure,
    "",
    "## Main pages",
    "",
    `- [Directory](${link("/")}): every tool, grouped by category`,
    `- [Sitemap](${link("/sitemap.xml")}): the URL of every tool page and blog post`,
    "",
    "## Directory",
    "",
    categories,
    ...categoryCounts,
    "",
    "## Blog",
    "",
    `- [Blog](${link("/blog")}): Long-form comparisons and reports.`,
    blogIndex,
    blogPosts,
    "",
    "## How to read the listings",
    "",
    "- Ratings run from 1 (Indie) to 5 (Market Leader). They describe market position and are editorial opinions, not quality scores.",
    "- Pros, cons, cost notes and verdicts are opinions based on research at the time of review. Verify pricing on the tool's own site.",
    '- Some outbound links may be affiliate links, and sponsored listings are marked "Sponsored". Neither changes a rating or review.',
    "- Tool pages live at /tool/{table}/{id}; blog posts at /blog/{slug}.",
    "",
    "## About this site",
    "",
    `- [About](${link("/about")}): What aisumate is, including the affiliate disclosure.`,
    `- [Contact](${link("/contact")}): ${CONTACT_EMAIL}`,
    `- [Privacy](${link("/privacy")}): Privacy policy.`,
    `- [Terms](${link("/terms")}): Terms of use.`,
    "",
  ]
    .filter(line => line !== undefined)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
