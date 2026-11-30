# Changelog — Basis 0

Alle structurele, visuele en tekstuele wijzigingen worden eerst in `basis-0/` doorgevoerd en hier vastgelegd voordat varianten worden bijgewerkt.

## Conventies voor entries en checkboxes
- Elke entry heeft een **datum**, een **auteur** (mens of agent) en een **reden**. Live-wissels registreren bovendien: vóór-/nástatus, artefact (deploy-commit), approver, routecontrole en rollbackdoel.
- **Sync-checkboxsemantiek:** `[ ]` = sync/test voor die variant is nog niet uitgevoerd; `[x]` = uitgevoerd, met vermelding van het type (`bronwijziging`, `documentatie-sync`, `staging-geverifieerd`, `live-deployed`). Wie de wijziging doorvoert, vinkt af — met verwijzing naar de commit of PR waar dat vastligt.
- Een open `[ ]`-vinkje bij een variant **blokkeert** een live-wissel naar die variant totdat de sync is uitgevoerd en afgevinkt (zie het wissel-overzicht in `STATUS.md`, stap 1).

## [2026-11-30] - Klantkopie aangemaakt: Pasmit (herkomst: agency-starter-4layers)
### auteur
- Vibe (regisseur/bouwer) — in opdracht van Ben TurnOK (projecteigenaar); volledig via GitHub API.
### reden
- Nieuwe projectrepo op basis van de agency-starter-template, voor de Pasmit-tijdlijn (zie volgende entry). De template blijft de bron van de werkwijze; deze repo volgt de eigen CHANGELOG vanaf de klantkopie-aanmaak.
### Toegevoegd
- Volledige kopie van `agency-starter-4layers` (template-main 741d7b7, incl. t/m Ronde 22) als startpunt.
- Klantwaarden ingevuld: `[Klantnaam]` → Pasmit, `[live-domein]` → `www.pasmit.example` (DNS-neutraal tot echte provisioning), org/repo-URL's in `docs/` doorgezet naar deze repo, `README.md` startsectie vervangen door een Herkomst-sectie, `STATUS.md` frontmatter gereset voor de klantkopie (geen live-variant, geen sync-historie).
- Zelfde guard-aanpassing als de eerdere klantkopies (BSsS-proef-final-4 en oicoi-4layers): een interne waarde die als substring in een publieke whitelist-waarde voorkomt is geen lek — zonder deze regel blokkeert de guard elke render zodra de merknaam in meta én in de publieke titels staat.
### Sync-status naar varianten
- [x] Variant A (Statisch / SSG) — bronwijziging (baseline-kopie; geen content-/codewijziging buiten de klantwaarden en de guard-regel)
- [ ] Variant B (WordPress) — n.v.t. (standby; geen basis-0-sync deze ronde)
- [ ] Variant C (Framework) — n.v.t. (standby; geen basis-0-sync deze ronde)

