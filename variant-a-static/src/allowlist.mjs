// Publieke allowlist — code-afdwinging van het renderer-contract uit basis-0/content/README.md.
// ALLEEN de keys/velden hieronder mogen ooit een publieke payload (HTML, JSON, bundle) in.
// Alles daarbuiten (bijv. "meta" met "visibility": "internal") wordt hier expliciet weggefilterd.

export const PUBLIC_TOP_LEVEL_KEYS = ['navigation', 'cta', 'pages'];

const NAV_FIELDS = ['label', 'slug'];
const CTA_FIELDS = ['label', 'href'];
const PAGE_FIELDS = ['id', 'slug', 'title', 'description', 'sections'];
const ITEM_FIELDS = ['title', 'body'];
// Timeline-items (sectietype "timeline") hebben eigen velden; media/link zijn same-origin
// asset-/pagina-paden en worden hieronder met assertSafePath gevalideerd.
const TIMELINE_ITEM_FIELDS = ['year', 'date', 'category', 'title', 'body', 'media', 'link'];
const SECTION_FIELDS = {
  hero: ['type', 'heading', 'subheading', 'ctaKey'],
  highlights: ['type', 'heading', 'items'],
  'page-header': ['type', 'heading', 'subheading'],
  'contact-block': ['type', 'heading', 'body'],
  timeline: ['type', 'heading', 'items'],
};

const pick = (obj, fields) => {
  const out = {};
  for (const f of fields) if (f in obj) out[f] = obj[f];
  return out;
};

// Same-origin pad-validatie (fail-fast): in een publieke payload mogen alléén interne paden —
// beginnend met "/" (nooit "//" protocol-relatief), zonder backslash, zonder ".."-segment en
// zonder scheme (bijv. "javascript:"). Geldt voor navigation-slugs, cta-hrefs en page-slugs.
export function assertSafePath(value, field) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.split('/').includes('..')
  )
    throw new Error(
      `onveilige ${field} "${String(value)}" geweigerd in de allowlist — alleen same-origin paden toegestaan (begint met "/", geen "//", geen "..", geen scheme zoals javascript:)`
    );
}

// Bouwt een publiek DTO: alleen whitelist top-level keys, en per pagina/sectie alleen whitelist-velden.
// Gooit bij contractschending (missende publieke key) — fail-fast in plaats van stilletjes lekken.
export function toPublicDto(source) {
  if (!source || typeof source !== 'object') throw new Error('contentbron is geen object');
  for (const key of PUBLIC_TOP_LEVEL_KEYS)
    if (!(key in source)) throw new Error(`verplichte publieke key "${key}" ontbreekt in contentbron`);

  const dto = {};
  dto.navigation = {
    header: (source.navigation.header ?? []).map((i) => {
      assertSafePath(i.slug, `navigation.header[].slug (label "${i.label ?? '?'}")`);
      return pick(i, NAV_FIELDS);
    }),
    footer: (source.navigation.footer ?? []).map((i) => {
      assertSafePath(i.slug, `navigation.footer[].slug (label "${i.label ?? '?'}")`);
      return pick(i, NAV_FIELDS);
    }),
  };
  dto.cta = Object.fromEntries(
    Object.entries(source.cta ?? {}).map(([k, v]) => {
      assertSafePath(v.href, `cta.${k}.href`);
      return [k, pick(v, CTA_FIELDS)];
    })
  );
  dto.pages = (source.pages ?? []).map((p) => {
    assertSafePath(p.slug, `pages[].slug (pagina "${p.id ?? '?'}")`);
    const page = pick(p, PAGE_FIELDS);
    page.sections = (p.sections ?? []).map((s) => {
      const out = pick(s, SECTION_FIELDS[s?.type] ?? ['type']);
      if (Array.isArray(out.items)) {
        const itemFields = s?.type === 'timeline' ? TIMELINE_ITEM_FIELDS : ITEM_FIELDS;
        out.items = out.items.map((i) => {
          const item = pick(i, itemFields);
          // Same-origin-validatie voor timeline-media/-links (fail-fast, net als nav/cta/pagina-slugs)
          if (s?.type === 'timeline') {
            if ('media' in item) assertSafePath(item.media, `timeline-item.media (titel "${item.title ?? '?'}")`);
            if ('link' in item) assertSafePath(item.link, `timeline-item.link (titel "${item.title ?? '?'}")`);
          }
          return item;
        });
      }
      return out;
    });
    return page;
  });
  return dto;
}

// Interne top-level keys (alles buiten de whitelist, excl. $schema) — door de guard gebruikt om lekken te detecteren.
export function internalTopLevelKeys(source) {
  return Object.keys(source ?? {}).filter((k) => !PUBLIC_TOP_LEVEL_KEYS.includes(k) && k !== '$schema');
}
