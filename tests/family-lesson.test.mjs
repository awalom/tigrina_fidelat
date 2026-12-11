import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LETTER_FAMILIES, FamilyLessonFeature } from '../src/features/family-lesson.js';
import { ADDITIONAL_LETTER_GROUPS, ALL_FAMILY_ROWS, PRIMARY_ROWS, SECONDARY_ROWS } from '../src/data/fidelat-data.js';

const soundMap = JSON.parse(await readFile(new URL('../sounds.json', import.meta.url), 'utf8')).symbols;
const extraSoundMap = JSON.parse(await readFile(new URL('../extra-letters/sounds.json', import.meta.url), 'utf8')).symbols;
const familyReadings = JSON.parse(await readFile(new URL('../src/data/readingPractice.json', import.meta.url), 'utf8'));
const allFamilyRows = ALL_FAMILY_ROWS;
const worksheetFamilies = ALL_FAMILY_ROWS;
const orderRows = Object.entries(familyReadings)
  .filter(([, reading]) => Number.isInteger(reading.order_key))
  .map(([family, reading]) => ({ orderKey: reading.order_key, value: reading.value, family }))
  .sort((first, second) => first.orderKey - second.orderKey);
const familyIndexFor = symbol => LETTER_FAMILIES.findIndex(family => family[0] === symbol);

test('advanced reading presents 30 frequency-ranked words for every family', () => {
  assert.deepEqual(familyReadings['በ'].advancedReading[0], { word: 'ቤት', frequency: 142424 });
  assert.deepEqual(familyReadings['በ'].advancedReading.at(-1), { word: 'ባህሊ', frequency: 13491 });
  const lesson = new FamilyLessonFeature({ playSymbol: async () => {} });
  for (const family of LETTER_FAMILIES.filter(row => familyReadings[row[0]].advancedReading.length)) {
    const familyIndex = familyIndexFor(family[0]);
    const words = familyReadings[family[0]].advancedReading;
    assert.equal(words.length, 30, family[0]);
    assert.equal(new Set(words.map(item => item.word)).size, 30, family[0]);
    assert.ok(words.every(({ word, frequency }, index) =>
      family.includes(word[0]) && Number.isInteger(frequency) && frequency > 0
      && (index === 0 || words[index - 1].frequency >= frequency)), family[0]);

    lesson.selectFamily(familyIndex);
    assert.doesNotMatch(lesson.render(), /Advanced Reading/);
    for (let i = 1; i < lesson.stages.length; i += 1) assert.equal(lesson.moveStage(1), true);
    const markup = lesson.render();
    assert.match(markup, /Read the following words<\/h3>/);
    assert.doesNotMatch(markup, /Frequency:|advanced-reading-frequency|Read these frequent words/);
    const rendered = [...markup.matchAll(/<span class='advanced-reading-text' lang='ti' dir='ltr'>([^<]+)<\/span>/g)]
      .map(([, word]) => word);
    assert.deepEqual(rendered, words.map(({ word }) => word), family[0]);
  }
});

test('all main and additional families use ordered rows and available audio', () => {
  assert.equal(LETTER_FAMILIES.length, 40);
  const orderByFamily = new Map(orderRows.map(({ orderKey, value }) => [value[0], orderKey]));
  assert.deepEqual(LETTER_FAMILIES, [...allFamilyRows].sort((first, second) =>
    (orderByFamily.get(first[0]) ?? Number.MAX_SAFE_INTEGER)
      - (orderByFamily.get(second[0]) ?? Number.MAX_SAFE_INTEGER)
      || allFamilyRows.findIndex(family => family[0] === first[0])
        - allFamilyRows.findIndex(family => family[0] === second[0])));
  for (const family of LETTER_FAMILIES) {
    assert.equal(family.length, 7, family[0]);
    for (const symbol of family.filter(symbol => symbol !== '-')) {
      assert.equal(typeof (soundMap[symbol] || extraSoundMap[symbol]), 'string', symbol);
    }
  }
  assert.deepEqual(LETTER_FAMILIES.find(family => family[0] === 'በ'), ['በ', 'ቡ', 'ቢ', 'ባ', 'ቤ', 'ብ', 'ቦ']);
  assert.deepEqual(LETTER_FAMILIES.find(family => family[0] === 'ቈ'), ['ቈ', '-', 'ቊ', 'ቋ', 'ቌ', '-', 'ቍ']);
});

