# Variant C-astro (C2) — Astro, static output — STANDBY

**Status:** `STANDBY` — geen livegang, geen preview-deploy (zie `STATUS.md` en `CHANGELOG.md`).

Astro-implementatie van Variant C (C2 uit `AGENTS.md` sectie 1) als standby naast `variant-c-app/`. De site wordt volledig statisch gebouwd bij `astro build`; er is **geen client-side JS** (geen filters, geen scroll-animaties).

## Content: `pages.json` is de enige bron
- Alle vijf pagina's (`/`, `/diensten`, `/over-ons`, `/contact`, `/privacy`) worden bij build-tijd gegenereerd uit `basis-0/content/pages.json` via `src/pages/[...slug].astro` (`getStaticPaths`) — er staat geen content in `.astro`-bestanden.
- Alleen de publieke whitelist (`navigation`, `cta`, `pages`) wordt gelezen (`src/lib/content.mjs`); interne keys zoals `meta` (`visibility: internal`) kunnen nooit meekomen.
- Sectietypes (zelfde set als Variant A, zie `basis-0/content/README.md`): `hero`, `highlights`, `page-header`, `contact-block` en `timeline` (jaarmarkers per `year`, categorie-badge, media-afbeeldingen met alt-tekst en `loading="lazy"`).

## Styling: geen eigen designwaarden
- `src/layouts/Layout.astro` importeert `basis-0/tokens/tokens.css` (`:root`-bron, gegenereerd uit `tokens.json`) en daarna `variant-a-static/src/theme.css` (het Variant A-thema). Er zijn geen nieuwe kleuren, spacing of radiussen; alle waarden komen uit de tokens.

## Assets
- De 4 SVG's uit `variant-a-static/public/images/` staan in `public/images/` en landen via de build in `dist/images/` (publiek pad `/images/<naam>.svg`, zoals in `pages.json` gerefereerd).

## Lokaal draaien
- `npm install` — installeert Astro (enige dependency).
- `npm run build` — `astro build` naar `dist/` (alle 5 routes).
- `npm run verify` — build + test: `test/build-output.test.mjs` controleert o.a. dat alle 5 routes bestaan, dat elke pagina de titel en meta-description uit `pages.json` toont, dat `/over-ons` de 8 tijdlijn-items en de 4 SVG's bevat (lazy loading + alt), en dat er geen client-side JS in de output zit.
- `node_modules/`, `dist/`, `.astro/` en `package-lock.json` worden niet gecommit (`.gitignore`).

## Regels
- Deze variant is `STANDBY`: bij een eventuele live-wissel gelden de canonieke regels uit `AGENTS.md` (status vóór DNS, goedkeuring, rollback) — zie `STATUS.md`.
- Wijzigingen aan content of tokens gaan eerst via `basis-0/` (`pages.json` / `tokens.json` + `CHANGELOG.md`), nooit direct in deze map.
