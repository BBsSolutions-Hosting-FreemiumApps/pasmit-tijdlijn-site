// Punt 2 — Allowlists/DTO's: publieke payloads bevatten nooit ongefilterde interne velden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toPublicDto, internalTopLevelKeys, assertSafePath } from '../src/allowlist.mjs';

const realSource = JSON.parse(readFileSync(new URL('../../basis-0/content/pages.json', import.meta.url), 'utf8'));

test('DTO van de echte bron bevat uitsluitend de whitelist keys', () => {
  const dto = toPublicDto(realSource);
  assert.deepEqual(Object.keys(dto).sort(), ['cta', 'navigation', 'pages']);
  assert.equal(dto.meta, undefined);
  assert.equal(JSON.stringify(dto).includes('visibility'), false);
});

test('gepoisonde bron: extra interne top-level key en extra pagina-veld lekken niet mee', () => {
  const poisoned = structuredClone(realSource);
  poisoned.meta = { visibility: 'internal', secret: 'INTERN-123' };
  poisoned.internalNotes = { visibility: 'internal', secret: 'NOOT-999' };
  poisoned.pages[0].internalField = 'LEK-456';
  poisoned.pages[0].sections[0].secretField = 'LEK-789';

  const dto = toPublicDto(poisoned);
  const json = JSON.stringify(dto);

  assert.equal(dto.internalNotes, undefined);
  assert.equal(dto.meta, undefined);
  assert.ok(!json.includes('INTERN-123'), 'interne meta-waarde lekt');
  assert.ok(!json.includes('NOOT-999'), 'interne key lekt');
  assert.ok(!json.includes('LEK-456'), 'onbekend pagina-veld lekt');
  assert.ok(!json.includes('LEK-789'), 'onbekend sectie-veld lekt');
  assert.deepEqual(internalTopLevelKeys(poisoned).sort(), ['internalNotes', 'meta']);
});

test('missende whitelist key → fail-fast (contractschending), geen stille partial', () => {
  const broken = structuredClone(realSource);
  delete broken.cta;
  assert.throws(() => toPublicDto(broken), /cta/);
});

// --- HOOG-fix (Ronde 14): same-origin slug/href-validatie in de allowlist — fail-fast ---
test('assertSafePath accepteert alléén same-origin paden', () => {
  for (const ok of ['/', '/diensten', '/over-ons', '/a/b-c-1'])
    assert.doesNotThrow(() => assertSafePath(ok, 'test'), `${ok} moet worden toegestaan`);
  for (const bad of ['//extern.example', 'javascript:alert(1)', 'https://extern.example/x', '/a/../b', '..\\x', 'relatief', ''])
    assert.throws(() => assertSafePath(bad, 'test'), /onveilige/, `${bad} moet geweigerd worden`);
});

test('toPublicDto weigert non-same-origin slugs/hrefs fail-fast (//, javascript:, .., extern)', () => {
  const variant = (mutate) => { const s = structuredClone(realSource); mutate(s); return s; };
  assert.throws(() => toPublicDto(variant((s) => { s.cta.primary.href = '//extern.example/x'; })), /cta\.primary\.href/);
  assert.throws(() => toPublicDto(variant((s) => { s.cta.secondary.href = 'javascript:alert(1)'; })), /cta\.secondary\.href/);
  assert.throws(() => toPublicDto(variant((s) => { s.navigation.header[0].slug = '//evil.example'; })), /navigation\.header/);
  assert.throws(() => toPublicDto(variant((s) => { s.navigation.footer[0].slug = '/a/../b'; })), /navigation\.footer/);
  assert.throws(() => toPublicDto(variant((s) => { s.pages[1].slug = '/diensten/../geheim'; })), /pages\[\]\.slug/);
  assert.throws(() => toPublicDto(variant((s) => { s.pages[1].slug = 'https://extern.example/diensten'; })), /pages\[\]\.slug/);
  // de geldige same-origin bron blijft gewoon werken
  assert.equal(toPublicDto(realSource).pages.length, 5);
});