test('every family links to its printable A4 PDF worksheet', async () => {
  const lesson = new FamilyLessonFeature({ playSymbol: async () => {} });
  for (const [familyIndex, family] of LETTER_FAMILIES.entries()) {
    lesson.selectFamily(familyIndex);
    const fileName = `${family[0]}.pdf`;
    assert.ok(lesson.render().includes(`href='excercises/writing/${fileName}'`), family[0]);
    const pdf = await readFile(new URL(`../excercises/writing/${fileName}`, import.meta.url));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-', family[0]);
  }
});

test('reading file covers every family with ordered values and no legacy fields', () => {
  assert.equal(Object.keys(familyReadings).length, allFamilyRows.length);
  assert.deepEqual(Object.values(familyReadings).map(reading => reading.order_key),
    allFamilyRows.map((_, index) => index + 1));
  assert.deepEqual(orderRows.map(row => row.family), Object.keys(familyReadings).slice(0, orderRows.length));

  for (const [family, reading] of Object.entries(familyReadings)) {
    const orderedRow = orderRows.find(row => row.value[0] === family);
    const canonicalValue = allFamilyRows.find(row => row[0] === family);
    assert.equal(reading.order_key, orderedRow?.orderKey ?? null, family);
    assert.deepEqual(reading.value, orderedRow?.value ?? canonicalValue, family);
    assert.deepEqual(reading.value, canonicalValue, family);
    assert.ok(Array.isArray(reading.reading_one), family);
    assert.equal(Object.hasOwn(reading, 'words'), false, family);
    assert.ok(Array.isArray(reading.Extra_reading), family);
    assert.ok(Array.isArray(reading.make_words), family);
    assert.ok(Array.isArray(reading.advancedReading), family);
    assert.equal(Object.hasOwn(reading, 'readingOne'), false, family);
    assert.equal(Object.hasOwn(reading, 'readingTwo'), false, family);
    assert.equal(Object.hasOwn(reading, 'readingThree'), false, family);
  }
});

test('five-form Q-series families work in the main lesson flow', async () => {
  const lesson = new FamilyLessonFeature({ playSymbol: async () => {} });
  lesson.selectFamily(familyIndexFor('ቈ'));
  const qweSymbols = ADDITIONAL_LETTER_GROUPS.find(group => group.id === 'group-qwe').symbols;
  assert.deepEqual(lesson.playableFamily, qweSymbols);
  assert.deepEqual(lesson.family, ['ቈ', '-', ...qweSymbols.slice(1, 4), '-', qweSymbols[4]]);
  assert.deepEqual(lesson.stages, ['Listening', 'Listening exercise', 'Drag and drop']);
  const listeningMarkup = lesson.render();
  assert.equal((listeningMarkup.match(/data-action='family-play'/g) || []).length, 5);
  assert.equal((listeningMarkup.match(/family-form-unavailable/g) || []).length, 2);
  await assert.rejects(lesson.playSymbol('-'), /selected family/);
  await lesson.startExercise();
  assert.equal(lesson.exerciseOrder.length, 5);
  assert.ok(!lesson.exerciseOrder.includes('-'));
  lesson.moveStage(1);
  lesson.moveStage(1);
  assert.equal(lesson.orderBank.length, 5);
  assert.deepEqual(lesson.orderPlaced, [null, '-', null, null, null, '-', null]);
  assert.equal((lesson.render().match(/data-action='family-order-slot'/g) || []).length, 5);
  assert.equal((await lesson.placeOrderSymbol('-', 1)).status, 'invalid');
});

