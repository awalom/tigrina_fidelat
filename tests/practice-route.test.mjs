import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePracticeRoute, practiceHash, practiceOptions } from '../src/services/practice-route.js';

test('all offered parts, variants, families and additional sets round trip', () => {
  for (const view of ['explorer', 'challenge', 'dragdrop', 'additionalLetters']) {
    const options = practiceOptions(view);
    assert(view === 'dragdrop' ? options.length === 2 : options.length >= 14);
    for (const { hash } of options) {
      const parsed = parsePracticeRoute(hash);
      assert.equal(parsed.view, view);
      assert.equal(practiceHash(view, parsed), hash);
      assert.deepEqual(parsePracticeRoute(encodeURI(hash)), parsed);
    }
  }
});
test('existing section bookmarks remain supported', () => {
  for (const hash of ['#home', '#learn', '#test1', '#test2', '#test3', '#more']) assert(parsePracticeRoute(hash));
  assert.deepEqual(parsePracticeRoute('#/test1'), { view: 'familyTest' });
  assert.deepEqual(parsePracticeRoute('#/test3'), { view: 'challenge' });
  assert.equal(practiceHash('familyTest', {}), '#/test1');
});
test('bad encodings and out-of-range selections are rejected', () => {
  for (const hash of ['#/%E0%A4', '#/learn/part/3/ግእዝ', '#/learn/part/1/nope', '#/test1/set/1/family/999', '#/more/set/missing/learn', '#/test2/part/0/ግእዝ']) assert.equal(parsePracticeRoute(hash), null);
});

test('Test 2 links expose only two parts and old family links still resolve', () => {
  assert.equal(practiceHash('dragdrop', { part: 1, rowIndex: 7 }), '#/test2/part/1');
  assert.deepEqual(parsePracticeRoute('#/test2/part/2'), { view: 'dragdrop', part: 2 });
  assert.equal(parsePracticeRoute('#/test2/set/1/family/3').rowIndex, 2);
  assert.equal(parsePracticeRoute('#/test2/part/3'), null);
});

test('renamed test slugs keep old deep links usable', () => {
  assert.deepEqual(parsePracticeRoute('#/test1/part/2'), { view: 'dragdrop', part: 2 });
  assert.deepEqual(parsePracticeRoute('#/test2/part/1/ግእዝ'), { view: 'challenge', part: 1, variantIndex: 0 });
  assert.equal(practiceHash('challenge', { part: 2, variantIndex: 1 }), '#/test3/part/2/ካዕብ');
});

test('Help has its own bookmark and old Home bookmarks remain usable', () => {
  assert.equal(practiceHash('home', {}), '#help');
  for (const hash of ['#help', '#/help', '#home', '#/home']) {
    assert.deepEqual(parsePracticeRoute(hash), { view: 'home' });
  }
});
