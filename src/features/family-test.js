import { LETTER_FAMILIES } from './family-lesson.js';
import familyReadings from '../data/readingPractice.json' with { type: 'json' };

function shuffle(items) {
  return [...items]
    .map(item => ({ item, weight: Math.random() }))
    .sort((first, second) => first.weight - second.weight)
    .map(entry => entry.item);
}

export class FamilyTestFeature {
  constructor(store, audio) {
    this.store = store;
    this.audio = audio;
  }

  getOrderedFamilies() {
    return LETTER_FAMILIES
      .filter(family => Number.isInteger(familyReadings[family[0]]?.order_key))
      .sort((first, second) => familyReadings[first[0]].order_key - familyReadings[second[0]].order_key);
  }

  selectFamily(orderKey) {
    if (!this.getOrderedFamilies().some(family => familyReadings[family[0]].order_key === orderKey)) return false;
    const test = this.store.getProgress().familyTest;
    if (test.familyOrderKey === orderKey) return true;

    this.store.updateFamilyTest({
      familyOrderKey: orderKey,
      score: 0,
      rounds: 0,
      correctStreak: 0,
      targetSymbol: null,
      currentChoices: [],
      testedSymbols: [],
      lastOutcome: null
    });
    return true;
  }

  getEligibleFamilies() {
    const { familyOrderKey } = this.store.getProgress().familyTest;
    if (!this.getOrderedFamilies().some(family => familyReadings[family[0]].order_key === familyOrderKey)) return [];

    return this.getOrderedFamilies().filter(family => {
      const orderKey = familyReadings[family[0]]?.order_key;
      return orderKey <= familyOrderKey;
    });
  }

  getPlayableSymbols() {
    return [...new Set(this.getEligibleFamilies().flatMap(family => family.filter(symbol => symbol !== '-')))]
      .filter(symbol => this.audio.hasAudio(symbol));
  }

  getAccuracy() {
    const { score, rounds } = this.store.getProgress().familyTest;
    return rounds ? Math.round((score / rounds) * 100) : 0;
  }

  async startRound(forceNew = false) {
    const test = this.store.getProgress().familyTest;
    const playable = this.getPlayableSymbols();
    if (!playable.length) {
      this.store.updateFamilyTest({ targetSymbol: null, currentChoices: [] });
      return false;
    }

    const remaining = playable.filter(symbol => !test.testedSymbols.includes(symbol));
    const pool = remaining.length ? remaining : playable;
    const targetSymbol = forceNew || !playable.includes(test.targetSymbol)
      ? pool[Math.floor(Math.random() * pool.length)]
      : test.targetSymbol;
    const choices = shuffle(playable).slice(0, Math.min(8, playable.length));
    if (!choices.includes(targetSymbol)) {
      choices[Math.floor(Math.random() * choices.length)] = targetSymbol;
    }

    this.store.updateFamilyTest({ targetSymbol, currentChoices: shuffle(choices), lastOutcome: null });
    await this.audio.playSymbol(targetSymbol);
    return targetSymbol;
  }

  async replayPrompt() {
    const test = this.store.getProgress().familyTest;
    if (!this.getPlayableSymbols().length) {
      throw new Error('Select a family to set the Test 1 range.');
    }
    if (!test.targetSymbol) {
      await this.startRound(true);
      return;
    }
    await this.audio.playSymbol(test.targetSymbol);
  }

  async submitGuess(symbol) {
    const test = this.store.getProgress().familyTest;
    if (!test.targetSymbol) {
      await this.startRound(true);
      return { ok: false, status: 'prompt-started', message: 'A new sound is ready. Listen, then choose a letter.' };
    }

    const correct = symbol === test.targetSymbol;
    const patch = {
      rounds: test.rounds + 1,
      lastOutcome: correct ? 'correct' : 'wrong',
      correctStreak: correct ? test.correctStreak + 1 : 0
    };

    if (!correct) {
      this.store.updateFamilyTest(patch);
      return { ok: false, status: 'wrong', message: 'Not quite. Listen again and try another letter.' };
    }

    patch.score = test.score + 1;
    patch.targetSymbol = null;
    patch.currentChoices = [];
    this.store.updateFamilyTest({ ...patch, testedSymbols: [...new Set([...test.testedSymbols, symbol])] });
    this.audio.playSuccessTone();
    return { ok: true, status: 'continue', message: 'Correct. A new sound is ready.' };
  }

