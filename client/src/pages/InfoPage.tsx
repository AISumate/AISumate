import { useEffect } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import type { InfoDoc } from "@shared/sitePages";
import { CONTACT_EMAIL } from "@shared/site";

/**
 * Shared renderer for About and Contact. Copy lives in shared/sitePages.ts
 * (bilingual, also baked into static pages for crawlers). Language follows
 * the site toggle, the same way Privacy and Terms do.
 */
export function InfoPage({ doc }: { doc: { en: InfoDoc; es: InfoDoc } }) {
  const { language, t } = useLanguage();
  const d = language === "es" ? doc.es : doc.en;

  useEffect(() => {
    document.title = `${d.title} — aisumate`;
    return () => {
      document.title = "aisumate — AI Productivity Tools Directory";
    };
  }, [d.title]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container max-w-3xl flex-1 py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backHome")}
        </Link>

        <div className="mt-6 border-l-4 border-primary pl-4">
          <h1
            className="text-3xl font-bold tracking-tight text-foreground"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            {d.title}
          </h1>
        </div>

        <p className="mt-6 text-base leading-relaxed text-foreground">
          <WithEmail text={d.intro} />
        </p>

        {d.sections.map(s => (
          <section key={s.heading} className="mt-8">
            <h2 className="text-xl font-semibold text-foreground">
              {s.heading}
            </h2>
            {s.paragraphs.map((p, i) => (
              <p
                key={i}
                className="mt-3 text-sm leading-relaxed text-muted-foreground"
              >
                <WithEmail text={p} />
              </p>
            ))}
          </section>
        ))}

        {d.links.length > 0 && (
          <p className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold">
            {d.links.map(l =>
              l.href.startsWith("/") && !l.href.startsWith("/#") ? (
                <Link
                  key={l.href}
                  href={l.href}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {l.label}
                </Link>
              ) : (
                <a
                  key={l.href}
                  href={l.href}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {l.label}
                </a>
              )
            )}
          </p>
        )}
      </main>
      <Footer />
    </div>
  );
}

function WithEmail({ text }: { text: string }) {
  if (!text.includes(CONTACT_EMAIL)) return <>{text}</>;
  const parts = text.split(CONTACT_EMAIL);
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
          )}
        </span>
      ))}
    </>
  );
}
