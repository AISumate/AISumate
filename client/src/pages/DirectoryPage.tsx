import { Link, useParams } from "wouter";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { StarRating } from "@/components/toolVisuals";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDocumentMeta } from "@/lib/documentMeta";
import { trpc } from "@/lib/trpc";

type DirectoryKind = "category" | "best";

/**
 * Human page for /category/<slug> and /best/<slug>.
 * Crawlers receive a static twin of the same title, description and links.
 */
export function DirectoryPage({ kind }: { kind: DirectoryKind }) {
  const params = useParams<{ slug: string }>();
  const slug = params.slug ?? "";
  const { t, language } = useLanguage();

  const query = trpc.directory.page.useInfiniteQuery(
    { kind, slug },
    {
      enabled: slug.length > 0,
      initialCursor: 1,
      getNextPageParam: last => last.nextCursor ?? undefined,
      refetchOnWindowFocus: false,
    }
  );

  const first = query.data?.pages[0];
  const notFound = Boolean(first?.notFound);
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  const total = first?.total ?? 0;

  useDocumentMeta({
    title: notFound ? undefined : first?.title,
    description: notFound ? undefined : first?.description,
    canonicalPath: notFound ? undefined : first?.canonicalPath,
  });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container flex-1 py-7">
        <Link
          href="/#directory"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backHome")}
        </Link>

        {query.isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : notFound || query.isError ? (
          <div className="py-20 text-center">
            <p className="text-lg text-muted-foreground">{t("toolNotFound")}</p>
          </div>
        ) : (
          <article>
            <h1
              className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              {first?.h1}
            </h1>
            <p className="mt-3 max-w-3xl text-base leading-relaxed text-muted-foreground">
              {first?.description}
            </p>
            {first?.relatedPath && first.relatedLabel && (
              <p className="mt-4">
                <Link
                  href={first.relatedPath}
                  className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {first.relatedLabel}
                </Link>
              </p>
            )}
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {items.map(item => {
                const description =
                  language === "es"
                    ? item.descriptionEs || item.description
                    : item.description;
                return (
                  <li
                    key={item.path}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <Link
                      href={item.path}
                      className="font-semibold text-foreground hover:text-primary"
                    >
                      {item.name}
                    </Link>
                    {item.rating > 0 && (
                      <div className="mt-1">
                        <StarRating rating={item.rating} accent="var(--primary)" />
                      </div>
                    )}
                    {description && (
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {description}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <LoadMoreButton
              shown={items.length}
              total={total}
              hasMore={Boolean(query.hasNextPage)}
              pending={query.isFetchingNextPage}
              onClick={() => {
                void query.fetchNextPage();
              }}
            />
          </article>
        )}
      </main>
      <Footer />
    </div>
  );
}
