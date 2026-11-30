# Agency Workflow: 1 Basis + 3 Varianten (1 Live)

Werk bij elk project volgens onderstaande vaste structuur en synchronisatieregels. Wijzig nooit zomaar meerdere versies door elkaar zonder de bron (Basis 0) bij te werken.

## 1. Projectstructuur (4 lagen, maximaal 1 live)
- **Basis 0 (Bron — Nooit direct live):** Centrale ontwerp- en contentbron (Figma-tokens in `tokens.json` — de enige bewerkbare bron; `tokens.css` wordt hieruit gegenereerd — kernteksten en renderregels in `content/README.md`, structuur en `STATUS.md`).
- **Variant A (Statisch / SSG — geen framework, geen server):** Statische output zonder client-side JS; in deze template geïmplementeerd als dependency-vrije Node-renderer (`variant-a-static/src/`, pure ESM — geen framework). Hosting: elke static host, bijv. Cloudflare Pages (Edge). **Alternatieve implementatie bij expliciete klanteis: Hugo** (SSG in Go, volledig statische output) — uitsluitend wanneer de klant expliciet om Hugo vraagt; de dependency-vrije Node-renderer blijft de standaard. Hugo krijgt geen eigen variant: het valt onder Variant A onder dezelfde regels (Basis 0-sync, `CHANGELOG.md`-plicht, maximaal één live).
- **Variant B (CMS):** WordPress (CrocoBuilder of Elementor + Crocoblock).
- **Variant C (Framework — Next.js / Astro + headless CMS):** C1 = Next.js/App (Vercel Edge); C2 = Astro (static output of edge-adapter) + headless CMS / visuele editor (Sanity, Decap of Builder.io) die content via `basis-0/` aanlevert. C3 = React + Vite (SPA, geen SSR) — lichtere optie naast Next.js, uitsluitend op expliciete vraag en uitsluitend voor interactieve tools zonder SEO-behoefte (bijv. boekingsoverzicht, kanban, intern dashboard); voor SEO-gevoelige marketing- en klantsites blijft Variant A de standaard. **Remix is geen optie:** Remix is opgegaan in React Router (vanaf v7 levert hetzelfde team de framework-features onder die naam); bij een React-framework wordt gekozen tussen C1 (Next.js) en C3 (React + Vite).

**Live-regel (harde regel):** Er is altijd **maximaal één** variant (A, B of C) `LIVE` op het live hoofddomein — nooit twee tegelijk. De overige varianten draaien uitsluitend op staging/preview-omgevingen of branches en staan op `STANDBY`. Bij een wissel geldt altijd de canonieke volgorde (status vóór DNS): werk eerst `STATUS.md` bij in één statuscommit — de oude `LIVE`-variant op `STANDBY` én de nieuwe variant op `LIVE`, atomair — en muteer pas daarna de DNS/routing.

**Migratie van een bestaande site** (WordPress, headless of statisch) naar deze structuur volgt het vaste recept in `MIGRATION.md`: altijd via Basis 0, nooit direct van variant naar variant, en de live bron-site wordt tijdens de migratie uitsluitend gelezen.

**Pages CMS (content-only, optioneel):** de git-based CMS-werkwijze op GitHub + Cloudflare Pages. De klant bewerkt uitsluitend **content en media** via e-mailinvite (inhoud van `basis-0/content/` en media) — nooit tokens, structuur of configuratie; de opbouw van de site en de configuratie (Pages-source, CI, CODEOWNERS) blijven bij de projecteigenaar. Elke contentwijziging door de klant verloopt via een PR die de schema-validatie passeert (`pages.schema.json` + CI-gate `validate.yml`) en een `CHANGELOG.md`-entry krijgt (datum, auteur, reden + sync-checkboxes).

**CMS-beleid (vaste rolgroep):** Content-bewerking loopt uitsluitend via git-based CMS'en die content als commits in de repo houden (GitHub = bron van waarheid). Vaste rolgroep: **Pages CMS** (eerste keuze klantkant, magic-link-uitnodiging, alleen GitHub), **Sveltia CMS** (tweede klant-CMS, zelfde config als Decap CMS, ook GitLab/Gitea/Forgejo), **Front Matter** (projecteigenaar-kant: VS Code-extensie voor markdown/front matter) en **Keystatic** (Astro/Next.js-varianten die een editor in de site zelf nodig hebben, met getypeerde contentstructuren). Database-backed CMS'en (**Ghost**, **Strapi**, **Directus**) zetten content buiten de repo en zijn uitsluitend op expliciete klantvraag toegestaan (Ghost: nieuwsbrief/memberships; Directus: headless backend bij een bestaande SQL-database). **Grav** (flat-file PHP met admin-panel, draait op de eigen VPS) en de **Laravel-route** (PagibleAI of Statamic) zijn opportunistiche opties op klantvraag: alleen als een klant een admin-panel wil zonder WordPress (Grav) of een bestaand Laravel-app heeft (Laravel-route). Alle CMS-edits blijven content-only en volgen de bestaande PR-gate en CHANGELOG-plicht.

