// Tests voor de scripts: tokens-generator (tokens-shared/generate-tokens-css) en beide
// validators (validate-content / validate-governance). Unit-tests voor de pure helpers plus
// end-to-end runs in een tijdelijk fixture-repo (daarmee is elke verstrenging aantoonbaar).
// Draaien mee met `node --test` (root) en in CI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { tokenEntries, unknownGroups } from '../tokens-shared.mjs';
import { renderTokensCss, loadExistingCss } from '../generate-tokens-css.mjs';
import { parseCssVars, driftIssues } from '../validate-content.mjs';
import { hostOf, normalizeStatus, extractDomainCandidates, isNeutralOrAllowed } from '../validate-governance.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// ---------- unit: tokens-shared ----------

test('tokenEntries: kebab-naamgeving, nested groups en containerMax-exceptie', () => {
  const entries = new Map(tokenEntries({
    color: { bg: '#ffffff', primaryContrast: '#ffffff' },
    typography: { fontSize: { sm: '0.875rem' }, fontSans: 'sans-serif' },
    spacing: { '4': '1rem', containerMax: '1200px' },
    breakpoints: { md: '768px' },
  }));
  assert.equal(entries.get('color-bg'), '#ffffff');
  assert.equal(entries.get('font-size-sm'), '0.875rem');
  assert.equal(entries.get('font-sans'), 'sans-serif');
  assert.equal(entries.get('space-4'), '1rem');
  assert.equal(entries.get('container-max'), '1200px');
  assert.equal(entries.get('breakpoint-md'), '768px', 'breakpoints expliciet ondersteund');
});

test('unknownGroups: alleen ondersteunde groepen + meta zijn ok', () => {
  assert.deepEqual(unknownGroups({ color: {}, meta: {} }), []);
  assert.deepEqual(unknownGroups({ color: {}, breakpoints: {}, onzin: {} }), ['onzin']);
});

// ---------- unit: generate-tokens-css ----------

test('renderTokensCss: onbekende groep → hard fail met duidelijke melding', () => {
  assert.throws(
    () => renderTokensCss({ color: { bg: '#fff' }, fouteGroep: { x: '1' } }),
    /onbekende groep.*"fouteGroep".*color.*breakpoints/s
  );
});

test('renderTokensCss: output bevat uitsluitend :root-variabelen (geen selectoren)', () => {
  const css = renderTokensCss({ color: { bg: '#ffffff' }, spacing: { '4': '1rem' } });
  assert.ok(css.includes(':root {') && css.includes('--color-bg: #ffffff;'));
  assert.ok(!/^(body|header|\.cta)\s*\{/m.test(css), 'thematische selectoren horen NIET in het gedeelde artefact');
});

test('loadExistingCss: ontbrekend bestand → lege basis (regenereerbaar)', () => {
  assert.equal(loadExistingCss(join(tmpdir(), 'bestaat-niet-12345.css')), '');
});

// ---------- unit: validate-content helpers ----------

test('parseCssVars + driftIssues: drift-check op NAAM plus WAARDE (beide richtingen)', () => {
  const tokens = { color: { bg: '#ffffff', text: '#111827' } };
  // waarde #ffffff komt dubbel voor in tokens.json — toch moet het verdwijnen van de
  // variabele op naam worden gedetecteerd (een waarde-set-vergelijking zou dit missen)
  const cssOk = ':root { --color-bg: #ffffff; --color-text: #111827; }';
  assert.deepEqual(driftIssues(tokens, cssOk), []);
  const cssMissing = ':root { --color-bg: #ffffff; }';
  const issues = driftIssues(tokens, cssMissing);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /--color-text.*ontbreekt/);
  const cssValue = ':root { --color-bg: #000000; --color-text: #111827; }';
  assert.match(driftIssues(tokens, cssValue)[0], /drift op --color-bg/);
  const cssExtra = ':root { --color-bg: #ffffff; --color-text: #111827; --vreemd: 1px; }';
  assert.match(driftIssues(tokens, cssExtra)[0], /--vreemd.*geen token/);
});

