import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

// Rasterizes apps/web/public/favicon.svg into the PNG icons the layout and web manifest reference,
// plus the root favicon.ico that browsers and crawlers request without reading the HTML.
const PUBLIC_DIR = path.resolve(import.meta.dirname, '..', 'apps', 'web', 'public');
const svg = fs.readFileSync(path.join(PUBLIC_DIR, 'favicon.svg'));
// The SVG fill, used to flatten the Apple icon: iOS paints transparent corners black.
const BRAND_FILL = '#0f5c73';

const ICONS = [
  { file: 'favicon-32x32.png', size: 32, flatten: false },
  { file: 'apple-touch-icon.png', size: 180, flatten: true },
  { file: 'icon-192.png', size: 192, flatten: false },
  { file: 'icon-512.png', size: 512, flatten: false },
];

for (const { file, size, flatten } of ICONS) {
  // Render at a density that lands exactly on the target size so edges stay crisp.
  let image = sharp(svg, { density: (72 * size) / 32 }).resize(size, size);
  if (flatten) image = image.flatten({ background: BRAND_FILL });
  await image.png({ compressionLevel: 9 }).toFile(path.join(PUBLIC_DIR, file));
  console.log(`Wrote apps/web/public/${file} (${size}x${size}).`);
}

/** Wraps one square PNG in a single-image ICO container (Vista+ browsers read PNG payloads). */
function pngToIco(png, size) {
  const header = Buffer.alloc(22);
  // ICONDIR: reserved, type 1 (icon), one image.
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  // ICONDIRENTRY: a width or height byte of 0 would mean 256.
  header.writeUInt8(size, 6);
  header.writeUInt8(size, 7);
  header.writeUInt8(0, 8);
  header.writeUInt8(0, 9);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, png]);
}

const ICO_SOURCE = 'favicon-32x32.png';
const ico = pngToIco(fs.readFileSync(path.join(PUBLIC_DIR, ICO_SOURCE)), 32);
fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), ico);
console.log(
  `Wrote apps/web/public/favicon.ico (32x32 PNG from ${ICO_SOURCE}, ${ico.length} bytes).`,
);
