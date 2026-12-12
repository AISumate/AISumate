/**
 * Privacy + Terms content, bilingual, as data.
 *
 * Single source of truth rendered in two places:
 *  - the React pages at /privacy and /terms (language follows the site toggle)
 *  - the static privacy.html / terms.html that scripts/prerender.ts bakes for
 *    crawlers (English, with the Spanish text available on the live page)
 *
 * Keep statements here factually in sync with what the site actually does.
 */

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalDoc {
  title: string;
  updated: string; // ISO date shown as "Last updated"
  intro: string;
  sections: LegalSection[];
}

const UPDATED = "2026-12-12";

export const PRIVACY: { en: LegalDoc; es: LegalDoc } = {
  en: {
    title: "Privacy Policy",
    updated: UPDATED,
    intro:
      "aisumate is a human-curated directory of AI tools. We built it to be useful without watching you: no advertising trackers, no cookies set by us, and no accounts. The only personal details we hold are the name, email address and newsletter language you give us if you choose to subscribe to our newsletter.",
    sections: [
      {
        heading: "What we collect",
        paragraphs: [
          "Browsing aisumate does not require an account, and we do not set cookies or run advertising or cross-site tracking scripts. Your searches on this site are not recorded by us.",
          "We count visits with Vercel Web Analytics, a privacy-focused service from our hosting provider. It tells us in aggregate which pages are viewed, from which country and on what kind of device. According to Vercel it uses no cookies and does not identify individual visitors or follow them across other sites.",
          "Our hosting provider (Vercel) also processes standard technical request data — such as your IP address — to serve the site and protect it from abuse, as any web host does. We do not use that data to identify or profile you.",
        ],
      },
      {
        heading: "Newsletter",
        paragraphs: [
          "We offer an optional weekly email newsletter about new tools added to the directory. To subscribe you give us your name and email address, choose English or Spanish, and tick a consent box. We use those details for one purpose only: sending you the newsletter. We never sell them or share them with third parties for their own use.",
          "Three services handle these details on our behalf, and only for the newsletter. The sign-up form is provided by Formaloo, a form service, which receives your submission. Our subscriber list is stored in our database, hosted on Supabase. The emails are sent through DreamlitAI, which acts only as our sending service.",
          "The form loads only when you open the newsletter window, so your browser does not contact Formaloo unless you ask for the form. When it does load, Formaloo receives the request (including your IP address) and may set cookies of its own that the form needs to work.",
          "You can unsubscribe at any time with the link in every email, or by writing to hello@aisumate.com. When you unsubscribe we stop emailing you, and we delete your details on request.",
        ],
      },
      {
        heading: "Third-party services you may notice",
        paragraphs: [
          "Tool logos and curated images: these are served through our own site — our server fetches them and our host's cache delivers them, so your browser normally never contacts the tool maker's host or Google's favicon service. Only if one of our copies fails to load may your browser fall back to fetching a logo directly from Google, which would then see that request (including your IP address).",
          "Tool screenshots: tool pages without curated images show an automatic screenshot of the tool's own website, served by WordPress.com's public mShots service. Your browser fetches that screenshot directly from WordPress.com, which therefore sees the request (including your IP address). We ask browsers not to send the referring page address with these image requests.",
          "Fonts are self-hosted — no font request leaves this site.",
        ],
      },
      {
        heading: "Affiliate links",
        paragraphs: [
          "Some outbound links may be affiliate links, which means we may earn a commission if you buy something after clicking them — at no extra cost to you. Affiliate relationships never change a tool's rating or review; ratings are our editorial opinion. Links that may be compensated are marked with rel=\"sponsored\" for search engines and disclosed on the tool's detail view.",
          'Some listings may be sponsored placements. Sponsored listings are always marked with a visible "Sponsored" badge, and sponsorship never changes a tool\'s rating or review.',
        ],
      },
      {
        heading: "Your rights & contact",
        paragraphs: [
          "If you have not subscribed to the newsletter, we hold no personal data about you and there is usually nothing to access or delete. If you have subscribed, you can ask us at any time for a copy of the details we hold, to correct them, or to delete them, and you can withdraw your consent by unsubscribing.",
          "Contact: hello@aisumate.com",
        ],
      },
      {
        heading: "Changes",
        paragraphs: [
          "If our practices change, we will update this page and its date. This version reflects the launch of the newsletter in December 2026. We will never quietly add tracking.",
        ],
      },
    ],
  },
  es: {
    title: "Política de Privacidad",
    updated: UPDATED,
    intro:
      "aisumate es un directorio de herramientas de IA curado por humanos. Lo construimos para ser útil sin vigilarte: sin rastreadores publicitarios, sin cookies propias y sin cuentas. Los únicos datos personales que guardamos son el nombre, el correo y el idioma del boletín que nos indicas si decides suscribirte.",
    sections: [
      {
        heading: "Qué recopilamos",
        paragraphs: [
          "Navegar aisumate no requiere cuenta, y no usamos cookies ni ejecutamos scripts de publicidad o de rastreo entre sitios. Tus búsquedas en este sitio no quedan registradas por nosotros.",
          "Contamos las visitas con Vercel Web Analytics, un servicio de nuestro proveedor de hosting centrado en la privacidad. Nos indica de forma agregada qué páginas se ven, desde qué país y en qué tipo de dispositivo. Según Vercel, no usa cookies y no identifica a visitantes individuales ni los sigue por otros sitios.",
          "Nuestro proveedor de hosting (Vercel) también procesa datos técnicos estándar de cada petición — como tu dirección IP — para servir el sitio y protegerlo de abusos, como cualquier host web. No usamos esos datos para identificarte ni perfilarte.",
        ],
      },
      {
        heading: "Boletín",
        paragraphs: [
          "Ofrecemos un boletín semanal opcional por correo sobre las herramientas nuevas del directorio. Para suscribirte nos das tu nombre y tu correo, eliges inglés o español y marcas una casilla de consentimiento. Usamos esos datos con un único propósito: enviarte el boletín. Nunca los vendemos ni los compartimos con terceros para su propio uso.",
          "Tres servicios tratan estos datos en nuestro nombre, y solo para el boletín. El formulario de suscripción lo proporciona Formaloo, un servicio de formularios, que recibe tu envío. Nuestra lista de suscriptores se almacena en nuestra base de datos, alojada en Supabase. Los correos se envían mediante DreamlitAI, que actúa solo como nuestro servicio de envío.",
          "El formulario solo se carga cuando abres la ventana del boletín, así que tu navegador no contacta con Formaloo a menos que pidas el formulario. Cuando se carga, Formaloo recibe la petición (incluida tu dirección IP) y puede usar cookies propias que el formulario necesita para funcionar.",
          "Puedes darte de baja en cualquier momento con el enlace incluido en cada correo, o escribiendo a hello@aisumate.com. Al darte de baja dejamos de escribirte, y eliminamos tus datos si nos lo pides.",
        ],
      },
      {
        heading: "Servicios de terceros que podrías notar",
        paragraphs: [
          "Logos e imágenes seleccionadas: se sirven a través de nuestro propio sitio — nuestro servidor las obtiene y la caché de nuestro proveedor las entrega, de modo que tu navegador normalmente nunca contacta con el servidor del fabricante ni con el servicio de favicons de Google. Solo si una de nuestras copias falla, tu navegador puede recurrir a cargar un logo directamente desde Google, que entonces vería esa petición (incluida tu IP).",
          "Capturas de herramientas: las páginas sin imágenes seleccionadas muestran una captura automática del sitio web de la propia herramienta, servida por el servicio público mShots de WordPress.com. Tu navegador solicita esa captura directamente a WordPress.com, que por tanto ve la petición (incluida tu IP). Pedimos a los navegadores que no envíen la dirección de la página de origen en esas peticiones de imagen.",
          "Las fuentes están auto-alojadas — ninguna petición de fuentes sale de este sitio.",
        ],
      },
      {
        heading: "Enlaces de afiliado",
        paragraphs: [
          'Algunos enlaces salientes pueden ser de afiliado: podemos ganar una comisión si compras tras hacer clic, sin coste extra para ti. Las relaciones de afiliado nunca cambian la calificación ni la reseña de una herramienta; las calificaciones son nuestra opinión editorial. Los enlaces que pueden ser compensados llevan rel="sponsored" para los buscadores y se divulgan en la vista de detalle.',
          "Algunas fichas pueden ser posiciones patrocinadas. Las fichas patrocinadas llevan siempre una etiqueta visible de «Patrocinado», y el patrocinio nunca cambia la calificación ni la reseña de una herramienta.",
        ],
      },
      {
        heading: "Tus derechos y contacto",
        paragraphs: [
          "Si no te has suscrito al boletín, no guardamos datos personales tuyos y normalmente no hay nada que consultar o borrar. Si te has suscrito, puedes pedirnos en cualquier momento una copia de los datos que guardamos, que los corrijamos o que los eliminemos, y puedes retirar tu consentimiento dándote de baja.",
          "Contacto: hello@aisumate.com",
        ],
      },
      {
        heading: "Cambios",
        paragraphs: [
          "Si nuestras prácticas cambian, actualizaremos esta página y su fecha. Esta versión refleja el lanzamiento del boletín en diciembre de 2026. Nunca añadiremos rastreo en silencio.",
        ],
      },
    ],
  },
};

