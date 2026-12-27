import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { NewsletterDialog } from "@/components/NewsletterDialog";

export function Footer() {
  const { t } = useLanguage();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border py-8 mt-auto bg-secondary/30">
      <div className="container text-center">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-primary">{t("brandName")}</span> —{" "}
          {t("footerText")}
        </p>

        <p className="mt-3 text-sm text-muted-foreground">
          {t("footerContactLabel")}{" "}
          <a
            href="mailto:hello@aisumate.com"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            hello@aisumate.com
          </a>
        </p>

        {/* Disclosures — kept narrow and quiet so they read as fine print, not body copy. */}
        <div className="mx-auto mt-4 max-w-2xl space-y-1.5 text-xs leading-relaxed text-muted-foreground/80">
          <p>{t("footerPrivacy")}</p>
          <p>{t("footerRatingsDisclaimer")}</p>
          <p>{t("footerAffiliateDisclaimer")}</p>
        </div>

        {/* Standalone legal pages */}
        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold">
          <Link
            href="/blog"
            className="text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            {t("blogLink")}
          </Link>
          <Link
            href="/about"
            className="text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            {t("aboutLink")}
          </Link>
          <Link
            href="/contact"
            className="text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            {t("contactLink")}
          </Link>
          <Link
            href="/privacy"
            className="text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            {t("privacyLink")}
          </Link>
          <Link
            href="/terms"
            className="text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            {t("termsLink")}
          </Link>
          <NewsletterDialog variant="footer" />
        </p>

        <p className="text-xs text-muted-foreground/70 mt-4">
          © {year} {t("brandName")}. {t("footerRights")}.
        </p>
      </div>
    </footer>
  );
}
