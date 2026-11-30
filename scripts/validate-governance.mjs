#!/usr/bin/env node
// Governance-checks: de harde 1-Live-regel (frontmatter ↔ status­tabel synchroon, statuswaarden
// genormaliseerd — LIVE/live telt als live), Verplichte last_switch-velden bij een livegang,
// hoofddomein nooit als actieve URL bij een STANDBY-variant (EXACTE hostvergelijking, geen
// substring; zowel frontmatter-preview_url als de URL-cel van de STANDBY-rijen in de tabel),
// en DNS-neutrale placeholders in alle getrackte bestanden (generieke domeinvlagging: elke host
// die niet op .example/.invalid eindigt wordt gevlagd — incl. kale IP's en TLD's als .ai/.uk/.fr/.cloud).
// Dependency-vrij: node scripts/validate-governance.mjs
import { readFileSync, realpathSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const read = (p) => readFileSync(join(root, p), 'utf8');

let errors = 0;
const fail = (msg) => { errors++; console.error(`FAIL  ${msg}`); };
const pass = (msg) => console.log(`ok    ${msg}`);

// --- pure helpers (geëxporteerd voor tests in scripts/test/) ---

// Host uit een URL of kale host-naam: scheme/poort/userinfo/pad eraf, lowercase.
export const hostOf = (urlOrHost) => {
  if (!urlOrHost) return '';
  let s = String(urlOrHost).trim();
  const scheme = s.match(/^[a-z][a-z0-9+.-]*:\/\//i);
  if (scheme) s = s.slice(scheme[0].length);
  s = s.split(/[/?#]/)[0];
  const at = s.lastIndexOf('@');
  if (at !== -1) s = s.slice(at + 1);
  const colon = s.indexOf(':');
  if (colon !== -1) s = s.slice(0, colon); // poort strippen
  return s.toLowerCase();
};

// Statuswaarden normaliseren: LIVE/live/Standby → live/standby (frontmatter én tabel).
export const normalizeStatus = (s) => String(s ?? '').trim().toLowerCase();

// TLD's die óók bestandsextensies zijn: die matches zijn bestandsnamen (tokens.json), geen domeinen.
export const FILE_EXT_TLDS = new Set([
  'json', 'mjs', 'cjs', 'js', 'ts', 'jsx', 'tsx', 'css', 'html', 'htm', 'md', 'markdown',
  'yml', 'yaml', 'map', 'lock', 'txt', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'pdf', 'csv',
]);

const URL_HOST_RE = /[a-z][a-z0-9+.-]*:\/\/([^\s/"'<>)\]}@$`]+)/gi;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const QUOTED_HOST_RE = /["']((?:[a-z0-9-]+\.)+[a-z]{2,})["']/gi;
const GENERIC_RE = /(?:[\w-]+\.)+[a-z]{2,}\b/gi;

// Verzamelt domein-kandidaten uit een tekst:
// - hosts in scheme-URLs (elke file),
// - kale IPv4-adressen (elke file),
// - volledig gequoteerde host-achtige strings met " of ' (elke file; uppercase-matches worden
//   overgeslagen — die zijn code-identifiers zoals 'spacing.containerMax', geen domeinen),
// - generieke dotted tokens alléén in prose (genericText; code-files hebben prose-scan uit).
export const extractDomainCandidates = (text, { genericText = null } = {}) => {
  const found = new Set();
  for (const m of text.matchAll(URL_HOST_RE)) found.add(hostOf(m[1]));
  for (const m of text.matchAll(IPV4_RE)) found.add(m[0]);
  for (const m of text.matchAll(QUOTED_HOST_RE)) if (!/[A-Z]/.test(m[1])) found.add(m[1].toLowerCase());
  if (genericText)
    for (const m of genericText.matchAll(GENERIC_RE)) if (!/[A-Z]/.test(m[0])) found.add(m[0].toLowerCase());
  return found;
};

// Een host is in orde als hij op .example/.invalid eindigt, in de allowlist staat, of een
// bestandsextensie als TLD heeft (bestandsnaam, geen domein).
export const isNeutralOrAllowed = (host, { allowedHosts = new Set(), fileAllowed = new Set() } = {}) => {
  const h = String(host).toLowerCase();
  if (!h) return true;
  if (h.endsWith('.example') || h.endsWith('.invalid')) return true;
  if (allowedHosts.has(h) || fileAllowed.has(h)) return true;
  return FILE_EXT_TLDS.has(h.split('.').pop());
};

// Extensies waarvoor de generieke prose-scan draait (bij md/html worden code-blokken eerst
// gestript; in codebestanden (.mjs/.json/...) draait alléén de URL/IP/quoted-scan, om
// false positives op identifiers als request.url te vermijden).
const PROSE_EXTS = new Set(['.md', '.markdown', '.html', '.htm', '.yml', '.yaml', '.txt', '.css']);

export const stripCodeForProseScan = (text, file) => {
  const ext = extname(file).toLowerCase();
  if (ext === '.md' || ext === '.markdown') return text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
  if (ext === '.html' || ext === '.htm')
    return text.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ');
  return text;
};

const isMain = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  // 1. STATUS.md-frontmatter: 1-Live-regel en interne consistentie (statuswaarden genormaliseerd)
  const status = read('STATUS.md');
  const fmMatch = status.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) { fail('STATUS.md mist YAML-frontmatter (machine-leesbare statusbron)'); process.exit(1); }
  const fm = fmMatch[1];

  const liveVariant = normalizeStatus((fm.match(/^live_variant:\s*(\S+)/m) || [])[1]);
  if (!liveVariant) fail('frontmatter: veld "live_variant" ontbreekt');

  const variantStatuses = {};
  for (const m of fm.matchAll(/^  ([a-c]):\s*\r?\n\s+status:\s*(\w+)/gm))
    variantStatuses[m[1]] = normalizeStatus(m[2]);
  for (const v of ['a', 'b', 'c'])
    if (!variantStatuses[v]) fail(`frontmatter: variants.${v}.status ontbreekt`);

  const liveCount = Object.values(variantStatuses).filter((s) => s === 'live').length;
  if (liveCount > 1) fail(`meer dan één variant op "live" in frontmatter (${liveCount}) — schending van de 1-Live-regel`);
  if (liveVariant === 'none') {
    if (liveCount !== 0) fail(`live_variant=none, maar ${liveCount} variant(en) staat/staan op "live"`);
  } else {
    if (!['a', 'b', 'c'].includes(liveVariant)) fail(`live_variant="${liveVariant}" is geen a/b/c/none`);
    else if (variantStatuses[liveVariant] !== 'live')
      fail(`live_variant=${liveVariant}, maar variants.${liveVariant}.status="${variantStatuses[liveVariant]}"`);
    for (const v of ['a', 'b', 'c'].filter((x) => x !== liveVariant))
      if (variantStatuses[v] === 'live') fail(`variant ${v} staat op "live" terwijl ${liveVariant} de live_variant is`);

    // Bij live_variant != none zijn approved_by, approval_ref en rollback_target VERPLICHT
    // (AGENTS.md Stap 4: zonder vastgelegde goedkeuring geen livegang/DNS-mutatie).
    const lsValue = (name) => {
      const m = fm.match(new RegExp(`^  ${name}:\\s*(.*?)\\s*$`, 'm'));
      if (!m) return null;
      // inline-comment achter de waarde strippen (bijv. "null   # approver...") vóór de null-check
      const v = m[1].replace(/\s+#.*$/, '').trim().replace(/^"|"$/g, '');
      return v === '' || v === 'null' ? null : v;
    };
    for (const f of ['approved_by', 'approval_ref', 'rollback_target'])
      if (!lsValue(f)) fail(`live_variant=${liveVariant}: last_switch.${f} is verplicht (non-null) bij een livegang — zie AGENTS.md Stap 4`);
  }
  pass(`1-Live-regel: live_variant=${liveVariant}, ${liveCount} variant(en) op "live" (statuswaarden genormaliseerd)`);

  // 2. Frontmatter ↔ mens-leesbare status­tabel synchroon (case-insensitive, genormaliseerd)
  const tableRows = {};
  for (const m of status.matchAll(/\|\s*\*\*Variant ([ABC])\*\*[^|\n]*\|[^|\n]*\|\s*`(live|standby)`\s*\|\s*`([^`]*)`/gi))
    tableRows[m[1].toLowerCase()] = { status: normalizeStatus(m[2]), url: m[3] };
  for (const v of ['a', 'b', 'c']) {
    if (!tableRows[v]) { fail(`status­tabel: rij voor Variant ${v.toUpperCase()} ontbreekt`); continue; }
    const fmExpected = variantStatuses[v] === 'live' ? 'live' : 'standby';
    if (tableRows[v].status !== fmExpected)
      fail(`status-drift bij Variant ${v.toUpperCase()}: tabel=${tableRows[v].status.toUpperCase()}, frontmatter=${variantStatuses[v]}`);
  }
  pass('frontmatter en status­tabel synchroon (LIVE/live genormaliseerd)');

  // 3. Hoofddomein nooit als actieve URL bij een STANDBY-variant — EXACTE hostvergelijking
  //    (geen substring), zowel bij frontmatter-preview_url als bij de STANDBY-rijen in de tabel.
  const liveDomain = (fm.match(/^live_domain:\s*"?([^"\s]+)"?/m) || [])[1];
  if (liveDomain) {
    const liveHost = hostOf(liveDomain);
    const standbyUrls = [];
    for (const [v, st] of Object.entries(variantStatuses)) {
      if (st === 'live') continue;
      const m = fm.match(new RegExp(`^  ${v}:[\\s\\S]*?preview_url:\\s*"?([^"\\s]+)"?`, 'm'));
      if (m) standbyUrls.push([`frontmatter variants.${v}.preview_url`, m[1]]);
      if (tableRows[v]) standbyUrls.push([`status­tabel Variant ${v.toUpperCase()}`, tableRows[v].url]);
    }
    for (const [label, u] of standbyUrls)
      if (hostOf(u) === liveHost)
        fail(`standby (${label}) heeft exact het hoofddomein (${liveHost}) als actieve URL — hoofddomein is bestemming, geen actieve status`);
    pass('hoofddomein niet als actieve URL bij een standby-variant (exacte hostvergelijking, frontmatter én tabel)');
  }

  // 4. DNS-neutrale placeholders in alle getrackte bestanden — generieke domeinvlagging:
  //    elke host die niet op .example/.invalid eindigt wordt gevlagd (incl. kale IP's en
  //    TLD's als .ai/.uk/.fr/.cloud). URL-hosts, IP's en gequoteerde hosts worden in ALLE
  //    bestanden gecheckt; de generieke prose-scan draait alléén in documentatiebestanden
  //    (code-identifiers zoals request.url zijn geen domeinen).
  const SKIP = new Set([
    'scripts/validate-governance.mjs', // bevat de domeinpatronen zelf
    // De tests van deze validator bevatten expres niet-neutrale domeinen als negatieve
    // fixtures (bijv. 'api.klantnaam.ai', kale IP's) — zelfde categorie als bovenstaande.
    'scripts/test/validators.test.mjs',
  ]);
  const ALLOWED_HOSTS = new Set([
    'json-schema.org', 'devin.ai', 'www.w3.org', 'w3.org', 'ietf.org', 'rfc-editor.org',
    'github.com',  // infrastructuur-host (klikbare GitHub-verwijzingen in docs/; geen klantdomein)
    'localhost',   // lokale preview-server (serve.mjs)
  ]);
  // CHANGELOG-vrijstelling BEWUST BEPERKT (gedocumenteerd): het log documenteert historisch
  // (Ronde 1) welke placeholder-domeinen zijn vervangen — alléén die vier historische namen
  // zijn in CHANGELOG.md toegestaan; elke andere domein-verwijzing wordt gewoon gevlagd.
  const FILE_ALLOWED = {
    'CHANGELOG.md': new Set(['klantnaam.nl', 'a-klantnaam.pages.dev', 'app-klantnaam.vercel.app', 'staging.klantnaam.nl']),
  };
  const files = execSync('git ls-files', { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const f of files) {
    if (SKIP.has(f)) continue;
    const text = read(f);
    const prose = PROSE_EXTS.has(extname(f).toLowerCase());
    const candidates = extractDomainCandidates(text, { genericText: prose ? stripCodeForProseScan(text, f) : null });
    const hits = new Set(
      [...candidates].filter((h) => !isNeutralOrAllowed(h, { allowedHosts: ALLOWED_HOSTS, fileAllowed: FILE_ALLOWED[f] ?? new Set() }))
    );
    if (hits.size)
      fail(`${f}: resolverende domein(en) ${[...hits].join(', ')} — gebruik DNS-neutrale placeholders (.example/.invalid)`);
  }
  pass('alle domeinverwijzingen zijn DNS-neutraal (generiek: URL-hosts, kale IP\'s, gequoteerde hosts en prose — alles außer .example/.invalid wordt gevlagd)');

  if (errors) { console.error(`\n${errors} governance-fout(en)`); process.exit(1); }
  console.log('\nAlle governance-checks geslaagd.');
}