export const TERMS: { en: LegalDoc; es: LegalDoc } = {
  en: {
    title: "Terms of Use",
    updated: UPDATED,
    intro:
      "Welcome to aisumate. By using this site you agree to these simple terms.",
    sections: [
      {
        heading: "What aisumate is",
        paragraphs: [
          "aisumate is an informational directory: we list, describe, rate and review third-party AI tools. We are not the maker of the tools listed, we do not sell them, and listing a tool is not an endorsement of everything it does.",
        ],
      },
      {
        heading: "Ratings and reviews are opinions",
        paragraphs: [
          "Ratings (1 = Indie · 5 = Market Leader), pros, cons, cost notes and verdicts are editorial opinions based on research at the time of review. They may be outdated or wrong, and may change after further review. Always verify pricing and capabilities with the tool's own site before relying on them.",
        ],
      },
      {
        heading: "Sponsored placements",
        paragraphs: [
          'Some listings may be sponsored: the tool\'s maker or a partner has paid for placement on the site. Every sponsored listing is clearly marked with a visible "Sponsored" badge wherever it appears.',
          "Sponsorship buys visibility only. It never buys a rating, a review, a verdict or the removal of criticism — sponsored tools are reviewed to the same editorial standard as everything else, and their ratings can go down as well as up. A sponsored listing is not an endorsement.",
          "We may decline or end a sponsorship at our sole discretion, including where a tool no longer meets the standards of the directory.",
        ],
      },
      {
        heading: "External links",
        paragraphs: [
          "Outbound links take you to sites we do not control. We are not responsible for their content, pricing, security or privacy practices. Some links may be affiliate links, as disclosed in our Privacy Policy — commissions never influence ratings.",
        ],
      },
      {
        heading: "Newsletter",
        paragraphs: [
          "The weekly newsletter is free and optional. We send it only to people who have subscribed and given their consent, and every email includes an unsubscribe link. How we handle subscriber details is described in our Privacy Policy.",
          "The newsletter is informational, like the rest of the site: the same terms on opinions, sponsored placements and affiliate links apply to it. We may change how often it is sent, or stop sending it, at any time.",
        ],
      },
      {
        heading: "No warranty",
        paragraphs: [
          'The site is provided "as is", without warranties of any kind. To the maximum extent permitted by law, aisumate is not liable for any loss arising from use of the site or of any third-party tool found through it.',
        ],
      },
      {
        heading: "Fair use of our content",
        paragraphs: [
          "You are welcome to link to aisumate and to quote short excerpts with attribution. Wholesale copying of the catalogue, reviews or ratings is not permitted.",
        ],
      },
      {
        heading: "Contact",
        paragraphs: ["Questions about these terms: hello@aisumate.com"],
      },
    ],
  },
  es: {
    title: "Términos de Uso",
    updated: UPDATED,
    intro:
      "Bienvenido a aisumate. Al usar este sitio aceptas estos términos sencillos.",
    sections: [
      {
        heading: "Qué es aisumate",
        paragraphs: [
          "aisumate es un directorio informativo: listamos, describimos, calificamos y reseñamos herramientas de IA de terceros. No somos los creadores de las herramientas listadas, no las vendemos, y listar una herramienta no es un respaldo de todo lo que hace.",
        ],
      },
      {
        heading: "Las calificaciones y reseñas son opiniones",
        paragraphs: [
          "Las calificaciones (1 = Indie · 5 = Líder del mercado), pros, contras, notas de precio y veredictos son opiniones editoriales basadas en investigación al momento de la reseña. Pueden quedar desactualizadas o ser incorrectas, y pueden cambiar tras nuevas revisiones. Verifica siempre precios y capacidades en el sitio de la propia herramienta.",
        ],
      },
      {
        heading: "Posiciones patrocinadas",
        paragraphs: [
          "Algunas fichas pueden estar patrocinadas: el creador de la herramienta o un socio ha pagado por su presencia en el sitio. Toda ficha patrocinada está claramente marcada con una etiqueta visible de «Patrocinado» allí donde aparece.",
          "El patrocinio solo compra visibilidad. Nunca compra una calificación, una reseña, un veredicto ni la retirada de críticas — las herramientas patrocinadas se reseñan con el mismo estándar editorial que todas las demás, y sus calificaciones pueden bajar igual que subir. Una ficha patrocinada no es un respaldo.",
          "Podemos rechazar o terminar un patrocinio a nuestra entera discreción, incluso cuando una herramienta deje de cumplir los estándares del directorio.",
        ],
      },
      {
        heading: "Enlaces externos",
        paragraphs: [
          "Los enlaces salientes llevan a sitios que no controlamos. No somos responsables de su contenido, precios, seguridad ni prácticas de privacidad. Algunos enlaces pueden ser de afiliado, como se divulga en nuestra Política de Privacidad — las comisiones nunca influyen en las calificaciones.",
        ],
      },
      {
        heading: "Boletín",
        paragraphs: [
          "El boletín semanal es gratuito y opcional. Solo lo enviamos a quienes se han suscrito y han dado su consentimiento, y cada correo incluye un enlace para darse de baja. Cómo tratamos los datos de los suscriptores se describe en nuestra Política de Privacidad.",
          "El boletín es informativo, como el resto del sitio: se le aplican los mismos términos sobre opiniones, posiciones patrocinadas y enlaces de afiliado. Podemos cambiar su frecuencia, o dejar de enviarlo, en cualquier momento.",
        ],
      },
      {
        heading: "Sin garantía",
        paragraphs: [
          'El sitio se ofrece "tal cual", sin garantías de ningún tipo. En la máxima medida permitida por la ley, aisumate no es responsable de pérdidas derivadas del uso del sitio o de cualquier herramienta de terceros encontrada a través de él.',
        ],
      },
      {
        heading: "Uso razonable de nuestro contenido",
        paragraphs: [
          "Puedes enlazar a aisumate y citar extractos breves con atribución. No está permitida la copia masiva del catálogo, reseñas o calificaciones.",
        ],
      },
      {
        heading: "Contacto",
        paragraphs: ["Preguntas sobre estos términos: hello@aisumate.com"],
      },
    ],
  },
};
