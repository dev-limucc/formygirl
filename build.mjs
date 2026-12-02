// node build.mjs  ->  dist/ (hashed, minified, pre-compressed)
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const out = 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(`${out}/assets`, { recursive: true });

const r = await esbuild.build({
  entryPoints: { app: 'src/main.js', admin: 'src/admin.js', style: 'src/style.css', adminstyle: 'src/admin.css' },
  bundle: true, minify: true, format: 'esm', splitting: true, target: ['es2022', 'chrome94', 'safari15'],
  outdir: `${out}/assets`, entryNames: '[name]-[hash]', chunkNames: 'c-[hash]', assetNames: '[name]-[hash]',
  loader: { '.woff2': 'file', '.woff': 'file' }, metafile: true, legalComments: 'none', logLevel: 'warning',
});

const outputs = Object.entries(r.metafile.outputs);
const find = (entry, ext) => {
  const hit = outputs.find(([f, o]) => o.entryPoint === entry && f.endsWith(ext));
  if (!hit) throw new Error(`no output for ${entry}`);
  return '/' + path.relative(out, hit[0]).replace(/\\/g, '/');
};
const js = find('src/main.js', '.js');
const css = find('src/style.css', '.css');
const ajs = find('src/admin.js', '.js');
const acss = find('src/admin.css', '.css');

// preload the chunks the page needs right away (three.js core), not the lazy GLTF loader
const preloads = (entryFile) => {
  const o = r.metafile.outputs[path.join(out, 'assets', entryFile.split('/').pop()).replace(/\\/g, '/')] || {};
  return (o.imports || []).filter((i) => i.kind === 'import-statement')
    .map((i) => `<link rel="modulepreload" href="/${path.relative(out, i.path).replace(/\\/g, '/')}">`).join('\n');
};
for (const f of ['index.html', 'admin.html']) {
  const entry = f === 'index.html' ? js : ajs;
  const html = fs.readFileSync(`public/${f}`, 'utf8')
    .replace('<link rel="modulepreload" href="%JS%">', `<link rel="modulepreload" href="%JS%">\n${preloads(entry)}`)
    .replaceAll('%JS%', entry)
    .replaceAll('%CSS%', f === 'index.html' ? css : acss);
  fs.writeFileSync(`${out}/${f}`, html);
}
for (const f of fs.readdirSync('public')) {
  if (!['index.html', 'admin.html'].includes(f)) fs.cpSync(`public/${f}`, `${out}/${f}`, { recursive: true });
}

// pre-compress text assets
let total = 0;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(out)) {
  if (!/\.(js|css|html|svg|webmanifest|json)$/.test(f)) continue;
  const buf = fs.readFileSync(f);
  fs.writeFileSync(f + '.br', zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }));
  fs.writeFileSync(f + '.gz', zlib.gzipSync(buf, { level: 9 }));
  if (/assets\/(app|c-|style)/.test(f.replace(/\\/g, '/'))) total += fs.statSync(f + '.br').size;
}
console.log(`built: ${js} ${css} | her page JS+CSS over the wire ≈ ${(total / 1024).toFixed(0)} KB (brotli)`);
