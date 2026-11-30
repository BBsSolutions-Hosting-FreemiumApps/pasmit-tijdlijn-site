# pasmit-tijdlijn-site

Pasmit-klantkopie van de agency starter-template: Basis 0 (Figma tokens & content) + 3 varianten (Statisch/SSG, WordPress/CrocoBuilder, Framework) — altijd maximaal 1 variant live. De tijdlijn uit `plugin-pasmit-1` (Compact Timeline) is verwerkt als `timeline`-sectietype in Basis 0 en gerenderd in Variant A (zie `CHANGELOG.md`, 30-11-2026).

## Herkomst
- Klantkopie van `agency-starter-4layers` (template-main 741d7b7, 30-11-2026, incl. t/m Ronde 22), aangemaakt door Vibe in opdracht van Ben TurnOK, volledig via GitHub API.
- Wijzigingen t.o.v. de template: klantwaarden ingevuld (Pasmit, `www.pasmit.example` DNS-neutraal), `STATUS.md`/`CHANGELOG.md` gereset voor de klantkopie, org/repo-URL's in `docs/` doorgezet naar deze repo, en de tijdlijn-integratie.
- De guard-regel voor de klantkopie (interne waarde als substring van een publieke waarde is geen lek) komt overeen met de eerdere klantkopies (BSsS-proef-final-4, oicoi-4layers).

## Aanlooproute
- `AGENTS.md` — vaste workflow- en governanceregels; lees dit eerst (inclusief het goedkeurings- en rollbackpad én de vaste agentrollen en taakvolgorde, sectie 5).
- `STATUS.md` — huidige live-status: machine-leesbare frontmatter, status­tabel en het canonieke wissel-overzicht (status vóór DNS).
- `CHANGELOG.md` — log van wijzigingen, sync-status en live-wissels (incl. checkboxsemantiek).
- `MIGRATION.md` — vast migratie-recept voor het overzetten van een bestaande site (WordPress, headless of statisch) naar Basis 0.
- `basis-0/` — bron van waarheid: `tokens/tokens.json` (enige bron; `tokens.css` is gegenereerd), `content/pages.json` + `pages.schema.json`, `content/README.md` (renderer-contract), `figma/`.
- `variant-a-static/`, `variant-b-wordpress/`, `variant-c-app/`, `variant-c-astro/` — de varianten (hooguit één `LIVE`, de rest `STANDBY` op staging/preview).
- `.github/` — CI-gate (`workflows/validate.yml`), `CODEOWNERS` en de PR-template; `scripts/` bevat de validators en de tokens-generator (`generate-tokens-css.mjs`, incl. `--check` voor CI).
- `docs/` — statische documentatie-overzichtspagina voor GitHub Pages (`docs/index.html`, `noindex, nofollow`) met interactieve startchecklist (`docs/checklist.html`: afvinken per fase, export als GitHub-issue of download als Markdown); publiceer uitsluitend deze map (Pages-source: `main` / `docs`) zodat `basis-0/`, `scripts/` en variant-code niet publiek bereikbaar zijn.

## Repo-instellingen (klantkopie)
1. Wijs in `STATUS.md` exact één variant aan als `LIVE` bij de eerste livegang — statuscommit altijd vóór de DNS-mutatie (zie het wissel-overzicht).
2. Schakel branch protection in op `main` in GitHub: required pull-request reviews (CODEOWNERS) + required statuscheck `Validate` — zie `AGENTS.md`, sectie 4.
3. Volg verder de startchecklist in `docs/checklist.html` bij het inrichten van een nieuwe klantkopie vanaf de template.
