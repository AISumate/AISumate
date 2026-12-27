import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, ArrowRight, Bot, Check, Link2, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  ReviewDetails,
  StarRating,
  ToolIcon,
  VisitButton,
  formatCompactNumber,
  type ReviewInfo,
} from "@/components/toolVisuals";
import { isLandingTable } from "@shared/simpleTables";
import { isListingTable } from "@shared/listingTables";
import { categorySlug } from "@shared/directoryPages";
import { lastTab } from "@/lib/lastTab";
import { useDocumentMeta } from "@/lib/documentMeta";
import { ToolLanding } from "./ToolLanding";

/**
 * Shareable per-listing page: /tool/:table/:id
 *
 * Every listing the site shows in a modal is also reachable at a real URL, so
 * people can share/bookmark it and crawlers can index it (bots get HTML from
 * server/seoLive.ts, same builders as scripts/prerender.ts, cached about an hour).
 * Data comes from `listing.get` — one full row, plus up to three related cards.
 * The catalogue lists are paged and do not carry review text.
 */

// Which tables get the rich landing layout lives in shared/simpleTables.ts so
// the crawler twins in scripts/prerender.ts stay in step with this page.
// Which table keys are real lives in shared/listingTables.ts.

// Fallback for the back link when there's no remembered tab (a shared link, a
// bookmark). Some tables render as a strip INSIDE another tab rather than as
// their own, so this must name the host tab or SectionTabs shows nothing.
const HOME_TAB: Record<string, string> = {
  thisWeeksAiPicks: "tools",
  weeklyViralGithub: "github",
  sumateTopRecommendations: "aiInfluencers",
  ltds: "tools",
};

export interface AnyListing extends ReviewInfo {
  id: string;
  [k: string]: any;
}

function ToolPageInner({ table, id }: { table: string; id: string }) {
  const { t, language } = useLanguage();
  const source = isListingTable(table);

  const query = trpc.listing.get.useQuery(
    { table, id },
    { enabled: Boolean(source), refetchOnWindowFocus: false }
  );

  const item = (query.data?.item ?? undefined) as AnyListing | undefined;
  const related = (query.data?.related ?? []) as AnyListing[];

  const name = item ? item.name || item.title || "" : "";
  const [copied, setCopied] = useState(false);
  useDocumentMeta({
    title: name ? `${name} — aisumate` : undefined,
    canonicalPath: source ? `/tool/${table}/${id}` : undefined,
  });

  if (!source) return <NotFoundBlock />;
  if (query.isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  if (!item) return <NotFoundBlock />;

  if (isLandingTable(table)) {
    return <ToolLanding table={table} id={id} item={item} related={related} />;
  }

  const description =
    (language === "es"
      ? item.descriptionEs || item.summaryEs
      : item.descriptionEn || item.summaryEn) ||
    item.description ||
    "";
  const category =
    item.category ||
    item.providerType ||
    item.topic ||
    item.platform ||
    (table === "github" || table === "weeklyViralGithub" ? "GitHub Repos" : "");
  const url = item.url || item.repoUrl || item.dealUrl || item.website || "";
  const visitUrl =
    item.isAffiliate && item.affiliateUrl ? item.affiliateUrl : url;
  const categoryPath = category ? `/category/${categorySlug(category)}` : "";
  const copyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/tool/${table}/${id}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable — quietly do nothing */
    }
  };
  const showStars = typeof item.stars === "number" && item.stars > 0;
  const showForks = typeof item.forks === "number" && item.forks > 0;
  const showLanguage = Boolean(item.language);

  return (
    <article className="mx-auto max-w-2xl">
      <nav
        aria-label="Breadcrumb"
        className="mb-4 text-sm text-muted-foreground"
      >
        <Link href="/" className="hover:text-primary">
          {t("brandName")}
        </Link>
        {category && categoryPath && (
          <>
            <span className="px-1.5">/</span>
            <Link href={categoryPath} className="hover:text-primary">
              {category}
            </Link>
          </>
        )}
        <span className="px-1.5">/</span>
        <span className="text-foreground">{name}</span>
      </nav>
      <div className="flex items-center gap-4">
        <div
          className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl ring-2 ring-border"
          style={{
            backgroundColor:
              "color-mix(in oklch, var(--primary) 12%, var(--card))",
          }}
        >
          <ToolIcon
            iconUrl={item.iconUrl}
            siteUrl={url}
            alt={name}
            className="h-full w-full object-contain"
            fallback={<Bot className="h-7 w-7 text-primary" />}
          />
        </div>
        <div className="min-w-0">
          <h1
            className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            {name}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {category && categoryPath && (
              <Link href={categoryPath}>
                <Badge
                  variant="outline"
                  className="border-primary/30 text-primary"
                >
                  {category}
                </Badge>
              </Link>
            )}
            {showStars && (
              <Badge variant="outline">
                {formatCompactNumber(item.stars)} {t("repoStars")}
              </Badge>
            )}
            {showForks && (
              <Badge variant="outline">
                {formatCompactNumber(item.forks)} {t("repoForks")}
              </Badge>
            )}
            {showLanguage && (
              <Badge variant="outline">{item.language}</Badge>
            )}
            {(item.rating ?? 0) > 0 && (
              <StarRating rating={item.rating} accent="var(--primary)" />
            )}
          </div>
        </div>
      </div>

      {description && (
        <p className="mt-6 text-base leading-relaxed text-foreground">
          {description}
        </p>
      )}

      {item.isAffiliate && item.affiliateUrl && (
        <p className="mt-3 text-xs italic text-muted-foreground">
          {t("affiliateDisclosure")}
        </p>
      )}

      <div className="mt-6">
        <ReviewDetails review={item} />
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {visitUrl && (
          <VisitButton url={visitUrl} label={t("visitToolGeneric")} />
        )}
        <button
          type="button"
          onClick={copyPageLink}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Link2 className="h-3.5 w-3.5" />
          )}
          {copied ? t("linkCopied") : t("copyLink")}
        </button>
      </div>

      {related.length > 0 && (
        <div className="mt-10 flex flex-col gap-4">
          <div className="text-[22px] font-extrabold text-foreground">
            {t("relatedIn")} {category}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {related.map(r => {
              const rDesc =
                (language === "es"
                  ? r.descriptionEs || r.summaryEs
                  : r.descriptionEn || r.summaryEn) ||
                r.description ||
                "";
              return (
                <Link
                  key={r.id}
                  href={`/tool/${table}/${r.id}`}
                  className="group flex flex-col gap-2 rounded-xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                >
                  <div className="text-[15px] font-bold text-foreground">
                    {r.name || r.title}
                  </div>
                  <div className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {rDesc}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                    {t("viewTool")}
                    <ArrowRight className="h-3 w-3" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}

function NotFoundBlock() {
  const { t } = useLanguage();
  return (
    <div className="py-20 text-center">
      <p className="text-lg text-muted-foreground">{t("toolNotFound")}</p>
    </div>
  );
}

export default function ToolPage() {
  const params = useParams<{ table: string; id: string }>();
  const { t } = useLanguage();

  // Cards navigate here from anywhere in a long grid — without this the new
  // page opens at the old scroll position.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [params.table, params.id]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container flex-1 py-7">
        <Link
          href={`/#${lastTab(HOME_TAB[params.table] ?? params.table)}`}
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backHome")}
        </Link>
        {/* key: remount when the target changes so the dynamic table hook stays stable */}
        <ToolPageInner
          key={`${params.table}/${params.id}`}
          table={params.table}
          id={params.id}
        />
      </main>
      <Footer />
    </div>
  );
}
