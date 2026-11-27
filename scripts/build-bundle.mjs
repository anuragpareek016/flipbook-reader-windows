import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist-app');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'public'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'electron'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'vendor', 'pdfjs'), { recursive: true });

// 1. Bundle & minify Electron main + preload + embedded server into dist-app/electron/*.cjs
await esbuild.build({
  entryPoints: [path.join(ROOT, 'electron', 'main.js')],
  outfile: path.join(OUT, 'electron', 'main.cjs'),
  bundle: true,
  minify: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  define: { 'import.meta.url': 'undefined' },
  legalComments: 'none',
});

await esbuild.build({
  entryPoints: [path.join(ROOT, 'electron', 'preload.js')],
  outfile: path.join(OUT, 'electron', 'preload.cjs'),
  bundle: true,
  minify: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  define: { 'import.meta.url': 'undefined' },
  legalComments: 'none',
});

// 2. Also emit minified standalone server.mjs inside dist-app/ for CLI testing & browser fallback
await esbuild.build({
  entryPoints: [path.join(ROOT, 'server.mjs')],
  outfile: path.join(OUT, 'server.mjs'),
  bundle: true,
  minify: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  legalComments: 'none',
});

// 3. Minify frontend JS modules & CSS cleanly into dist-app/public/
await esbuild.build({
  entryPoints: [
    path.join(ROOT, 'public', 'app.js'),
    path.join(ROOT, 'public', 'flip-engine.js'),
    path.join(ROOT, 'public', 'sound.js'),
  ],
  outdir: path.join(OUT, 'public'),
  bundle: false,
  minify: true,
  target: 'chrome128',
  format: 'esm',
  legalComments: 'none',
});

await esbuild.build({
  entryPoints: [path.join(ROOT, 'public', 'styles.css')],
  outfile: path.join(OUT, 'public', 'styles.css'),
  bundle: false,
  minify: true,
  legalComments: 'none',
});

// 4. Compact HTML & copy sound/brand assets + pdfjs-dist runtime assets
const rawHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const compactHtml = rawHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').trim();
fs.writeFileSync(path.join(OUT, 'public', 'index.html'), compactHtml, 'utf8');

for (const asset of ['flipsound.mp3', 'flipsound-uppbeat.mp3', 'openfrontier-logo.png', 'openfrontier-mark.png', 'openfrontier-badge.png']) {
  const srcAsset = path.join(ROOT, 'public', asset);
  if (fs.existsSync(srcAsset)) {
    fs.copyFileSync(srcAsset, path.join(OUT, 'public', asset));
  }
}
if (fs.existsSync(path.join(ROOT, 'build', 'icon.ico'))) {
  fs.copyFileSync(path.join(ROOT, 'build', 'icon.ico'), path.join(OUT, 'icon.ico'));
}

const pdfSrc = path.join(ROOT, 'node_modules', 'pdfjs-dist');
const pdfDst = path.join(OUT, 'vendor', 'pdfjs');
fs.cpSync(path.join(pdfSrc, 'build'), path.join(pdfDst, 'build'), { recursive: true });
fs.cpSync(path.join(pdfSrc, 'cmaps'), path.join(pdfDst, 'cmaps'), { recursive: true });
fs.cpSync(path.join(pdfSrc, 'standard_fonts'), path.join(pdfDst, 'standard_fonts'), { recursive: true });
fs.mkdirSync(path.join(pdfDst, 'web'), { recursive: true });
fs.copyFileSync(path.join(pdfSrc, 'web', 'pdf_viewer.css'), path.join(pdfDst, 'web', 'pdf_viewer.css'));

console.log('Built production bundle -> dist-app/');