---

## 2. Verplichte werkwijze bij elke taak

### Stap 1: Controleer eerst `STATUS.md`
Lees vóór elke wijziging welke variant momenteel `LIVE` is en welke op `STANDBY` staan. Pas nooit ongevraagd de live-omgeving aan zonder duidelijke opdracht.

### Stap 2: Wijzig altijd eerst in Basis 0
- Gaat het om design tokens (kleuren, fonts, spacing), structuur of algemene teksten? Pas dit **eerst** aan in **Basis 0**.
- Voeg één entry toe aan `CHANGELOG.md` met datum, wat er is gewijzigd en waarom — plus auteur en de sync-checkboxes per variant (zie de conventies bovenaan `CHANGELOG.md`).

### Stap 3: Synchroniseer gericht naar de gevraagde variant(en)
- **Code-varianten (A en C):** Werk `tokens.json` bij (enige bron — regenereer `tokens.css` daarna met `node scripts/generate-tokens-css.mjs`; CI controleert de sync met `--check`) en gedeelde componenten in de bijbehorende map (`variant-a-static/`, `variant-c-app/`) of Git-branch (`variant-a`, `variant-c`). Houd HTML semantisch en CSS gebaseerd op gedeelde variabelen. **Map vs. branch:** in deze template leven de varianten als mappen in deze repo (`variant-a-static/`, `variant-c-app/`); in de klantkopie mogen varianten A en C ook als aparte branches (`variant-a`, `variant-c`) worden bijgehouden — `STATUS.md` en `CHANGELOG.md` op `main` blijven daarbij de enige gezaghebbende bron.
- **WordPress-variant (B):** Pas alleen de betrokken globale stijlen, templates of secties aan op staging/kopie (via CrocoBuilder / Elementor / MCP-workflow met goedkeuring vooraf). Bouw nooit onnodig de hele site opnieuw op.

### Stap 4: Test op staging vóór live-wissel
- Controleer na elke sync: desktop/mobiel layout, links, formulieren en console/build-fouten op de staging-URL.
- Bij een verzoek om van live-variant te wisselen: werk `STATUS.md` bij in één statuscommit — de oude variant op `STANDBY` én de nieuwe op `LIVE` (frontmatter én tabel), atomair en altijd vóór de DNS/routing-mutatie — met daarna verificatie op live en rollback (DNS én status terug naar `rollback_target`) bij falen. Zie het wissel-overzicht in `STATUS.md`.
- **Goedkeuringspad:** elke live-wissel of DNS-mutatie vereist voorafgaande goedkeuring van de **benoemde approver** — in de klantkopie de projecteigenaar/opdrachtgever of een daarvoor aangestelde beheerder; in de template is nog niemand benoemd (`approved_by: null`). Leg goedkeuring vast in `STATUS.md` (`last_switch.approved_by` + `approval_ref`) én in de wissel-entry in `CHANGELOG.md` (vóór-/nástatus, artefact, approver, routecontrole, rollbackdoel). Vul bij elke wissel ook `last_switch.built_by` en `last_switch.reviewed_by` in (bouwer en reviewer van de PR/wissel — zie `STATUS.md`). Zonder vastgelegde goedkeuring geen DNS-mutatie.