test('family selection scopes playback and exercise answers to the selected family', async () => {
  const played = [];
  const audio = { playSymbol: async symbol => { played.push(symbol); } };
  const lesson = new FamilyLessonFeature(audio);
  lesson.selectFamily(familyIndexFor('በ'));
  assert.deepEqual(lesson.family, ['በ', 'ቡ', 'ቢ', 'ባ', 'ቤ', 'ብ', 'ቦ']);
  await lesson.playSymbol('ቤ');
  await assert.rejects(lesson.playSymbol('ሀ'), /selected family/);
  const originalRandom = Math.random;
  Math.random = () => 0;
  try {
    await lesson.startExercise();
  } finally {
    Math.random = originalRandom;
  }
  const promptOrder = [...lesson.exerciseOrder];
  assert.equal(new Set(promptOrder).size, 7);
  assert.notDeepEqual(promptOrder, lesson.family);
  assert.equal(await lesson.answerExercise(lesson.family.find(symbol => symbol !== promptOrder[0])), 'wrong');
  assert.equal(lesson.exerciseIndex, 0);
  assert.equal(lesson.exerciseResult, 'try-again');
  assert.deepEqual(played.slice(-1), [promptOrder[0]]);
  lesson.moveStage(1);
  const listeningMarkup = lesson.render();
  assert.match(listeningMarkup, /exercise-feedback is-incorrect/);
  assert.match(listeningMarkup, /exercise-error-icon/);
  assert.match(listeningMarkup, /Incorrect! Listen to the sound again/);
  for (const [index, symbol] of promptOrder.entries()) {
    assert.equal(lesson.exerciseOrder[lesson.exerciseIndex], symbol);
    const result = await lesson.answerExercise(symbol);
    assert.equal(result, index === promptOrder.length - 1 ? 'complete' : 'correct');
  }
  assert.equal(lesson.exerciseComplete, true);
  assert.equal(lesson.exerciseIndex, null);
  assert.deepEqual(played, ['ቤ', promptOrder[0], promptOrder[0], ...promptOrder.slice(1)]);
  assert.equal(lesson.selectFamily(999), false);
});

