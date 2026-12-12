import { Button } from "@/components/ui/button";
import { MatrixRain } from "@/components/MatrixRain";
import { useLanguage } from "@/contexts/LanguageContext";

export function Hero({
  toolCount,
  isLoading,
}: {
  toolCount: number;
  isLoading?: boolean;
}) {
  const { t } = useLanguage();

  const browse = () =>
    document
      .getElementById("directory")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    // The hero is black in both themes: the rain is its whole background and
    // the copy sits centred on top in white.
    // z-40: the search dropdown must paint over the sticky category nav (z-30) below.
    <section className="relative z-40 overflow-hidden border-b border-border bg-black text-white">
      <MatrixRain className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* Quiets the rain behind the copy so the headline stays the loudest
          thing; the edges are left at full strength. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 62% 78% at 50% 50%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.78) 45%, rgba(0,0,0,0) 100%)",
        }}
      />

      <div className="container relative flex flex-col items-center py-20 text-center sm:py-28 lg:py-36">
        <h1 className="text-[clamp(2.6rem,7vw,5.5rem)] font-semibold leading-[0.98] tracking-[-0.045em] text-balance text-white">
          {t("heroHeadlineLine1")} {t("heroHeadlineHighlight")}.
          <br />
          {t("heroHeadlineLine2")}
        </h1>

        <p className="mt-6 max-w-xl text-base leading-relaxed text-white/70 sm:text-lg">
          {t("heroDescription")}
        </p>

        <Button
          size="lg"
          onClick={browse}
          className="mt-9 h-12 rounded-full px-7 text-base font-semibold"
        >
          {isLoading || toolCount === 0
            ? t("heroBrowseAll")
            : `${t("heroBrowsePrefix")} ${toolCount.toLocaleString()} ${t("heroBrowseSuffix")}`}
        </Button>

        <ul className="mt-6 flex items-center whitespace-nowrap text-xs text-white/60 sm:text-sm">
          <li className="pr-3 sm:pr-4">{t("trustCurated")}</li>
          <li className="border-l border-white/20 px-3 sm:px-4">
            {t("trustBilingual")}
          </li>
          <li className="border-l border-white/20 pl-3 sm:pl-4">
            {t("heroUpdatedDaily")}
          </li>
        </ul>
      </div>
    </section>
  );
}
