// Punt 1 — visibility: internal: harde blokkade (throw) vóór render/response, niet visueel verbergen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertNoInternalLeak } from '../src/guard.mjs';
import { renderPage, renderApiJson } from '../src/render.mjs';
import { escapeHtml } from '../src/html.mjs';

const realSource = JSON.parse(readFileSync(new URL('../../basis-0/content/pages.json', import.meta.url), 'utf8'));

test('guard laat schone publieke output door', () => {
  const html = renderPage({ source: realSource, slug: '/', noindex: true, debug: false });
  assert.doesNotThrow(() => assertNoInternalLeak(html, realSource));
});

test('guard blokkeert geserialiseerde interne key in output', () => {
  const source = { ...structuredClone(realSource), meta: { visibility: 'internal', secret: 'TOPGEHEIM' } };
  const contaminated = `<html><script>const x = ${JSON.stringify(source.meta)};</script></html>`;
  assert.throws(() => assertNoInternalLeak(contaminated, source), /INTERNAL LEAK/);
});

test('guard blokkeert de "visibility"-marker zelf in output', () => {
  const source = { ...structuredClone(realSource), meta: { visibility: 'internal' } };
  assert.throws(() => assertNoInternalLeak('<div data-x="{"visibility":"internal"}"></div>', source), /visibility/);
});

test('renderPage zelf blokkeert bij lek: guard draait vóór retourneren', () => {
  // simuleer een lek: bron whose meta-serialisatie in een publiek veld zit
  const leaky = structuredClone(realSource);
  leaky.pages[0].title = JSON.stringify(leaky.meta); // meta-waarde in publiek veld → guard moet afgaan
  assert.throws(() => renderPage({ source: leaky, slug: '/', noindex: false, debug: false }), /INTERNAL LEAK/);
});

test('renderApiJson is DTO-only: interne key absent uit JSON-response', () => {
  const json = renderApiJson(realSource);
  const parsed = JSON.parse(json);
  assert.deepEqual(Object.keys(parsed).sort(), ['cta', 'navigation', 'pages']);
  assert.ok(!json.includes('"meta"'));
  assert.ok(!json.includes('visibility'));
});

// --- HOOG-fix: escape-bug — de GEËSCAPETE naald moet in de output worden gezocht ---
test('guard blokkeert een geëscapet lek in HTML (escapeHtml(serialized meta) in output)', () => {
  const source = { ...structuredClone(realSource), meta: { visibility: 'internal', secret: 'TOPGEHEIM' } };
  const escapedLeak = `<div data-x="${escapeHtml(JSON.stringify(source.meta))}"></div>`;
  assert.throws(() => assertNoInternalLeak(escapedLeak, source), /INTERNAL LEAK/);
});

test('guard blokkeert de geëscapete "visibility"-marker in HTML-output', () => {
  const source = { ...structuredClone(realSource), meta: { visibility: 'internal' } };
  const escapedMarker = `<div>${escapeHtml('"visibility":"internal"')}</div>`; // → &quot;visibility&quot;:...
  assert.throws(() => assertNoInternalLeak(escapedMarker, source), /visibility/);
});

test('guard blokkeert het pretty-printed debug-blok (geformatteerde JSON), ruw én geëscapet', () => {
  const source = structuredClone(realSource); // bevat meta met visibility: internal
  const prettyRaw = `<pre>${JSON.stringify(source, null, 2)}</pre>`;
  assert.throws(() => assertNoInternalLeak(prettyRaw, source), /INTERNAL LEAK/);
  const prettyEscaped = `<details class="debug"><pre>${escapeHtml(JSON.stringify(source, null, 2))}</pre></details>`;
  assert.throws(() => assertNoInternalLeak(prettyEscaped, source), /INTERNAL LEAK/);
});

test('guard blokkeert per-veld geëscapete waarden van een interne key', () => {
  const source = { ...structuredClone(realSource), meta: { visibility: 'internal', secret: 'TOP<GEHEIM' } };
  const perFieldEscaped = JSON.stringify(source.meta, (k, v) => (typeof v === 'string' ? escapeHtml(v) : v));
  const html = `<script>const m = ${perFieldEscaped};</script>`;
  assert.throws(() => assertNoInternalLeak(html, source), /INTERNAL LEAK/);
});

test('legitieme geauthenticeerde debugweergave werkt: renderPage(debug:true) append ná de guard', () => {
  const html = renderPage({ source: realSource, slug: '/', noindex: true, debug: true });
  assert.ok(html.includes('<details class="debug">'), 'debugblok ontbreekt');
  // de publieke pagina zónder debugblok gaat ongehinderd door de guard
  const clean = renderPage({ source: realSource, slug: '/', noindex: true, debug: false });
  assert.doesNotThrow(() => assertNoInternalLeak(clean, realSource));
});

// --- HOOG-fix (Ronde 14): veldlek — élke interne veldwaarde als naald (ruw én geëscapet) ---
test('guard blokkeert één losse interne veldwaarde in de output (ruw, geëscapet en in script-context)', () => {
  const source = { ...structuredClone(realSource), meta: { ...realSource.meta, internVeld: 'ZEEK- geheime-waarde-123' } };
  assert.throws(() => assertNoInternalLeak(`<p>${source.meta.internVeld}</p>`, source), /INTERNAL LEAK/);
  assert.throws(() => assertNoInternalLeak(`<p>${escapeHtml(source.meta.internVeld)}</p>`, source), /INTERNAL LEAK/);
  assert.throws(() => assertNoInternalLeak(`<script>const v = "${source.meta.internVeld}";</script>`, source), /veldwaarde/);
});

test('guard blokkeert een interne veldwaarde van een geneste interne key', () => {
  const source = { ...structuredClone(realSource), internNotities: { visibility: 'internal', nested: { geheim: 'GENEST-LEK-456' } } };
  assert.throws(() => assertNoInternalLeak('<div>GENEST-LEK-456</div>', source), /INTERNAL LEAK/);
});

test('gedeelde placeholders ([Klantnaam]) en publieke waarden zijn géén false positives', () => {
  const html = renderPage({ source: realSource, slug: '/', noindex: true, debug: false });
  assert.ok(html.includes('Pasmit'), 'merknaam hoort in de publieke titel (klantkopie: placeholders zijn ingevuld)');
  assert.doesNotThrow(() => assertNoInternalLeak(html, realSource));
  assert.doesNotThrow(() => assertNoInternalLeak('<h1>[Klantnaam] — publieke titel</h1>', realSource));
  // te korte interne waarden (bijv. meta.language "nl") mogen de pagina niet blokkeren
  assert.doesNotThrow(() => assertNoInternalLeak('<html lang="nl"><body>Alles in het Nederlands</body></html>', realSource));
});
