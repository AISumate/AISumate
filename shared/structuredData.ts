import { SITE_ORIGIN } from "./site";

const PUBLISHER = {
  "@type": "Organization",
  name: "aisumate",
  url: `${SITE_ORIGIN}/`,
  logo: {
    "@type": "ImageObject",
    url: `${SITE_ORIGIN}/aisumate-logo-192.png`,
  },
};

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbList(items: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_ORIGIN}${item.path === "/" ? "/" : item.path}`,
    })),
  };
}

function noteList(items: string[]) {
  if (!items.length) return undefined;
  return {
    "@type": "ItemList",
    itemListElement: items.map((name, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
    })),
  };
}

export interface ToolJsonLdInput {
  title: string;
  description: string;
  pagePath: string;
  name: string;
  itemType: string;
  itemDescription?: string;
  itemUrl?: string;
  /** Editorial market-position rating. Emitted only as a Review rating. */
  rating: number;
  verdict?: string;
  pros: string[];
  cons: string[];
  handwrittenReview?: string;
  breadcrumbs: Crumb[];
}

/**
 * Tool page graph: WebPage whose subject is the software (or the table's
 * schema.org type), plus a Review only when the page has written review
 * content. A single editor reviewRating is included with that Review.
 * aggregateRating is never emitted — there is no user-rating count.
 */
export function toolJsonLd(input: ToolJsonLdInput): unknown[] {
  const subject = {
    "@type": input.itemType,
    name: input.name,
    description: input.itemDescription || undefined,
    url: input.itemUrl || undefined,
  };
  const reviewText = [input.verdict, input.handwrittenReview]
    .map(part => part?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n");
  const hasWrittenReview = Boolean(
    reviewText || input.pros.length || input.cons.length
  );
  // A rating on its own is enough for a Review. The same number is printed
  // on the page ("★ n/5"). It is an editorial market-position score, and it
  // is never an aggregateRating.
  const hasRating = input.rating >= 1 && input.rating <= 5;
  const pageUrl = `${SITE_ORIGIN}${input.pagePath}`;
  const page: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: input.title,
    url: pageUrl,
    description: input.description,
    inLanguage: "en",
    isPartOf: { "@type": "WebSite", name: "aisumate", url: `${SITE_ORIGIN}/` },
    about: subject,
    mainEntity:
      hasWrittenReview || hasRating
        ? {
            "@type": "Review",
            itemReviewed: subject,
            author: PUBLISHER,
            publisher: PUBLISHER,
            reviewBody: reviewText || undefined,
            positiveNotes: noteList(input.pros),
            negativeNotes: noteList(input.cons),
            reviewRating: hasRating
              ? {
                  "@type": "Rating",
                  ratingValue: input.rating,
                  bestRating: 5,
                  worstRating: 1,
                }
              : undefined,
          }
        : subject,
  };
  return [page, breadcrumbList(input.breadcrumbs)];
}

export interface BlogJsonLdInput {
  description: string;
  pagePath: string;
  headline: string;
  datePublished?: string;
  author?: string;
  section?: string;
  image?: string;
}

export function blogJsonLd(input: BlogJsonLdInput): unknown[] {
  const url = `${SITE_ORIGIN}${input.pagePath}`;
  const headline = input.headline.slice(0, 110);
  const posting: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline,
    description: input.description,
    url,
    mainEntityOfPage: url,
    datePublished: input.datePublished,
    inLanguage: "en",
    image: input.image || `${SITE_ORIGIN}/aisumate-logo-192.png`,
    articleSection: input.section || undefined,
    author: { "@type": "Organization", name: input.author || "aisumate" },
    publisher: PUBLISHER,
  };
  return [
    posting,
    breadcrumbList([
      { name: "aisumate", path: "/" },
      { name: headline, path: input.pagePath },
    ]),
  ];
}

export function directoryJsonLd(input: {
  name: string;
  description: string;
  pagePath: string;
  items: { name: string; path: string }[];
  breadcrumbs: Crumb[];
}): unknown[] {
  const url = `${SITE_ORIGIN}${input.pagePath}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: input.name,
      description: input.description,
      url,
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: "aisumate", url: `${SITE_ORIGIN}/` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: input.items.length,
        itemListElement: input.items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          url: `${SITE_ORIGIN}${item.path}`,
        })),
      },
    },
    breadcrumbList(input.breadcrumbs),
  ];
}

/** True when a payload contains AggregateRating or an aggregateRating property. */
export function containsAggregateRating(value: unknown): boolean {
  const seen = new Set<unknown>();
  const walk = (node: unknown): boolean => {
    if (!node || typeof node !== "object") return false;
    if (seen.has(node)) return false;
    seen.add(node);
    if (Array.isArray(node)) return node.some(walk);
    const record = node as Record<string, unknown>;
    if (record["@type"] === "AggregateRating") return true;
    if ("aggregateRating" in record) return true;
    return Object.values(record).some(walk);
  };
  return walk(value);
}
