// Renderer voor Variant A (statisch/SSG, geen client-side JS).
// Rendert UITSLUITEND de publieke whitelist (navigation, cta, pages) uit basis-0/content/pages.json
// en draait de guard vóór elke output — interne keys kunnen nooit meekomen.
import { toPublicDto } from './allowlist.mjs';
import { assertNoInternalLeak } from './guard.mjs';
import { escapeHtml } from './html.mjs';

export { escapeHtml };

const navHtml = (items) =>
  items.map((i) => `<a href="${escapeHtml(i.slug)}">${escapeHtml(i.label)}</a>`).join('\n    ');

const renderSection = (s, cta) => {
  switch (s.type) {
    case 'hero': {
      // Onbekende ctaKey → fail-fast (gooien), geen stille fallback naar primary.
      const c = cta[s.ctaKey];
      if (!c) throw new Error(`onbekende ctaKey "${s.ctaKey}" in sectie "hero" — voeg de cta toe aan cta in pages.json (of kies een bestaande key)`);
      return `<section class="hero">
  <h1>${escapeHtml(s.heading)}</h1>
  <p>${escapeHtml(s.subheading)}</p>
  <a class="cta" href="${escapeHtml(c.href)}">${escapeHtml(c.label)}</a>
</section>`;
    }
    case 'highlights':
      return `<section class="highlights">
  <h2>${escapeHtml(s.heading)}</h2>
  <ul>
    ${(s.items ?? []).map((i) => `    <li><h3>${escapeHtml(i.title)}</h3><p>${escapeHtml(i.body)}</p></li>`).join('\n')}
  </ul>
</section>`;
    case 'page-header':
      return `<section class="page-header">
  <h1>${escapeHtml(s.heading)}</h1>
  <p>${escapeHtml(s.subheading)}</p>
</section>`;
    case 'contact-block':
      return `<section class="contact-block">
  <h2>${escapeHtml(s.heading)}</h2>
  <p>${escapeHtml(s.body)}</p>
</section>`;
    case 'timeline': {
      // Statische tijdlijn (geen client-side JS): jaarmarker vóór het eerste item van elk jaar,
      // kaarten afwisselend links/rechts (timeline-left/timeline-right) op basis van de itemvolgorde.
      const parts = [];
      let lastYear = null;
      s.items.forEach((item, index) => {
        if (item.year !== lastYear) {
          parts.push(`    <div class="timeline-year"><span>${escapeHtml(item.year)}</span></div>`);
          lastYear = item.year;
        }
        const side = index % 2 === 0 ? 'timeline-left' : 'timeline-right';
        const media = item.media
          ? `\n      <div class="timeline-media"><img src="${escapeHtml(item.media)}" alt="" loading="lazy" width="640" height="320"></div>`
          : '';
        const link = item.link
          ? `\n      <a class="timeline-more" href="${escapeHtml(item.link)}">Lees meer</a>`
          : '';
        parts.push(`    <article class="timeline-item ${side}">
      <div class="timeline-date">${escapeHtml(item.date)}</div>
      <div class="timeline-card">
        <span class="timeline-badge">${escapeHtml(item.category)}</span>
        <h3 class="timeline-title">${escapeHtml(item.title)}</h3>${media}
        <p class="timeline-excerpt">${escapeHtml(item.body)}</p>${link}
      </div>
    </article>`);
      });
      return `<section class="timeline">
  <h2>${escapeHtml(s.heading)}</h2>
  <div class="timeline-rail">
    <div class="timeline-line" aria-hidden="true"></div>
${parts.join('\n')}
  </div>
</section>`;
    }
    default:
      throw new Error(`onbekend sectietype "${s?.type}" — uitbreiden in pages.schema.json`);
  }
};

// Voegt het afgeschermde debugblok toe ná de guard: het blok bevat expres de (geëscapete) bron-JSON
// en is alleen legitiem op non-productie ná geslaagde auth (zie server.mjs) — de guard moet de
// publieke pagina zónder dit blok checken, anders blokkeert hij de legitieme debugweergave.
export function appendDebugBlock(html, source) {
  return html.replace('</body>', `  <details class="debug"><summary>Debug (alleen staging)</summary><pre>${escapeHtml(JSON.stringify(source, null, 2))}</pre></details>\n</body>`);
}

// Rendert één pagina. Retourneert null bij onbekende slug (→ 404).
// noindex: true → <meta name="robots" content="noindex, nofollow"> in de head (staging/preview).
// debug: true → afgeschermd <details>-blok onderaan met bron-JSON (alleen staging, achter auth; noindex in productie).
export function renderPage({ source, slug, noindex = false, debug = false }) {
  const dto = toPublicDto(source);
  const page = dto.pages.find((p) => p.slug === slug);
  if (!page) return null;

  const robots = noindex ? '  <meta name="robots" content="noindex, nofollow">\n' : '';
  const sections = page.sections.map((s) => renderSection(s, dto.cta)).join('\n');

  const html = `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${robots}  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <link rel="stylesheet" href="/tokens.css">
  <link rel="stylesheet" href="/theme.css">
</head>
<body>
  <header><nav>
    ${navHtml(dto.navigation.header)}
  </nav></header>
  <main>
${sections}
  </main>
  <footer><nav>
    ${navHtml(dto.navigation.footer)}
  </nav></footer>
</body>
</html>
`;

  // Harde blokkade vóór output: bij een lek gooit de guard en retourneert de server 404 / faalt de build.
  assertNoInternalLeak(html, source);

  // Debugblok (alleen bereikbaar op non-productie mét auth — zie server.mjs) wordt ná de guard appended.
  return debug ? appendDebugBlock(html, source) : html;
}

// Publieke JSON-response (bijv. /api/pages): DTO-only, guard vóór response.
export function renderApiJson(source) {
  const json = JSON.stringify(toPublicDto(source));
  assertNoInternalLeak(json, source);
  return json;
}
