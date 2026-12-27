import { toolHref } from "./paths";
import { latestSitemapDate, sitemapDate } from "./sitemapDoc";

/** A category needs a real list, not a one-tool doorway. */
export const MIN_CATEGORY_COUNT = 3;
/** Best-of pages are a handful of categories that actually have a list. */
export const MIN_BEST_COUNT = 5;

/**
 * Handful of best-of pages. The category string is the value already stored
 * on listings (Teable "Category" / provider type). A page is emitted only
 * when that exact category has enough listings — never an empty or invented set.
 */
export const BEST_TOPICS: readonly { category: string; title: string }[] = [
  {
    category: "Business Productivity",
    title: "Best AI tools for business productivity",
  },
  { category: "Productivity", title: "Best AI productivity tools" },
  { category: "Chatbots/Agents", title: "Best AI chatbots and agents" },
  { category: "Music/Voice", title: "Best AI music and voice tools" },
  { category: "Design", title: "Best AI design tools" },
  { category: "Video/Image", title: "Best AI video and image tools" },
  { category: "Marketing", title: "Best AI marketing tools" },
  { category: "Development", title: "Best AI development tools" },
];

export interface DirectoryListing {
  tableKey: string;
  id: string;
  name: string;
  description: string;
  descriptionEs: string;
  category: string;
  rating: number;
  /** ISO timestamp from the source record, when one exists. */
  updatedAt: string;
}

export interface DirectoryPageModel {
  kind: "category" | "best";
  slug: string;
  label: string;
  /** Document title, unique per page. */
  title: string;
  /** Visible heading. */
  h1: string;
  description: string;
  path: string;
  listings: DirectoryListing[];
  lastmod?: string;
  /** Sibling page: the best-of list for a category, or the category for a best-of. */
  relatedPath?: string;
  relatedLabel?: string;
}

export function categorySlug(label: string): string {
  const slug = label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug;
}

export function categoryTitle(label: string): string {
  return `${label} AI tools — aisumate`;
}

export function categoryDescription(label: string, count: number): string {
  const noun = count === 1 ? "listing" : "listings";
  return `${count} ${label} ${noun} in the aisumate directory, each with the summary and editorial rating aisumate recorded. Ratings are opinions of market position, not user-review scores.`;
}

export function bestDescription(label: string, count: number): string {
  const noun = count === 1 ? "listing" : "listings";
  return `${count} ${label} ${noun} from the aisumate directory, ordered by the editorial rating on each one. Unrated listings follow in alphabetical order. These ratings are aisumate's opinion of market position, not an average of user reviews.`;
}

export function listingPath(listing: Pick<DirectoryListing, "tableKey" | "id">): string {
  return toolHref(listing.tableKey, listing.id);
}

function dedupeByName(listings: DirectoryListing[]): DirectoryListing[] {
  const kept = new Map<string, DirectoryListing>();
  for (const item of listings) {
    const key = item.name.trim().toLowerCase();
    if (!key || !listingPath(item)) continue;
    const prev = kept.get(key);
    if (!prev || item.rating > prev.rating) kept.set(key, item);
  }
  return Array.from(kept.values());
}

function byName(a: DirectoryListing, b: DirectoryListing): number {
  return a.name.localeCompare(b.name);
}

/** Rated listings first (highest editorial rating), then A–Z. Unrated sink. */
export function byEditorialRating(a: DirectoryListing, b: DirectoryListing): number {
  const ar = a.rating > 0 ? a.rating : -1;
  const br = b.rating > 0 ? b.rating : -1;
  if (br !== ar) return br - ar;
  return byName(a, b);
}

function uniqueSlug(base: string, used: Set<string>): string {
  const root = base || "listings";
  if (!used.has(root)) {
    used.add(root);
    return root;
  }
  let n = 2;
  while (used.has(`${root}-${n}`)) n += 1;
  const next = `${root}-${n}`;
  used.add(next);
  return next;
}

function pageLastmod(listings: DirectoryListing[]): string | undefined {
  return latestSitemapDate(listings.map(item => sitemapDate(item.updatedAt)));
}

export function buildDirectoryPages(listings: DirectoryListing[]): {
  categories: DirectoryPageModel[];
  best: DirectoryPageModel[];
} {
  const groups = new Map<string, DirectoryListing[]>();
  for (const item of dedupeByName(listings)) {
    const label = item.category.trim();
    if (!label) continue;
    const group = groups.get(label);
    if (group) group.push(item);
    else groups.set(label, [item]);
  }

  const used = new Set<string>();
  const categories: DirectoryPageModel[] = [];
  const labels = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b));
  for (const label of labels) {
    const items = groups.get(label) ?? [];
    if (items.length < MIN_CATEGORY_COUNT) continue;
    const base = categorySlug(label);
    if (!base) continue;
    const slug = uniqueSlug(base, used);
    const sorted = [...items].sort(byName);
    categories.push({
      kind: "category",
      slug,
      label,
      title: categoryTitle(label),
      h1: `${label} AI tools`,
      description: categoryDescription(label, sorted.length),
      path: `/category/${slug}`,
      listings: sorted,
      lastmod: pageLastmod(sorted),
    });
  }

  const categoryByLabel = new Map(categories.map(page => [page.label, page]));
  const best: DirectoryPageModel[] = [];
  for (const topic of BEST_TOPICS) {
    const items = groups.get(topic.category) ?? [];
    if (items.length < MIN_BEST_COUNT) continue;
    // /best/<slug> and /category/<slug> are different paths, so the slug may match.
    const slug = categorySlug(topic.category);
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) continue;
    const sorted = [...items].sort(byEditorialRating);
    const category = categoryByLabel.get(topic.category);
    const page: DirectoryPageModel = {
      kind: "best",
      slug,
      label: topic.category,
      title: `${topic.title} — aisumate`,
      h1: topic.title,
      description: bestDescription(topic.category, sorted.length),
      path: `/best/${slug}`,
      listings: sorted,
      lastmod: pageLastmod(sorted),
      relatedPath: category?.path,
      relatedLabel: category ? category.h1 : undefined,
    };
    best.push(page);
    if (category) {
      category.relatedPath = page.path;
      category.relatedLabel = page.h1;
    }
  }

  categories.sort((a, b) => b.listings.length - a.listings.length || a.label.localeCompare(b.label));
  return { categories, best };
}
