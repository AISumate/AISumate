import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BEST_TOPICS,
  buildDirectoryPages,
  categorySlug,
  type DirectoryListing,
} from "./directoryPages";
import { starFill } from "./ratingStars";
import { assembleSitemap, buildSitemapXml, sitemapDate } from "./sitemapDoc";
import {
  blogJsonLd,
  containsAggregateRating,
  directoryJsonLd,
  toolJsonLd,
} from "./structuredData";
import { SITE_ORIGIN } from "./site";

function listing(
  partial: Partial<DirectoryListing> & Pick<DirectoryListing, "name" | "category">
): DirectoryListing {
  return {
    tableKey: partial.tableKey ?? "tools",
    id: partial.id ?? partial.name.replace(/\s+/g, ""),
    name: partial.name,
    description: partial.description ?? `${partial.name} summary.`,
    descriptionEs: partial.descriptionEs ?? "",
    category: partial.category,
    rating: partial.rating ?? 0,
    updatedAt: partial.updatedAt ?? "",
  };
}

describe("category slugs", () => {
  it("slugifies the labels already stored on listings", () => {
    expect(categorySlug("Video/Image")).toBe("video-image");
    expect(categorySlug("Chatbots/Agents")).toBe("chatbots-agents");
    expect(categorySlug("Business Productivity")).toBe("business-productivity");
  });
});

describe("directory pages", () => {
  it("skips thin categories and emits a best-of page only from a real category", () => {
    const thin = ["One", "Two"].map(name =>
      listing({ name, category: "Marketing", tableKey: "tools" })
    );
    const video = ["A", "B", "C", "D", "E"].map((name, index) =>
      listing({
        name,
        category: "Video/Image",
        tableKey: "videoImage",
        id: `rec${index}`,
        rating: index === 0 ? 4.5 : index,
        updatedAt: "2026-12-06T12:00:00.000Z",
      })
    );
    const { categories, best } = buildDirectoryPages([...thin, ...video]);
    expect(categories.map(page => page.label)).toEqual(["Video/Image"]);
    expect(categories[0]?.path).toBe("/category/video-image");
    expect(categories[0]?.title).toBe("Video/Image AI tools — aisumate");
    expect(categories[0]?.listings.map(item => item.name)).toEqual([
      "A",
      "B",
      "C",
      "D",
      "E",
    ]);
    expect(best.map(page => page.path)).toEqual(["/best/video-image"]);
    expect(best[0]?.h1).toBe("Best AI video and image tools");
    expect(best[0]?.listings[0]?.name).toBe("A");
    expect(best[0]?.listings[0]?.rating).toBe(4.5);
    expect(best[0]?.description).not.toMatch(/\$|£|we tested|user reviews average/i);
    expect(BEST_TOPICS.length).toBeLessThanOrEqual(8);
  });

  it("counts a repeated name once", () => {
    const rows = [1, 2, 3].map(n =>
      listing({ name: n === 1 ? "Same" : `Tool ${n}`, category: "Design", id: `id${n}` })
    );
    rows.push(listing({ name: "Same", category: "Design", id: "dup", rating: 5 }));
    const { categories } = buildDirectoryPages(rows);
    expect(categories[0]?.listings.filter(item => item.name === "Same")).toHaveLength(1);
    expect(categories[0]?.listings.find(item => item.name === "Same")?.rating).toBe(5);
  });
});

describe("sitemap", () => {
  it("includes every canonical tool and keeps the record date", () => {
    const tools = [
      {
        loc: `${SITE_ORIGIN}/tool/videoImage/rec3ecNSXwfsYqRgiNg`,
        lastmod: sitemapDate("2026-12-06T15:00:00.000Z"),
      },
      {
        loc: `${SITE_ORIGIN}/tool/businessProductivity/recrbKOyRNUbbwGoiaz`,
        lastmod: "2026-12-06",
      },
      {
        loc: `${SITE_ORIGIN}/tool/chatbots/recErmekg6ARmm9KXPO`,
        lastmod: "2026-12-05",
      },
      {
        loc: `${SITE_ORIGIN}/tool/vibeCoding/recoZBm23xxJj3Lt6IL`,
        lastmod: "2026-12-04",
      },
      {
        loc: `${SITE_ORIGIN}/tool/aiInfra/rechF90r1rVbsEc5VQc`,
        lastmod: "2026-12-03",
      },
      {
        loc: `${SITE_ORIGIN}/tool/llms/recLLM`,
        lastmod: "2026-11-01",
      },
      {
        loc: `${SITE_ORIGIN}/tool/tools/recDUP`,
        lastmod: "2026-01-01",
        exclude: true,
      },
    ];
    const entries = assembleSitemap({
      homeLastmod: "2026-12-06",
      legal: [
        { loc: `${SITE_ORIGIN}/privacy`, lastmod: "2026-12-12" },
        { loc: `${SITE_ORIGIN}/terms`, lastmod: "2026-12-12" },
      ],
      pages: [
        { loc: `${SITE_ORIGIN}/category/video-image`, lastmod: "2026-12-06" },
        { loc: `${SITE_ORIGIN}/best/video-image`, lastmod: "2026-12-06" },
        { loc: `${SITE_ORIGIN}/blog/ai-weekly-november-30-december-6-2026`, lastmod: "2026-12-06" },
      ],
      tools,
    });
    const xml = buildSitemapXml(entries);
    expect(xml).toContain("/tool/videoImage/rec3ecNSXwfsYqRgiNg");
    expect(xml).toContain("/tool/llms/recLLM");
    expect(xml).toContain("/category/video-image");
    expect(xml).toContain("/best/video-image");
    expect(xml).not.toContain("recDUP");
    expect(xml).toContain("<lastmod>2026-12-06</lastmod>");
    expect(xml).toContain(
      "<loc>https://www.aisumate.com/tool/videoImage/rec3ecNSXwfsYqRgiNg</loc><lastmod>2026-12-06</lastmod>"
    );
    // The duplicate is the only URL that would have carried 2026-01-01.
    expect(xml).not.toContain("2026-01-01");
  });
});

