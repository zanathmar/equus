import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const src = (p) => readFileSync('src/' + p, 'utf8');
let page = src('layout.html');
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  target: 'es2021',
  legalComments: 'inline',
  write: false,
  minify: true,
});
const scripts = ['horse.glb', 'earth.webp', 'normal.webp', 'range.webp'].map((name) => {
  const data = readFileSync('src/assets/' + name).toString('base64');
  return '<script type="application/octet-stream" id="' + name.split('.')[0] + '">' + data + '</script>';
});
const fonts = {
  '@SERIF@': '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2',
  '@SANS@': '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
};
let css = src('style.css');
for (let [key, file] of Object.entries(fonts))
  css = css.replace(
    key,
    'data:font/woff2;base64,' + readFileSync('node_modules/' + file).toString('base64'),
  );
const notices = [
  'three/LICENSE',
  'meshoptimizer/LICENSE.md',
  '@fontsource-variable/manrope/LICENSE',
  '@fontsource/cormorant-garamond/LICENSE',
]
  .map((n) => n + '\n' + readFileSync('node_modules/' + n, 'utf8'))
  .join('\n\n');
scripts.push('<script type="text/plain" id="licences">' + notices + '</script>');
scripts.push('<script>' + result.outputFiles[0].text + '</script>');
mkdirSync('dist', { recursive: true });
writeFileSync(
  'dist/Equus.html',
  page.replace('/*STYLES*/', () => css).replace('<!--BUNDLE-->', () => scripts.join('\n')),
);
