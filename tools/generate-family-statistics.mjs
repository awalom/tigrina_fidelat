import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ALL_FAMILY_ROWS } from '../src/data/fidelat-data.js';

export function calculateStatistics(corpus, familyRows = ALL_FAMILY_ROWS) {
  const families = familyRows.map(row => ({
    name: row[0],
    letters: row.filter(symbol => symbol !== '-').map(symbol => ({ symbol, occurrences: 0 })),
    occurrences: 0,
    wordEntries: 0,
    wordOccurrences: 0
  }));
  const symbols = new Map();
  for (const family of families) {
    for (const letter of family.letters) {
      if (symbols.has(letter.symbol)) throw new Error(`Duplicate family symbol: ${letter.symbol}`);
      symbols.set(letter.symbol, { family, letter });
    }
  }

  const unknown = new Map();
  let wordEntries = 0;
  let wordOccurrences = 0;
  let letterOccurrences = 0;
  for (const line of corpus.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = /^(\S+)\s+(\d+)\s*$/.exec(line);
    if (!match) throw new Error(`Invalid corpus entry: ${line}`);
    const frequency = Number(match[2]);
    if (!Number.isSafeInteger(frequency) || frequency < 1) throw new Error(`Invalid frequency: ${line}`);
    wordEntries += 1;
    wordOccurrences += frequency;
    const presentFamilies = new Set();
    for (const symbol of match[1]) {
      const entry = symbols.get(symbol);
      if (entry) {
        entry.letter.occurrences += frequency;
        entry.family.occurrences += frequency;
        letterOccurrences += frequency;
        presentFamilies.add(entry.family);
      } else if (/\p{Script=Ethiopic}/u.test(symbol)) {
        unknown.set(symbol, (unknown.get(symbol) || 0) + frequency);
      }
    }
    for (const family of presentFamilies) {
      family.wordEntries += 1;
      family.wordOccurrences += frequency;
    }
  }
  return { families, unknown, wordEntries, wordOccurrences, letterOccurrences };
}

export function formatStatistics(statistics) {
  const number = value => value.toLocaleString('en-US');
  const percentage = value => statistics.letterOccurrences
    ? `${(value * 100 / statistics.letterOccurrences).toFixed(2)}%`
    : '0.00%';
  const families = [...statistics.families].sort((first, second) => second.occurrences - first.occurrences);
  const lines = [
    '# Tigrinya Alphabet Frequency',
    '',
    'Counts are weighted by word frequency in `data/ti_word_count.txt`.',
    '',
    '| Family | Count | Percentage |',
    '| :---: | ---: | ---: |',
    ...families.map(family => `| ${family.name} | ${number(family.occurrences)} | ${percentage(family.occurrences)} |`),
    ''
  ];
  return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const corpus = readFileSync(new URL('../data/ti_word_count.txt', import.meta.url), 'utf8');
  const report = formatStatistics(calculateStatistics(corpus));
  const output = new URL('../data/family-frequency.md', import.meta.url);
  writeFileSync(output, report);
  console.log(`Wrote ${fileURLToPath(output)}`);
}