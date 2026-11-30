import source from '../../../basis-0/content/pages.json';

// Publieke whitelist uit het renderer-contract (basis-0/content/README.md):
// ALLEEN navigation, cta en pages worden geëxporteerd; interne top-level keys
// (bijv. meta met visibility internal) kunnen zo nooit meekomen in een payload.
const PUBLIC_TOP_LEVEL_KEYS = ['navigation', 'cta', 'pages'];

for (const key of PUBLIC_TOP_LEVEL_KEYS) {
  if (!(key in source)) throw new Error(`verplichte publieke key "${key}" ontbreekt in basis-0/content/pages.json`);
}

export const navigation = source.navigation;
export const cta = source.cta;
export const pages = source.pages;
