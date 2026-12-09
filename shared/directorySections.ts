/**
 * Public directory sections. The home-page category nav, the hash routes
 * (`/#tools`), and llms.txt all read this list so a section cannot be
 * advertised unless the site actually has that tab.
 *
 * Lifetime deals are intentionally absent — that tab is hidden.
 * "This Week's AI Picks" is a strip on Home, not its own tab.
 */

export interface DirectorySection {
  /** Tab id. "home" is the page root; every other id is a `/#<id>` route. */
  id: string;
  labelKey: string;
  blurbKey: string;
}

export interface DirectoryGroup {
  labelKey: string;
  sectionIds: readonly string[];
}

export const DIRECTORY_SECTIONS: readonly DirectorySection[] = [
  { id: "home", labelKey: "tabHome", blurbKey: "heroDescription" },
  { id: "tools", labelKey: "tabTools", blurbKey: "subtitle" },
  { id: "llms", labelKey: "tabLlms", blurbKey: "llmSubtitle" },
  { id: "chatbots", labelKey: "tabChatbots", blurbKey: "chatbotsSubtitle" },
  { id: "freeApis", labelKey: "tabFreeApis", blurbKey: "freeApisSubtitle" },
  {
    id: "videoImage",
    labelKey: "tabVideoImage",
    blurbKey: "videoImageSubtitle",
  },
  {
    id: "musicVoice",
    labelKey: "tabMusicVoice",
    blurbKey: "musicVoiceSubtitle",
  },
  {
    id: "designerTools",
    labelKey: "tabDesignerTools",
    blurbKey: "designerToolsSubtitle",
  },
  {
    id: "businessProductivity",
    labelKey: "tabBusinessProductivity",
    blurbKey: "businessProductivitySubtitle",
  },
  {
    id: "auSeoTools",
    labelKey: "tabAuSeoTools",
    blurbKey: "auSeoToolsSubtitle",
  },
  {
    id: "vibeCoding",
    labelKey: "tabVibeCoding",
    blurbKey: "vibeCodingSubtitle",
  },
  {
    id: "freeLlmIde",
    labelKey: "tabFreeLlmIde",
    blurbKey: "freeLlmIdeSubtitle",
  },
  {
    id: "mcpProviders",
    labelKey: "tabMcpProviders",
    blurbKey: "mcpProvidersSubtitle",
  },
  {
    id: "testingTools",
    labelKey: "tabTestingTools",
    blurbKey: "testingToolsSubtitle",
  },
  { id: "aiInfra", labelKey: "tabAiInfra", blurbKey: "aiInfraSubtitle" },
  { id: "vpsCloud", labelKey: "tabVpsCloud", blurbKey: "vpsCloudSubtitle" },
  { id: "hardware", labelKey: "tabHardware", blurbKey: "hardwareSubtitle" },
  {
    id: "aiSecurity",
    labelKey: "tabAiSecurity",
    blurbKey: "aiSecuritySubtitle",
  },
  { id: "aiMedia", labelKey: "iconAiMedia", blurbKey: "aiMediaSubtitle" },
  { id: "github", labelKey: "tabGithub", blurbKey: "githubSubtitle" },
  {
    id: "aiInfluencers",
    labelKey: "iconAiInfluencers",
    blurbKey: "aiInfluencersSubtitle",
  },
  { id: "aiSites", labelKey: "iconAiSites", blurbKey: "aiSitesSubtitle" },
  { id: "aiDiscord", labelKey: "iconAiDiscord", blurbKey: "aiDiscordSubtitle" },
];

/** Direct buttons, then the dropdown groups. Order matches the category nav. */
export const DIRECTORY_DIRECT_IDS = ["home", "tools"] as const;

export const DIRECTORY_GROUPS: readonly DirectoryGroup[] = [
  {
    labelKey: "groupModels",
    sectionIds: ["llms", "chatbots", "freeApis"],
  },
  {
    labelKey: "groupCreate",
    sectionIds: ["videoImage", "musicVoice", "designerTools"],
  },
  {
    labelKey: "groupWork",
    sectionIds: ["businessProductivity", "auSeoTools"],
  },
  {
    labelKey: "groupBuild",
    sectionIds: ["vibeCoding", "freeLlmIde", "mcpProviders", "testingTools"],
  },
  {
    labelKey: "groupRun",
    sectionIds: ["aiInfra", "vpsCloud", "hardware", "aiSecurity"],
  },
  {
    labelKey: "groupDiscover",
    sectionIds: ["aiMedia", "github", "aiInfluencers", "aiSites", "aiDiscord"],
  },
];

export function directorySection(id: string): DirectorySection | undefined {
  return DIRECTORY_SECTIONS.find(s => s.id === id);
}

/** Public URL for a section. Home is `/`; every other tab is a hash route. */
export function directoryPath(id: string): string {
  return id === "home" ? "/" : `/#${id}`;
}
