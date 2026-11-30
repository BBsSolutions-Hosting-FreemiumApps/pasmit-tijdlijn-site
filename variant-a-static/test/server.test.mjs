// Punt 3 — Debug & staging/preview: env-checks (debug hard-off in productie), auth, noindex.
// Plus punt 1/2 op routeniveau: 404 bij lek, DTO-only API, geen ruwe bron-route.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleRequest } from '../src/server.mjs';

const source = JSON.parse(readFileSync(new URL('../../basis-0/content/pages.json', import.meta.url), 'utf8'));

const PROD = { NODE_ENV: 'production' };
const STAGING = { NODE_ENV: 'staging', STAGING_USER: 'user', STAGING_PASS: 'pass' };
const BASIC = 'Basic ' + Buffer.from('user:pass').toString('base64');

const call = (path, env, headers = {}, deps = {}) =>
  handleRequest(new Request(`https://a.pasmit.example${path}`, { headers }), env, { source, ...deps });

// --- productie ---
test('productie: pagina → 200, zónder noindex, zónder debug', async () => {
  const res = await call('/', PROD);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), null);
  const body = await res.text();
  assert.ok(!body.includes('name="robots"'));
  assert.ok(!body.includes('<details'));
});

test('productie: ?debug=1 → 404 (debug hard-off, genegeerd)', async () => {
  const res = await call('/?debug=1', PROD);
  assert.equal(res.status, 404);
  assert.ok(!(await res.text()).includes('<details'));
});

test('productie: /api/pages → 200 JSON met alléén whitelist keys', async () => {
  const res = await call('/api/pages', PROD);
  assert.equal(res.status, 200);
  const json = await res.text();
  assert.deepEqual(Object.keys(JSON.parse(json)).sort(), ['cta', 'navigation', 'pages']);
  assert.ok(!json.includes('visibility') && !json.includes('"meta"'));
});

test('onbekende route → 404; geen route serveert de ruwe bron', async () => {
  for (const p of ['/pages.json', '/tokens.json', '/basis-0/content/pages.json', '/meta', '/nope']) {
    const res = await call(p, PROD);
    assert.equal(res.status, 404, `${p} moet 404 geven`);
  }
});

// --- staging/preview ---
test('staging zonder auth → 401 + X-Robots-Tag noindex', async () => {
  const res = await call('/', STAGING);
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(res.headers.get('www-authenticate'), 'Basic realm="staging"');
});

test('staging met auth → 200, X-Robots-Tag noindex én meta-robots in head', async () => {
  const res = await call('/diensten', STAGING, { authorization: BASIC });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  const body = await res.text();
  assert.ok(body.includes('<meta name="robots" content="noindex, nofollow">'));
});

test('staging: ?debug=1 met auth → 200 met ingeklapt <details>-debugblok onderaan', async () => {
  const res = await call('/?debug=1', STAGING, { authorization: BASIC });
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.ok(body.includes('<details class="debug">'));
  assert.ok(body.trimEnd().endsWith('</html>'));
  assert.ok(body.indexOf('<details') > body.indexOf('</main>'), 'debugblok staat onderaan, niet in hoofdcontent');
});

test('staging: ?debug=1 zónder auth → 401 (debug zit achter authenticatie)', async () => {
  const res = await call('/?debug=1', STAGING);
  assert.equal(res.status, 401);
});

// --- fail-closed debug op non-productie ZONDER geconfigureerde authenticatie (HOOG-fix) ---
test('non-productie zónder STAGING_USER: ?debug=1 → 404 (fail-closed, net als in productie)', async () => {
  const env = { NODE_ENV: 'staging' }; // geen STAGING_USER/STAGING_PASS geconfigureerd
  const res = await call('/?debug=1', env);
  assert.equal(res.status, 404);
  assert.ok(!(await res.text()).includes('<details'));
  // óók mét authorization-header: zonder geconfigureerde auth valt er niets te autoriseren
  const res2 = await call('/?debug=1', env, { authorization: BASIC });
  assert.equal(res2.status, 404);
});