### Stap 5: Preview- en publicatiecheck (bij elke deploy naar een publieke URL)
- Publieke previewpagina's tonen **nooit** ruwe bron-, meta- of debug-JSON prominent in de zichtbare pagina. Renderer-contract: uitsluitend de whitelist `navigation`, `cta` en `pages` uit `basis-0/content/pages.json` wordt gerenderd; elke andere top-level key is verplicht `"visibility": "internal"` en wordt nooit meegerenderd (ook niet in HTML, clientbundles, API-responses of sourcemaps). Zie `basis-0/content/README.md` en `pages.schema.json`.
- Technische broninfo (debug-dumps, source-JSON) uitsluitend via een afgeschermde debugweergave (bijv. `?debug=1`) op staging — altijd `noindex` én achter authenticatie (bijv. HTTP basic auth) — in een ingeklapt `<details>`-blok onderaan de pagina; nooit in de hoofdcontent en nooit op de live-omgeving, waar debug volledig uitstaat en `?debug=1` wordt genegeerd of een 404 geeft.
- Elke staging/preview-URL krijgt `noindex, nofollow` (via `<meta name="robots">` of `X-Robots-Tag`), zodat bron- en debugpagina's niet indexeerbaar zijn.
- **Docs-links bij privé-repo (vastgelegd beleid):** de GitHub Pages-site (`docs/`) is publiek, de repository zelf is privé. GitHub-links in `docs/` werken daarom alleen voor teamleden met repo-toegang — dit wordt zichtbaar vermeld in de docs zelf (keuze: links behouden mét toelichting, niet neutraliseren).

---

## 3. Strikte regels voor de AI-agent
1. **Één bron van waarheid:** Behandel Basis 0 altijd als leidend; voorkom losse hardcoded waarden in varianten als daar een token voor bestaat.
2. **Geen stille hotfixes:** Wordt er toch een snelle fix in een variant gedaan, meld dit direct en zet de aanpassing terug in Basis 0 + `CHANGELOG.md`.
3. **Geen onnodig dubbelwerk:** Werk standby-varianten alleen bij wanneer daarom gevraagd wordt of wanneer een geplande sync plaatsvindt.
4. **Duidelijke rapportage:** Sluit elke wijziging af met:
   - Welke laag is aangepast (`Basis 0`, `Variant A`, `B` of `C`)
   - Welke bestanden/onderdelen zijn gewijzigd
   - Of de `LIVE`-variant nog synchroon loopt met `Basis 0`
   - Of publieke previewpagina's vrij zijn van ruwe bron-, meta- of debug-JSON
5. **Geen bron- of debuginfo op publieke pagina's:** Renderers (Variant A, B en C) gebruiken uitsluitend de publieke whitelist `navigation`, `cta` en `pages` uit `basis-0/content/pages.json`; elke andere top-level key met `"visibility": "internal"` (in `pages.json`, `tokens.json` en toekomstige bronbestanden) wordt nooit gerenderd. `visibility: internal` is een classificatieveld — de afdwinging zit in de whitelist, niet in het label. Debug/source-dumps alleen via `?debug=1` op een `noindex`-stagingpagina achter authenticatie, in een ingeklapt `<details>`-blok onderaan — nooit prominent, nooit op live; op de live-omgeving is debug volledig uit en wordt `?debug=1` genegeerd of geeft 404.
6. **Preview = noindex:** Elke staging/preview-omgeving staat op `noindex, nofollow`. Controleer dit vóór elke deploy van een publieke preview-URL.
7. **Template blijft neutraal:** De starter-template bevat geen klantspecifieke testdata (geen echte klantnamen, domeinen of GitHub-organisaties; de enige uitzondering is de CODEOWNERS-eigenaar `@BenjaminSmitBBsS`, die elke klantkopie door het eigen account/team vervangt — zie `.github/CODEOWNERS`). Placeholders zoals `[Klantnaam]` worden pas in de klantkopie ingevuld, nooit in de template zelf. Domeinplaceholders zijn altijd DNS-neutraal (`.example`/`.invalid`) zodat ze nooit resolveren.

---

## 4. Afdwinging (CI, CODEOWNERS, PR-gate)
De regels hierboven worden niet alleen door discipline afgedwongen, maar ook door tooling:
- **CI:** `.github/workflows/validate.yml` faalt op JSON-parsefouten, `pages.json` die niet aan `pages.schema.json` voldoet, navigatie zonder pagina in `pages[]`, tokens-drift tussen `tokens.json` en `tokens.css`, meer dan één `LIVE`-variant of frontmatter/tabel-drift in `STATUS.md`, hoofddomein als actieve URL bij een `STANDBY`-variant, en resolverende domeinplaceholders. De checks draaien dependency-vrij via `scripts/validate-content.mjs` en `scripts/validate-governance.mjs` (ook lokaal te draaien).
- **CODEOWNERS:** `.github/CODEOWNERS` wijst owners toe voor `basis-0/`, de governance-docs, `.github/` en `scripts/` — in de template is `@BenjaminSmitBBsS` als owner ingevuld (geldig account); elke klantkopie vervangt dit door het eigen GitHub-account/team (verplichte stap — zie `MIGRATION.md`, sectie 4). In klantkopieën is branch protection op `main` (required reviews + required check `Validate`) aan te raden. Voor deze template zelf zijn branch protection en review-verplichting bewust niet ingeschakeld: de projecteigenaar stuurt de bouw aan en kiest per ronde voor een directe commit of een PR.
- **PR-gate:** `.github/pull_request_template.md` is de verplichte checklist per PR, inclusief het goedkeurings- en rollbackpad bij live-wissels (Stap 4).


