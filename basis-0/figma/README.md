# Figma — Basis 0 (Bron)

Deze map bewaart de ontwerpafspraken en bronlinks voor het Figma-bestand dat hoort bij **Basis 0**. Design tokens (`basis-0/tokens/tokens.json` — enige bron; `tokens.css` wordt hieruit gegenereerd) en content (`basis-0/content/pages.json`) blijven leidend voor de synchronisatie naar de varianten.

## Project- en ontwerpgegevens
- **Klant / Project:** Pasmit
- **Figma-bestand:** [Plak hier de URL naar het Figma-bestand]
- **Laatste token-sync:** 2026-11-28

## Afspraken voor tokens en export
- **Kleuren & typografie:** Gebruik vaste tokennamen die overeenkomen met `basis-0/tokens/tokens.json` (en via generatie met `tokens.css`).
- **Componenten & secties:** Houd sectienamen herkenbaar ten opzichte van `basis-0/content/pages.json` — toegestane `sections[].type`-waarden zijn `hero`, `highlights`, `page-header`, `contact-block` en `timeline` (gezaghebbend vastgelegd in `basis-0/content/pages.schema.json`).
- **Beeldmateriaal:** Exporteer rasterbeelden (`PNG`/`WebP`) en iconen (`SVG`) pas definitief wanneer een variant (`Variant A`, `B` of `C`) daadwerkelijk wordt opgebouwd of bijgewerkt.

## Werkwijze bij wijzigingen
1. Pas ontwerpen en tokens aan in Figma of werk `basis-0/tokens/` en `basis-0/content/pages.json` bij.
2. Noteer de wijziging in `CHANGELOG.md`.
3. Synchroniseer alleen naar de gevraagde variant (`Variant A`, `B` of `C`) en controleer `STATUS.md` vóór een live-wissel.
