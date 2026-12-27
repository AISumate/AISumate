import { useEffect } from "react";
import { Link } from "wouter";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { useDocumentMeta } from "@/lib/documentMeta";

/**
 * Public blog index at /blog. Lists every published AI Media post.
 * Crawlers get HTML from server/seoLive.ts.
 */
export default function BlogIndex() {
  const { t, language } = useLanguage();
  const query = trpc.listing.blogIndex.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });
  const posts = query.data?.posts ?? [];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useDocumentMeta({
    title: `${t("blogIndexTitle")} — aisumate`,
    canonicalPath: "/blog",
  });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container flex-1 py-7">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backHome")}
        </Link>
        <h1
          className="text-3xl font-bold tracking-tight text-foreground"
          style={{ fontFamily: "var(--font-heading)" }}
        >
          {t("blogIndexTitle")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {t("blogIndexSubtitle")}
        </p>

        {query.isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : posts.length === 0 ? (
          <p className="mt-10 text-muted-foreground">{t("blogIndexEmpty")}</p>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-4">
            {posts.map(post => {
              const desc =
                (language === "es"
                  ? post.descriptionEs || post.descriptionEn
                  : post.descriptionEn) || "";
              const date = post.publishedDate
                ? post.publishedDate.slice(0, 10)
                : "";
              return (
                <li key={post.id}>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="block rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
                  >
                    <div className="text-lg font-bold text-foreground">
                      {post.name}
                    </div>
                    {date && (
                      <time
                        dateTime={date}
                        className="mt-1 block text-xs text-muted-foreground"
                      >
                        {date}
                      </time>
                    )}
                    {desc && (
                      <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                        {desc}
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
      <Footer />
    </div>
  );
}