// ---------- unit: validate-governance helpers ----------

test('hostOf: scheme/poort/pad eraf, lowercase — exacte host (geen substring)', () => {
  assert.equal(hostOf('https://www.klantnaam.example/path'), 'www.klantnaam.example');
  assert.equal(hostOf('https://a.klantnaam.example:8080/x'), 'a.klantnaam.example');
  assert.equal(hostOf('www.klantnaam.example'), 'www.klantnaam.example');
  assert.notEqual(hostOf('https://www.klantnaam.example.evil.example'), hostOf('https://www.klantnaam.example'));
});

test('normalizeStatus: LIVE/live/STANDBY → genormaliseerd', () => {
  assert.equal(normalizeStatus('LIVE'), 'live');
  assert.equal(normalizeStatus('Standby'), 'standby');
});

test('extractDomainCandidates: URL-hosts, kale IP\'s, gequoteerde hosts, TLD .ai/.cloud/.uk; file-ext en code-identifiers niet', () => {
  const text = 'zie https://api.klantnaam.ai/x, IP 10.0.0.8, "klantnaam.cloud", `klantnaam.fr`, bestand tokens.json, key \'spacing.containerMax\', a.klantnaam.example';
  const c = extractDomainCandidates(text, { genericText: text });
  assert.ok(c.has('api.klantnaam.ai'), 'TLD .ai moet worden gevlagd');
  assert.ok(c.has('10.0.0.8'), 'kale IP moet worden gevlagd');
  assert.ok(c.has('klantnaam.cloud'), 'gequoteerde host moet worden gevangen');
  assert.ok(c.has('klantnaam.fr'), 'backtick-prose (genericText) moet worden gevangen');
  assert.ok(c.has('a.klantnaam.example'));
  assert.ok(!c.has('spacing.containermax'), 'camelCase code-identifier is geen domein');
  assert.ok(isNeutralOrAllowed('tokens.json'), 'bestandsextensie wordt niet als domein geflagd');
  assert.ok(isNeutralOrAllowed('a.klantnaam.example'));
  assert.ok(isNeutralOrAllowed('x.invalid'));
  assert.ok(!isNeutralOrAllowed('api.klantnaam.ai'));
  assert.ok(!isNeutralOrAllowed('10.0.0.8'));
  assert.ok(!isNeutralOrAllowed('iets.uk'));
  assert.ok(isNeutralOrAllowed('tokens.json'), 'bestandsextensie niet flaggen');
  assert.ok(isNeutralOrAllowed('devin.ai', { allowedHosts: new Set(['devin.ai']) }));
});

// ---------- end-to-end: fixture-repo ----------

const realScripts = join(root, 'scripts');

// Alleen de vier scripts zelf kopiëren — NIET scripts/test (dat bestand bevat zelf
// test-domeinen als string-literals, die de governance-scan in de fixture zou flaggen).
const SCRIPT_FILES = ['tokens-shared.mjs', 'generate-tokens-css.mjs', 'validate-content.mjs', 'validate-governance.mjs'];

function makeFixture(mutate) {
  const dir = mkdtempSync(join(tmpdir(), 'ronde15-fixture-'));
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  for (const f of SCRIPT_FILES) cpSync(join(realScripts, f), join(dir, 'scripts', f));
  mkdirSync(join(dir, 'basis-0/content'), { recursive: true });
  mkdirSync(join(dir, 'basis-0/tokens'), { recursive: true });
  cpSync(join(root, 'basis-0/content/pages.json'), join(dir, 'basis-0/content/pages.json'));
  cpSync(join(root, 'basis-0/content/pages.schema.json'), join(dir, 'basis-0/content/pages.schema.json'));
  cpSync(join(root, 'basis-0/tokens/tokens.json'), join(dir, 'basis-0/tokens/tokens.json'));
  cpSync(join(root, 'STATUS.md'), join(dir, 'STATUS.md'));
  execFileSync(process.execPath, [join(dir, 'scripts/generate-tokens-css.mjs')], { cwd: dir });
  if (mutate) mutate(dir);
  execSync('git init -q', { cwd: dir });
  execSync('git add -A', { cwd: dir });
  return dir;
}

