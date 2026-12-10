import { describe, expect, it } from "vitest";
import { PRIVACY, TERMS, UNSUBSCRIBE, legalParts } from "./legalContent";

const AFFILIATE_EN = [
  'Some outbound links may be affiliate links, which means we may earn a commission if you buy something after clicking them — at no extra cost to you. Affiliate relationships never change a tool\'s rating or review; ratings are our editorial opinion. Links that may be compensated are marked with rel="sponsored" for search engines and disclosed on the tool\'s detail view.',
  'Some listings may be sponsored placements. Sponsored listings are always marked with a visible "Sponsored" badge, and sponsorship never changes a tool\'s rating or review.',
];

const AFFILIATE_ES = [
  'Algunos enlaces salientes pueden ser de afiliado: podemos ganar una comisión si compras tras hacer clic, sin coste extra para ti. Las relaciones de afiliado nunca cambian la calificación ni la reseña de una herramienta; las calificaciones son nuestra opinión editorial. Los enlaces que pueden ser compensados llevan rel="sponsored" para los buscadores y se divulgan en la vista de detalle.',
  "Algunas fichas pueden ser posiciones patrocinadas. Las fichas patrocinadas llevan siempre una etiqueta visible de «Patrocinado», y el patrocinio nunca cambia la calificación ni la reseña de una herramienta.",
];

function section(doc: { sections: { heading: string; paragraphs: string[] }[] }, heading: string) {
  const found = doc.sections.find(s => s.heading === heading);
  expect(found, heading).toBeTruthy();
  return found!.paragraphs.join("\n");
}

describe("privacy policy newsletter", () => {
  it("leaves the existing no-analytics lines in place", () => {
    expect(PRIVACY.en.intro).toBe(
      "aisumate is a human-curated directory of AI tools. We built it to be useful without watching you: no analytics, no advertising trackers, no cookies set by us, and no accounts."
    );
    expect(PRIVACY.en.sections[0]?.paragraphs[0]).toBe(
      "Nothing, by default. Browsing aisumate does not require an account and we do not run analytics or tracking scripts. We do not set cookies. Your searches and clicks on this site are not recorded by us."
    );
    expect(PRIVACY.es.intro).toContain("sin analítica");
    expect(PRIVACY.es.intro).toContain("sin cookies propias");
    expect(PRIVACY.es.sections[0]?.paragraphs[0]).toContain(
      "no ejecutamos scripts de analítica ni de rastreo"
    );
  });

  it("keeps the existing affiliate disclosure wording", () => {
    const en = PRIVACY.en.sections.find(s => s.heading === "Affiliate links");
    const es = PRIVACY.es.sections.find(s => s.heading === "Enlaces de afiliado");
    expect(en?.paragraphs).toEqual(AFFILIATE_EN);
    expect(es?.paragraphs).toEqual(AFFILIATE_ES);
  });

  it("covers name, email, purpose, processors, consent, and how to unsubscribe", () => {
    const en = section(PRIVACY.en, "Newsletter");
    expect(en).toContain("name and email address");
    expect(en).toContain("weekly newsletter of new AI tools");
    expect(en).toContain("Signing up is your choice");
    expect(en).toContain("Formaloo");
    expect(en).toContain("Dreamlit");
    expect(en).toContain("one-click unsubscribe link");
    expect(en).toContain("hello@aisumate.com");
    expect(en).toContain('"unsubscribe"');
    expect(en).toContain("[unsubscribe page](/unsubscribe)");
    expect(en).not.toContain("Supabase");
    expect(en).not.toContain("DreamlitAI");
    expect(en).not.toMatch(/delet/i);

    const es = section(PRIVACY.es, "Boletín");
    expect(es).toContain("tu nombre y tu correo");
    expect(es).toContain("boletín semanal de nuevas herramientas de IA");
    expect(es).toContain("Suscribirte es tu decisión");
    expect(es).toContain("Formaloo");
    expect(es).toContain("Dreamlit");
    expect(es).toContain("enlace para darse de baja con un clic");
    expect(es).toContain("hello@aisumate.com");
    expect(es).toContain('"unsubscribe"');
    expect(es).toContain("[página para darse de baja](/unsubscribe)");
    expect(es).not.toContain("Supabase");
    expect(es).not.toContain("DreamlitAI");
  });

  it("does not move the terms date when the privacy date changes", () => {
    expect(PRIVACY.en.updated).toBe("2026-12-10");
    expect(PRIVACY.es.updated).toBe("2026-12-10");
    expect(TERMS.en.updated).toBe("2026-09-01");
    expect(TERMS.es.updated).toBe("2026-09-01");
  });
});

describe("unsubscribe page", () => {
  it("explains the one-click link and the email fallback in both languages", () => {
    expect(UNSUBSCRIBE.en.title).toBe("Unsubscribe");
    expect(UNSUBSCRIBE.en.intro).toContain("one-click unsubscribe link");
    expect(UNSUBSCRIBE.en.intro).toContain("weekly newsletter of new AI tools");
    const en = section(UNSUBSCRIBE.en, "If the link does not work");
    expect(en).toContain(
      "[hello@aisumate.com](mailto:hello@aisumate.com?subject=unsubscribe&body=unsubscribe)"
    );
    expect(en).toContain('"unsubscribe"');

    expect(UNSUBSCRIBE.es.title).toBe("Darse de baja");
    expect(UNSUBSCRIBE.es.intro).toContain("darse de baja con un clic");
    const es = section(UNSUBSCRIBE.es, "Si el enlace no funciona");
    expect(es).toContain("hello@aisumate.com");
    expect(es).toContain('"unsubscribe"');
  });
});

describe("legalParts", () => {
  it("turns same-site paths and the contact mailto into links", () => {
    expect(
      legalParts(
        'Email [hello@aisumate.com](mailto:hello@aisumate.com?subject=unsubscribe&body=unsubscribe) or the [unsubscribe page](/unsubscribe).'
      )
    ).toEqual([
      { type: "text", text: "Email " },
      {
        type: "link",
        text: "hello@aisumate.com",
        href: "mailto:hello@aisumate.com?subject=unsubscribe&body=unsubscribe",
      },
      { type: "text", text: " or the " },
      { type: "link", text: "unsubscribe page", href: "/unsubscribe" },
      { type: "text", text: "." },
    ]);
  });

  it("leaves other hrefs as literal text", () => {
    expect(
      legalParts(
        "See [docs](https://example.com) and [x](mailto:other@example.com)."
      )
    ).toEqual([
      { type: "text", text: "See " },
      { type: "text", text: "[docs](https://example.com)" },
      { type: "text", text: " and " },
      { type: "text", text: "[x](mailto:other@example.com)" },
      { type: "text", text: "." },
    ]);
  });
});
