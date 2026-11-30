## Samenvatting
<!-- Wat verandert er en waarom? Verwijs naar issue/taak. Welke laag (Basis 0 / Variant A / B / C)? -->

## Checklist — bron & content
- [ ] Wijziging is eerst in `basis-0/` doorgevoerd (of: bewust alleen documentatie/hotfix — vermeld terugzet-notitie in `CHANGELOG.md`)
- [ ] `CHANGELOG.md` heeft een entry met datum, auteur en reden; sync-checkboxes zijn bijgewerkt
- [ ] LIVE-variant (indien van toepassing) loopt nog synchroon met Basis 0 — `basis0_commit` in `STATUS.md` actueel en geen open sync-vinkje (`[ ]`) voor die variant in `CHANGELOG.md` (AGENTS.md sectie 3, regel 4)
- [ ] readme-sync: `README.md` (en indien van toepassing `docs/index.html`) is in deze PR/commit bijgewerkt, zodat de aanlooproute niet achterloopt op `main` (AGENTS.md sectie 5)
- [ ] `pages.json` voldoet aan `basis-0/content/pages.schema.json` en elke `navigation`-slug heeft een pagina in `pages[]`
- [ ] `tokens.css` is opnieuw gegenereerd uit `tokens.json` (niet handmatig bewerkt)

## Checklist — preview & publicatie
- [ ] Geen ruwe bron-, meta- of debug-JSON in publieke output (alleen de whitelist `navigation`, `cta`, `pages`; interne keys hebben `"visibility": "internal"`)
- [ ] Staging/preview is `noindex, nofollow`
- [ ] Debug op staging staat achter authenticatie: `?debug=1` geeft `noindex`, een ingeklapt `<details>`-blok onderaan en nooit ruwe bron-JSON in de hoofdcontent; op live is debug volledig uit (AGENTS.md Stap 5)
- [ ] Domeinverwijzingen zijn DNS-neutraal (`.example`/`.invalid`) tot klantprovisioning

## Checklist — live-wissel (alleen invullen indien van toepassing)
- [ ] Voorafgaande goedkeuring van de benoemde approver is vastgelegd: `last_switch.approved_by` + `approval_ref` in `STATUS.md`
- [ ] `STATUS.md`-frontmatter én -tabel zijn in één statuscommit bijgewerkt (oud `STANDBY` + nieuw `LIVE`) — vóór de DNS-mutatie
- [ ] `last_switch` is volledig ingevuld, inclusief `rollback_target`, `built_by` en `reviewed_by`
- [ ] Staging-test uitgevoerd; `variants.<id>.test_status`, `basis0_commit` en `deploy_commit` ingevuld
- [ ] Na deploy: healthcheck op live gedaan (geen meta-/debug-JSON zichtbaar); bij falen rollback uitgevoerd (DNS + status terug naar `rollback_target`) en vastgelegd in `CHANGELOG.md`

## Testplan
<!-- Welke stappen zijn op staging geverifieerd (desktop/mobiel, links, formulieren, console-fouten)? -->
