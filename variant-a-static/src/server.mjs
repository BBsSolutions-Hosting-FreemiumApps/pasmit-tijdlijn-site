// Statische request handler voor Variant A.
// - Elke non-production response krijgt X-Robots-Tag: noindex, nofollow (staging/preview).
// - Staging/preview kan achter HTTP basic auth (STAGING_USER/STAGING_PASS). Auth is ALLEEN
//   actief als BEIDE zijn gezet; een lege/ontbrekende STAGING_PASS is ongeldig → fail-closed:
//   bij STAGING_USER zonder geldige pass kan niemand autoriseren en krijgt elk non-productie
//   verzoek een 401 (nooit een vergelijking tegen een leeg wachtwoord, waarmee "user:" zou slagen).
// - De basic-auth vergelijking is timing-safe via node:crypto: beide zijden worden eerst
//   gehasht (gelijke lengte) en vergeleken met timingSafeEqual — noch inhoud noch lengte lekt.
// - Auth-afhankelijke responses (401, debug, staging-pagina's en -assets) dragen
//   Cache-Control: private, no-store + Vary: Authorization — een CDN mag ze nooit hergebruiken.
// - ?debug=1 is hard-off in productie (→ 404) en elders ALLEEN ná geslaagde auth (fail-closed:
//   zonder volledig geconfigureerde authenticatie is debug op non-productie óók hard uit → 404);
//   debug staat in een <details>-blok onderaan.
// - Alleen whitelist-routes: pagina-slugs + /api/pages (DTO-only) + /tokens.css + /theme.css
//   (statische assets). Alles else → 404.
// - De bron (pages.json) wordt BINNEN de try geladen: een kapotte bron → 404, nooit een hangend verzoek.
// - De guard blokkeert een response (→ 404) zodra interne bron-data in de output zou zitten.
// - Een onbekende ctaKey faalt fail-fast in de renderer (gooit → 404 / build exit 1),
//   geen stille fallback naar primary.
// - Fail-safe: alleen een expliciete NODE_ENV=production is productie; bij een ontbrekende NODE_ENV
//   gedraagt de server zich als preview (noindex) — een stille livegang is onmogelijk.
import { readFileSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { renderPage, renderApiJson, appendDebugBlock } from './render.mjs';
import { assertNoInternalLeak, collectStringValues } from './guard.mjs';

const defaultSourcePath = join(dirname(fileURLToPath(import.meta.url)), '../../basis-0/content/pages.json');
const defaultTokensCssPath = join(dirname(fileURLToPath(import.meta.url)), '../../basis-0/tokens/tokens.css');
const defaultTokensSourcePath = join(dirname(fileURLToPath(import.meta.url)), '../../basis-0/tokens/tokens.json');
const defaultThemeCssPath = join(dirname(fileURLToPath(import.meta.url)), 'theme.css');
const defaultPublicDir = join(dirname(fileURLToPath(import.meta.url)), '../public');

// Whitelist voor media-assets: alléén svg, alléén kale naam (geen mappen, geen "..", geen
// extensieloze of andere extensies) — elke traversal of ander bestandstype valt hierdoor hard terug op 404.
const ASSET_NAME_RE = /^[a-z0-9-]+\.svg$/i;

const NOINDEX = { 'x-robots-tag': 'noindex, nofollow' };

// Timing-safe stringvergelijking: beide zijden eerst sha256-hashen (daarmee altijd gelijke
// lengte) en dan timingSafeEqual — een aanvaller leert noch de inhoud noch de lengte van
// het expected Authorization-header.
const safeEqual = (a, b) =>
  timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());

const isAuthorized = (request, env) => {
  const expected = 'Basic ' + Buffer.from(`${env.STAGING_USER}:${env.STAGING_PASS}`).toString('base64');
  return safeEqual(request.headers.get('authorization') ?? '', expected);
};

