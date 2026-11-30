#!/usr/bin/env node
// Valideert JSON-syntaxis, pages.json tegen de contractregels uit
// pages.schema.json, de nav↔pages-invariant, unieke slugs, cta-hrefs,
// "visibility": "internal" óók in tokens.json, en de tokens.json↔tokens.css-drift
// op NAAM plus WAARDE (een waarde-set-vergelijking verbergt een verdwenen variabele
// wier waarde dubbel voorkomt, bijv. #ffffff).
// Stopt bij de EERSTE fout met exit 1 — er volgt nooit een "ok" na een fail.
// Dependency-vrij: node scripts/validate-content.mjs
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { GROUP_NAMES, tokenEntries } from './tokens-shared.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const read = (p) => readFileSync(join(root, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));

// Fail-fast: eerste fout → exit 1 (geen ok-regel na een fail).
const fail = (msg) => { console.error(`FAIL  ${msg}`); process.exit(1); };
const pass = (msg) => console.log(`ok    ${msg}`);

// --- pure helpers (geëxporteerd voor tests in scripts/test/) ---

// Parst alle `--naam: waarde;`-definities uit een CSS-bestand als Map naam → waarde.
export const parseCssVars = (css) => {
  const map = new Map();
  for (const m of String(css).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) map.set(m[1], m[2].trim());
  return map;
};

// Drift-check op naam PLUS waarde, in beide richtingen + waarde-afwijking per naam.
export const driftIssues = (tokens, css) => {
  const issues = [];
  const expected = new Map(tokenEntries(tokens));
  const actual = parseCssVars(css);
  for (const [name, value] of expected) {
    const key = `--${name}`;
    if (!actual.has(key)) issues.push(`token ${key} uit tokens.json ontbreekt in tokens.css`);
    else if (actual.get(key) !== value)
      issues.push(`drift op ${key}: tokens.json="${value}" vs tokens.css="${actual.get(key)}"`);
  }
  for (const key of actual.keys())
    if (!expected.has(key.replace(/^--/, ''))) issues.push(`CSS-variabele ${key} in tokens.css heeft geen token in tokens.json (drift)`);
  return issues;
};

