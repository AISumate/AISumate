/**
 * About and Contact copy, bilingual.
 *
 * Rendered by the React pages and baked into static HTML for crawlers.
 * Every sentence is taken from copy the site already publishes (home, hero,
 * footer, privacy, terms, the blog launch standfirst, and the AI-relevance
 * labels). Nothing here adds a team, address, phone number, count, or partner.
 */

import { CONTACT_EMAIL } from "./site";

export interface InfoSection {
  heading: string;
  paragraphs: string[];
}

export interface InfoLink {
  href: string;
  label: string;
}

export interface InfoDoc {
  title: string;
  intro: string;
  sections: InfoSection[];
  links: InfoLink[];
}

/**
 * Affiliate disclosure, verbatim from the privacy page and the footer.
 * About and llms.txt both print these so the wording cannot drift.
 */
export const AFFILIATE_DISCLOSURE = {
  en: [
    "Some outbound links may be affiliate links, which means we may earn a commission if you buy something after clicking them — at no extra cost to you. Affiliate relationships never change a tool's rating or review; ratings are our editorial opinion. Links that may be compensated are marked with rel=\"sponsored\" for search engines and disclosed on the tool's detail view.",
    "Affiliate links may be added to some sites, which provides funding to keep this site alive.",
  ],
  es: [
    'Algunos enlaces salientes pueden ser de afiliado: podemos ganar una comisión si compras tras hacer clic, sin coste extra para ti. Las relaciones de afiliado nunca cambian la calificación ni la reseña de una herramienta; las calificaciones son nuestra opinión editorial. Los enlaces que pueden ser compensados llevan rel="sponsored" para los buscadores y se divulgan en la vista de detalle.',
    "Es posible que se añadan enlaces de afiliados a algunos sitios, lo que ayuda a financiar el mantenimiento de este sitio.",
  ],
} as const;

