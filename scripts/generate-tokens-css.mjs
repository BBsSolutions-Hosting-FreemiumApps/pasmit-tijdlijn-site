#!/usr/bin/env node
// Genereert basis-0/tokens/tokens.css uit basis-0/tokens/tokens.json (enige bron).
// tokens.css is een gegenereerd artefact — bewerk nooit direct, maar run dit script.
//
// Ondersteunde groepen in tokens.json: color, typography, spacing, breakpoints, radius,
// shadow, zIndex (plus "meta" als intern blok) — zie scripts/tokens-shared.mjs.
// Een ONBEKENDE groep faalt hard met een duidelijke melding; niets wordt stilletjes weggelaten.
//
// Het gegenereerde artefact bevat UITSLUITEND :root-variabelen. Thematische toepassing
// (selectoren die var(--...) aanwenden) hoort bij de variant, niet bij de gedeelde bron:
// Variant A houdt die in variant-a-static/src/theme.css, zodat Variant B/C geen variant-A-layout erven.
//
// Gebruik:
//   node scripts/generate-tokens-css.mjs          schrijf tokens.css opnieuw
//   node scripts/generate-tokens-css.mjs --check  faalt (exit 1) als tokens.css niet actueel is
//
// Een ontbrekende tokens.css wordt als lege basis behandeld: --check faalt dan met een
// duidelijke melding en regeneratie schrijft het bestand gewoon (opnieuw) weg.
//
// Dependency-vrij: node scripts/generate-tokens-css.mjs --check
import { existsSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { SECTIONS, GROUP_NAMES, tokenSections, unknownGroups } from './tokens-shared.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const jsonPath = join(root, 'basis-0/tokens/tokens.json');
const cssPath = join(root, 'basis-0/tokens/tokens.css');

// Rendert de volledige tokens.css (header + :root-blok) uit tokens.json.
// Gooit bij een onbekende groep — fail-fast in plaats van stil weglaten.
export function renderTokensCss(tokens, eol = '\n') {
  const unknown = unknownGroups(tokens);
  if (unknown.length)
    throw new Error(
      `onbekende groep(en) ${unknown.map((g) => `"${g}"`).join(', ')} in tokens.json — ondersteund: ${GROUP_NAMES.join(', ')} (plus "meta"); breid SECTIONS in scripts/tokens-shared.mjs uit of verwijder de groep`
    );
  const lines = [];
  let lastComment = null;
  for (const sec of tokenSections(tokens)) {
    if (sec.comment !== lastComment) {
      if (lastComment !== null) lines.push('');
      lines.push(`  /* ${sec.comment} */`);
      lastComment = sec.comment;
    }
    for (const [name, value] of sec.entries) lines.push(`  --${name}: ${value};`);
  }
  const header = [
    '/* Basis 0 — Design Tokens (Gegenereerd artefact)',
    ' * GEGENEREERD UIT tokens.json — NIET DIRECT BEWERKEN.',
    ' * Wijzig kleuren, typografie, spacing, breakpoints en radius eerst in',
    ' * basis-0/tokens/tokens.json (enige bron) en genereer/synchroniseer',
    ' * dit bestand daarna opnieuw; sync vervolgens gericht naar de actieve variant.',
    ' * Dit bestand bevat UITSLUITEND :root-variabelen — thematische toepassing',
    ' * (selectoren met var(--...)) hoort bij de variant (bijv. variant-a-static/src/theme.css).',
    ' */',
    '',
    ':root {',
  ];
  return [...header, ...lines, '}', ''].join(eol);
}

// Een ontbrekend artefact is een lege basis — regenereerbaar zonder voorgaand bestand.
export function loadExistingCss(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const jsonText = readFileSync(jsonPath, 'utf8');
    const tokens = JSON.parse(jsonText);
    const existing = loadExistingCss(cssPath);
    const eol = (existing || jsonText).includes('\r\n') ? '\r\n' : '\n';
    const output = renderTokensCss(tokens, eol);
    if (process.argv.includes('--check')) {
      if (!existsSync(cssPath)) {
        console.error('FAIL  tokens.css ontbreekt — regenereerbaar met: node scripts/generate-tokens-css.mjs');
        process.exit(1);
      }
      if (output === existing) {
        console.log('ok    tokens.css is actueel (synchroon met tokens.json)');
      } else {
        console.error('FAIL  tokens.css is niet actueel — run: node scripts/generate-tokens-css.mjs');
        process.exit(1);
      }
    } else {
      writeFileSync(cssPath, output);
      console.log('ok    tokens.css gegenereerd uit tokens.json');
    }
  } catch (err) {
    console.error(`FAIL  ${err.message}`);
    process.exit(1);
  }
}