const runScript = (dir, script) => {
  try {
    const out = execFileSync(process.execPath, [join(dir, 'scripts', script)], { cwd: dir, encoding: 'utf8' });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
};

const read = (dir, p) => readFileSync(join(dir, p), 'utf8');
const write = (dir, p, c) => writeFileSync(join(dir, p), c);

test('e2e: schone fixture → beide validators én generator --check groen', () => {
  const dir = makeFixture();
  try {
    assert.equal(runScript(dir, 'validate-content.mjs').code, 0);
    assert.equal(runScript(dir, 'validate-governance.mjs').code, 0);
    const chk = execFileSync(process.execPath, [join(dir, 'scripts/generate-tokens-css.mjs'), '--check'], { cwd: dir, encoding: 'utf8' });
    assert.match(chk, /ok/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e: MIGRATION-recept — breakpoints in tokens.json + generator → groene CI (content + generator --check)', () => {
  const dir = makeFixture((d) => {
    const tokens = JSON.parse(read(d, 'basis-0/tokens/tokens.json'));
    tokens.breakpoints = { sm: '480px', md: '768px', lg: '1024px' };
    write(d, 'basis-0/tokens/tokens.json', JSON.stringify(tokens, null, 2));
  });
  try {
    assert.equal(runScript(dir, 'generate-tokens-css.mjs').code, 0);
    assert.ok(read(dir, 'basis-0/tokens/tokens.css').includes('--breakpoint-md: 768px;'));
    const chkCode = execFileSync(process.execPath, [join(dir, 'scripts/generate-tokens-css.mjs'), '--check'], { cwd: dir, encoding: 'utf8' });
    assert.match(chkCode, /ok/);
    assert.equal(runScript(dir, 'validate-content.mjs').code, 0, 'recept eindigt in groene validate-content');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e: onbekende groep in tokens.json → generator faalt hard (exit 1)', () => {
  const dir = makeFixture((d) => {
    const tokens = JSON.parse(read(d, 'basis-0/tokens/tokens.json'));
    tokens.verkeerdeGroep = { x: '1px' };
    write(d, 'basis-0/tokens/tokens.json', JSON.stringify(tokens, null, 2));
  });
  try {
    const r = runScript(dir, 'generate-tokens-css.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /onbekende groep.*"verkeerdeGroep"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e: ontbrekende tokens.css → --check exit 1 met melding; regeneratie herstelt (lege basis)', () => {
  const dir = makeFixture((d) => rmSync(join(d, 'basis-0/tokens/tokens.css')));
  try {
    let chkErr = null;
    try {
      execFileSync(process.execPath, [join(dir, 'scripts/generate-tokens-css.mjs'), '--check'], { cwd: dir, encoding: 'utf8' });
    } catch (e) {
      chkErr = e;
    }
    assert.ok(chkErr, '--check moet falen als tokens.css ontbreekt');
    assert.equal(chkErr.status, 1);
    assert.match(`${chkErr.stdout ?? ''}${chkErr.stderr ?? ''}`, /tokens\.css ontbreekt/);
    // regeneratie zonder voorgaand artefact
    const gen = execFileSync(process.execPath, [join(dir, 'scripts/generate-tokens-css.mjs')], { cwd: dir, encoding: 'utf8' });
    assert.match(gen, /ok/);
    assert.ok(existsSync(join(dir, 'basis-0/tokens/tokens.css')), 'tokens.css is geregenereerd');
    const chk2 = execFileSync(process.execPath, [join(dir, 'scripts/generate-tokens-css.mjs'), '--check'], { cwd: dir, encoding: 'utf8' });
    assert.match(chk2, /ok/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e validate-content: dubbele slug → exit 1 (fail-fast)', () => {
  const dir = makeFixture((d) => {
    const pages = JSON.parse(read(d, 'basis-0/content/pages.json'));
    pages.pages[1].slug = '/';
    write(d, 'basis-0/content/pages.json', JSON.stringify(pages, null, 2));
  });
  try {
    const r = runScript(dir, 'validate-content.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /dubbele slug "\/"/);
    const afterFail = r.out.slice(r.out.lastIndexOf('FAIL'));
    assert.ok(!afterFail.includes('ok'), 'geen ok-regel ná een fail (fail-fast: exit 1 op eerste fout)');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e validate-content: cta.*.href geen slug in pages[] → exit 1', () => {
  const dir = makeFixture((d) => {
    const pages = JSON.parse(read(d, 'basis-0/content/pages.json'));
    pages.cta.primary.href = '/bestaat-niet';
    write(d, 'basis-0/content/pages.json', JSON.stringify(pages, null, 2));
  });
  try {
    const r = runScript(dir, 'validate-content.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /cta\.primary\.href "\/bestaat-niet" is geen slug/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e validate-content: tokens.json-key zonder visibility:internal → exit 1', () => {
  const dir = makeFixture((d) => {
    const tokens = JSON.parse(read(d, 'basis-0/tokens/tokens.json'));
    tokens.internZonderLabel = { geheim: 'X' };
    write(d, 'basis-0/tokens/tokens.json', JSON.stringify(tokens, null, 2));
  });
  try {
    const r = runScript(dir, 'validate-content.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /"internZonderLabel"[\s\S]*"visibility"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e validate-content: drift op naam+waarde — verdwenen variabele met dubbele waarde wordt toch gevangen', () => {
  const dir = makeFixture((d) => {
    // #ffffff komt dubbel voor (color.bg én color.primaryContrast): wie --color-primary-contrast
    // weghaalt uit de css, moet op NAAM worden gepakt, niet op waarde-set.
    const css = read(d, 'basis-0/tokens/tokens.css').replace(/^\s*--color-primary-contrast:.*\r?\n/m, '');
    write(d, 'basis-0/tokens/tokens.css', css);
  });
  try {
    const r = runScript(dir, 'validate-content.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /--color-primary-contrast.*ontbreekt in tokens\.css/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e validate-governance: standby preview_url exact = hoofddomein → exit 1; substring-variant → géén fout (exacte compare)', () => {
  const dirExact = makeFixture((d) => {
    write(d, 'STATUS.md', read(d, 'STATUS.md').replace('preview_url: "https://a.pasmit.example"', 'preview_url: "https://www.pasmit.example"'));
  });
  try {
    const r = runScript(dirExact, 'validate-governance.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /hoofddomein/);
  } finally {
    rmSync(dirExact, { recursive: true, force: true });
  }
  const dirSub = makeFixture((d) => {
    write(d, 'STATUS.md', read(d, 'STATUS.md').replace('preview_url: "https://a.pasmit.example"', 'preview_url: "https://www.pasmit.example.evil.example"'));
  });
  try {
    const r = runScript(dirSub, 'validate-governance.mjs');
    assert.equal(r.code, 0, 'substring van het hoofddomein is géén exacte host — moet passen');
  } finally {
    rmSync(dirSub, { recursive: true, force: true });
  }
});

test('e2e validate-governance: STANDBY-rij in de tabel met hoofddomein als URL → exit 1', () => {
  const dir = makeFixture((d) => {
    write(d, 'STATUS.md', read(d, 'STATUS.md').replace('`https://a.pasmit.example` (staging/preview-placeholder)', '`https://www.pasmit.example` (staging/preview-placeholder)'));
  });
  try {
    const r = runScript(dir, 'validate-governance.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /Variant A.*hoofddomein/s);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e validate-governance: live_variant=a zónder approved_by/approval_ref/rollback_target → exit 1; mét (en genormaliseerde LIVE) → groen', () => {
  const dirMissing = makeFixture((d) => {
    let s = read(d, 'STATUS.md');
    s = s.replace('live_variant: none', 'live_variant: a');
    s = s.replace(/^  a:\r?\n\s+status: standby/m, '  a:\n    status: live');
    s = s.replace('| **Variant A** | Statisch / SSG (geen framework, geen server) | `STANDBY`', '| **Variant A** | Statisch / SSG (geen framework, geen server) | `LIVE`');
    write(d, 'STATUS.md', s);
  });
  try {
    const r = runScript(dirMissing, 'validate-governance.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /last_switch\.approved_by is verplicht/);
    assert.match(r.out, /last_switch\.approval_ref is verplicht/);
    assert.match(r.out, /last_switch\.rollback_target is verplicht/);
  } finally {
    rmSync(dirMissing, { recursive: true, force: true });
  }
  const dirOk = makeFixture((d) => {
    let s = read(d, 'STATUS.md');
    s = s.replace('live_variant: none', 'live_variant: a');
    s = s.replace(/^  a:\r?\n\s+status: standby/m, '  a:\n    status: LIVE'); // uppercase → genormaliseerd
    s = s.replace('| **Variant A** | Statisch / SSG (geen framework, geen server) | `STANDBY`', '| **Variant A** | Statisch / SSG (geen framework, geen server) | `LIVE`');
    s = s.replace('approved_by: null', 'approved_by: "Projecteigenaar"');
    s = s.replace('approval_ref: null', 'approval_ref: "PR #99"');
    s = s.replace('rollback_target: null', 'rollback_target: "a"');
    write(d, 'STATUS.md', s);
  });
  try {
    const r = runScript(dirOk, 'validate-governance.mjs');
    assert.equal(r.code, 0, `LIVE/live genormaliseerd + verplichte velden ingevuld → groen: ${r.out}`);
  } finally {
    rmSync(dirOk, { recursive: true, force: true });
  }
});

test('e2e validate-governance: generieke domeinvlagging — .ai/.cloud/kale IP in een getrackt bestand → exit 1; .example ok', () => {
  const dir = makeFixture((d) => {
    write(d, 'NOTES.md', 'Zie https://api.klantnaam.ai/x en 10.0.0.8 — controle: a.klantnaam.example is ok.\n');
  });
  try {
    const r = runScript(dir, 'validate-governance.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /api\.klantnaam\.ai/);
    assert.match(r.out, /10\.0\.0\.8/);
    assert.ok(!/a\.klantnaam\.example[^`]/.test(r.out.replace(/DNS-neutrale placeholders \(\.example\/\.invalid\)/g, '')), '.example wordt niet geflagd');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('e2e validate-governance: CHANGELOG-vrijstelling beperkt — historische placeholder mag, andere domein niet', () => {
  const dirOk = makeFixture((d) => write(d, 'CHANGELOG.md', 'Ronde 1 verving `klantnaam.nl` en `a-klantnaam.pages.dev`.\n'));
  try {
    assert.equal(runScript(dirOk, 'validate-governance.mjs').code, 0, 'historische CHANGELOG-namen zijn toegestaan');
  } finally {
    rmSync(dirOk, { recursive: true, force: true });
  }
  const dirBad = makeFixture((d) => write(d, 'CHANGELOG.md', 'Nooit doen: https://echtdomein.nl\n'));
  try {
    const r = runScript(dirBad, 'validate-governance.mjs');
    assert.equal(r.code, 1);
    assert.match(r.out, /CHANGELOG\.md.*echtdomein\.nl/);
  } finally {
    rmSync(dirBad, { recursive: true, force: true });
  }
});
