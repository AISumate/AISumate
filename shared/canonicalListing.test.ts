import { describe, expect, it } from "vitest";
import {
  type CanonicalListing,
  canonicalMap,
  sitemapToolPaths,
  toolPath,
} from "./canonicalListing";

function row(
  partial: Pick<CanonicalListing, "tableKey" | "id" | "name" | "url"> &
    Partial<Pick<CanonicalListing, "pros" | "verdict">>
): CanonicalListing {
  return { pros: "", verdict: "", ...partial };
}

/**
 * Live listings whose exact name was absent from the sitemap because they
 * share a homepage with a differently named row. Captured from the public
 * feeds on 2026-12-09. The two "Devin" rows are the same name and the same
 * URL, so they are one product and one of them stays the duplicate.
 */
const NAME_ORPHANS: CanonicalListing[] = [
  row({
    tableKey: "llms",
    id: "recDEERezwxmDbwf1Al",
    name: "AdCreative",
    url: "https://www.adcreative.ai/",
  }),
  row({
    tableKey: "videoImage",
    id: "reca2XhyIFK8U2IA0vE",
    name: "Luma Dream Machine",
    url: "https://lumalabs.ai",
  }),
  row({
    tableKey: "chatbots",
    id: "rec4OE26YLtvHLOtfAt",
    name: "Agents by Zapier",
    url: "https://zapier.com",
  }),
  row({
    tableKey: "chatbots",
    id: "recloKKWGlcPQI5AjZV",
    name: "Devin",
    url: "https://devin.ai",
  }),
  row({
    tableKey: "freeApis",
    id: "recycgNdFebPtgQxI0o",
    name: "Exa AI",
    url: "https://exa.ai",
  }),
  row({
    tableKey: "freeLlmIde",
    id: "rec16sSzXTIFPyDlJGE",
    name: "Microsoft Copilot",
    url: "https://copilot.microsoft.com",
  }),
  row({
    tableKey: "vibeCoding",
    id: "recYHZCRqJnK5FhY9Xg",
    name: "Bubble",
    url: "https://bubble.io",
  }),
  row({
    tableKey: "vibeCoding",
    id: "recOQSSRdFNzBb8AP1D",
    name: "Devin",
    url: "https://devin.ai",
  }),
  row({
    tableKey: "designerTools",
    id: "recCxYy1Yj8HGwpWdkZ",
    name: "Anima",
    url: "https://www.animaapp.com/",
  }),
  row({
    tableKey: "designerTools",
    id: "recMzerSG90lm5GQIaz",
    name: "Builder.io (design-to-code AI)",
    url: "https://www.builder.io/",
  }),
  row({
    tableKey: "designerTools",
    id: "rec4FABZjkUhvEoZPEa",
    name: "Builder.io AI designer agent",
    url: "https://www.builder.io/",
  }),
  row({
    tableKey: "designerTools",
    id: "recUyt0ZmmIaKfD3Uvx",
    name: "Descript (Overdub & visuals)",
    url: "https://www.descript.com/",
  }),
  row({
    tableKey: "designerTools",
    id: "recd7Ek4cNET1W4JHpU",
    name: "Durable AI website builder",
    url: "https://durable.co/",
  }),
  row({
    tableKey: "designerTools",
    id: "recMrCq6TY9GJRE81nS",
    name: "Galileo AI",
    url: "https://galileo.ai/",
  }),
  row({
    tableKey: "businessProductivity",
    id: "recSwyXiF6WQ2U5ayCd",
    name: "AI by Zapier",
    url: "https://zapier.com",
  }),
  row({
    tableKey: "businessProductivity",
    id: "recYktjv5slF7bUFYJB",
    name: "Apollo.io",
    url: "https://apollo.io",
  }),
  row({
    tableKey: "businessProductivity",
    id: "recIqAwNNWcgsTFb5I1",
    name: "Bardeen",
    url: "https://bardeen.ai",
  }),
  row({
    tableKey: "businessProductivity",
    id: "rec5GcRCGNnmRhGvzjq",
    name: "Bluedot AI",
    url: "https://www.bluedothq.com/",
  }),
  row({
    tableKey: "aiSites",
    id: "recgcJhSenmH0LWwnLN",
    name: "Carlos Santana / ML en español notes",
    url: "https://www.youtube.com/@DotCSV",
  }),
  row({
    tableKey: "auSeoTools",
    id: "recywKiOsz1CDYopXL0",
    name: "Writesonic",
    url: "https://writesonic.com",
  }),
  row({
    tableKey: "sumateTopRecommendations",
    id: "recLkw9uLSTLVcISlkx",
    name: "Nate Herk | AI Automation",
    url: "https://youtube.com/@nateherk",
  }),
  row({
    tableKey: "videoImage",
    id: "recwl5E9vQ1BhsBzf08",
    name: "VEED",
    url: "https://www.veed.io/",
  }),
  row({
    tableKey: "videoImage",
    id: "rec3ybBMrhlkFCz3VTN",
    name: "Vidflux - Bikini Video Generator",
    url: "https://vidflux.ai/",
  }),
  row({
    tableKey: "llms",
    id: "recNcEBnOrMFA4IrRcp",
    name: "Grok by xAI",
    url: "https://x.ai/grok",
  }),
  row({
    tableKey: "chatbots",
    id: "recqAHtjZAlV50Zf27x",
    name: "Gemini",
    url: "https://gemini.google.com",
  }),
  row({
    tableKey: "chatbots",
    id: "rec0PeHO6CtUu43uwpl",
    name: "Genspark",
    url: "https://www.genspark.ai/",
  }),
  row({
    tableKey: "chatbots",
    id: "rectP1Wi5bgH4wSjS2L",
    name: "Intercom",
    url: "https://www.intercom.com",
  }),
  row({
    tableKey: "chatbots",
    id: "rechHHyjeRfuMS7OebS",
    name: "Nouraa.ai",
    url: "https://nouraa.ai",
  }),
  row({
    tableKey: "chatbots",
    id: "recqEQeLTIiDGs0L5Hc",
    name: "Reflect",
    url: "https://reflect.app",
  }),
  row({
    tableKey: "vibeCoding",
    id: "recgagFnukMwIJnFqsC",
    name: "Replit",
    url: "https://replit.com/",
  }),
  row({
    tableKey: "designerTools",
    id: "recP0uh5KEIfcRjHKEp",
    name: "Pika Labs",
    url: "https://pika.art/",
  }),
  row({
    tableKey: "designerTools",
    id: "recr6KRcEqwO1esq4KG",
    name: "Stable Diffusion (various UIs)",
    url: "https://stability.ai/",
  }),
  row({
    tableKey: "designerTools",
    id: "recUdfdlpumi3zxUmWn",
    name: "Stitch (Stitch 2.0 by Google)",
    url: "https://stitch.withgoogle.com/",
  }),
  row({
    tableKey: "designerTools",
    id: "recPfj6mIDVBXYpXgml",
    name: "Veed.io (AI editing)",
    url: "https://www.veed.io/",
  }),
  row({
    tableKey: "chatbots",
    id: "rec0vObWG2f5CR63Hsn",
    name: "Smarter ChatGPT by Athena AI",
    url: "https://athenachat.bot/",
  }),
  row({
    tableKey: "businessProductivity",
    id: "recNHa2XWWohhkSPGzh",
    name: "Craft",
    url: "https://www.craft.do/",
  }),
  row({
    tableKey: "businessProductivity",
    id: "rec2uFyYe0uGtEfr8or",
    name: "Folk CRM",
    url: "https://www.folk.app/",
  }),
  row({
    tableKey: "businessProductivity",
    id: "recPaGrfjbNZN94AJkS",
    name: "GenPPT AI",
    url: "https://genppt.com/",
  }),
  row({
    tableKey: "businessProductivity",
    id: "rec3BX5SwkKZcjhziqE",
    name: "Glide AI",
    url: "https://glideapps.com",
  }),
  row({
    tableKey: "businessProductivity",
    id: "recE6ITZFAUMl1j2gBP",
    name: "Granola",
    url: "https://www.granola.ai/",
  }),
  row({
    tableKey: "businessProductivity",
    id: "rec75HIBc8jnFby2rv9",
    name: "Zapier",
    url: "https://zapier.com/",
  }),
  row({
    tableKey: "businessProductivity",
    id: "rec27YxW0V2lBq0YIck",
    name: "Relay",
    url: "https://www.relay.app",
  }),
  row({
    tableKey: "businessProductivity",
    id: "recOb3dBslrfKmhm5EY",
    name: "Spinach",
    url: "https://www.spinach.ai/",
  }),
];

