#!/usr/bin/env node
// Bouwt statische HTML naar dist/.
//   node src/build.mjs                      → preview-build (default): noindex-meta + _headers (X-Robots-Tag)
//   node src/build.mjs --production         → productie-build: géén noindex-meta, géén _headers (indexeerbaar)
//   node src/build.mjs --out <dir> [--production]  → andere output-map (handig voor tests/CI)
//
// Veiligheid: rmSync alleen binnen een gevalideerde output-root (repo-root, variant-root, src en
// alles dáárboven worden hard geweigerd); pagina-slugs moeten "/" zijn of voldoen aan
// ^/[a-z0-9-]+(/[a-z0-9-]+)*$ — anders fail-fast (geen path-traversal met "..").
// De guard draait per pagina vóór schrijven — bij een intern lek faalt de build (exit 1).
import { mkdirSync, readFileSync, writeFileSync, rmSync, copyFileSync, realpathSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toPublicDto } from './allowlist.mjs';
import { renderPage } from './render.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const variantRoot = resolve(here, '..');
const repoRoot = resolve(variantRoot, '..');

const sourcePath = join(here, '../../basis-0/content/pages.json');
const tokensCssPath = join(here, '../../basis-0/tokens/tokens.css');

// Statische media-assets (bijv. tijdlijn-afbeeldingen) — alleen uit de variant-eigen
// public/-map, met een harde extensie-whitelist (.svg): elk ander bestand faalt de build,
// zodat er nooit onverwachte bestandstypes meegaan naar dist/.
const publicDir = join(variantRoot, 'public');
const ASSET_EXT_RE = /\.svg$/i;

// Kopieert public/ recursief naar de output-map; onbekende extensies → fail-fast.
export function copyPublicAssets(outDir, assetsDir = publicDir) {
  const copied = [];
  const walk = (dir, rel = '') => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // public/ hoeft niet te bestaan (lege variant)
    }
    for (const entry of entries) {
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), relPath);
      else if (entry.isFile()) {
        if (!ASSET_EXT_RE.test(entry.name))
          throw new Error(
            `niet-whiteliste asset-extensie geweigerd: public/${relPath} — alleen .svg is toegestaan in public/ (pas de whitelist bewust aan als dit nodig is)`
          );
        mkdirSync(join(outDir, rel), { recursive: true });
        copyFileSync(join(dir, entry.name), join(outDir, relPath));
        copied.push(relPath);
      }
    }
  };
  walk(assetsDir);
  return copied;
}

// Thematische Variant A-CSS (selectoren die var(--...) toepassen) — variant-eigen, staat NIET
// in het gedeelde basis-0/tokens/tokens.css (dat bevat uitsluitend :root-variabelen).
const themeCssPath = join(here, 'theme.css');

// Strikte slug voor de output-map: "/" of ^/[a-z0-9-]+(/[a-z0-9-]+)*$ (geen "..", geen traversal).
const SLUG_RE = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/;

export function assertSafeSlug(slug) {
  if (slug !== '/' && !SLUG_RE.test(slug))
    throw new Error(
      `onveilige pagina-slug "${slug}" geweigerd — moet "/" zijn of voldoen aan ^/[a-z0-9-]+(/[a-z0-9-]+)*$ (geen ".."-traversal)`
    );
  return slug;
}

// Valideert de output-root vóórdat er ook maar iets wordt gewist:
//   1. nooit de repo zelf of een pad dáárboven (bijv. `--out .` / `--out ..` / `--out /`);
//   2. binnen de repo is alléén de dist-root (variant-a-static/dist) een geldige output-map —
//      src/, test/, .git/, basis-0/ e.d. zijn hard geweigerd;
//   3. een meegegeven bronbestand (sourcePath) mag evenmin onder de output-map liggen.
export function assertSafeOutDir(outDir, src = sourcePath) {
  const out = resolve(outDir);
  const distRoot = join(variantRoot, 'dist');
  const relToRepo = relative(out, repoRoot);
  if (relToRepo === '' || (!relToRepo.startsWith('..') && !isAbsolute(relToRepo)))
    throw new Error(
      `onveilige output-map "${outDir}" (${out}) geweigerd: rmSync mag nooit de repo zelf of een pad dáárboven wissen — gebruik een gevalideerde dist-root`
    );
  const relFromRepo = relative(repoRoot, out);
  const insideRepo = relFromRepo !== '' && !relFromRepo.startsWith('..') && !isAbsolute(relFromRepo);
  if (insideRepo) {
    const relToDist = relative(distRoot, out);
    const insideDist = relToDist === '' || (!relToDist.startsWith('..') && !isAbsolute(relToDist));
    if (!insideDist)
      throw new Error(
        `onveilige output-map "${outDir}" (${out}) geweigerd: binnen de repo is alléén ${distRoot} een geldige output-root — rmSync mag nooit bronbestanden (src/, test/, basis-0/, .git/) wissen`
      );
  }
  const relToSrcDir = relative(out, dirname(resolve(src)));
  if (relToSrcDir === '' || (!relToSrcDir.startsWith('..') && !isAbsolute(relToSrcDir)))
    throw new Error(
      `onveilige output-map "${outDir}" (${out}) geweigerd: de content-bron (${src}) mag niet onder de output-map liggen`
    );
  return out;
}

export function build({ outDir, sourcePath: src = sourcePath, production = false, publicDir: assetsDir = publicDir } = {}) {
  const source = JSON.parse(readFileSync(src, 'utf8'));
  const dto = toPublicDto(source); // fail-fast als de whitelist (incl. same-origin paden) geschonden is
  const out = assertSafeOutDir(outDir ?? join(variantRoot, 'dist'), src);

  // Valideer álle slugs vóór de rmSync — een onveilige slug faalt de build vóórdat er gewist wordt.
  for (const page of dto.pages) assertSafeSlug(page.slug);

  rmSync(out, { recursive: true, force: true });
  for (const page of dto.pages) {
    const html = renderPage({ source, slug: page.slug, noindex: !production, debug: false });
    const dir = resolve(join(out, page.slug === '/' ? '' : page.slug));
    if (dir !== out && !dir.startsWith(out + sep))
      throw new Error(`pagina-slug "${page.slug}" ontsnapt aan de output-map — geweigerd`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), html);
  }
  copyFileSync(tokensCssPath, join(out, 'tokens.css'));
  copyFileSync(themeCssPath, join(out, 'theme.css'));
  // Media-assets uit variant-a-static/public/ → dist/images (extensie-whitelist .svg)
  copyPublicAssets(out, assetsDir);
  // Alleen de preview-build krijgt noindex op élke response (ook 404's/assets) via _headers;
  // de productie-build is indexeerbaar en schrijft géén _headers.
  if (!production)
    writeFileSync(join(out, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n');
  return { pages: dto.pages.length, out, production };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const production = args.includes('--production');
  try {
    if (outIdx !== -1 && !args[outIdx + 1]) throw new Error('--out mist een pad');
    const { pages, out } = build(outIdx !== -1 ? { outDir: args[outIdx + 1], production } : { production });
    console.log(
      `ok    ${pages} pagina's gebouwd naar ${out} (${production
        ? 'productie-build: indexeerbaar, géén noindex-meta en géén _headers'
        : 'preview-build (default): noindex actief via meta én _headers'})`
    );
  } catch (err) {
    console.error(`build geweigerd: ${err.message}`);
    process.exit(1);
  }
}
