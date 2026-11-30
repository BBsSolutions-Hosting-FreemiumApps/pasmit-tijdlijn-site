// Verificatie van de Astro-build-output tegen basis-0/content/pages.json.
// Draait na `astro build` (npm run verify = build + test):
// - alle 5 routes bestaan in dist/
// - elke pagina toont titel + meta description uit pages.json
// - /over-ons bevat de 8 tijdlijn-items en de 4 SVG's (lazy loading + alt-tekst)
// - geen client-side JS in de output
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
const repoRoot = join(projectRoot, '..');
const dist = join(projectRoot, 'dist');

const source = JSON.parse(readFileSync(join(repoRoot, 'basis-0/content/pages.json'), 'utf8'));
const pages = source.pages;

const routeFile = (slug) => join(dist, slug === '/' ? 'index.html' : `${slug.slice(1)}/index.html`);
const readRoute = (slug) => readFileSync(routeFile(slug), 'utf8');

test('build-output bestaat (dist/)', () => {
  assert.ok(existsSync(dist), 'dist/ ontbreekt — draai eerst npm run build');
});

test('alle pagina-slugs uit pages.json bestaan als route in dist/', () => {
  assert.equal(pages.length, 5, 'pages.json bevat 5 pagina’s');
  for (const page of pages) assert.ok(existsSync(routeFile(page.slug)), `route ontbreekt: ${page.slug}`);
});

test('elke pagina toont title en meta description uit pages.json', () => {
  for (const page of pages) {
    const html = readRoute(page.slug);
    assert.ok(html.includes(`<title>${page.title}</title>`), `titel ontbreekt op ${page.slug}`);
    assert.ok(
      html.includes(`<meta name="description" content="${page.description}">`),
      `meta description ontbreekt op ${page.slug}`
    );
  }
});

test('/over-ons bevat de 8 tijdlijn-items met jaarmarkers, badges en lazy media met alt', () => {
  const overOns = pages.find((p) => p.slug === '/over-ons');
  const timeline = overOns.sections.find((s) => s.type === 'timeline');
  const html = readRoute('/over-ons');

  const items = html.match(/class="timeline-item /g) ?? [];
  assert.equal(items.length, 8, '8 tijdlijn-items verwacht');
  assert.equal(timeline.items.length, 8, 'pages.json bevat 8 timeline-items');

  const years = html.match(/class="timeline-year"/g) ?? [];
  const uniqueYears = new Set(timeline.items.map((i) => i.year));
  assert.equal(years.length, uniqueYears.size, 'één jaarmarker per uniek jaar');

  for (const item of timeline.items) {
    assert.ok(html.includes(item.date), `date ontbreekt: ${item.date}`);
    assert.ok(html.includes(item.category), `category ontbreekt: ${item.category}`);
    assert.ok(html.includes(item.title), `titel ontbreekt: ${item.title}`);
  }

  const mediaItems = timeline.items.filter((i) => i.media);
  assert.equal(mediaItems.length, 4, '4 media-items verwacht');
  const imgs = html.match(/<img [^>]*>/g) ?? [];
  assert.equal(imgs.length, 4, '4 afbeeldingen in de output verwacht');
  for (const item of mediaItems) {
    const img = imgs.find((tag) => tag.includes(`src="${item.media}"`));
    assert.ok(img, `afbeelding ontbreekt in HTML: ${item.media}`);
    assert.ok(img.includes('loading="lazy"'), `lazy loading ontbreekt bij ${item.media}`);
    assert.ok(/alt="[^"]+"/.test(img), `alt-tekst ontbreekt bij ${item.media}`);
    assert.ok(existsSync(join(dist, item.media)), `asset ontbreekt in dist: ${item.media}`);
  }
});

test('de 4 SVG-assets uit variant-a-static/public/images staan in dist/images/', () => {
  for (const name of ['groei.svg', 'idee.svg', 'kantoor.svg', 'launch.svg'])
    assert.ok(existsSync(join(dist, 'images', name)), `dist/images/${name} ontbreekt`);
});

test('geen client-side JS in de output', () => {
  for (const page of pages) assert.ok(!/<script[\s>]/i.test(readRoute(page.slug)), `script-tag gevonden op ${page.slug}`);
});

test('interne top-level keys (meta/visibility) lekken niet in de output', () => {
  for (const page of pages) {
    const html = readRoute(page.slug);
    assert.ok(!html.includes('visibility'), `"visibility" lekt op ${page.slug}`);
    assert.ok(!html.includes('$schema'), `"$schema" lekt op ${page.slug}`);
  }
});