## [2026-11-30] - Tijdlijn-sectie: plugin-pasmit-1 (Compact Timeline) omgezet naar Basis 0 + Variant A
### auteur
- Vibe (regisseur/bouwer) — in opdracht van Ben TurnOK (projecteigenaar); volledig via GitHub API.
### reden
- De losstaande tijdlijn-demo (HTML/CSS/JS uit `plugin-pasmit-1`, in de stijl van de Cool Timeline-plugin) is geen zelfstandige site meer maar een sectietype binnen de 4-lagenstructuur: content in Basis 0, rendering in Variant A, volgens `MIGRATION.md` (statische HTML = laag; uitkleden naar `pages.json` is leeswerk).
### Toegevoegd
- **Basis 0:** nieuw sectietype `timeline` in `basis-0/content/pages.schema.json` (enum + verplichte item-velden `year`, `date`, `category`, `title`, `body`; optioneel `media` en `link`, altijd same-origin paden) en de tabel in `basis-0/content/README.md`; de 8 tijdlijn-items (2018-2026) uit het pasmit-prototype staan als data op `/over-ons` in `basis-0/content/pages.json` (jaarmarkers per `year`, categorie per item); `basis-0/figma/README.md` sectietypes-lijst bijgewerkt.
- **Variant A:** `src/render.mjs` rendert `case 'timeline'` (jaarmarkers, kaarten afwisselend `timeline-left`/`timeline-right`, media met lazy-loading en vaste verhouding, categorie-badge; géén client-side JS — de filterknoppen en scroll-animaties uit het prototype vallen buiten Variant A en zijn bewust niet overgenomen); `src/theme.css` met de Cool-Timeline-stijl geport op Basis 0-tokens (alléén losse classnamen in de selectoren, vanwege de domeinscan in de governance-validator); de 4 SVG's uit het prototype staan in `variant-a-static/public/images/` en gaan via `src/build.mjs` (extensie-whitelist `.svg`, fail-fast op andere extensies) naar `dist/images/`; `src/server.mjs` serveert `/images/<naam>.svg` achter dezelfde naam-whitelist, leak-guard en noindex-regels; `src/allowlist.mjs` filtert timeline-items op hun eigen whitelist-velden met `assertSafePath` op `media`/`link`; `scripts/validate-content.mjs` valideert de timeline-items (verplichte velden, geen onbekende velden, same-origin paden).
- **Tests:** `variant-a-static/test/timeline.test.mjs` (8 tests: rendering/jaarmarkers/zijden, guard-substringregel, DTO-whitelist, safe paths, build-assets + extensie-weigering, server-whitelist/noindex/traversal, leak-guard op SVG) en `guard.test.mjs` aangepast aan de ingevulde merknaam (placeholder-assert → Pasmit-assert).
### Bewuste keuzes
- De `href="#"`-"Lees meer"-links uit het prototype zijn weggelaten (er zijn geen detailpagina's; `link` is optioneel in het schema en verwijst alleen naar bestaande slugs).
- Categorie-filtering en scroll-animaties (client-side JS) zijn niet overgenomen; wie dat wil, zoekt het in Variant C (React+Vite, C3) — voor een SEO-pagina blijft Variant A de standaard.
- `plugin-pasmit-1` blijft als los prototype/proto-repo bestaan en is vanaf nu alléén nog designreferentie.
### Sync-status naar varianten
- [x] Variant A (Statisch / SSG) — bronwijziging (renderer, thema, assets, server en tests in dezelfde commit; lokaal volledig groen: validate-content, tokens `--check`, validate-governance, ajv-schema, volledige testsuite, build-smoke en serve-smoke)
- [ ] Variant B (WordPress) — n.v.t. (standby; bij een latere B-ronde mapt de timeline-sectie naar een CrocoBuilder-blok op staging)
- [ ] Variant C (Framework) — n.v.t. (standby; pas bij expliciete vraag naar interactieve filters)

## [2026-11-30] - Variant C-astro (C2) als STANDBY-implementatie — geen livegang
### auteur
- Vibe (bouwer) — in opdracht van Ben TurnOK (projecteigenaar); branch `vibe/ronde-1-variant-c-astro` + PR naar `main` (niet gemerged door de bouwer).
### reden
- Variant C concretiseren als Astro-standby (C2 uit `AGENTS.md` sectie 1) zonder livegang: alle vijf pagina's worden bij build-tijd gerenderd uit `basis-0/content/pages.json` (enige contentbron, ingelezen via `getStaticPaths` — geen teksten gekopieerd naar .astro-bestanden), met dezelfde sectietypes als Variant A (`hero`, `highlights`, `page-header`, `contact-block`, `timeline` met year/date/category, jaarmarkers, categorie-badges en media-afbeeldingen met alt-tekst + lazy loading). Styling importeert `basis-0/tokens/tokens.css` als :root-bron en hergebruikt `variant-a-static/src/theme.css` — geen nieuwe kleuren, spacing of radiussen. Geen client-side JS (geen filters, geen scroll-animaties). Basis 0, Variant A en Variant B blijven ongewijzigd; niets wordt gedeployed of live gezet.
### Aangelegd
- `variant-c-astro/`: Astro-project (`package.json`, `astro.config.mjs`, `src/lib/content.mjs` (whitelist-only leeslaag), `src/layouts/Layout.astro`, `src/components/Section.astro`, `src/pages/[...slug].astro`), de 4 SVG's uit `variant-a-static/public/images/` in `public/images/`, `.gitignore` (node_modules, dist, .astro, package-lock) en `test/build-output.test.mjs`.
- `STATUS.md`: rij voor Variant C-astro op `STANDBY` toegevoegd (frontmatter a/b/c ongewijzigd; geen live-wissel, dus `last_switch` onaangeroerd).
- `README.md` + `docs/index.html`: readme-sync — `variant-c-astro/` toegevoegd aan de variantlijst.
### Verificatie (lokaal, deze branch)
- `npm install` OK; `npm run verify` groen: `astro build` bouwt alle 5 routes zonder fouten; `node --test` (7 tests) controleert dat alle 5 routes in `dist/` bestaan, dat elke pagina de titel en meta-description uit `pages.json` toont, dat `/over-ons` de 8 tijdlijn-items en de 4 SVG's bevat (lazy loading + alt-tekst), dat er geen client-side JS in de output zit en dat interne keys (`meta`/`visibility`) niet lekken.
### Sync-status naar varianten
- [ ] Variant A (Statisch / SSG) — ongewijzigd (geen basis-0-wijziging deze ronde; geen sync nodig)
- [ ] Variant B (WordPress) — n.v.t. (standby; geen basis-0-sync deze ronde)
- [x] Variant C (Framework) — nieuw: `variant-c-astro` (C2/Astro) als standby-implementatie; lokaal geverifieerd (build + 7 output-tests groen, zie Verificatie)