test('non-productie zónder STAGING_USER: gewone pagina → 200 mét noindex (debug-gate raakt publieke pagina niet)', async () => {
  const res = await call('/', { NODE_ENV: 'staging' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.ok(!(await res.text()).includes('<details'));
});

// --- /tokens.css-route (statische asset uit basis-0/tokens) ---
test('productie: /tokens.css → 200 text/css met exact de inhoud van basis-0/tokens/tokens.css', async () => {
  const res = await call('/tokens.css', PROD);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/css/);
  assert.equal(res.headers.get('x-robots-tag'), null);
  const expected = readFileSync(new URL('../../basis-0/tokens/tokens.css', import.meta.url), 'utf8');
  assert.equal(await res.text(), expected);
});

test('staging mét auth: /tokens.css → 200 text/css mét X-Robots-Tag noindex', async () => {
  const res = await call('/tokens.css', STAGING, { authorization: BASIC });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/css/);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('staging zónder auth → 401 treft óók /tokens.css (hele staging zit achter auth als STAGING_USER gezet is)', async () => {
  const res = await call('/tokens.css', STAGING);
  assert.equal(res.status, 401);
});

test('staging: API-response heeft óók X-Robots-Tag noindex', async () => {
  const res = await call('/api/pages', STAGING, { authorization: BASIC });
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
});

// --- harde blokkade op routeniveau (punt 1) ---
test('guard-blokkade → harde 404, interne data nooit in response-body', async () => {
  const leakyMeta = { visibility: 'internal', secret: 'TOPGEHEIM-404' };
  const res = await call('/', PROD, {}, {
    renderPage: () => `<html><body><script>const m = ${JSON.stringify(leakyMeta)};</script></body></html>`,
  });
  assert.equal(res.status, 404);
  const body = await res.text();
  assert.ok(!body.includes('TOPGEHEIM-404'), 'geblokkeerde payload lekt alsnog');
});

// --- HOOG-fix (Ronde 14): fail-safe NODE_ENV — ontbrekende NODE_ENV = preview (noindex), nooit stille live ---
test('NODE_ENV ontbreekt → preview-gedrag: 200 mét X-Robots-Tag noindex én meta-robots, ?debug=1 → 404', async () => {
  const res = await call('/', {}); // expres géén NODE_ENV
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  const body = await res.text();
  assert.ok(body.includes('<meta name="robots" content="noindex, nofollow">'), 'meta-robots ontbreekt bij ontbrekende NODE_ENV');
  assert.ok(body.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), 'viewport-meta ontbreekt');
  assert.ok(!body.includes('<details'));
  const resDebug = await call('/?debug=1', {});
  assert.equal(resDebug.status, 404, 'debug moet fail-closed zijn zonder expliciete productie-env');
  assert.ok(!(await resDebug.text()).includes('<details'));
});

// --- Meenemer (Ronde 14): /tokens.css door dezelfde leak-guard als HTML/JSON ---
test('/tokens.css passeert de leak-guard; een CSS met een interne veldwaarde → harde 404', async () => {
  const leakySource = structuredClone(source);
  leakySource.meta = { ...source.meta, cssLek: 'CSS-INTERNE-WAARDE-987' };
  const leakyCss = join(tmpdir(), `variant-a-leaky-${process.pid}.css`);
  const cleanCss = join(tmpdir(), `variant-a-clean-${process.pid}.css`);
  writeFileSync(leakyCss, `/* ${leakySource.meta.cssLek} */\nbody { color: red; }\n`);
  writeFileSync(cleanCss, 'body { color: red; }\n');
  try {
    const res = await call('/tokens.css', PROD, {}, { source: leakySource, tokensCssPath: leakyCss });
    assert.equal(res.status, 404, 'CSS met interne veldwaarde moet geblokkeerd worden');
    assert.ok(!(await res.text()).includes('CSS-INTERNE-WAARDE-987'), 'geblokkeerde CSS-waarde lekt alsnog');
    const resOk = await call('/tokens.css', PROD, {}, { tokensCssPath: cleanCss });
    assert.equal(resOk.status, 200, 'schone CSS moet door de guard heen');
    assert.match(resOk.headers.get('content-type'), /^text\/css/);
  } finally {
    rmSync(leakyCss, { force: true });
    rmSync(cleanCss, { force: true });
  }
});

// --- Ronde 15: /theme.css-route (variant-eigen thematische CSS uit variant-a-static/src) ---
test('productie: /theme.css → 200 text/css met exact de inhoud van variant-a-static/src/theme.css', async () => {
  const res = await call('/theme.css', PROD);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/css/);
  assert.equal(res.headers.get('x-robots-tag'), null);
  const expected = readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8');
  assert.equal(await res.text(), expected);
  assert.ok(expected.includes('var(--color-bg)'), 'theme.css past geen tokens toe');
});

test('staging mét auth: /theme.css → 200 mét X-Robots-Tag noindex; zónder auth → 401', async () => {
  const res = await call('/theme.css', STAGING, { authorization: BASIC });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  const res401 = await call('/theme.css', STAGING);
  assert.equal(res401.status, 401);
});

// --- Ronde 15: kapotte bron (JSON.parse binnen de try) → 404, nooit een hangend verzoek ---
test('kapotte pages.json-bron → 404 (parsefout binnen de try)', async () => {
  const broken = join(tmpdir(), `variant-a-broken-${process.pid}.json`);
  writeFileSync(broken, '{ "pages": [ dit is geen geldige JSON ');
  try {
    const res = await call('/', PROD, {}, { source: undefined, sourcePath: broken });
    assert.equal(res.status, 404, 'kapotte bron moet 404 geven');
    assert.equal(await res.text(), 'Not Found');
  } finally {
    rmSync(broken, { force: true });
  }
});

