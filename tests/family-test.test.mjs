import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressStore } from '../src/core/progress-store.js';
import { FamilyTestFeature } from '../src/features/family-test.js';
import { StorageService, createDefaultProgressState } from '../src/services/storage-service.js';
import familyReadings from '../src/data/readingPractice.json' with { type: 'json' };

function fixture() {
  const store = new ProgressStore(new StorageService());
  store.save = () => {};
  const played = [];
  const audio = {
    hasAudio: () => true,
    playSymbol: async symbol => played.push(symbol),
    playSuccessTone() {}
  };
  return { store, played, audio, feature: new FamilyTestFeature(store, audio) };
}

test('selecting order key ten includes families one through ten without Learn progress', () => {
  const { store, feature } = fixture();
  const expectedFamilies = Object.entries(familyReadings)
    .filter(([, reading]) => Number.isInteger(reading.order_key) && reading.order_key <= 10)
    .sort((first, second) => first[1].order_key - second[1].order_key)
    .map(([family]) => family);

  assert.equal(feature.selectFamily(10), true);

  assert.deepEqual(feature.getEligibleFamilies().map(family => family[0]), expectedFamilies);
  assert.equal(store.getProgress().familyTest.familyOrderKey, 10);
  assert.equal(store.getProgress().familyLearning, undefined);
});

test('no selected family keeps the test unpopulated', async () => {
  const { feature, played } = fixture();

  assert.deepEqual(feature.getEligibleFamilies(), []);
  assert.equal(await feature.startRound(true), false);
  assert.deepEqual(played, []);
  assert.match(feature.render(true), /data-action='family-test-family'/);
  assert.match(feature.render(true), /Select the last family to include/);
});

test('invalid family selection leaves the range unset', () => {
  const { store } = fixture();
  const feature = new FamilyTestFeature(store, { hasAudio: () => true, playSymbol: async () => {} });
  assert.equal(feature.selectFamily(100), false);
  assert.equal(store.getProgress().familyTest.familyOrderKey, null);
});

test('older saved progress receives family-test defaults and preserves the Test 1 route', () => {
  const { store } = fixture();
  const progress = store.storage.mergeProgressWithDefaults({ activeView: 'familyTest', challenge: { score: 4 } });
  assert.equal(progress.activeView, 'familyTest');
  assert.deepEqual(progress.familyTest, createDefaultProgressState().familyTest);
});

test('selected range controls choices and keeps scoring separate from Test 3', async () => {
  const { store, feature } = fixture();
  feature.selectFamily(10);
  const allowedSymbols = new Set(feature.getEligibleFamilies().flatMap(family => family));

  await feature.startRound(true);
  const state = store.getProgress().familyTest;
  assert.ok(allowedSymbols.has(state.targetSymbol));
  assert.ok(state.currentChoices.every(symbol => allowedSymbols.has(symbol)));
  assert.ok(state.currentChoices.includes(state.targetSymbol));
  assert.equal(store.getProgress().challenge.score, 0);

  const result = await feature.submitGuess(state.targetSymbol);
  assert.equal(result.status, 'continue');
  assert.equal(store.getProgress().familyTest.score, 1);
  assert.ok(store.getProgress().familyTest.testedSymbols.includes(state.targetSymbol));
  assert.equal(store.getProgress().challenge.score, 0);
});