test('family stages show corrected words and hide empty optional sections', () => {
  const lesson = new FamilyLessonFeature({ playSymbol: async () => {} });
  lesson.selectFamily(familyIndexFor('በ'));
  assert.deepEqual(lesson.stages, ['Listening', 'Listening exercise', 'Drag and drop', 'Reading One', 'Advanced Reading']);
  const initialMarkup = lesson.render();
  assert.match(initialMarkup, /<select class='selector family-selector' id='family-selector' data-action='family-select' aria-label='Choose a family'>/);
  const fastReadingLinks = [...initialMarkup.matchAll(/class='fast-reading-link' href='([^']+)'/g)].map(([, href]) => href);
  assert.deepEqual(fastReadingLinks, [5, 10, 15, 20, 25, 30].map(count => `excercises/reading/fast-reading-first-${count}.pdf`));
  const optionLabels = [...initialMarkup.matchAll(/<option value='\d+'[^>]*>\s*([^<]+?)\s*<\/option>/g)]
    .map(([, label]) => label.trim());
  assert.equal(optionLabels[0], '1. ሀ');
  assert.equal(optionLabels[familyIndexFor('በ')], `${familyReadings['በ'].order_key}. በ`);
  assert.deepEqual(optionLabels.slice(-3), ['38. ኰ', '39. ዀ', '40. ጐ']);
  assert.ok(optionLabels.every(label => !label.includes('family')));
  assert.doesNotMatch(initialMarkup, /Alphabet families|<label|Play sound|Seven forms/);
  assert.match(initialMarkup, /Listening<\/h3>/);
  assert.match(initialMarkup, /1 \/ 5 · Listening/);
  assert.equal((initialMarkup.match(/data-action='family-play'/g) || []).length, 7);
  assert.match(initialMarkup, /aria-label='Play 1st form, በ'/);
  assert.equal((initialMarkup.match(/<option value='/g) || []).length, LETTER_FAMILIES.length);
  assert.match(initialMarkup, new RegExp(`<option value='${familyIndexFor('በ')}' selected>`));
  for (let i = 0; i < 3; i += 1) lesson.moveStage(1);
  const wordsMarkup = lesson.render();
  const readWords = markup => [...markup.matchAll(/<li class='reading-combination-card' lang='ti' dir='ltr'>([^<]+)<\/li>/g)].map(([, word]) => word);
  assert.deepEqual(readWords(wordsMarkup), familyReadings['በ'].reading_one);
  assert.match(wordsMarkup, /Reading One list/);
  assert.doesNotMatch(wordsMarkup, /Extra reading|Make words/);
  lesson.moveStage(1);
  assert.match(lesson.render(), /Read the following words/);
});

test('non-empty extra-reading and make-word lists get their own stages', () => {
  const lesson = new FamilyLessonFeature({ playSymbol: async () => {} });
  const readWords = markup => [...markup.matchAll(/<li class='reading-combination-card' lang='ti' dir='ltr'>([^<]+)<\/li>/g)].map(([, word]) => word);

  lesson.selectFamily(LETTER_FAMILIES.findIndex(family => family[0] === 'ሰ'));
  assert.ok(lesson.stages.includes('Extra reading'));
  assert.ok(!lesson.stages.includes('Make words'));
  for (let index = 0; index < 4; index += 1) lesson.moveStage(1);
  const extraReadingMarkup = lesson.render();
  assert.deepEqual(readWords(extraReadingMarkup), familyReadings['ሰ'].Extra_reading);
  assert.match(extraReadingMarkup, /Extra reading list/);

  lesson.selectFamily(LETTER_FAMILIES.findIndex(family => family[0] === 'ረ'));
  assert.ok(!lesson.stages.includes('Extra reading'));
  assert.ok(lesson.stages.includes('Make words'));
  for (let index = 0; index < 4; index += 1) lesson.moveStage(1);
  const makeWordsMarkup = lesson.render();
  assert.deepEqual(readWords(makeWordsMarkup), familyReadings['ረ'].make_words);
  assert.match(makeWordsMarkup, /Make words list/);
});

async function listeningDone(index = familyIndexFor('በ'), audio = { playSymbol: async () => {} }) {
  const lesson = new FamilyLessonFeature(audio);
  lesson.selectFamily(index);
  await lesson.startExercise();
  for (const symbol of [...lesson.exerciseOrder]) await lesson.answerExercise(symbol);
  lesson.moveStage(1);
  lesson.moveStage(1);
  return lesson;
}

test('next and previous navigate available stages without completing exercises', () => {
  const lesson = new FamilyLessonFeature({ playSymbol: async () => {} });
  const stages = lesson.stages;
  assert.equal(lesson.moveStage(-1), false);
  assert.equal(lesson.moveStage(2), false);
  for (const [index, name] of stages.entries()) {
    const markup = lesson.render();
    assert.equal(lesson.stageIndex, index);
    assert.match(markup, new RegExp(`${index + 1} / ${stages.length} · ${name}`));
    assert.equal((markup.match(/class='panel-card card/g) || []).length, 1);
    if (index === 2) {
      assert.equal(lesson.orderingActive, true);
      assert.match(markup, /data-action='family-order-bank'/);
      assert.match(markup, /Drag and drop/);
      assert.doesNotMatch(markup, /Drag each letter into its place/);
      assert.ok(markup.indexOf("id='ordering-title'") < markup.indexOf("role='group' aria-label='Letter order'"));
      assert.ok(markup.indexOf('Place the letters in order.') < markup.indexOf("role='group' aria-label='Shuffled letters'"));
    }
    if (index < stages.length - 1) assert.equal(lesson.moveStage(1), true);
  }
  assert.equal(lesson.moveStage(1), false);
  for (let index = stages.length - 2; index >= 0; index -= 1) {
    assert.equal(lesson.moveStage(-1), true);
    assert.equal(lesson.stageIndex, index);
  }
});

test('ordering bank is a family-scoped shuffle that is never already sorted', async () => {
  const lesson = await listeningDone(familyIndexFor('በ'));
  assert.equal(lesson.orderingActive, true);
  assert.deepEqual([...lesson.orderBank].sort(), [...lesson.family].sort());
  assert.notDeepEqual(lesson.orderBank, lesson.family);
  const identity = lesson.shuffleFamily(() => 0.999999);
  assert.notDeepEqual(identity, lesson.family);
  assert.deepEqual(new Set(identity), new Set(lesson.family));
  const markup = lesson.render();
  const ordering = markup.split("aria-labelledby='ordering-title'")[1];
  assert.equal((ordering.match(/data-action='family-order-bank'/g) || []).length, 7);
  assert.equal((ordering.match(/data-action='family-order-slot'/g) || []).length, 7);
  assert.match(ordering, /aria-label='Shuffle letters again' title='Shuffle letters again'><svg class='lesson-icon/);
  assert.doesNotMatch(ordering, /ሀ|ሁ|ሂ|ሃ|ሄ|ህ|ሆ/);
});

test('ordering accepts correct drops, rejects wrong drops, and completes only when all are placed', async () => {
  const played = [];
  const lesson = await listeningDone(familyIndexFor('በ'), { playSymbol: async s => { played.push(s); } });
  played.length = 0;
  const wrong = await lesson.placeOrderSymbol('ቡ', 0);
  assert.equal(wrong.status, 'wrong-slot');
  assert.equal(lesson.orderPlaced[0], null);
  assert.match(lesson.render(), /exercise-feedback is-incorrect/);
  assert.equal((await lesson.placeOrderSymbol('ሀ', 0)).status, 'invalid');
  assert.equal((await lesson.placeOrderSymbol('በ', 7)).status, 'invalid');
  assert.equal((await lesson.placeOrderSymbol('በ', 0)).status, 'correct');
  assert.deepEqual(played, ['በ']);
  assert.equal((await lesson.placeOrderSymbol('በ', 0)).status, 'occupied');
  assert.equal(lesson.orderingComplete, false);
  for (const [index, symbol] of lesson.family.entries().drop(1)) {
    const result = await lesson.placeOrderSymbol(symbol, index);
    assert.equal(result.status, index === 6 ? 'complete' : 'correct');
  }
  assert.equal(lesson.orderingComplete, true);
  assert.deepEqual(lesson.orderPlaced, lesson.family);
  const completedMarkup = lesson.render();
  assert.match(completedMarkup, /aria-label='Alphabet ordering completed'/);
  assert.match(completedMarkup, /Alphabet ordering complete!/);
  assert.equal(lesson.moveStage(1), true);
  assert.match(lesson.render(), /Reading One list/);
});

test('ordering reports audio playback failures without hiding them', async () => {
  let failPlayback = false;
  const lesson = await listeningDone(familyIndexFor('በ'), { playSymbol: async () => {
    if (failPlayback) throw new Error('Audio playback failed.');
  } });
  failPlayback = true;
  await assert.rejects(lesson.placeOrderSymbol(lesson.family[0], 0), /Audio playback failed/);
  assert.equal(lesson.orderPlaced[0], lesson.family[0]);
  assert.equal(lesson.orderingComplete, false);
});

test('a wrong ordering placement returns all letters to the bank', async () => {
  for (const family of ['በ', 'ቈ']) {
    const lesson = await listeningDone(familyIndexFor(family));
    const originalBank = [...lesson.orderBank];
    const firstIndex = lesson.family.findIndex(symbol => symbol !== '-');
    const nextIndex = lesson.family.findIndex((symbol, index) => index > firstIndex && symbol !== '-');
    const wrongSymbol = lesson.playableFamily[2];
    await lesson.placeOrderSymbol(lesson.family[firstIndex], firstIndex);
    assert.equal(lesson.selectOrderSymbol(wrongSymbol), true);

    const result = await lesson.placeOrderSymbol(wrongSymbol, nextIndex);
    assert.equal(result.status, 'wrong-slot');
    assert.deepEqual(lesson.orderPlaced, lesson.family.map(symbol => symbol === '-' ? '-' : null));
    assert.deepEqual(lesson.orderBank, originalBank);
    assert.equal(lesson.orderSelected, null);
    assert.equal(lesson.orderingComplete, false);
    assert.match(lesson.render(), /Start again\./);
    assert.equal((lesson.render().match(/data-action='family-order-bank'/g) || []).length, lesson.playableFamily.length);

    await lesson.placeOrderSymbol(lesson.family[firstIndex], firstIndex);
    assert.equal((await lesson.placeOrderSymbol(wrongSymbol, firstIndex)).status, 'wrong-slot');
    assert.deepEqual(lesson.orderPlaced, lesson.family.map(symbol => symbol === '-' ? '-' : null));
  }
});

test('navigation and listening repeat preserve ordering; family changes reset the lesson', async () => {
  const lesson = await listeningDone(familyIndexFor('በ'));
  assert.equal(lesson.selectOrderSymbol('ሀ'), false);
  assert.equal(lesson.selectOrderSymbol('ቢ'), true);
  assert.equal(lesson.orderSelected, 'ቢ');
  await lesson.placeOrderSymbol('ቢ', 2);
  assert.equal(lesson.selectOrderSymbol('ቢ'), false);
  lesson.restartOrdering();
  assert.deepEqual(lesson.orderPlaced, Array(7).fill(null));
  assert.equal(lesson.orderSelected, null);
  for (const [index, symbol] of lesson.family.entries()) await lesson.placeOrderSymbol(symbol, index);
  lesson.moveStage(1);
  lesson.moveStage(-1);
  assert.equal(lesson.orderingComplete, true);
  await lesson.startExercise();
  assert.equal(lesson.orderingActive, true);
  assert.equal(lesson.orderingComplete, true);
  for (const symbol of [...lesson.exerciseOrder]) await lesson.answerExercise(symbol);
  assert.equal(lesson.orderingActive, true);
  assert.equal(lesson.orderingComplete, true);
  lesson.selectFamily(0);
  assert.equal(lesson.orderingActive, false);
  assert.deepEqual(lesson.orderPlaced, []);
  assert.equal(lesson.stageIndex, 0);
});
