// Gedeelde token-logica voor scripts/generate-tokens-css.mjs en scripts/validate-content.mjs.
// Dependency-vrij. Generator en drift-check gebruiken beide deze bron, zodat ze nooit uiteenlopen.
//
// Ondersteunde groepen in tokens.json (top-level, naast "meta"):
//   color, typography, spacing, breakpoints, radius, shadow, zIndex
// Elke andere top-level key is een intern blok en moet "visibility": "internal" dragen
// (AGENTS.md sectie 3 regel 5); de generator faalt hard op onbekende groepen.

export const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

// Vaste sectievolgorde: [groep in tokens.json, css-prefix, sectiecommentaar].
// Bij 'typography' is de prefix leeg: fontSize.sm -> --font-size-sm, fontSans -> --font-sans.
// 'breakpoints' is expliciet ondersteund (MIGRATION.md Stap 2 / docs/checklist.html Fase 3
// schrijven breakpoints in tokens.json voor): breakpoint.md -> --breakpoint-md.
export const SECTIONS = [
  ['color', 'color', 'Kleuren'],
  ['typography', '', 'Typografie'],
  ['spacing', 'space', 'Spacing & Layout'],
  ['breakpoints', 'breakpoint', 'Breakpoints'],
  ['radius', 'radius', 'Borders & Radius'],
  ['shadow', 'shadow', 'Shadows & Z-index'],
  ['zIndex', 'z', 'Shadows & Z-index'],
];

export const GROUP_NAMES = SECTIONS.map(([g]) => g);

// Top-level keys die geen token-groep zijn (interne blokken zoals meta).
export const NON_TOKEN_KEYS = ['meta'];

// Uitzondering op de prefixregel: containerMax is een layout-breedte, geen spacing-stap.
export const NAME_EXCEPTIONS = { 'spacing.containerMax': 'container-max' };

// Onbekende top-level groepen (geen ondersteunde groep, geen intern blok) — hard-fail in de generator.
export const unknownGroups = (tokens) =>
  Object.keys(tokens ?? {}).filter((k) => !GROUP_NAMES.includes(k) && !NON_TOKEN_KEYS.includes(k));

// Levert de token-variabelen per sectie als { group, comment, entries: [[cssNaam, waarde], ...] }.
export function tokenSections(tokens) {
  const sections = [];
  for (const [group, prefix, comment] of SECTIONS) {
    if (!(group in tokens)) continue;
    const entries = [];
    const emit = (prefixName, key, value) => {
      const name = NAME_EXCEPTIONS[`${group}.${key}`] ?? (prefixName ? `${prefixName}-${kebab(key)}` : kebab(key));
      if (value !== null && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) emit(name, k, v);
      } else {
        entries.push([name, String(value).trim()]);
      }
    };
    for (const [k, v] of Object.entries(tokens[group])) emit(prefix, k, v);
    sections.push({ group, comment, entries });
  }
  return sections;
}

// Alle token-variabelen plat als [cssNaam, waarde] — op NAAM, niet alleen op waarde:
// een waarde-set-vergelijking verbergt het verdwijnen van een variabele wier waarde
// elders in tokens.json dubbel voorkomt (bijv. #ffffff).
export const tokenEntries = (tokens) => tokenSections(tokens).flatMap((s) => s.entries);