---

## 5. Agentrollen en taakvolgorde (AI/LLM-code-makers)
GitHub is de bron van waarheid; dit bestand is de hoogste norm voor elke agent die aan deze repo werkt. De rolverdeling hieronder is vast; in de klantkopie kunnen toolnamen worden aangepast, de rollen zelf niet.

### Vaste rollen
- **Regisseur (Vibe):** formuleert de opdracht als GitHub-issue met acceptatiecriteria en definitie van klaar, stuurt alle fasen aan, synthetiseert bevindingen en bereidt de mergebeslissing voor. Bouwt niet zelf zolang een bouwer aan zet is.
- **Ontwerp- en reviewfase (Antigravity + EGM):** brainstorm en design vóór het bouwen — houdt de volledige context, interviewt de projecteigenaar en schrijft het design-document (geen code); stateless subagents vallen het document koud aan op hiaten, ambiguïteit en implementeerbaarheid. Daarnaast late architectuur- en templatereview (Antigravity/Gemini — zie stap 5 hieronder).
- **Onderzoeker / meetende inspecteur (Perplexity, read-only):** vooronderzoek en meetbare bevindingen; meet de preview/live-URL tegen de acceptatiecriteria (echte browser, inclusief 360px). Schrijf- en merge-tools uit.
- **Bouwers (Mistral Code CLI, Cline, Devin, Antigravity):** leveren bij voorkeur branch + PR; in de bouwfase van de template zijn directe commits op `main` ook toegestaan (altijd één bouwer tegelijk en een `CHANGELOG.md`-regel per ronde). Vaste rotatie: Mistral Code CLI als eerste bouwer; Cline voor CrocoBuilder/WordPress-werk; Devin voor afgeronde bouw- en PR-rondes; Antigravity alleen bij nood (is nodig als ontwerp- en reviewtool).
- **PR-reviewer (Copilot):** reviewt elke PR tegen dit bestand en de PR-checklist (review_on_push uit).
- **Onafhankelijke auditors (Claude, ChatGPT, DeepSeek — gratis):** audits buiten de bouwlijn.
- **Eindkeuring en merge (projecteigenaar):** keurt en merged PR's zelf; squash is voorkeur, niet verplicht. Gewone bouw- en fixrondes mogen in de bouwfase direct op `main` landen, mits één bouwer tegelijk werkt en de ronde in `CHANGELOG.md` staat. Zonder goedkeuring geen DNS-mutatie of live-wissel. Main eerst, daarna readme-sync.

### Vaste taakvolgorde per opdracht
1. De regisseur formuleert het GitHub-issue met acceptatiecriteria en definitie van klaar.
2. Voorfase op vraagtype: ontwerpvraagstuk → eerst EGM/design-doc; feitelijk vraagstuk → eerst Perplexity. De voorfase levert een design-doc plus harde cijfers, geen wijzigingen.
3. Audit eerst: de auditronde rapporteert uitsluitend; een fixronde start pas na expliciete goedkeuring van de projecteigenaar.
4. Bouw: één bouwer tegelijk — nooit twee AI-tools tegelijk op dezelfde repo — levert bij voorkeur branch + PR; directe commits op `main` zijn in de bouwfase toegestaan.
5. PR-review (Copilot) en, waar gevraagd, onafhankelijke audit en late architectuurreview (Antigravity/Gemini).
6. De regisseur synthetiseert alles en bereidt de merge voor; de projecteigenaar keurt en merged (squash is voorkeur; main eerst, daarna readme-sync).

**Definities en repo-afspraken (sectie 5):**
- **readme-sync:** er is geen aparte readme-branch. readme-sync betekent dat `README.md` (en, indien van toepassing, `docs/index.html`) in **dezelfde PR/commit als de wijziging** wordt bijgewerkt, zodat de aanlooproute nooit achterloopt op `main`.
- **Branch-hygiëne:** gemergde head-branches worden direct na de merge verwijderd. Daarvoor staat de repo-instelling "Automatically delete head branches" aan (Settings → General → Pull Requests — ingesteld door de projecteigenaar); bij een handmatige merge of een directe push op `main` ruimt de bouwer de branch direct zelf op (`git push origin --delete <branch>`).