export const ABOUT: { en: InfoDoc; es: InfoDoc } = {
  en: {
    title: "About",
    intro:
      "aisumate is a directory of AI tools. Discover the best AI productivity tools in one place — browse, search, and find the right tool for your workflow. Each listing is rated and reviewed in English and Spanish.",
    sections: [
      {
        heading: "What aisumate is",
        paragraphs: [
          "aisumate is an informational directory: we list, describe, rate and review third-party AI tools. We are not the maker of the tools listed, we do not sell them, and listing a tool is not an endorsement of everything it does.",
          "Find the right AI tool. Skip the noise. Your gateway to AI productivity.",
          "aisumate publishes honest reviews and straight verdicts, and labels that tell you when a tool is really AI — and when it only sort of is. Those labels are “AI-first” and “AI-enabled”.",
        ],
      },
      {
        heading: "Ratings and reviews",
        paragraphs: [
          "Ratings (1 = Indie · 5 = Market Leader), pros, cons, cost notes and verdicts are editorial opinions based on research at the time of review. They may be outdated or wrong, and may change after further review. Always verify pricing and capabilities with the tool's own site before relying on them.",
          "Ratings are opinions only and may be changed after further review.",
        ],
      },
      {
        heading: "Sponsored placements",
        paragraphs: [
          'Some listings may be sponsored: the tool\'s maker or a partner has paid for placement on the site. Every sponsored listing is clearly marked with a visible "Sponsored" badge wherever it appears.',
          "Sponsorship buys visibility only. It never buys a rating, a review, a verdict or the removal of criticism — sponsored tools are reviewed to the same editorial standard as everything else, and their ratings can go down as well as up. A sponsored listing is not an endorsement.",
        ],
      },
      {
        heading: "Affiliate links",
        paragraphs: [...AFFILIATE_DISCLOSURE.en],
      },
      {
        heading: "Language, privacy, and the blog",
        paragraphs: [
          "The directory is bilingual: English and Spanish. Your language and theme choices are saved only in your own browser.",
          "We set no tracking or advertising cookies and never sell personal data. We count page views in aggregate with cookieless analytics, and we hold your name and email only if you subscribe to the newsletter. Your language and theme choices are saved only in your own browser. Browsing aisumate does not require an account.",
          "The blog publishes long-form comparisons and reports on AI models and tools.",
        ],
      },
      {
        heading: "Contact",
        paragraphs: [
          `Questions about the directory, a privacy request, or these terms: ${CONTACT_EMAIL}`,
        ],
      },
    ],
    links: [
      { href: "/#aiMedia", label: "Blog" },
      { href: "/contact", label: "Contact" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
  es: {
    title: "Acerca de",
    intro:
      "aisumate es un directorio de herramientas de IA. Descubre las mejores herramientas de productividad con IA en un solo lugar. Cada ficha está calificada y reseñada en inglés y español.",
    sections: [
      {
        heading: "Qué es aisumate",
        paragraphs: [
          "aisumate es un directorio informativo: listamos, describimos, calificamos y reseñamos herramientas de IA de terceros. No somos los creadores de las herramientas listadas, no las vendemos, y listar una herramienta no es un respaldo de todo lo que hace.",
          "Encuentra la herramienta de IA correcta. Sin el ruido. Tu puerta de entrada a la productividad con IA.",
          "aisumate publica reseñas honestas y veredictos directos, y etiquetas que indican cuándo una herramienta es realmente de IA y cuándo solo lo es en parte. Esas etiquetas son «IA nativa» y «Con IA».",
        ],
      },
      {
        heading: "Calificaciones y reseñas",
        paragraphs: [
          "Las calificaciones (1 = Indie · 5 = Líder del mercado), pros, contras, notas de precio y veredictos son opiniones editoriales basadas en investigación al momento de la reseña. Pueden quedar desactualizadas o ser incorrectas, y pueden cambiar tras nuevas revisiones. Verifica siempre precios y capacidades en el sitio de la propia herramienta.",
          "Las calificaciones son solo opiniones y pueden cambiar tras una revisión posterior.",
        ],
      },
      {
        heading: "Posiciones patrocinadas",
        paragraphs: [
          "Algunas fichas pueden estar patrocinadas: el creador de la herramienta o un socio ha pagado por su presencia en el sitio. Toda ficha patrocinada está claramente marcada con una etiqueta visible de «Patrocinado» allí donde aparece.",
          "El patrocinio solo compra visibilidad. Nunca compra una calificación, una reseña, un veredicto ni la retirada de críticas — las herramientas patrocinadas se reseñan con el mismo estándar editorial que todas las demás, y sus calificaciones pueden bajar igual que subir. Una ficha patrocinada no es un respaldo.",
        ],
      },
      {
        heading: "Enlaces de afiliado",
        paragraphs: [...AFFILIATE_DISCLOSURE.es],
      },
      {
        heading: "Idioma, privacidad y el blog",
        paragraphs: [
          "El directorio es bilingüe: inglés y español. Tus preferencias de idioma y tema se guardan solo en tu propio navegador.",
          "No usamos cookies de rastreo o publicidad y nunca vendemos datos personales. Contamos las visitas de forma agregada con analíticas sin cookies, y solo guardamos tu nombre y correo si te suscribes al boletín. Tus preferencias de idioma y tema se guardan solo en tu propio navegador. Navegar aisumate no requiere cuenta.",
          "El blog publica comparaciones y reportes largos sobre modelos y herramientas de IA.",
        ],
      },
      {
        heading: "Contacto",
        paragraphs: [
          `Preguntas sobre el directorio, una solicitud de privacidad o estos términos: ${CONTACT_EMAIL}`,
        ],
      },
    ],
    links: [
      { href: "/#aiMedia", label: "Blog" },
      { href: "/contact", label: "Contacto" },
      { href: "/privacy", label: "Privacidad" },
      { href: "/terms", label: "Términos" },
    ],
  },
};

export const CONTACT: { en: InfoDoc; es: InfoDoc } = {
  en: {
    title: "Contact",
    intro: `Questions about the directory, a privacy request, or these terms: ${CONTACT_EMAIL}`,
    sections: [
      {
        heading: "Email",
        paragraphs: [
          `Write to ${CONTACT_EMAIL}. That is the address on the footer, the privacy policy, and the terms of use.`,
        ],
      },
    ],
    links: [
      { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL },
      { href: "/about", label: "About" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
  es: {
    title: "Contacto",
    intro: `Preguntas sobre el directorio, una solicitud de privacidad o estos términos: ${CONTACT_EMAIL}`,
    sections: [
      {
        heading: "Correo",
        paragraphs: [
          `Escríbenos a ${CONTACT_EMAIL}. Es la dirección del pie de página, de la política de privacidad y de los términos de uso.`,
        ],
      },
    ],
    links: [
      { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL },
      { href: "/about", label: "Acerca de" },
      { href: "/privacy", label: "Privacidad" },
      { href: "/terms", label: "Términos" },
    ],
  },
};