// --- Ronde 15: auth ALLEEN actief als STAGING_USER én STAGING_PASS gezet; lege pass → fail-closed ---
test('staging met STAGING_USER maar LEGE STAGING_PASS → 401 fail-closed (ook mét auth-header)', async () => {
  const env = { NODE_ENV: 'staging', STAGING_USER: 'user', STAGING_PASS: '' };
  const res = await call('/', env);
  assert.equal(res.status, 401, 'lege pass is ongeldig → fail-closed 401, nóóit een lege-pass-match');
  const resHeader = await call('/', env, { authorization: 'Basic ' + Buffer.from('user:').toString('base64') });
  assert.equal(resHeader.status, 401, '"user:" met lege pass mag nóóit autoriseren');
  const resWrong = await call('/', env, { authorization: BASIC });
  assert.equal(resWrong.status, 401);
  // ?debug=1 is in deze misconfiguratie óók hard uit
  const resDebug = await call('/?debug=1', env, { authorization: BASIC });
  assert.equal(resDebug.status, 401);
});

test('staging met STAGING_USER maar ontbrekende STAGING_PASS → eveneens fail-closed 401', async () => {
  const res = await call('/', { NODE_ENV: 'staging', STAGING_USER: 'user' });
  assert.equal(res.status, 401);
});

// --- Ronde 15: timing-safe vergelijking — verkeerde/andere-lengte headers → 401 zonder crash ---
test('timing-safe auth: verkeerd wachtwoord, verkeerde user, lege header en lange header → allemaal 401', async () => {
  const wrongPass = 'Basic ' + Buffer.from('user:fout').toString('base64');
  const wrongUser = 'Basic ' + Buffer.from('ander:pass').toString('base64');
  const longHeader = 'Basic ' + Buffer.from('user:pass' + 'x'.repeat(500)).toString('base64');
  for (const h of [wrongPass, wrongUser, longHeader]) {
    const res = await call('/', STAGING, { authorization: h });
    assert.equal(res.status, 401, 'ongeldige credentials moeten 401 geven');
  }
  const noHeader = await call('/', STAGING);
  assert.equal(noHeader.status, 401);
  const ok = await call('/', STAGING, { authorization: BASIC });
  assert.equal(ok.status, 200, 'geldige credentials moeten 200 geven');
});

// --- Ronde 15: Cache-Control: private, no-store + Vary: Authorization op auth-afhankelijke responses ---
test('auth-actieve staging: 401, pagina (200), debug (200) en API dragen private/no-store + Vary: Authorization', async () => {
  const res401 = await call('/', STAGING);
  assert.equal(res401.status, 401);
  assert.equal(res401.headers.get('cache-control'), 'private, no-store');
  assert.equal(res401.headers.get('vary'), 'Authorization');

  const resPage = await call('/diensten', STAGING, { authorization: BASIC });
  assert.equal(resPage.status, 200);
  assert.equal(resPage.headers.get('cache-control'), 'private, no-store');
  assert.equal(resPage.headers.get('vary'), 'Authorization');

  const resDebug = await call('/?debug=1', STAGING, { authorization: BASIC });
  assert.equal(resDebug.status, 200);
  assert.equal(resDebug.headers.get('cache-control'), 'private, no-store');
  assert.equal(resDebug.headers.get('vary'), 'Authorization');

  const resApi = await call('/api/pages', STAGING, { authorization: BASIC });
  assert.equal(resApi.status, 200);
  assert.equal(resApi.headers.get('cache-control'), 'private, no-store');
  assert.equal(resApi.headers.get('vary'), 'Authorization');

  const resCss = await call('/tokens.css', STAGING, { authorization: BASIC });
  assert.equal(resCss.headers.get('cache-control'), 'private, no-store');
  assert.equal(resCss.headers.get('vary'), 'Authorization');
});

test('geen auth geconfigureerd (non-productie): pagina zónder cache/vary; productie: nóóit cache/vary', async () => {
  const resOpen = await call('/', { NODE_ENV: 'staging' });
  assert.equal(resOpen.status, 200);
  assert.equal(resOpen.headers.get('cache-control'), null);
  assert.equal(resOpen.headers.get('vary'), null);
  const resProd = await call('/', PROD);
  assert.equal(resProd.headers.get('cache-control'), null);
  assert.equal(resProd.headers.get('vary'), null);
  const resProd401 = await call('/?debug=1', PROD);
  assert.equal(resProd401.status, 404);
  assert.equal(resProd401.headers.get('cache-control'), null);
});

// --- Ronde 15: onbekende ctaKey → fail-fast (404), géén stille fallback naar primary ---
test('onbekende ctaKey in een hero-sectie → fail-fast: server 404 (geen fallback naar primary)', async () => {
  const bad = structuredClone(source);
  bad.pages[0].sections[0].ctaKey = 'bestaat-niet';
  const res = await call('/', PROD, {}, { source: bad });
  assert.equal(res.status, 404, 'onbekende ctaKey moet fail-fast 404 geven');
  const body = await res.text();
  assert.ok(!body.includes('Plan een kennismaking'), 'fallback naar primary-cta lekt alsnog');
});

test('renderPage gooit bij onbekende ctaKey (fail-fast in de renderer zelf)', async () => {
  const { renderPage } = await import('../src/render.mjs');
  const bad = structuredClone(source);
  bad.pages[0].sections[0].ctaKey = 'onbekend';
  assert.throws(() => renderPage({ source: bad, slug: '/', noindex: true }), /onbekende ctaKey/);
});
