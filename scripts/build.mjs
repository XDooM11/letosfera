import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const fromRoot = (path) => new URL(path, root);
const browserLibraries = ['d3-array', 'd3-geo', 'internmap', 'topojson-client',
  '@fontsource-variable/inter', '@fontsource-variable/caveat', '@fontsource/ibm-plex-mono'];
await Promise.all([
  mkdir(fromRoot('dist/assets/'), { recursive: true }),
  mkdir(fromRoot('dist/data/'), { recursive: true }),
]);
await Promise.all([
  writeFile(fromRoot('dist/.nojekyll'), ''),
  Promise.all(browserLibraries.map(async (name) => `${name}\n${await readFile(fromRoot(`node_modules/${name}/LICENSE`), 'utf8')}`))
    .then((licenses) => writeFile(fromRoot('dist/licenses.txt'), licenses.join('\n\n'))),
  cp(fromRoot('src/index.html'), fromRoot('dist/index.html')),
  cp(fromRoot('src/brand.svg'), fromRoot('dist/brand.svg')),
  cp(fromRoot('src/styles.css'), fromRoot('dist/styles.css')),
  ...['airports', 'routes', 'reported-routes', 'labels', 'traffic'].map((name) => cp(fromRoot(`src/data/${name}.json`), fromRoot(`dist/data/${name}.json`))),
  cp(fromRoot('input/countries-50m.json'), fromRoot('dist/data/world.json')),
  ...['latin', 'latin-ext'].flatMap((subset) => [
    cp(fromRoot(`node_modules/@fontsource-variable/inter/files/inter-${subset}-wght-normal.woff2`),
      fromRoot(`dist/assets/inter-${subset}.woff2`)),
    cp(fromRoot(`node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-${subset}-400-normal.woff2`),
      fromRoot(`dist/assets/plex-${subset}.woff2`)),
    cp(fromRoot(`node_modules/@fontsource-variable/caveat/files/caveat-${subset}-wght-normal.woff2`),
      fromRoot(`dist/assets/caveat-${subset}.woff2`)),
  ]),
]);

await build({ entryPoints: ['src/app.js'], outfile: 'dist/app.js', bundle: true, minify: true,
  format: 'esm', target: ['es2022'], legalComments: 'linked' });