  render(audioReady) {
    const activeProfile = this.store.getActiveProfile();
    const test = this.store.getProgress().familyTest;
    const eligibleFamilies = this.getEligibleFamilies();
    const targetPrepared = Boolean(test.targetSymbol);
    const choices = targetPrepared ? test.currentChoices : [];
    const hasFamilySelection = eligibleFamilies.length > 0;
    const familyRange = hasFamilySelection ? `Families 1–${test.familyOrderKey}` : 'Choose a family';
    const message = !hasFamilySelection
      ? 'Select the last family to include in this test.'
      : !audioReady
        ? 'Audio is loading.'
        : targetPrepared
          ? 'Listen to the sound, then choose the matching letter.'
          : 'Tap repeat sound to begin.';
    const titleText = this.store.getText('familyTest.title', {}, activeProfile);
    const introText = this.store.getText('familyTest.intro', {}, activeProfile);

    return `
      <section class='workspace'>
        <div class='workspace-top'>
          <div>
            <h2 class='view-title'>${titleText}</h2>
            <p class='panel-copy'>${introText}</p>
          </div>
          <div class='mode-nav'>
            <button class='secondary-btn challenge-repeat-btn' type='button' data-action='family-test-play' aria-label='Repeat sound' title='Repeat sound' ${audioReady && hasFamilySelection ? '' : 'disabled'}>
              <svg class='lesson-icon' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' focusable='false'><path d='m17 2 4 4-4 4'/><path d='M3 11V9a3 3 0 0 1 3-3h15'/><path d='m7 22-4-4 4-4'/><path d='M21 13v2a3 3 0 0 1-3 3H3'/></svg>
            </button>
          </div>
        </div>

        <section class='panel-card card'>
          <div class='selector-row'>
            <label>
              <span class='field-label'>Last family to include</span>
              <select class='selector' data-action='family-test-family' aria-label='Last family to include'>
                <option value='' disabled ${hasFamilySelection ? '' : 'selected'}>Choose a family</option>
                ${this.getOrderedFamilies().map(family => {
                  const orderKey = familyReadings[family[0]].order_key;
                  return `<option value='${orderKey}' ${orderKey === test.familyOrderKey ? 'selected' : ''}>${orderKey}. ${family[0]}</option>`;
                }).join('')}
              </select>
            </label>
          </div>

          <div class='stat-strip'>
            <div class='stat-pill'><strong>${test.score}</strong>Score</div>
            <div class='stat-pill'><strong>${test.rounds}</strong>Rounds</div>
            <div class='stat-pill'><strong>${this.getAccuracy()}%</strong>Accuracy</div>
            <div class='stat-pill'><strong>${eligibleFamilies.length}</strong>Families included</div>
          </div>

          <div class='challenge-streak' role='status' aria-label='${test.correctStreak} correct answers in a row'>
            <span class='challenge-streak-star' aria-hidden='true'>★</span>
            <span><strong>${test.correctStreak}</strong> in a row!</span>
          </div>

          <div class='panel-head'>
            <div>
              <strong>${familyRange}</strong>
              <p class='panel-copy'>${message}</p>
            </div>
          </div>

          ${choices.length ? `
            <div class='letter-grid'>
              ${choices.map(symbol => `
                <button class='symbol-btn' type='button' data-action='family-test-guess' data-symbol='${symbol}'>${symbol}</button>
              `).join('')}
            </div>
          ` : ''}
        </section>
      </section>
    `;
  }
}