describe("sitemap canonical identity", () => {
  it("lists the 43 name-orphaned tools even when another product shares the homepage", () => {
    expect(NAME_ORPHANS).toHaveLength(43);
    const decoys = NAME_ORPHANS.map(e =>
      row({
        tableKey: "tools",
        id: `win-${e.id}`,
        name: "Different Product",
        url: e.url,
      })
    );
    const indexed = new Set(sitemapToolPaths([...NAME_ORPHANS, ...decoys]));
    const indexedNames = new Set(
      [...NAME_ORPHANS, ...decoys]
        .filter(e => indexed.has(toolPath(e)))
        .map(e => e.name.trim().toLowerCase().replace(/\s+/g, " "))
    );
    for (const e of NAME_ORPHANS) {
      expect(
        indexedNames.has(e.name.trim().toLowerCase().replace(/\s+/g, " "))
      ).toBe(true);
    }
    // Same name and same URL: one canonical. chatbots outranks vibeCoding.
    expect(indexed.has(toolPath(NAME_ORPHANS[3]))).toBe(true);
    expect(indexed.has(toolPath(NAME_ORPHANS[7]))).toBe(false);
    expect(
      canonicalMap(NAME_ORPHANS).get("vibeCoding/recOQSSRdFNzBb8AP1D")
    ).toBe("/tool/chatbots/recloKKWGlcPQI5AjZV");
  });

  it("keeps a this-week pick out when the same product already has a category page", () => {
    const entries = [
      row({
        tableKey: "tools",
        id: "recTool",
        name: "Dark Studio",
        url: "https://darkstud.io",
      }),
      row({
        tableKey: "thisWeeksAiPicks",
        id: "recPick",
        name: "Dark Studio",
        url: "https://darkstud.io/",
      }),
    ];
    const indexed = sitemapToolPaths(entries);
    expect(indexed).toEqual(["/tool/tools/recTool"]);
    expect(canonicalMap(entries).get("thisWeeksAiPicks/recPick")).toBe(
      "/tool/tools/recTool"
    );
  });

  it("collapses a same-name cross-list and keeps the evergreen table", () => {
    const entries = [
      row({
        tableKey: "musicVoice",
        id: "recMusic",
        name: "Suno",
        url: "https://suno.com/welcome",
      }),
      row({
        tableKey: "tools",
        id: "recTools",
        name: "SUNO",
        url: "https://www.suno.com/welcome?utm_source=aisumate",
      }),
    ];
    expect(sitemapToolPaths(entries)).toEqual(["/tool/tools/recTools"]);
  });

  it("does not collapse different products that only share a host", () => {
    const entries = [
      row({
        tableKey: "chatbots",
        id: "recBot",
        name: "Botsonic",
        url: "https://writesonic.com",
      }),
      row({
        tableKey: "auSeoTools",
        id: "recSeo",
        name: "Writesonic",
        url: "https://writesonic.com/",
      }),
    ];
    expect(sitemapToolPaths(entries).sort()).toEqual([
      "/tool/auSeoTools/recSeo",
      "/tool/chatbots/recBot",
    ]);
  });

  it("lets a reviewed copy win over an unreviewed copy of the same product", () => {
    const entries = [
      row({
        tableKey: "designerTools",
        id: "recDesign",
        name: "Galileo",
        url: "https://galileo.ai/",
      }),
      row({
        tableKey: "testingTools",
        id: "recTest",
        name: "Galileo",
        url: "https://galileo.ai/",
        verdict: "Useful for visual QA.",
      }),
    ];
    expect(sitemapToolPaths(entries)).toEqual(["/tool/testingTools/recTest"]);
  });
});
