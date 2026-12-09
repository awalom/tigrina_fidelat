// Builds a single A4 timed-reading sheet from reading_one for the first N families.
// Usage: node tools/generate-fast-reading-sheet.mjs [familyCount]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'excercises', 'reading');
const familyCount = Number.parseInt(process.argv[2] || '10', 10);
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const font = path.join(root, 'assets/fonts/NotoSansEthiopic.ttf');
const familyReadings = JSON.parse(readFileSync(path.join(root, 'src/data/readingPractice.json'), 'utf8'));
const output = path.join(outDir, `fast-reading-first-${familyCount}.pdf`);
const families = Object.entries(familyReadings)
  .filter(([, reading]) => Number.isInteger(reading.order_key))
  .sort(([, first], [, second]) => first.order_key - second.order_key)
  .slice(0, familyCount)
  .map(([letter, reading]) => ({ order: reading.order_key, letter, words: reading.reading_one || [] }));

if (!Number.isInteger(familyCount) || familyCount < 1 || families.length !== familyCount
  || families.some(family => !family.words.length)) {
  throw new Error('The requested families must each contain reading_one words.');
}

const wordListPath = path.join(root, 'data', `ti_word_count_first_${familyCount}_families.txt`);
const mixedWords = existsSync(wordListPath)
  ? readFileSync(wordListPath, 'utf8').split(/\r?\n/).map(word => word.trim()).filter(Boolean)
  : [];
if (!mixedWords.length) {
  for (let wordIndex = 0; families.some(family => wordIndex < family.words.length); wordIndex += 1) {
    for (const family of families) {
      if (family.words[wordIndex]) mixedWords.push(family.words[wordIndex]);
    }
  }
}
const columnCount = Math.max(2, Math.ceil(mixedWords.length / 55));
const wordsPerColumn = Math.ceil(mixedWords.length / columnCount);
const columns = Array.from({ length: columnCount }, (_, index) =>
  mixedWords.slice(index * wordsPerColumn, (index + 1) * wordsPerColumn));
const page = `<!doctype html><html lang="ti"><meta charset="utf-8"><style>
@font-face{font-family:Ethi;src:url("file://${font}")}
@page{size:A4 portrait;margin:0}
*{box-sizing:border-box}
body{margin:0;width:210mm;height:297mm;padding:8mm 9mm;font-family:Ethi,sans-serif;color:#173d66}
header{display:flex;justify-content:space-between;align-items:end;border-bottom:.6mm solid #173d66;padding-bottom:2mm;margin-bottom:2mm}
.school{font-size:10px;line-height:1.2;color:#333}
.student-fields{font-size:9px;color:#333;white-space:nowrap}
.field-line{display:inline-block;width:28mm;height:5mm;border-bottom:.3mm solid #555;vertical-align:bottom;margin-left:1mm}
h1{font-size:16px;line-height:1;margin:0 0 1.5mm;text-align:center;color:#173d66}
.subtitle{font-size:8px;margin:0 0 2mm;text-align:center;color:#444}
.content{display:grid;grid-template-columns:repeat(${columnCount},minmax(0,1fr)) 28mm;gap:3mm;align-items:start}
.word-column{min-width:0}
.word-list{list-style:none;padding:0;margin:0}
.word-list li{height:4.6mm;line-height:4.6mm;white-space:nowrap;font-size:13px;color:#202b36}
.time-panel{border-left:.45mm solid #173d66;padding-left:2mm;min-height:180mm}
.time-panel h2{font-size:10px;line-height:1.2;text-align:center;margin:0 0 1.5mm;padding-bottom:1mm;border-bottom:.25mm solid #9aacc0}
.time-panel p{font-size:7px;line-height:1.25;color:#444;margin:0 0 2mm;text-align:center}
.time-row{height:19mm;border-bottom:.25mm solid #c1cbd5;padding-top:1mm;display:grid;grid-template-rows:4mm 1fr;gap:1mm}
.run-label{font-size:8px;font-weight:700;color:#173d66}
.time-write{border-bottom:.3mm solid #555;align-self:end;height:7mm}
footer{position:absolute;left:9mm;right:9mm;bottom:4mm;display:flex;justify-content:space-between;font-size:7px;color:#777}
</style><body>
<header><div class="school">ቤት-ትምህርቲ ቋንቋ ኣደን ባህልን ኤርትራ ኣብ ካንቶን በርን</div><div class="student-fields">ስም፡<span class="field-line"></span> ዕለት፡<span class="field-line"></span></div></header>
<h1>ፈጣን ንባብ</h1>
<p class="subtitle">ኣብ ነፍሲ ወከፍ ንባብ ዝወሰደ ግዜ መዝግብ።</p>
<main class="content">
  ${columns.map(column => `<div class="word-column"><ol class="word-list">${column.map(word => `<li>${word}</li>`).join('')}</ol></div>`).join('')}
  <aside class="time-panel"><h2>ግዜ</h2><p>ግዜ ንምዝጋብ</p>${Array.from({ length: 7 }, (_, index) => `<div class="time-row"><span class="run-label">${index + 1}.</span><span class="time-write"></span></div>`).join('')}</aside>
</main>
<footer><span>ቤት-ትምህርቲ ቋንቋ ኣደን ባህልን ኤርትራ ኣብ ካንቶን በርን</span><span>1–${familyCount}</span></footer>
</body></html>`;

const tempDirectory = path.join(tmpdir(), 'fidel-fast-reading');
const htmlPath = path.join(tempDirectory, `fast-reading-first-${familyCount}.html`);
mkdirSync(outDir, { recursive: true });
mkdirSync(tempDirectory, { recursive: true });
writeFileSync(htmlPath, page);
execFileSync(chrome, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files',
  '--no-pdf-header-footer', `--print-to-pdf=${output}`, `file://${htmlPath}`], { stdio: 'ignore' });
rmSync(tempDirectory, { recursive: true, force: true });
console.log(`${path.basename(output)}: ${mixedWords.length} words, 7 timing rows`);
