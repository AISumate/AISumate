import { useEffect } from "react";
import { SITE_ORIGIN } from "@shared/site";

/**
 * The SPA shell's title, description and canonical are the homepage's.
 * Each real route replaces them while it is open so a client-rendered
 * page is not stuck advertising the homepage.
 */
export function useDocumentMeta(opts: {
  title?: string;
  description?: string;
  canonicalPath?: string;
}) {
  const { title, description, canonicalPath } = opts;
  useEffect(() => {
    const previousTitle = document.title;
    if (title) document.title = title;

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const previousCanonical = canonical?.getAttribute("href") ?? "";
    if (canonical && canonicalPath) {
      canonical.setAttribute("href", `${SITE_ORIGIN}${canonicalPath}`);
    }

    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const previousDescription = meta?.getAttribute("content") ?? "";
    if (meta && description) meta.setAttribute("content", description);

    return () => {
      document.title = previousTitle;
      if (canonical) canonical.setAttribute("href", previousCanonical);
      if (meta) meta.setAttribute("content", previousDescription);
    };
  }, [title, description, canonicalPath]);
}
