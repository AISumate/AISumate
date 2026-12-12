import { Link } from "wouter";
import { trpc } from "@/lib/trpc";

/**
 * Crawlable category and best-of links. The same URLs are in the crawler
 * homepage HTML; this is the human navigation to them.
 */
export function DirectoryBrowse() {
  const query = trpc.directory.index.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });
  const categories = query.data?.categories ?? [];
  const best = query.data?.best ?? [];
  if (query.isError || (!query.isLoading && categories.length === 0 && best.length === 0)) {
    return null;
  }

  const pill =
    "inline-flex items-center rounded-full border border-border px-3 py-1 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground";

  return (
    <nav id="browse" aria-label="Directory" className="border-b border-border bg-background">
      <div className="container py-4">
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {categories.map(page => (
              <Link key={page.path} href={page.path} className={pill}>
                {page.label}
              </Link>
            ))}
          </div>
        )}
        {best.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {best.map(page => (
              <Link key={page.path} href={page.path} className={pill}>
                {page.title}
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}
