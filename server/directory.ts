import { z } from "zod";
import { LIST_PAGE_SIZE_DEFAULT } from "@shared/listPage";
import {
  buildDirectoryPages,
  listingPath,
  type DirectoryListing,
  type DirectoryPageModel,
} from "@shared/directoryPages";
import { metaDescription } from "@shared/metaDescription";
import { staggeredAll } from "./_core/batch";
import { pageOf } from "./catalogueQuery";
import { publicProcedure, router } from "./_core/trpc";
import {
  fetchAiDiscordTools,
  fetchAiInfraTools,
  fetchAiInfluencersTools,
  fetchAiMediaTools,
  fetchAiSecurityTools,
  fetchAiSitesTools,
  fetchAllTools,
  fetchAuSeoTools,
  fetchBusinessProductivityTools,
  fetchChatbotsTools,
  fetchDesignerTools,
  fetchFreeApisTools,
  fetchFreeLlmIdeTools,
  fetchGithubRepos,
  fetchHardwareTools,
  fetchLlmModels,
  fetchMcpProvidersTools,
  fetchMusicVoiceTools,
  fetchSumateTopRecommendations,
  fetchTestingTools,
  fetchThisWeeksAiPicks,
  fetchVideoImageTools,
  fetchVibeCodingTools,
  fetchVpsCloudTools,
  fetchWeeklyViralGithubRepos,
} from "./teable";

interface SourceRow {
  id?: string;
  name?: string;
  title?: string;
  description?: string;
  descriptionEn?: string;
  descriptionEs?: string;
  summaryEn?: string;
  summaryEs?: string;
  summary?: string;
  whyViral?: string;
  category?: string;
  providerType?: string;
  topic?: string;
  platform?: string;
  rating?: number;
  updatedAt?: string;
}

const SOURCES: { key: string; label: string; fetch: () => Promise<SourceRow[]> }[] = [
  { key: "tools", label: "AI Tools", fetch: fetchAllTools },
  { key: "llms", label: "LLMs", fetch: fetchLlmModels },
  { key: "github", label: "GitHub Repos", fetch: fetchGithubRepos },
  { key: "weeklyViralGithub", label: "GitHub Repos", fetch: fetchWeeklyViralGithubRepos },
  { key: "videoImage", label: "Video & Image", fetch: fetchVideoImageTools },
  { key: "musicVoice", label: "Music & Voice", fetch: fetchMusicVoiceTools },
  { key: "chatbots", label: "Chatbots & Agents", fetch: fetchChatbotsTools },
  { key: "freeApis", label: "Free APIs", fetch: fetchFreeApisTools },
  { key: "freeLlmIde", label: "Free LLM & IDE", fetch: fetchFreeLlmIdeTools },
  { key: "vibeCoding", label: "Vibe Coding", fetch: fetchVibeCodingTools },
  { key: "designerTools", label: "Designer Tools", fetch: fetchDesignerTools },
  { key: "aiInfra", label: "AI Infrastructure", fetch: fetchAiInfraTools },
  { key: "hardware", label: "Hardware & Computers", fetch: fetchHardwareTools },
  { key: "testingTools", label: "Testing Tools", fetch: fetchTestingTools },
  { key: "aiSecurity", label: "AI Security", fetch: fetchAiSecurityTools },
  { key: "businessProductivity", label: "Business Productivity", fetch: fetchBusinessProductivityTools },
  { key: "mcpProviders", label: "MCP Providers", fetch: fetchMcpProvidersTools },
  { key: "vpsCloud", label: "VPS & Cloud", fetch: fetchVpsCloudTools },
  { key: "aiMedia", label: "AI Media", fetch: fetchAiMediaTools },
  { key: "aiInfluencers", label: "AI Influencers", fetch: fetchAiInfluencersTools },
  { key: "aiSites", label: "AI Sites", fetch: fetchAiSitesTools },
  { key: "aiDiscord", label: "AI Discord", fetch: fetchAiDiscordTools },
  { key: "auSeoTools", label: "AU SEO Tools", fetch: fetchAuSeoTools },
  { key: "sumateTopRecommendations", label: "Sumate Top Recommendations", fetch: fetchSumateTopRecommendations },
  { key: "thisWeeksAiPicks", label: "This Week's AI Picks", fetch: fetchThisWeeksAiPicks },
];

