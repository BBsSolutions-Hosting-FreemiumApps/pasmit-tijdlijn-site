# Variant B: WordPress + CrocoBuilder

**Status:** `STANDBY` in de template — de `LIVE`-variant wordt pas in het klantproject aangewezen via `STATUS.md` (maximaal 1 variant live)

## Overzicht
Deze variant gebruikt **WordPress** met **CrocoBuilder** (of Elementor + Crocoblock) voor een dynamische, CMS-gebaseerde opzet. De opmaak en content zijn gekoppeld aan de centrale bron in `basis-0/`.

## Werkwijze
1. **Bron eerst:** Alle wijzigingen (tokens, teksten, structuur) worden **eerst** vastgelegd in `basis-0/`.
2. **Sync naar staging:** Pas de WordPress-omgeving (thema, templates, secties) alleen aan op een **staging/kopie** (bijv. `staging.pasmit.example`, DNS-neutrale placeholder).
3. **Testen:** Controleer op staging: desktop/mobiel layout, links, formulieren en console-fouten.
4. **Live-wissel (status altijd vóór DNS):**
   - Werk `STATUS.md` bij in één statuscommit: alle andere varianten op `STANDBY` én deze variant op `LIVE` — atomair en vóór elke DNS-mutatie (er mag maximaal één variant `LIVE` staan).
   - Zet pas daarna DNS/Cloudflare naar de juiste WordPress-omgeving.
   - Verifieer de live-omgeving; bij falen DNS én `STATUS.md` terugzetten naar de vorige variant (rollback).

## Preview & debug (publieke pagina's)
- Staging (`https://staging.pasmit.example`, DNS-neutrale placeholder) altijd `noindex, nofollow` via `X-Robots-Tag` of meta-robots.
- Render uitsluitend de whitelist `navigation`, `cta` en `pages` uit `basis-0/content/pages.json` (dezelfde publieke allowlist als Variant A en C); elke andere top-level key met `"visibility": "internal"` (zoals `meta`) wordt **nooit** meegerenderd — ook niet via databasecontent, thema-templates, shortcodes, REST-API of plugin/debug-output. `visibility: internal` is een classificatieveld; de whitelist is de afdwinging.
- Geen ruwe bron-, meta- of debug-JSON in templates of zichtbare pagina's. Debug-info (bijv. via `?debug=1`) alleen op staging (`noindex`, achter authenticatie), in een ingeklapt `<details>`-blok onderaan de pagina — nooit prominent, nooit op live; op de live-omgeving is debug volledig uit en wordt `?debug=1` genegeerd of geeft 404. Zie `basis-0/content/README.md`.

## Gebruikte bronnen uit Basis 0
- **Tokens:** `basis-0/tokens/tokens.json` (enige bron) → `tokens.css` (gegenereerd artefact — regenereer met `node scripts/generate-tokens-css.mjs`; bevat uitsluitend `:root`-variabelen, dus Variant B erft géén variant-A-layout) of een WordPress-compatibele vertaling (bijv. via **Custom CSS** of een theme-file).
- **Content:** `basis-0/content/pages.json` (als referentie voor teksten en structuur; toegestane `sections[].type`-waarden en verplichte velden staan in `basis-0/content/pages.schema.json`).

## Hosting
- **Staging:** `https://staging.pasmit.example` (voor testen; DNS-neutrale placeholder)
- **Hoofddomein (bestemming bij livegang):** `https://www.pasmit.example` — wijst pas naar deze variant nadat `STATUS.md` haar op `LIVE` heeft gezet én DNS is omgezet; niet actief zolang de status `STANDBY` is