describe("structured data", () => {
  it("uses SoftwareApplication and an editor Review rating, never aggregateRating", () => {
    const blocks = toolJsonLd({
      title: "Dark Studio — aisumate",
      description: "A video tool.",
      pagePath: "/tool/videoImage/rec3ecNSXwfsYqRgiNg",
      name: "Dark Studio",
      itemType: "SoftwareApplication",
      itemDescription: "A video tool.",
      itemUrl: "https://darkstud.io",
      rating: 4.5,
      verdict: "Useful for a first cut.",
      pros: ["Fast"],
      cons: [],
      breadcrumbs: [
        { name: "aisumate", path: "/" },
        { name: "Video/Image", path: "/category/video-image" },
        { name: "Dark Studio", path: "/tool/videoImage/rec3ecNSXwfsYqRgiNg" },
      ],
    });
    expect(containsAggregateRating(blocks)).toBe(false);
    const page = blocks[0] as {
      about: { "@type": string };
      mainEntity: { "@type": string; reviewRating?: { ratingValue: number } };
    };
    expect(page.about["@type"]).toBe("SoftwareApplication");
    expect(page.mainEntity["@type"]).toBe("Review");
    expect(page.mainEntity.reviewRating?.ratingValue).toBe(4.5);
    const crumbs = blocks[1] as { "@type": string; itemListElement: { position: number }[] };
    expect(crumbs["@type"]).toBe("BreadcrumbList");
    expect(crumbs.itemListElement.map(item => item.position)).toEqual([1, 2, 3]);
    expect(() => JSON.parse(JSON.stringify(blocks))).not.toThrow();
  });

  it("emits an editor reviewRating when the page shows a rating and nothing else", () => {
    const blocks = toolJsonLd({
      title: "Plain — aisumate",
      description: "A listing.",
      pagePath: "/tool/tools/rec1",
      name: "Plain",
      itemType: "SoftwareApplication",
      rating: 4,
      pros: [],
      cons: [],
      breadcrumbs: [
        { name: "aisumate", path: "/" },
        { name: "Plain", path: "/tool/tools/rec1" },
      ],
    });
    const page = blocks[0] as {
      mainEntity: { "@type": string; reviewRating?: { ratingValue: number }; reviewBody?: string };
    };
    expect(page.mainEntity["@type"]).toBe("Review");
    expect(page.mainEntity.reviewRating?.ratingValue).toBe(4);
    expect(page.mainEntity.reviewBody).toBeUndefined();
    expect(containsAggregateRating(blocks)).toBe(false);
  });

  it("omits Review when there is no rating and no written review", () => {
    const blocks = toolJsonLd({
      title: "Plain — aisumate",
      description: "A listing.",
      pagePath: "/tool/tools/rec1",
      name: "Plain",
      itemType: "SoftwareApplication",
      rating: 0,
      pros: [],
      cons: [],
      breadcrumbs: [
        { name: "aisumate", path: "/" },
        { name: "Plain", path: "/tool/tools/rec1" },
      ],
    });
    const page = blocks[0] as { mainEntity: { "@type": string } };
    expect(page.mainEntity["@type"]).toBe("SoftwareApplication");
    expect(containsAggregateRating(blocks)).toBe(false);
  });

  it("marks blog posts as BlogPosting", () => {
    const blocks = blogJsonLd({
      description: "A weekly roundup.",
      pagePath: "/blog/ai-weekly-november-30-december-6-2026",
      headline: "AI this week",
      datePublished: "2026-12-06",
      author: "AI Sumate",
    });
    const post = blocks[0] as { "@type": string; headline: string; datePublished?: string };
    expect(post["@type"]).toBe("BlogPosting");
    expect(post.headline).toBe("AI this week");
    expect(post.datePublished).toBe("2026-12-06");
    expect((blocks[1] as { "@type": string })["@type"]).toBe("BreadcrumbList");
    expect(containsAggregateRating(blocks)).toBe(false);
  });

  it("describes a category page as a collection without ratings", () => {
    const blocks = directoryJsonLd({
      name: "Video/Image AI tools",
      description: "3 Video/Image listings.",
      pagePath: "/category/video-image",
      items: [{ name: "Dark Studio", path: "/tool/videoImage/rec3ecNSXwfsYqRgiNg" }],
      breadcrumbs: [
        { name: "aisumate", path: "/" },
        { name: "Video/Image AI tools", path: "/category/video-image" },
      ],
    });
    expect((blocks[0] as { "@type": string })["@type"]).toBe("CollectionPage");
    expect(containsAggregateRating(blocks)).toBe(false);
  });
});

describe("half stars", () => {
  it("renders 4.5 as four full stars and one half", () => {
    expect(starFill(4.5)).toEqual(["full", "full", "full", "full", "half"]);
    expect(starFill(4)).toEqual(["full", "full", "full", "full", "empty"]);
    expect(starFill(3.5)).toEqual(["full", "full", "full", "half", "empty"]);
    expect(starFill(5)).toEqual(["full", "full", "full", "full", "full"]);
  });
});

describe("crawler catalogue", () => {
  it("is a visible directory, not a hidden block", () => {
    const src = readFileSync(new URL("../scripts/prerender.ts", import.meta.url), "utf8");
    expect(src).not.toContain('id="seo" hidden');
    expect(src).toContain('id="directory"');
    expect(src).not.toMatch(/id="directory"[^>]*\bhidden\b/);
  });
});
