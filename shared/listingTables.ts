/**
 * Tables that have a real /tool/<table>/<id> page.
 * Shared by the React route guard and the edge 404 for junk table keys.
 */
export const LISTING_TABLES: readonly string[] = [
  "tools",
  "llms",
  "github",
  "weeklyViralGithub",
  "videoImage",
  "musicVoice",
  "chatbots",
  "freeApis",
  "freeLlmIde",
  "vibeCoding",
  "designerTools",
  "aiInfra",
  "hardware",
  "testingTools",
  "aiSecurity",
  "businessProductivity",
  "mcpProviders",
  "vpsCloud",
  "aiMedia",
  "aiInfluencers",
  "aiSites",
  "aiDiscord",
  "auSeoTools",
  "sumateTopRecommendations",
  "thisWeeksAiPicks",
  "ltds",
];

const LISTING_TABLE_SET: ReadonlySet<string> = new Set(LISTING_TABLES);

export function isListingTable(table: string): boolean {
  return LISTING_TABLE_SET.has(table);
}
