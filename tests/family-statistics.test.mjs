import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateStatistics, formatStatistics } from '../tools/generate-family-statistics.mjs';

test('family statistics weight repeated letters and count each word once per family', () => {
  const statistics = calculateStatistics('ሀሀለ\t3\nሁለ!\t2\nለቈ\t1\n', [
    ['ሀ', 'ሁ'],
    ['ለ']
  ]);
  assert.equal(statistics.wordEntries, 3);
  assert.equal(statistics.wordOccurrences, 6);
  assert.equal(statistics.letterOccurrences, 14);
  assert.deepEqual(statistics.families[0], {
    name: 'ሀ',
    letters: [{ symbol: 'ሀ', occurrences: 6 }, { symbol: 'ሁ', occurrences: 2 }],
    occurrences: 8,
    wordEntries: 2,
    wordOccurrences: 5
  });
  assert.equal(statistics.families[1].wordOccurrences, 6);
  assert.equal(statistics.unknown.get('ቈ'), 1);
  assert.match(formatStatistics(statistics), /\| ሀ \| 8 \| 57\.14% \|/);
});

test('family statistics reject malformed entries and duplicate family letters', () => {
  assert.throws(() => calculateStatistics('ሀ\tnot-a-number', [['ሀ']]));
  assert.throws(() => calculateStatistics('ሀ\t1', [['ሀ'], ['ሀ']]));
});