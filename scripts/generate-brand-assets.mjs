import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(rootDir, 'apps/mobile/assets');
mkdirSync(outDir, { recursive: true });

function buildSvg({ withBackground, scale }) {
  const offset = (1024 * (1 - scale)) / 2;
  const bg = withBackground
    ? `<defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0D9488"/>
          <stop offset="55%" stop-color="#0F766E"/>
          <stop offset="100%" stop-color="#115E59"/>
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" fill="url(#bg)"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${bg}
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    <path d="M236 330c0-46 37-84 84-84h340c40 0 72 32 72 72v26H236v-14z" fill="#99F6E4" opacity="0.85"/>
    <rect x="200" y="336" width="600" height="404" rx="84" fill="#FFFFFF"/>
    <rect x="616" y="476" width="212" height="124" rx="62" fill="#CCFBF1"/>
    <circle cx="678" cy="538" r="24" fill="#0F766E"/>
    <circle cx="716" cy="706" r="118" fill="#0F766E"/>
    <circle cx="716" cy="706" r="96" fill="#10B981"/>
    <path d="M670 706l32 34 64-72" fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
}

const targets = [
  { file: 'icon.png', size: 1024, withBackground: true, scale: 0.88 },
  { file: 'adaptive-icon.png', size: 1024, withBackground: false, scale: 0.64 },
  { file: 'splash-icon.png', size: 512, withBackground: false, scale: 0.78 },
];

for (const item of targets) {
  const svg = Buffer.from(buildSvg(item));
  const dest = resolve(outDir, item.file);
  const pipeline = sharp(svg).resize(item.size, item.size);
  if (item.withBackground) pipeline.flatten({ background: '#0F766E' });
  await pipeline.png({ compressionLevel: 9 }).toFile(dest);
  console.log(`Generated ${item.file} (${item.size}x${item.size})`);
}