function toListing(
  tableKey: string,
  fallbackCategory: string,
  row: SourceRow
): DirectoryListing | null {
  const name = row.name || row.title || "";
  const id = String(row.id ?? "");
  if (!name || !id) return null;
  return {
    tableKey,
    id,
    name,
    description:
      row.descriptionEn || row.summaryEn || row.description || row.summary || row.whyViral || "",
    descriptionEs: row.descriptionEs || row.summaryEs || "",
    category: row.category || row.providerType || row.topic || row.platform || fallbackCategory,
    rating: typeof row.rating === "number" ? row.rating : 0,
    updatedAt: row.updatedAt || "",
  };
}

async function loadListings(): Promise<DirectoryListing[]> {
  const groups = await staggeredAll(
    SOURCES.map(({ key, label, fetch }) => async () => {
      try {
        const rows = await fetch();
        return rows
          .map(row => toListing(key, label, row))
          .filter((row): row is DirectoryListing => row !== null);
      } catch (err) {
        console.warn(`[directory] skipped table "${key}"`, err);
        return [];
      }
    }),
    3,
    200
  );
  return groups.flat();
}

function emptyPage(kind: "category" | "best", slug: string) {
  return {
    notFound: true as const,
    kind,
    slug,
    h1: "",
    title: "",
    description: "",
    canonicalPath: "",
    relatedPath: null as string | null,
    relatedLabel: null as string | null,
    items: [],
    total: 0,
    page: 1,
    limit: LIST_PAGE_SIZE_DEFAULT,
    hasMore: false,
    nextPage: null as number | null,
    nextCursor: null as number | null,
  };
}

function pagePayload(page: DirectoryPageModel, pageNumber: number) {
  const paged = pageOf(page.listings, pageNumber, LIST_PAGE_SIZE_DEFAULT);
  return {
    notFound: false as const,
    kind: page.kind,
    slug: page.slug,
    h1: page.h1,
    title: page.title,
    description: page.description,
    canonicalPath: page.path,
    relatedPath: page.relatedPath ?? null,
    relatedLabel: page.relatedLabel ?? null,
    items: paged.slice.map(item => ({
      name: item.name,
      path: listingPath(item),
      description: metaDescription(item.description, 220),
      descriptionEs: metaDescription(item.descriptionEs, 220),
      rating: item.rating,
      category: item.category,
    })),
    total: paged.total,
    page: paged.page,
    limit: paged.limit,
    hasMore: paged.hasMore,
    nextPage: paged.nextPage,
    nextCursor: paged.nextCursor,
  };
}

export const directoryRouter = router({
  /** Category and best-of pages that exist for the current catalogue. */
  index: publicProcedure.query(async () => {
    const { categories, best } = buildDirectoryPages(await loadListings());
    return {
      categories: categories.map(page => ({
        slug: page.slug,
        label: page.label,
        path: page.path,
        count: page.listings.length,
      })),
      best: best.map(page => ({
        slug: page.slug,
        label: page.label,
        title: page.h1,
        path: page.path,
        count: page.listings.length,
      })),
    };
  }),

  /** One page of a category or best-of list. Never the whole table. */
  page: publicProcedure
    .input(
      z.object({
        kind: z.enum(["category", "best"]),
        slug: z.string().min(1).max(80),
        cursor: z.number().int().min(1).max(10_000).nullish(),
        page: z.number().int().min(1).max(10_000).optional(),
      })
    )
    .query(async ({ input }) => {
      const { categories, best } = buildDirectoryPages(await loadListings());
      let pages: DirectoryPageModel[];
      switch (input.kind) {
        case "category":
          pages = categories;
          break;
        case "best":
          pages = best;
          break;
        default: {
          const _exhaustive: never = input.kind;
          return emptyPage(_exhaustive, input.slug);
        }
      }
      const found = pages.find(page => page.slug === input.slug);
      if (!found) return emptyPage(input.kind, input.slug);
      return pagePayload(found, input.page ?? input.cursor ?? 1);
    }),
});
