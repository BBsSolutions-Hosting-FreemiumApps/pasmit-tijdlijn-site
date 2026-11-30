# Content — Basis 0 (Bron)

`pages.json` is de bron van waarheid voor content en structuur. Varianten (A, B, C) renderen hieruit, met inachtneming van onderstaande renderregels. De structuur en toegestane velden worden vastgelegd in `pages.schema.json` — valideer `pages.json` hiertegen bij elke wijziging.

## Publiek vs. intern — renderer-contract
- **Publiek (exacte whitelist — wel renderen):** `navigation`, `cta` en `pages`. Renderers mogen uitsluitend deze drie top-level keys gebruiken; alles daarbuiten valt buiten het contract.
- **Intern (nooit renderen):** elke andere top-level key is verplicht gemarkeerd met `"visibility": "internal"` (zoals `meta`) en wordt nooit meegerenderd — in geen enkele payload (HTML, clientbundles, RSC-data, API-responses, sourcemaps). Hetzelfde geldt voor `tokens/tokens.json` en toekomstige bronbestanden.
- **`visibility: internal` is een classificatieveld, geen beveiligingsmechanisme.** De afdwinging zit in de whitelist-rendering en geautomatiseerde controles, niet in het label zelf.
- **Debug op productie:** op de live-omgeving is debug-output volledig uit; `?debug=1` wordt daar genegeerd of geeft een 404. Debug bestaat alleen op `noindex`-staging (zie regel 2 hieronder).

## Regels voor publieke previewpagina's
1. Render nooit ruwe `pages.json` / `tokens.json`, `meta`-blokken of debug-JSON in de hoofdcontent van een publieke pagina.
2. Debug- of broninfo is alleen toegestaan via een afgeschermde debugweergave (bijv. `?debug=1`) op staging — altijd `noindex` én achter authenticatie (bijv. HTTP basic auth) — in een ingeklapt `<details>`-blok onderaan de pagina; nooit prominent en nooit op de live-omgeving.
3. Elke staging/preview-URL krijgt `noindex, nofollow` (`<meta name="robots" content="noindex, nofollow">` of `X-Robots-Tag: noindex, nofollow`).
4. Houd `navigation` en `pages[]` consistent: elke slug in de navigatie verwijst naar een bestaande pagina in `pages[]`, zodat renderers nooit links naar niet-bestaande pagina's (404's) produceren.
5. Houd de template neutraal: placeholders zoals `[Klantnaam]` en `[live-domein]` zijn bedoeld voor de klantkopie, geen echte testdata; domeinplaceholders zijn DNS-neutraal (`.example`/`.invalid`).

## Toegestane `sections[].type`-waarden
Het schema (`pages.schema.json`) definieert de toegestane `type`-waarden en verplichte velden per sectie — renderers hoeven zo nooit te gokken:

| `type` | Verplichte velden |
| :--- | :--- |
| `hero` | `heading`, `subheading`, `ctaKey` (`primary` of `secondary`) |
| `highlights` | `heading`, `items[]` met per item `title` + `body` |
| `page-header` | `heading`, `subheading` |
| `contact-block` | `heading`, `body` |
| `timeline` | `heading`, `items[]` met per item `year`, `date`, `category`, `title`, `body` — optioneel `media` en `link` (altijd same-origin paden, beginnend met `/`; de renderer zet jaarmarkers per `year` boven de kaarten) |

Een nieuw sectietype wordt eerst in `pages.schema.json` en deze tabel vastgelegd (met `CHANGELOG.md`-entry) voordat renderers het gebruiken.

Zie `AGENTS.md` (sectie 2, Stap 5 en sectie 3, regels 5-7) voor de governanceregels hieromheen.
