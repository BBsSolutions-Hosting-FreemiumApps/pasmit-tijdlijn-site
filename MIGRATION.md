# Migratie-recept: bestaande site naar Basis 0

Vast recept voor het overzetten van een bestaande site of systeem (WordPress, headless zoals Sanity, of een statische/code-variant) naar de 4-lagenstructuur van deze repo.

## 1. Kernregel
Elke migratie loopt via **Basis 0**. Nooit direct van variant naar variant, en nooit de live bron-site aanpassen tijdens de migratie. De bestaande site is read-only invoer (werk op een kopie/staging); alle output komt eerst in `basis-0/` met een `CHANGELOG.md`-entry, en pas daarna worden varianten gegenereerd of bijgewerkt.

## 2. Moeilijkheid per brontype
| Bron | Moeilijkheid | Toelichting |
| :--- | :--- | :--- |
| Statische HTML/CSS (of code-variant A/C) | laag | Structuur en stijlen staan in de code; uitkleden naar `pages.json` en `tokens.json` is leeswerk. |
| Headless (bijv. Sanity) | middel | Content is al gestructureerd; exporteer als JSON en map veld-voor-veld op `pages.json`. Het werk zit in de sectietype-mapping. |
| WordPress (CrocoBuilder/Elementor) | hoog | Content zit in de database plus builder-widgetbomen; stijlen en secties moeten per pagina gehermodelleerd worden. |

## 3. Vast stappenplan
### Stap 0 — Audit eerst (alleen rapporteren)
De auditronde inventariseert de bron-site en rapporteert uitsluitend: pagina-overzicht, secties per pagina, teksten, media, links, formulieren, gebruikte stijlen (kleuren, fonts, spacing) en afhankelijkheden (plugins, embeds, externe scripts). Een migratie-/fixronde start pas na expliciete goedkeuring van de projecteigenaar.

### Stap 1 — Sectietypes vaststellen
Vergelijk de geïnventariseerde secties met de toegestane `sections[].type`-waarden in `pages.schema.json`. Ontbreekt een type, dan wordt dat eerst uitgebreid: nieuw type in `pages.schema.json` + de tabel in `basis-0/content/README.md` + een `CHANGELOG.md`-entry, vóórdat renderers het gebruiken.

### Stap 2 — Design terug naar tokens
Normaliseer kleuren, fonts, spacing en breakpoints naar `basis-0/tokens/tokens.json` (enige bron) en regenereer `tokens.css` met `node scripts/generate-tokens-css.mjs`. Geen hardcoded waarden overnemen als er een token bestaat. De ondersteunde groepen (incl. `breakpoints`) staan in `scripts/tokens-shared.mjs` — een onbekende groep faalt hard in de generator, en `validate-content.mjs` checkt de drift op naam plus waarde.

### Stap 3 — Content normaliseren
Zet teksten en structuur om naar `basis-0/content/pages.json`: alleen de whitelist `navigation`, `cta` en `pages`; alle andere top-level keys krijgen `"visibility": "internal"`. Elke `navigation`-slug verwijst naar een bestaande pagina in `pages[]`. Valideer tegen `pages.schema.json` en draai de validators lokaal (`validate-content.mjs`, `validate-governance.mjs`).

### Stap 4 — Bron eerst, dan uitzetten
Leg alles vast in `basis-0/` met een `CHANGELOG.md`-entry (datum, auteur, reden; sync-checkboxes). Zet pas daarna uit naar de gevraagde variant(en): A en C via tokens/content-sync, B via de CrocoBuilder/Elementor/MCP-workflow (met goedkeuring vooraf) op staging. Direct van bron-variant naar doel-variant zonder Basis 0 is verboden.

### Stap 5 — Testen en afronden
Test op staging (desktop/mobiel, links, formulieren, console-fouten; `noindex`). Rapporteer per wijziging welke laag en bestanden zijn aangepast en of de LIVE-variant synchroon loopt met Basis 0. Levert de migratie een live-wissel op, dan geldt het canonieke wissel-overzicht in `STATUS.md` (statuscommit vóór DNS).

## 4. Afspraken
- Eén migratiefase of bevinding per opdracht/prompt; per fase een GitHub-issue met acceptatiecriteria en definitie van klaar.
- Eén AI-tool tegelijk op dezelfde repo (`AGENTS.md`, sectie 5); de bouwer levert branch + PR.
- Klantkopie: placeholders en DNS-neutrale domeinen (`.example`/`.invalid`) tot klantprovisioning; de migratie draait op een kopie/staging, nooit op de live bron-site.
- Klantkopie: vervang in `.github/CODEOWNERS` de template-eigenaar `@BenjaminSmitBBsS` door de eigen GitHub-gebruiker of het eigen team — dit is een verplichte stap (een ongeldige owner afdwingen niets); zie ook `docs/checklist.html`, fase 1.
