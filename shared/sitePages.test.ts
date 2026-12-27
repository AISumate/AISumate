import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ABOUT, AFFILIATE_DISCLOSURE, CONTACT } from "./sitePages";
import { CONTACT_EMAIL } from "./site";
import { buildLlmsTxt } from "./llmsTxt";
import {
  DIRECTORY_GROUPS,
  DIRECTORY_SECTIONS,
  directorySection,
} from "./directorySections";
import { translations } from "../client/src/lib/i18n";

const BANNED = [
  "vercel",
  "google",
  "supabase",
  "dreamlit",
  "wordpress",
  "openai",
  "anthropic",
];

function textOf(doc: { intro: string; sections: { paragraphs: string[] }[] }) {
  return [doc.intro, ...doc.sections.flatMap(s => s.paragraphs)].join("\n");
}

describe("about and contact copy", () => {
  it("discloses affiliate commissions and the contact email in both languages", () => {
    for (const doc of [ABOUT.en, ABOUT.es, CONTACT.en, CONTACT.es]) {
      const text = textOf(doc);
      expect(text).toContain(CONTACT_EMAIL);
      expect(text.toLowerCase()).not.toMatch(/\bphone\b|tel:|\+\d{1,3}/);
    }
    expect(textOf(ABOUT.en)).toContain("commission");
    expect(textOf(ABOUT.es).toLowerCase()).toContain("comisión");
    expect(AFFILIATE_DISCLOSURE.en[0]).toContain("no extra cost");
    expect(AFFILIATE_DISCLOSURE.es[0]).toContain("sin coste extra");
  });

  it("does not name other companies", () => {
    const blob = [
      textOf(ABOUT.en),
      textOf(ABOUT.es),
      textOf(CONTACT.en),
      textOf(CONTACT.es),
      buildLlmsTxt([]),
    ]
      .join("\n")
      .toLowerCase();
    for (const word of BANNED) {
      expect(blob).not.toContain(word);
    }
  });
});

describe("llms.txt", () => {
  const txt = buildLlmsTxt([
    { slug: "aisumate-is-live", name: "aisumate is live" },
  ]);

  it("links the real sections, the blog, and the new pages", () => {
    expect(txt.startsWith("# aisumate\n")).toBe(true);
    expect(txt).toContain("https://www.aisumate.com/");
    expect(txt).toContain("https://www.aisumate.com/#tools");
    expect(txt).toContain("https://www.aisumate.com/#aiMedia");
    expect(txt).toContain("https://www.aisumate.com/blog");
    expect(txt).toContain("https://www.aisumate.com/blog/aisumate-is-live");
    expect(txt).toContain("https://www.aisumate.com/about");
    expect(txt).toContain("https://www.aisumate.com/contact");
    expect(txt).toContain("https://www.aisumate.com/privacy");
    expect(txt).toContain("https://www.aisumate.com/terms");
    expect(txt).toContain(CONTACT_EMAIL);
    expect(txt).toContain("commission");
    expect(txt.toLowerCase()).not.toContain("lifetime");
    expect(txt).not.toContain("#ltds");
    expect(txt).not.toContain("thisWeeksAiPicks");
  });

  it("is served as text/plain and is not rewritten away", () => {
    const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      headers?: { source: string; headers: { key: string; value: string }[] }[];
      rewrites?: { source: string }[];
    };
    const header = vercel.headers?.find(h => h.source === "/llms.txt");
    expect(header?.headers).toContainEqual({
      key: "Content-Type",
      value: "text/plain; charset=utf-8",
    });
    expect(vercel.rewrites?.some(r => r.source.includes("llms"))).toBe(false);
  });
});

describe("directory sections", () => {
  it("uses labels the site already translates, and hides lifetime deals", () => {
    const ids = DIRECTORY_SECTIONS.map(s => s.id);
    expect(ids).not.toContain("ltds");
    expect(ids).not.toContain("thisWeeksAiPicks");
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of DIRECTORY_SECTIONS) {
      expect(translations.en).toHaveProperty(section.labelKey);
      expect(translations.en).toHaveProperty(section.blurbKey);
      expect(translations.es).toHaveProperty(section.labelKey);
      expect(translations.es).toHaveProperty(section.blurbKey);
    }
    for (const group of DIRECTORY_GROUPS) {
      expect(translations.en).toHaveProperty(group.labelKey);
      for (const id of group.sectionIds) {
        expect(directorySection(id)).toBeDefined();
      }
    }
  });
});
