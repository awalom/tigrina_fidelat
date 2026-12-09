// Builds one printable A4 tracing worksheet (HTML + PDF) per alphabet family.
// Usage: node tools/generate-worksheets.mjs [familyNumber ...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_FAMILY_ROWS } from '../src/data/fidelat-data.js';
import familyReadings from '../src/data/readingPractice.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'excercises', 'writing');
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCHOOL = 'ቤት-ትምህርቲ ቋንቋ ኣደን ባህልን ኤርትራ ኣብ ካንቶን በርን';
const families = ALL_FAMILY_ROWS;
const requested = process.argv.slice(2).map(Number);
const font = path.join(root, 'assets/fonts/NotoSansEthiopic.ttf');

const cell = (ch, solid) => `<svg viewBox="0 0 100 60" class="cell"><text x="50" y="49" text-anchor="middle" ${
  solid ? 'class="model"' : 'class="trace"'}>${ch}</text></svg>`;
const writingRow = (letter) =>
  `<div class="writing-row">${cell(letter, true)}${Array.from({ length: 4 }, () => cell(letter, false)).join('')}</div>`;

const page = (letters) => {
  const reading = familyReadings[letters[0]];
  const readingWords = reading?.reading_one || [];
  const makeWords = reading?.make_words || [];
  const makeAlphabet = makeWords.join('፣ ');
  const practiceWords = readingWords.length ? readingWords : Array.from({ length: 5 }, () => '');
  return `<!doctype html><html lang="ti"><meta charset="utf-8"><style>
@font-face{font-family:Ethi;src:url("file://${font}")}
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;width:210mm;height:297mm;padding:10mm 13mm;font-family:Ethi,sans-serif;color:#174b84;position:relative}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #174b84;padding-bottom:2.5mm}
h1{margin:0;font-size:17px;line-height:1.2;max-width:105mm}
.fields{display:flex;gap:6mm;font-size:11px;color:#333}
.fields span{display:inline-block;border-bottom:1px solid #174b84;width:38mm;height:7mm;vertical-align:bottom}
.fields span.d{width:26mm}
.hint{margin:2.5mm 0;border:1px solid #9bb0cc;border-radius:4px;padding:1.5mm 3mm;font-size:10px;color:#333}
.alphabet-writing{display:grid;gap:.4mm}
.writing-row{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));height:11mm;border-bottom:1px solid #d5deea}
.cell{width:100%;height:100%}
text{font-family:Ethi}
.model{font-size:45px;font-weight:700;fill:#174b84}
.trace{font-size:45px;fill:none;stroke:#44546a;stroke-width:.9;stroke-dasharray:1.6 2.2;stroke-linecap:round}
.reading-divider{border:0;border-top:1.2mm solid #174b84;margin:2mm 0 1.5mm}
.reading-title{margin:0 0 1.5mm;font-size:15px;line-height:1.15;color:#174b84}
.reading-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:7mm;row-gap:1mm}
.reading-item{height:12mm;display:grid;grid-template-rows:5mm 6mm;gap:1mm;color:#222}
.reading-word{font-size:14px;line-height:5mm}
.writing-space{border-bottom:.35mm solid #555}
.make-divider{border:0;border-top:.7mm solid #174b84;margin:1.5mm 0 1mm}
.make-title{margin:0 0 1mm;font-size:12px;line-height:1.1;color:#174b84}
.make-alphabet{margin:0 0 1mm;font-size:10px;line-height:4mm;color:#222}
.make-answer-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:7mm;row-gap:1mm}
.make-answer{height:8mm;display:grid;grid-template-columns:6mm minmax(0,1fr);align-items:end;gap:2mm;color:#222}
.make-answer-number{font-size:9px;line-height:5mm}
.make-answer .writing-space{height:6mm}
footer{position:absolute;left:13mm;right:13mm;bottom:7mm;display:flex;justify-content:space-between;font-size:9px;color:#777}
</style><body>
<header><h1>${SCHOOL}</h1><div class="fields">ስም፡ <span></span> ዕለት፡ <span class="d"></span></div></header>
<div class="hint"><b>መምርሒ፡</b> ነቶም ነጥብታት ተኸቲልካ ጽሓፍ።</div>
<div class="alphabet-writing">${letters.filter(letter => letter !== '-').map(writingRow).join('\n')}</div>
<hr class="reading-divider">
<h2 class="reading-title">ንባብ</h2>
<div class="reading-grid">${practiceWords.map(word => `<div class="reading-item"><div class="reading-word">${word}</div><div class="writing-space"></div></div>`).join('\n')}</div>
${makeWords.length ? `<hr class="make-divider"><h2 class="make-title">ካብዞም ዝስዕቡ ፊደላት ዓሰርተ ቃላት ስራሕ።</h2><p class="make-alphabet">${makeAlphabet}</p><div class="make-answer-grid">${Array.from({ length: 10 }, (_, index) => `<div class="make-answer"><span class="make-answer-number">${index + 1}.</span><div class="writing-space"></div></div>`).join('\n')}</div>` : ''}
<footer><span>${SCHOOL}</span><span>${letters[0]}-ቤተሰብ</span></footer>
</body></html>`;
};

mkdirSync(outDir, { recursive: true });
const tmp = path.join(tmpdir(), 'fidel-worksheets');
mkdirSync(tmp, { recursive: true });
families.forEach((letters, i) => {
  if (requested.length && !requested.includes(i + 1)) return;
  const name = letters[0];
  const html = path.join(tmp, `${name}.html`);
  writeFileSync(html, page(letters));
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files',
    '--no-pdf-header-footer', `--print-to-pdf=${path.join(outDir, `${name}.pdf`)}`, `file://${html}`], { stdio: 'ignore' });
  rmSync(path.join(outDir, `family-${String(i + 1).padStart(2, '0')}.pdf`), { force: true });
  console.log(`${name}.pdf ${letters.join('')}`);
});
rmSync(tmp, { recursive: true, force: true });
