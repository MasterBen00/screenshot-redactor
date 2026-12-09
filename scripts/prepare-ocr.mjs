import { copyFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const target = new URL('site/vendor/ocr/', root);
const files = [
  ['tesseract.js/dist/tesseract.esm.min.js', 'tesseract.esm.min.js'],
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js/dist/worker.min.js.LICENSE.txt', 'worker.min.js.LICENSE.txt'],
  ['tesseract.js/LICENSE.md', 'tesseract.LICENSE.md'],
  ['tesseract.js-core/LICENSE', 'core.LICENSE.txt'],
  ...['lstm', 'simd-lstm', 'relaxedsimd-lstm'].map(variant => {
    const name = 'tesseract-core-' + variant + '.wasm.js';
    return ['tesseract.js-core/' + name, name];
  }),
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
];
await mkdir(target, { recursive: true });
await Promise.all(files.map(([source, name]) => copyFile(new URL('node_modules/' + source, root), new URL(name, target))));
