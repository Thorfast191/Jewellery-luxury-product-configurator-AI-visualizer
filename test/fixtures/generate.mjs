// Generates placeholder SVG "renders" for the preview harness only — stands
// in for real pre-rendered product photography so the harness can prove
// preloadAndSwap() actually swaps images per combination, not just parses
// config. Not part of the shipped extension.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
mkdirSync(dir, { recursive: true });

const combos = [
  { file: 'wg-050-round.svg', color: '#E8E7E3', label: 'White Gold · 0.50ct · Round' },
  { file: 'wg-075-round.svg', color: '#E8E7E3', label: 'White Gold · 0.75ct · Round' },
  { file: 'wg-100-round.svg', color: '#E8E7E3', label: 'White Gold · 1.00ct · Round' },
  { file: 'yg-050-round.svg', color: '#D4AF6A', label: 'Yellow Gold · 0.50ct · Round' },
  { file: 'yg-050-oval.svg', color: '#D4AF6A', label: 'Yellow Gold · 0.50ct · Oval' },
  { file: 'rg-050-round.svg', color: '#E6B8A2', label: 'Rose Gold · 0.50ct · Round' },
  { file: 'pt-100-round.svg', color: '#DADADA', label: 'Platinum · 1.00ct · Round' },
  { file: 'pt-075-oval.svg', color: '#DADADA', label: 'Platinum · 0.75ct · Oval (unavailable)' }
];

for (const { file, color, label } of combos) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
  <rect width="800" height="800" fill="${color}"/>
  <circle cx="400" cy="360" r="120" fill="none" stroke="#1a1a1a" stroke-width="4"/>
  <text x="400" y="620" font-family="Georgia, serif" font-size="28" text-anchor="middle" fill="#1a1a1a">${label}</text>
</svg>`;
  writeFileSync(join(dir, file), svg, 'utf8');
}

console.log(`Wrote ${combos.length} fixture images to ${dir}`);
