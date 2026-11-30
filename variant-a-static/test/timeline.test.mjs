// Tijdlijn (sectietype "timeline" in Basis 0 → Variant A): rendering, allowlist, assets en guard.
// Bron van de inhoud: plugin-pasmit-1-prototype (Compact Timeline), 1-op-1 als content in
// basis-0/content/pages.json; Variant A rendert zonder client-side JS (statische zijden + jaarmarkers).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderPage } from '../src/render.mjs';
import { toPublicDto } from '../src/allowlist.mjs';
import { assertNoInternalLeak } from '../src/guard.mjs';
import { build } from '../src/build.mjs';
import { handleRequest } from '../src/server.mjs';

const realSource = JSON.parse(readFileSync(new URL('../../basis-0/content/pages.json', import.meta.url), 'utf8'));
const timelineSection = () =>
  realSource.pages.find((p) => p.slug === '/over-ons').sections.find((s) => s.type === 'timeline');

const PROD = { NODE_ENV: 'production' };
const call = (path, env, headers = {}, deps = {}) =>
  handleRequest(new Request(`https://a.pasmit.example${path}`, { headers }), env, { source: realSource, ...deps });

test('timeline rendert alle items, jaarmarkers per jaar en afwisselende zijden op /over-ons', () => {
  const html = renderPage({ source: realSource, slug: '/over-ons', noindex: true, debug: false });
  const tl = timelineSection();
  assert.equal(tl.items.length, 8);
  for (const item of tl.items) {
    assert.ok(html.includes(item.title), `titel "${item.title}" ontbreekt`);
    assert.ok(html.includes(item.date), `datum "${item.date}" ontbreekt`);
    assert.ok(html.includes(item.body.slice(0, 30)), `tekst van "${item.title}" ontbreekt`);
  }
  // 8 items over 6 unieke jaren → 6 jaarmarkers
  const years = [...new Set(tl.items.map((i) => i.year))];
  assert.equal(years.length, 6);
  for (const y of years) assert.ok(html.includes(`<span>${y}</span>`), `jaarmarker ${y} ontbreekt`);
  // afwisselende zijden, statisch toegewezen door de renderer (geen client-side JS)
  assert.ok(html.includes('timeline-item timeline-left'), 'eerste item hoort links');
  assert.ok(html.includes('timeline-item timeline-right'), 'tweede item hoort rechts');
  // media alleen bij items die het vullen; alt leeg (decoratief), lazy, met vaste verhouding
  assert.ok(html.includes('src="/images/idee.svg"'), 'idee.svg ontbreekt');
  assert.ok(html.includes('src="/images/launch.svg"'), 'launch.svg ontbreekt');
  assert.ok(html.includes('src="/images/groei.svg"'), 'groei.svg ontbreekt');
  assert.ok(html.includes('src="/images/kantoor.svg"'), 'kantoor.svg ontbreekt');
  assert.ok(html.includes('loading="lazy"'), 'lazy-loading ontbreekt');
  // categorie als badge per kaart (filters zijn client-side JS en vallen buiten Variant A)
  assert.ok(html.includes('class="timeline-badge"'), 'categorie-badge ontbreekt');
  // geen stub-links uit het prototype (href="#" is bewust niet overgenomen)
  assert.ok(!html.includes('href="#"'), 'stub-link href="#" is niet toegestaan');
  // guard: de statische tijdlijn bevat geen interne bron-data
  assert.doesNotThrow(() => assertNoInternalLeak(html, realSource));
});

test('guard: de ingevulde merknaam uit meta als substring van een publieke titel is geen lek (klantkopie-regel)', () => {
  const html = renderPage({ source: realSource, slug: '/over-ons', noindex: true, debug: false });
  assert.ok(html.includes('Pasmit'), 'merknaam hoort in de publieke titel');
  assert.equal(realSource.meta.brandName, 'Pasmit');
  assert.doesNotThrow(() => assertNoInternalLeak(html, realSource));
});

test('DTO geeft timeline-items alléén met whitelist-velden; onbekende item-velden lekken niet', () => {
  const dto = toPublicDto(realSource);
  const tl = dto.pages.find((p) => p.slug === '/over-ons').sections.find((s) => s.type === 'timeline');
  assert.equal(tl.items.length, 8);
  const allowed = new Set(['year', 'date', 'category', 'title', 'body', 'media', 'link']);
  for (const item of tl.items)
    for (const k of Object.keys(item)) assert.ok(allowed.has(k), `niet-whitelist item-veld "${k}" in de DTO`);
  const poisoned = structuredClone(realSource);
  poisoned.pages[2].sections[1].items[0].secret = 'LEK-TL-123';
  const dto2 = toPublicDto(poisoned);
  assert.ok(!JSON.stringify(dto2).includes('LEK-TL-123'), 'onbekend timeline-item-veld lekt door de DTO');
});

