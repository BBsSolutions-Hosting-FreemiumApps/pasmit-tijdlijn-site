// Build-smoke: statische preview-output naar temp-dir — noindex in élke pagina + _headers, guard al in build.
// Ronde 14: productie-build (--production), veilige output-root (rmSync-guard) en slug-validatie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../src/build.mjs';

const realSource = JSON.parse(readFileSync(new URL('../../basis-0/content/pages.json', import.meta.url), 'utf8'));

const testDir = dirname(fileURLToPath(import.meta.url));
const variantRoot = resolve(testDir, '..');
const repoRoot = resolve(variantRoot, '..');

const SLUGS = ['/', '/diensten', '/over-ons', '/contact', '/privacy'];

test('build genereert per pagina index.html met noindex meta, plus _headers en tokens.css', () => {
  const out = join(tmpdir(), `variant-a-build-${process.pid}`);
  try {
    const { pages, production } = build({ outDir: out });
    assert.equal(pages, 5);
    assert.equal(production, false, 'default is preview (noindex)');
    for (const slug of SLUGS) {
      const f = join(out, slug === '/' ? 'index.html' : `${slug}/index.html`);
      assert.ok(existsSync(f), `${f} ontbreekt`);
      const html = readFileSync(f, 'utf8');
      assert.ok(html.includes('<meta name="robots" content="noindex, nofollow">'), `${slug}: noindex meta ontbreekt`);
      assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), `${slug}: viewport-meta ontbreekt`);
      assert.ok(!html.includes('"visibility"'), `${slug}: visibility-marker lekt`);
    }
    assert.ok(readFileSync(join(out, '_headers'), 'utf8').includes('X-Robots-Tag: noindex, nofollow'));
    assert.ok(existsSync(join(out, 'tokens.css')));
    assert.ok(existsSync(join(out, 'theme.css')), 'theme.css ontbreekt in dist');

    // Het GEDEELDE artefact (tokens.css) bevat uitsluitend :root-variabelen — geen selectoren,
    // zodat Variant B/C geen variant-A-layout erven. De thematische toepassing staat in theme.css.
    const css = readFileSync(join(out, 'tokens.css'), 'utf8');
    assert.ok(css.includes(':root') && css.includes('--color-primary:'), 'tokens.css bevat geen :root-variabelen');
    assert.ok(!/^[a-z.]+\s*\{/m.test(css.replace(/:root\s*\{/, '')), 'tokens.css bevat selectoren buiten :root');
    const theme = readFileSync(join(out, 'theme.css'), 'utf8');
    for (const sel of ['body', 'header', '.hero', '.cta', '.highlights', '.page-header', '.contact-block', 'footer'])
      assert.ok(theme.includes(sel + ' {') || theme.includes(sel + ','), `theme.css past geen tokens toe op ${sel}`);
    for (const v of ['var(--color-bg)', 'var(--font-sans)', 'var(--space-4)'])
      assert.ok(theme.includes(v), `theme.css gebruikt ${v} niet`);
    // de pagina's linken beide stylesheets
    const home = readFileSync(join(out, 'index.html'), 'utf8');
    assert.ok(home.includes('href="/tokens.css"') && home.includes('href="/theme.css"'), 'pagina linkt tokens.css/theme.css niet');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// --- HOOG-fix (Ronde 14): --production → indexeerbare output zonder noindex-meta en zonder _headers ---
test('productie-build (--production): géén noindex-meta, géén _headers, wél alle pagina\'s + tokens.css + viewport', () => {
  const out = join(tmpdir(), `variant-a-prod-${process.pid}`);
  try {
    const { pages, production } = build({ outDir: out, production: true });
    assert.equal(pages, 5);
    assert.equal(production, true);
    for (const slug of SLUGS) {
      const f = join(out, slug === '/' ? 'index.html' : `${slug}/index.html`);
      assert.ok(existsSync(f), `${f} ontbreekt`);
      const html = readFileSync(f, 'utf8');
      assert.ok(!html.includes('name="robots"'), `${slug}: productie-build mag géén noindex-meta bevatten`);
      assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), `${slug}: viewport-meta ontbreekt`);
      assert.ok(!html.includes('"visibility"'), `${slug}: visibility-marker lekt`);
    }
    assert.ok(!existsSync(join(out, '_headers')), 'productie-build schrijft géén _headers');
    assert.ok(existsSync(join(out, 'tokens.css')), 'tokens.css ontbreekt in productie-build');
    assert.ok(existsSync(join(out, 'theme.css')), 'theme.css ontbreekt in productie-build');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// --- HOOG-fix (Ronde 14): onveilige build begrenzen — rmSync alleen binnen een gevalideerde dist-root ---
// LET OP: deze test mag nooit écht rmSync uitvoeren — assertSafeOutDir moet áltijd vóór de rmSync gooien.
test('build weigert onveilige output-mappen (repo-root, variant-root, src, test, "." en paden dáárboven)', () => {
  const srcDir = join(variantRoot, 'src');
  for (const bad of [repoRoot, variantRoot, srcDir, testDir, dirname(repoRoot), '.'])
    assert.throws(() => build({ outDir: bad }), /onveilige output-map/, `outDir "${bad}" moet geweigerd worden vóór enige rmSync`);
});

test('build faalt fail-fast op een slug buiten ^/[a-z0-9-]+(/[a-z0-9-]+)*$ (incl. ".."-traversal)', () => {
  const out = join(tmpdir(), `variant-a-slug-${process.pid}`);
  const srcFile = join(tmpdir(), `variant-a-src-${process.pid}.json`);
  try {
    // hoofdletters: passeert de same-origin allowlist, maar weigert de strikte build-regex
    const upper = structuredClone(realSource);
    upper.pages[1].slug = '/Diensten-Boven';
    writeFileSync(srcFile, JSON.stringify(upper));
    assert.throws(() => build({ outDir: out, sourcePath: srcFile }), /pagina-slug/);

    // traversal met "..": de allowlist gooit al fail-fast (geen weg naar buiten de output-map)
    const trav = structuredClone(realSource);
    trav.pages[1].slug = '/diensten/../geheim';
    writeFileSync(srcFile, JSON.stringify(trav));
    assert.throws(() => build({ outDir: out, sourcePath: srcFile }), /onveilige pages\[\]\.slug/);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(srcFile, { force: true });
  }
});
