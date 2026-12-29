import { afterEach, describe, expect, it, vi } from "vitest";

describe("fetchWeeklyViralGithubRepos sort", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("orders the latest Week Ending first, then Weekly Rank, with missing values last", async () => {
    process.env.TEABLE_API_KEY = "test-key";
    process.env.TEABLE_API_URL = "https://teable.test/api";
    process.env.TEABLE_WEEKLY_VIRAL_GITHUB_TABLE_ID = "tblWeeklyViral";

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            records: [
              {
                id: "old-rank-1",
                name: "BitterSecurity/Decepticon",
                fields: {
                  Name: "BitterSecurity/Decepticon",
                  "Weekly Rank": "1",
                  "Week Ending": "2026-12-20",
                  "Stars This Week": "9000",
                },
              },
              {
                id: "new-rank-2",
                name: "GNM",
                fields: {
                  Name: "GNM",
                  "Weekly Rank": "2",
                  "Week Ending": "2026-12-27",
                  "Stars This Week": "100",
                },
              },
              {
                id: "missing-date",
                name: "undated-rank-1",
                fields: {
                  Name: "undated-rank-1",
                  "Weekly Rank": "1",
                  "Stars This Week": "50",
                },
              },
              {
                id: "new-rank-1",
                name: "reverse-api-engineer",
                fields: {
                  Name: "reverse-api-engineer",
                  "Weekly Rank": "1",
                  "Week Ending": "2026-12-27",
                  "Stars This Week": "200",
                },
              },
              {
                id: "missing-rank",
                name: "unranked-latest-week",
                fields: {
                  Name: "unranked-latest-week",
                  "Week Ending": "2026-12-27",
                  "Stars This Week": "10",
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    vi.resetModules();
    const { fetchWeeklyViralGithubRepos } = await import("./teable");
    const repos = await fetchWeeklyViralGithubRepos();

    expect(repos.map(repo => repo.name)).toEqual([
      "reverse-api-engineer",
      "GNM",
      "unranked-latest-week",
      "BitterSecurity/Decepticon",
      "undated-rank-1",
    ]);
    expect(
      repos.slice(0, 2).every(repo => repo.weekEnding.startsWith("2026-12-27"))
    ).toBe(true);
  });
});