test('onveilige media/link in een timeline-item → fail-fast in de allowlist (same-origin paden)', () => {
  const unsafe = (mutate) => {
    const s = structuredClone(realSource);
    mutate(s.pages[2].sections[1].items[0]);
    return s;
  };
  assert.throws(() => toPublicDto(unsafe((i) => { i.media = '../geheim.svg'; })), /onveilige/);
  assert.throws(() => toPublicDto(unsafe((i) => { i.media = 'https://extern.example/x.svg'; })), /onveilige/);
  assert.throws(() => toPublicDto(unsafe((i) => { i.link = 'javascript:alert(1)'; })), /onveilige/);
  assert.throws(() => toPublicDto(unsafe((i) => { i.link = '/diensten/../geheim'; })), /onveilige/);
  // geldige same-origin paden blijven doorgaan
  assert.doesNotThrow(() => toPublicDto(unsafe((i) => { i.link = '/contact'; })));
});

test('build kopieert de timeline-afbeeldingen naar dist/images en weigert niet-whiteliste assets', () => {
  const out = join(tmpdir(), `variant-a-tl-build-${process.pid}`);
  const badDir = join(tmpdir(), `variant-a-tl-bad-${process.pid}`);
  try {
    build({ outDir: out });
    for (const img of ['idee', 'launch', 'groei', 'kantoor'])
      assert.ok(existsSync(join(out, 'images', `${img}.svg`)), `dist/images/${img}.svg ontbreekt`);
    const page = readFileSync(join(out, 'over-ons', 'index.html'), 'utf8');
    assert.ok(page.includes('timeline-item'), '/over-ons bevat geen tijdlijn in de build');
    // niet-whiteliste extensie in public/ → fail-fast (geen stille extensie-creep)
    mkdirSync(badDir, { recursive: true });
    writeFileSync(join(badDir, 'geheim.txt'), 'geen asset');
    assert.throws(
      () => build({ outDir: join(tmpdir(), `variant-a-tl-x-${process.pid}`), publicDir: badDir }),
      /geweigerd/
    );
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(join(tmpdir(), `variant-a-tl-x-${process.pid}`), { recursive: true, force: true });
    rmSync(badDir, { recursive: true, force: true });
  }
});

test('server serveert /images/<naam>.svg (whitelist), met noindex op non-productie en 404 op traversal/anders', async () => {
  const ok = await call('/images/idee.svg', PROD);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /^image\/svg\+xml/);
  assert.equal(ok.headers.get('x-robots-tag'), null, 'productie-asset is indexeerbaar (geen noindex)');
  const preview = await call('/images/idee.svg', { NODE_ENV: 'staging' });
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('x-robots-tag'), 'noindex, nofollow', 'preview-asset is noindex');
  for (const bad of ['/images/..%2F..%2Fpages.json', '/images/geheim.txt', '/images/pad/idee.svg', '/images/bestaat-niet.svg']) {
    const res = await call(bad, PROD);
    assert.equal(res.status, 404, `${bad} moet 404 geven`);
  }
});

test('server: /images passeert de leak-guard — SVG met interne veldwaarde → harde 404', async () => {
  const dir = join(tmpdir(), `variant-a-tl-svgdir-${process.pid}`);
  mkdirSync(join(dir, 'images'), { recursive: true });
  writeFileSync(join(dir, 'images', 'lekker.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  try {
    const clean = await call('/images/lekker.svg', PROD, {}, { publicDir: dir });
    assert.equal(clean.status, 200, 'schone SVG moet door de guard heen');
    const leakySource = structuredClone(realSource);
    leakySource.meta = { ...realSource.meta, svgLek: 'TOPGEHEIM-SVG-LEK' };
    writeFileSync(join(dir, 'images', 'lekker.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><text>TOPGEHEIM-SVG-LEK</text></svg>');
    const blocked = await call('/images/lekker.svg', PROD, {}, { source: leakySource, publicDir: dir });
    assert.equal(blocked.status, 404, 'SVG met interne veldwaarde moet geblokkeerd worden');
    assert.ok(!(await blocked.text()).includes('TOPGEHEIM-SVG-LEK'), 'geblokkeerde SVG-waarde lekt alsnog');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
