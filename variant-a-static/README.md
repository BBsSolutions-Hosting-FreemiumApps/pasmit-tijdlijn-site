# Variant A: Statisch / SSG (geen framework, geen server)

**Status:** `STANDBY` (tenzij anders vermeld in `STATUS.md`)

## Overzicht
Deze variant is een statische, light-weight opzet: een **dependency-vrije Node-renderer** (`src/`, pure ESM — geen framework, geen client-side JS). In de klantkopie mag dit evengoed als pure HTML5/CSS/JS of een statische site-bron worden uitgewerkt. De opmaak en structuur zijn gebaseerd op de centrale bron in `basis-0/`.

## Gebruikte bronnen uit Basis 0
- **Tokens:** `basis-0/tokens/tokens.json` (enige bron) → `basis-0/tokens/tokens.css` (gegenereerd artefact — regenereer met `node scripts/generate-tokens-css.mjs`, niet direct bewerken; bevat UITSLUITEND `:root`-variabelen). De thematische toepassing (selectoren die `var(--...)` gebruiken) staat in `src/theme.css` — variant-eigen, zodat Variant B/C geen variant-A-layout erven.
- **Content:** `basis-0/content/pages.json` (structuur en teksten voor alle pagina's; elke `navigation`-slug verwijst naar een bestaande pagina in `pages[]`). Valideer bij elke sync tegen `basis-0/content/pages.schema.json` — daar staan de toegestane `sections[].type`-waarden en verplichte velden.

## Werkwijze
1. **Synchronisatie:** Haal altijd de nieuwste versie van `tokens.json`/`tokens.css` en `pages.json` op voordat je wijzigingen doorvoert.
2. **Lokale ontwikkeling:** `node src/serve.mjs` (lokale preview-server) of `node src/build.mjs` gevolgd door een statische server over `dist/`. De build is **default een preview-build** (noindex via meta én `_headers`); `node src/build.mjs --production` bouwt de productie-versie (géén noindex-meta, géén `_headers`, indexeerbaar). `node src/serve.mjs` is fail-safe: alleen een expliciete `NODE_ENV=production` is productie — bij ontbrekende `NODE_ENV` gedraagt de server zich als preview (noindex).
3. **Testen:** Controleer op desktop/mobiel: layout, links, formulieren en console-fouten.
4. **Deploy:** Na goedkeuring wordt de build gepusht naar `https://a.pasmit.example` (preview-placeholder, DNS-neutraal) met `X-Robots-Tag: noindex, nofollow` op de preview-omgeving.
5. **Live-wissel (status altijd vóór DNS):** bij een wissel naar deze variant eerst `STATUS.md` bijwerken in één statuscommit — oude variant op `STANDBY` én deze variant op `LIVE`, atomair — en pas daarna DNS/routing muteren; daarna verificatie op live en rollback (DNS én status terug) bij falen. Zie het wissel-overzicht in `STATUS.md`.

## Preview & debug (publieke pagina's)
- Render uitsluitend de whitelist `navigation`, `cta` en `pages` uit `basis-0/content/pages.json`; elke andere top-level key met `"visibility": "internal"` (zoals `meta`) wordt **nooit** meegerenderd — in geen enkele payload (HTML, clientbundles, API-responses, sourcemaps). `visibility: internal` is een classificatieveld; de whitelist is de afdwinging. Zie `basis-0/content/README.md`.
- Geen ruwe bron-, meta- of debug-JSON in de zichtbare pagina. Debug-info (bijv. via `?debug=1`) alleen op staging (`noindex`, achter authenticatie), in een ingeklapt `<details>`-blok onderaan de pagina — nooit prominent, nooit op live; op de live-omgeving is debug volledig uit en wordt `?debug=1` genegeerd of geeft 404.

## Standaardopzet
- **Categorie:** Statisch / SSG — geen framework, geen server (geen client-side JS)
- **Renderer:** dependency-vrije Node ESM-renderer (`src/`); statische build naar `dist/` via `node src/build.mjs`
- **Stijlen:** `tokens.css` (`:root`-variabelen) + `theme.css` (thematische toepassing, geen hardcoded waarden); de build kopieert beide naar `dist/` en de server serveert `/tokens.css` + `/theme.css`
- **Media:** `public/images/` (tijdlijn-illustraties uit het pasmit-prototype; extensie-whitelist `.svg`, fail-fast op andere extensies) — de build kopieert ze naar `dist/images/`; de server serveert `/images/<naam>.svg` achter een naam-whitelist, dezelfde leak-guard en dezelfde noindex-regels als de pagina's
- **Content:** Dynamisch gegenereerd uit `pages.json` (incl. het sectietype `timeline` voor de tijdlijn op `/over-ons`)
- **Hosting:** Cloudflare Pages (Edge)
