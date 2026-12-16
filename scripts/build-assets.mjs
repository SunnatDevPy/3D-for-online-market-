/**
 * Copies the Blender output into public/assets: GLB as is, sheets as WebP in two sizes
 * (tex/ for computers, tex-small/ for phones).
 * Usage: npm run assets   (after blender/build_shop.py)
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.resolve('blender/build');
const OUT = path.resolve('public/assets');

/** name: [full size px wide, phone px wide, quality] */
const SHEETS = {
  wood: [2048, 1024, 88],
  wood_nr: [1024, 512, 90],
  floor: [2048, 1024, 88],
  floor_rough: [1024, 512, 85],
  products: [3070, 1535, 90],
  products_nr: [3070, 1024, 90],
  dairy: [3072, 1536, 88],
  dairy_nr: [1536, 768, 88],
  cheese: [3072, 1536, 88],
  cheese_nr: [2048, 768, 88],
  fresh: [3072, 1536, 88],
  fresh_nr: [2048, 1024, 88],
  meat: [2048, 1024, 88],
  meat_nr: [2048, 1024, 88],
  pavement: [1024, 512, 86],
  granite: [1024, 512, 86],
  awning: [2048, 1024, 86],
  backdrop: [2048, 1024, 84],
  lm_floor: [1024, 1024, 94],
  lm_walls: [2048, 1024, 94],
  lm_ceiling: [256, 256, 94],
  lm_fridge: [2048, 1024, 94],
  lm_fridges: [2048, 1024, 94],
  lm_counters: [2048, 1024, 94],
  lm_outside: [2048, 1024, 92]
};

let total = 0;
for (const [dir, k] of [['tex', 0], ['tex-small', 1]]) {
  fs.mkdirSync(path.join(OUT, dir), { recursive: true });
  let sum = 0;
  for (const [name, spec] of Object.entries(SHEETS)) {
    const info = await sharp(path.join(SRC, `${name}.png`))
      .removeAlpha()
      .resize({ width: spec[k], withoutEnlargement: true, kernel: 'lanczos3' })
      .webp({ quality: spec[2], smartSubsample: true, effort: 5 })
      .toFile(path.join(OUT, dir, `${name}.webp`));
    sum += info.size;
  }
  console.log(dir, (sum / 1024 / 1024).toFixed(2), 'MB');
  total += sum;
}
for (const f of ['room.glb', 'products.glb']) fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));
console.log('jami', (total / 1024 / 1024).toFixed(2), 'MB');