export async function handleRequest(request, env = {}, deps = {}) {
  const url = new URL(request.url);
  const path = url.pathname;
  // Fail-safe: ALLEEN een expliciete NODE_ENV=production is productie. Ontbreekt NODE_ENV, dan is
  // het preview-gedrag (noindex) — in plaats van de oude stille livegang bij ontbrekende env.
  const isProduction = env.NODE_ENV === 'production';

  // Auth-config: ALLEEN als STAGING_USER én STAGING_PASS gezet (non-leeg) zijn, is auth actief.
  // Een lege STAGING_PASS is ongeldig → fail-closed (zie comment bovenaan).
  const authUser = typeof env.STAGING_USER === 'string' ? env.STAGING_USER : '';
  const authPass = typeof env.STAGING_PASS === 'string' ? env.STAGING_PASS : '';
  const authRequested = authUser !== '';
  const authConfigured = authUser !== '' && authPass !== '';

  // Auth-afhankelijke responses mogen nooit door een shared cache/CDN worden hergebruikt.
  const authHeaders = !isProduction && authRequested
    ? { 'cache-control': 'private, no-store', vary: 'Authorization' }
    : {};

  const baseHeaders = { 'content-type': 'text/html; charset=utf-8', ...(isProduction ? {} : NOINDEX), ...authHeaders };
  const unauthorized = () =>
    new Response('Unauthorized', {
      status: 401,
      headers: { 'www-authenticate': 'Basic realm="staging"', ...(isProduction ? {} : NOINDEX), ...authHeaders },
    });

  // 1. Staging/preview achter authenticatie — fail-closed bij onvolledige config:
  //    STAGING_USER gezet maar STAGING_PASS leeg/ontbreekt → géén geldige credentials mogelijk → 401.
  if (!isProduction && authRequested && !(authConfigured && isAuthorized(request, env)))
    return unauthorized();

  // 2. Debug is fail-closed: in productie hard-off (?debug=1 → 404, genegeerd); op non-productie
  //    ALLEEN na geslaagde auth — is er geen VOLLEDIG geconfigureerde authenticatie (STAGING_USER
  //    én STAGING_PASS), dan is debug óók hard uit (→ 404), net als in productie.
  const wantsDebug = url.searchParams.get('debug') === '1';
  const debugAllowed = !isProduction && authConfigured && isAuthorized(request, env);
  if (wantsDebug && !debugAllowed) return new Response('Not Found', { status: 404, headers: baseHeaders });

  try {
    // Bron laden BINNEN de try: een kapotte pages.json (parsefout) → 404 in plaats van een
    // hangend/onafgehandeld verzoek.
    const source = deps.source ?? JSON.parse(readFileSync(deps.sourcePath ?? defaultSourcePath, 'utf8'));

    // 3. Publieke data-response: DTO-only allowlist, nooit de ruwe bron
    if (path === '/api/pages') {
      const json = (deps.renderApiJson ?? renderApiJson)(source);
      assertNoInternalLeak(json, source); // harde blokkade vóór response, los van de renderer
      return new Response(json, {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', ...(isProduction ? {} : NOINDEX), ...authHeaders },
      });
    }

    // 4. Statische assets: /tokens.css serveert het gegenereerde basis-0/tokens/tokens.css
    //    (uitsluitend :root-variabelen) en /theme.css de variant-eigen thematische CSS.
    //    Beide passeren de harde leak-guard (zelfde blokkade als HTML/JSON → 404 bij lek). De
    //    gegenereerde tokens.css is een publiek artefact waarvan de provenance-header o.a. de
    //    laag "basis-0" noemt: waarden uit tokens.json-meta zijn daarmee gedeeld met dit
    //    asset en geen lek.
    if (path === '/tokens.css' || path === '/theme.css') {
      const isTokens = path === '/tokens.css';
      const cssText = isTokens
        ? readFileSync(deps.tokensCssPath ?? defaultTokensCssPath, 'utf8')
        : readFileSync(deps.themeCssPath ?? defaultThemeCssPath, 'utf8');
      // Provenance-waarden uit tokens.json-meta (o.a. "basis-0") komen in de header-comment
      // van beide CSS-assets voor — die zijn gedeeld met deze publieke artefacts, geen lek.
      const tokensSource = deps.tokensSource ?? JSON.parse(readFileSync(deps.tokensSourcePath ?? defaultTokensSourcePath, 'utf8'));
      assertNoInternalLeak(cssText, source, { allowValues: collectStringValues(tokensSource?.meta ?? {}) });
      return new Response(cssText, {
        status: 200,
        headers: { 'content-type': 'text/css; charset=utf-8', ...(isProduction ? {} : NOINDEX), ...authHeaders },
      });
    }

    // 4b. Media-assets (bijv. tijdlijn-afbeeldingen): uitsluitend /images/<naam>.svg uit de
    //     variant-eigen public/-map — naam-whitelist hierboven blokkeert traversal (".."),
    //     mappen en elke andere extensie. De SVG passeert dezelfde leak-guard als HTML/JSON/CSS.
    if (path.startsWith('/images/')) {
      const name = path.slice('/images/'.length);
      if (!ASSET_NAME_RE.test(name)) return new Response('Not Found', { status: 404, headers: baseHeaders });
      let svg;
      try {
        // URL-spiegeling van de public/-structuur: /images/<naam>.svg → public/images/<naam>.svg
        svg = readFileSync(join(deps.publicDir ?? defaultPublicDir, 'images', name), 'utf8');
      } catch {
        return new Response('Not Found', { status: 404, headers: baseHeaders });
      }
      assertNoInternalLeak(svg, source);
      return new Response(svg, {
        status: 200,
        headers: { 'content-type': 'image/svg+xml; charset=utf-8', ...(isProduction ? {} : NOINDEX), ...authHeaders },
      });
    }

    // 5. Pagina-routes op slug; onbekend → 404
    const slug = path.endsWith('/') && path !== '/' ? path.slice(0, -1) : path;
    const debug = wantsDebug && debugAllowed;
    const html = (deps.renderPage ?? renderPage)({
      source,
      slug,
      noindex: !isProduction,
      debug: false, // debugblok wordt zélf ná de guard appended (zie onder) — de guard checkt alleen de publieke pagina
    });
    if (html === null) return new Response('Not Found', { status: 404, headers: baseHeaders });
    assertNoInternalLeak(html, source); // harde blokkade vóór response, los van de renderer
    // Alleen na geslaagde auth (debugAllowed) volgt de debugweergave — in een <details>-blok onderaan
    return new Response(debug ? appendDebugBlock(html, source) : html, { status: 200, headers: baseHeaders });
  } catch (err) {
    // Kapotte bron (JSON.parse), guard-blokkade (INTERNAL LEAK) of renderfout (bijv. onbekende
    // ctaKey) → harde 404, interne data nooit naar de bezoeker
    console.error(`[variant-a] response geblokkeerd voor ${path}: ${err.message}`);
    return new Response('Not Found', { status: 404, headers: baseHeaders });
  }
}
