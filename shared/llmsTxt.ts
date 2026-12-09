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

export interface LlmsPost {
  slug: string;
  name: string;
}

function link(path: string): string {
  if (path.startsWith("http")) return path;
  return `${SITE_URL}${path}`;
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

export function buildLlmsTxt(posts: LlmsPost[]): string {
  const categories = DIRECTORY_SECTIONS.filter(s => s.id !== "aiMedia")
    .map(s => sectionLink(s.id))
    .join("\n");

  const blogIndex = sectionLink("aiMedia");
  const blogPosts = posts
    .filter(p => p.slug && p.name)
    .map(p => `- [${p.name}](${link(`/blog/${p.slug}`)})`)
    .join("\n");

  const disclosure = AFFILIATE_DISCLOSURE.en.join(" ");

  return [
    "# aisumate",
    "",
    "> Discover the best AI productivity tools. Browse, search, and filter AI tools for every need — human-curated, rated, and reviewed in English and Spanish.",
    "",
    "aisumate is an informational directory: it lists, describes, rates and reviews third-party AI tools. It is not the maker of the tools listed, it does not sell them, and listing a tool is not an endorsement. The directory is bilingual (English and Spanish). Tool pages live at /tool/<section>/<id>.",
    "",
    disclosure,
    "",
    "## Directory",
    "",
    categories,
    "",
    "## Blog",
    "",
    blogIndex,
    blogPosts,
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
