import { Mail } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useLanguage } from "@/contexts/LanguageContext";

/** The signup form is hosted by Formaloo; see the Newsletter section of shared/legalContent.ts. */
export const NEWSLETTER_FORM_URL = "https://sau5ai.formaloo.me/unab11";

/**
 * Newsletter signup: a trigger plus a dialog holding the Formaloo form.
 *
 * The iframe lives inside DialogContent, which only mounts while the dialog is
 * open, so nobody's browser contacts Formaloo unless they ask for the form.
 * The privacy policy states this; keep the two in step.
 */
export function NewsletterDialog({ variant }: { variant: "header" | "footer" }) {
  const { t } = useLanguage();

  return (
    <Dialog>
      <DialogTrigger asChild>
        {variant === "header" ? (
          <Button
            size="sm"
            className="h-9 rounded-full px-3 font-bold"
            aria-label={t("newsletterButton")}
          >
            <Mail className="h-4 w-4" />
            <span className="hidden sm:inline">{t("newsletterButton")}</span>
          </Button>
        ) : (
          <button
            type="button"
            className="text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            {t("newsletterButton")}
          </button>
        )}
      </DialogTrigger>

      <DialogContent className="max-h-[90vh] gap-3 overflow-y-auto rounded-2xl max-sm:p-3 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: "var(--font-heading)" }}>
            {t("newsletterTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("newsletterNote")}{" "}
            <Link
              href="/privacy"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {t("privacyLink")}
            </Link>
          </DialogDescription>
        </DialogHeader>

        <iframe
          src={NEWSLETTER_FORM_URL}
          title={t("newsletterTitle")}
          // Heights from Formaloo's embed code for the bilingual form: tall enough
          // that the form never scrolls inside itself; the dialog scrolls instead.
          className="h-[1100px] w-full rounded-xl border-0 bg-white max-[480px]:h-[1450px]"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
      </DialogContent>
    </Dialog>
  );
}