const isMain = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  // 1. JSON-syntaxis
  let pages, tokens, schema;
  try { pages = readJson('basis-0/content/pages.json'); pass('pages.json is valide JSON'); }
  catch (e) { fail(`pages.json parsefout: ${e.message}`); }
  try { tokens = readJson('basis-0/tokens/tokens.json'); pass('tokens.json is valide JSON'); }
  catch (e) { fail(`tokens.json parsefout: ${e.message}`); }
  try { schema = readJson('basis-0/content/pages.schema.json'); pass('pages.schema.json is valide JSON'); }
  catch (e) { fail(`pages.schema.json parsefout: ${e.message}`); }

  // 2. Renderer-contract: publieke whitelist aanwezig, overige top-level keys intern
  const PUBLIC = ['navigation', 'cta', 'pages'];
  for (const k of PUBLIC) if (!(k in pages)) fail(`verplichte publieke key "${k}" ontbreekt in pages.json`);
  for (const k of Object.keys(pages)) {
    if (k === '$schema' || PUBLIC.includes(k)) continue;
    if (typeof pages[k] !== 'object' || pages[k] === null || pages[k].visibility !== 'internal')
      fail(`top-level key "${k}" in pages.json mist "visibility": "internal"`);
  }
  pass('renderer-contract: whitelist compleet, interne keys gemarkeerd');

  // 2b. visibility-regel óók voor tokens.json (AGENTS.md sectie 3 regel 5): elke top-level
  //     key die geen token-groep is (bijv. meta) moet "visibility": "internal" dragen.
  for (const k of Object.keys(tokens)) {
    if (GROUP_NAMES.includes(k)) continue;
    if (typeof tokens[k] !== 'object' || tokens[k] === null || tokens[k].visibility !== 'internal')
      fail(`top-level key "${k}" in tokens.json mist "visibility": "internal" (alleen de token-groepen ${GROUP_NAMES.join(', ')} zijn gedeelde bron; zie AGENTS.md sectie 3 regel 5)`);
  }
  pass('tokens.json: alle niet-groep top-level keys hebben "visibility": "internal"');

  // 3. sections[].type per schema-enum + verplichte velden per type
  const allowedTypes = schema.$defs?.section?.properties?.type?.enum ?? [];
  const required = {
    hero: ['heading', 'subheading', 'ctaKey'],
    highlights: ['heading', 'items'],
    'page-header': ['heading', 'subheading'],
    'contact-block': ['heading', 'body'],
    timeline: ['heading', 'items'],
  };
  const allowedSectionKeys = new Set(['type', 'heading', 'subheading', 'body', 'ctaKey', 'items']);
  // Timeline-items: verplichte velden + same-origin media/link-paden (net als de allowlist in Variant A)
  const timelineItemRequired = ['year', 'date', 'category', 'title', 'body'];
  const timelineItemAllowed = new Set([...timelineItemRequired, 'media', 'link']);
  for (const p of pages.pages) {
    for (const f of ['id', 'slug', 'title', 'description', 'sections'])
      if (!(f in p)) fail(`pagina "${p.id ?? '?'}" : verplicht veld "${f}" ontbreekt`);
    if (typeof p.slug !== 'string' || !p.slug.startsWith('/'))
      fail(`pagina "${p.id ?? '?'}" : slug moet met "/" beginnen`);
    for (const s of p.sections ?? []) {
      if (!allowedTypes.includes(s.type)) {
        fail(`pagina "${p.id}": onbekend sections[].type "${s.type}" (toegestaan: ${allowedTypes.join(', ')})`);
        continue;
      }
      for (const f of required[s.type]) if (!(f in s)) fail(`pagina "${p.id}": sectie "${s.type}" mist verplicht veld "${f}"`);
      for (const k of Object.keys(s)) if (!allowedSectionKeys.has(k)) fail(`pagina "${p.id}": sectie "${s.type}" heeft onbekend veld "${k}"`);
      if (s.ctaKey && !pages.cta[s.ctaKey]) fail(`pagina "${p.id}": ctaKey "${s.ctaKey}" bestaat niet in cta`);
      if (s.type === 'timeline') {
        if (!Array.isArray(s.items) || s.items.length < 1) fail(`pagina "${p.id}": timeline-sectie moet minimaal één item hebben`);
        for (const it of s.items ?? []) {
          for (const f of timelineItemRequired) if (!(f in it)) fail(`pagina "${p.id}": timeline-item mist verplicht veld "${f}"`);
          for (const k of Object.keys(it)) if (!timelineItemAllowed.has(k)) fail(`pagina "${p.id}": timeline-item heeft onbekend veld "${k}"`);
          for (const pad of ['media', 'link']) {
            const v = it[pad];
            if (v !== undefined && (typeof v !== 'string' || !v.startsWith('/') || v.startsWith('//') || v.includes('\\') || v.split('/').includes('..')))
              fail(`pagina "${p.id}": timeline-item.${pad} "${String(v)}" is geen same-origin pad (begint met "/", geen "//", geen "..")`);
          }
        }
      }
    }
  }
  pass(`sections[] gevalideerd (${allowedTypes.length} toegestane types: ${allowedTypes.join(', ')})`);

  // 4. Unieke slugs + nav↔pages-invariant + cta-hrefs moeten bestaan als slug in pages[]
  const slugs = new Set();
  for (const p of pages.pages) {
    if (slugs.has(p.slug)) fail(`dubbele slug "${p.slug}" in pages[] — slugs moeten uniek zijn`);
    slugs.add(p.slug);
  }
  for (const item of [...pages.navigation.header, ...pages.navigation.footer])
    if (!slugs.has(item.slug)) fail(`navigatie-slug "${item.slug}" heeft geen pagina in pages[]`);
  for (const [k, c] of Object.entries(pages.cta))
    if (!slugs.has(c.href)) fail(`cta.${k}.href "${c.href}" is geen slug in pages[]`);
  pass('slugs uniek; navigation ↔ pages[] consistent; cta.*.href bestaat als slug in pages[]');

  // 5. tokens.css is een gegenereerd artefact, synchroon met tokens.json — drift op naam plus waarde
  if (!existsSync(join(root, 'basis-0/tokens/tokens.css')))
    fail('tokens.css ontbreekt — regenereerbaar met: node scripts/generate-tokens-css.mjs');
  const css = read('basis-0/tokens/tokens.css');
  if (!/GEGENEREERD|GENERATED/i.test(css)) fail('tokens.css mist de markering "gegenereerd artefact"');
  const issues = driftIssues(tokens, css);
  if (issues.length) fail(`tokens-drift (${issues.length}): ${issues[0]}${issues.length > 1 ? ` (en ${issues.length - 1} meer)` : ''}`);
  pass('tokens.css synchroon met tokens.json (enige bron) — drift-check op naam plus waarde');

  console.log('\nAlle content-validaties geslaagd.');
}
