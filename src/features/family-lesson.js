import { ALL_FAMILY_ROWS } from '../data/fidelat-data.js';
import familyReadings from '../data/readingPractice.json' with { type: 'json' };

const FAMILY_SOURCE_INDEX = new Map(ALL_FAMILY_ROWS.map((family, index) => [family[0], index]));
export const LETTER_FAMILIES = [...ALL_FAMILY_ROWS].sort((first, second) => {
  const firstOrder = familyReadings[first[0]].order_key ?? Number.MAX_SAFE_INTEGER;
  const secondOrder = familyReadings[second[0]].order_key ?? Number.MAX_SAFE_INTEGER;
  return firstOrder - secondOrder || FAMILY_SOURCE_INDEX.get(first[0]) - FAMILY_SOURCE_INDEX.get(second[0]);
});
export const FORM_ORDER = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
export const FAST_READING_RANGES = [5, 10, 15, 20, 25, 30];

const ICON_PATHS = {
  family: '<rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/>',
  listening: '<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15 9a5 5 0 0 1 0 6"/><path d="M18 6a9 9 0 0 1 0 12"/>',
  skip: '<path d="m5 5 10 7-10 7z"/><path d="M19 5v14"/>',
  order: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  reading: '<path d="M12 7v14"/><path d="M3 18V5a1 1 0 0 1 1-1h4a4 4 0 0 1 4 4 4 4 0 0 1 4-4h4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-5a3 3 0 0 0-3 2 3 3 0 0 0-3-2H4a1 1 0 0 1-1-1z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'
};

function ordinal(n) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${suffix}`;
}

function lessonIcon(name, className = '') {
  return `<svg class='lesson-icon ${className}' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true' focusable='false'>${ICON_PATHS[name]}</svg>`;
}

export class FamilyLessonFeature {
  constructor(audio) {
    this.audio = audio;
    this.familyIndex = 0;
    this.exerciseOrder = [];
    this.exerciseIndex = null;
    this.exerciseResult = '';
    this.exerciseComplete = false;
    this.stageIndex = 0;
    this.orderingEverCompleted = false;
    this.resetOrdering();
  }

  get family() {
    return LETTER_FAMILIES[this.familyIndex];
  }

  get playableFamily() {
    return this.family.filter(symbol => symbol !== '-');
  }

  get stages() {
    const reading = familyReadings[this.family[0]];
    return [
      'Listening',
      'Listening exercise',
      'Drag and drop',
      ...(reading.reading_one?.length ? ['Reading One'] : []),
      ...(reading.Extra_reading?.length ? ['Extra reading'] : []),
      ...(reading.make_words?.length ? ['Make words'] : []),
      ...(reading.advancedReading?.length ? ['Advanced Reading'] : [])
    ];
  }

  selectFamily(index) {
    if (!Number.isInteger(index) || !LETTER_FAMILIES[index]) return false;
    this.familyIndex = index;
    this.exerciseOrder = [];
    this.exerciseIndex = null;
    this.exerciseResult = '';
    this.exerciseComplete = false;
    this.stageIndex = 0;
    this.orderingEverCompleted = false;
    this.resetOrdering();
    return true;
  }

  moveStage(direction) {
    if (direction !== -1 && direction !== 1) return false;
    const next = this.stageIndex + direction;
    if (next < 0 || next >= this.stages.length) return false;
    this.stageIndex = next;
    if (next === 2 && !this.orderingActive) this.startOrdering();
    return true;
  }

  resetOrdering() {
    this.orderBank = [];
    this.orderPlaced = [];
    this.orderSelected = null;
    this.orderResult = '';
    this.orderingComplete = false;
  }

  // Shuffles the selected family; never returns the correct sequence.
  shuffleFamily(random = Math.random) {
    const letters = [...this.playableFamily];
    for (let attempt = 0; attempt < 10; attempt += 1) {
      for (let index = letters.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [letters[index], letters[swapIndex]] = [letters[swapIndex], letters[index]];
      }
      if (letters.some((symbol, index) => symbol !== this.family[index])) return letters;
    }
    return [...this.playableFamily.slice(1), this.playableFamily[0]];
  }

  startOrdering(random = Math.random) {
    this.orderBank = this.shuffleFamily(random);
    this.orderPlaced = this.family.map(symbol => symbol === '-' ? '-' : null);
    this.orderSelected = null;
    this.orderResult = '';
    this.orderingComplete = false;
    return true;
  }

  get orderingActive() {
    return this.orderBank.length > 0;
  }

  selectOrderSymbol(symbol) {
    if (!this.orderingActive || this.orderingComplete || !this.orderBank.includes(symbol)) return false;
    if (this.orderPlaced.includes(symbol)) return false;
    this.orderSelected = symbol;
    this.orderResult = '';
    return true;
  }

  async placeOrderSymbol(symbol, slotIndex) {
    if (!this.orderingActive || this.orderingComplete) return { ok: false, status: 'inactive' };
    if (!this.orderBank.includes(symbol) || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= this.family.length) {
      return { ok: false, status: 'invalid' };
    }
    if (this.family[slotIndex] === '-') return { ok: false, status: 'invalid' };
    if (this.orderPlaced.includes(symbol)) return { ok: false, status: 'occupied' };
    if (symbol !== this.family[slotIndex]) {
      this.orderPlaced = this.family.map(letter => letter === '-' ? '-' : null);
      this.orderSelected = null;
      this.orderResult = 'wrong';
      return { ok: false, status: 'wrong-slot', message: `${symbol} does not belong in position ${slotIndex + 1}. Start again.` };
    }
    if (this.orderPlaced[slotIndex]) return { ok: false, status: 'occupied' };
    this.orderPlaced[slotIndex] = symbol;
    this.orderSelected = null;
    await this.audio.playSymbol(symbol);
    if (this.orderPlaced.every(Boolean)) {
      this.orderingComplete = true;
      this.orderingEverCompleted = true;
      this.orderResult = 'complete';
      return { ok: true, status: 'complete', message: `All ${this.playableFamily.length} letters are in order!` };
    }
    this.orderResult = 'correct';
    return { ok: true, status: 'correct', message: 'Correct! Keep placing the rest of the letters.' };
  }

  restartOrdering(random = Math.random) {
    return this.startOrdering(random);
  }

  async startExercise() {
    this.exerciseOrder = [...this.playableFamily];
    for (let index = this.exerciseOrder.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [this.exerciseOrder[index], this.exerciseOrder[swapIndex]] =
        [this.exerciseOrder[swapIndex], this.exerciseOrder[index]];
    }
    this.exerciseIndex = 0;
    this.exerciseComplete = false;
    this.exerciseResult = '';
    await this.playExercisePrompt();
    return this.family[this.exerciseIndex];
  }

  async playExercisePrompt() {
    if (this.exerciseIndex === null || this.exerciseComplete) {
      throw new Error('Start the exercise before playing its prompt.');
    }
    return this.audio.playSymbol(this.exerciseOrder[this.exerciseIndex]);
  }

  async answerExercise(symbol) {
    if (this.exerciseIndex === null || this.exerciseComplete || !this.playableFamily.includes(symbol)) return 'invalid';
    const correct = symbol === this.exerciseOrder[this.exerciseIndex];
    if (!correct) {
      this.exerciseResult = 'try-again';
      await this.playExercisePrompt();
      return 'wrong';
    }

    if (this.exerciseIndex === this.exerciseOrder.length - 1) {
      this.exerciseComplete = true;
      this.exerciseIndex = null;
      this.exerciseResult = 'complete';
      return 'complete';
    }

    this.exerciseIndex += 1;
    await this.playExercisePrompt();
    this.exerciseResult = 'advanced';
    return 'correct';
  }

  async playSymbol(symbol) {
    if (!this.playableFamily.includes(symbol)) throw new Error('Choose a form from the selected family.');
    return this.audio.playSymbol(symbol);
  }

  render() {
    const family = this.family;
    const reading = familyReadings[family[0]];
    if (!reading) throw new Error(`Reading material is missing for alphabet family ${family[0]}.`);
    const stages = this.stages;
    const stage = stages[this.stageIndex];
    const readingWords = {
      'Reading One': reading.reading_one,
      'Extra reading': reading.Extra_reading,
      'Make words': reading.make_words
    }[stage];
    const familyLabel = `${ordinal(this.familyIndex + 1)} family`;
    const exerciseTarget = this.exerciseIndex === null ? null : this.exerciseOrder[this.exerciseIndex];

    return `
      <section class='family-lesson-layout' aria-label='Alphabet family lesson'>
        <aside class='family-sidebar card'>
          <select class='selector family-selector' id='family-selector' data-action='family-select' aria-label='Choose a family'>
            ${LETTER_FAMILIES.map((letters, index) => `
              <option value='${index}' ${index === this.familyIndex ? 'selected' : ''}>
                ${familyReadings[letters[0]].order_key ?? index + 1}. ${letters[0]}
              </option>
            `).join('')}
          </select>
          <nav class='fast-reading-nav' aria-label='Fast reading worksheets'>
            <h3 class='fast-reading-title'>Fast Reading</h3>
            <div class='fast-reading-links'>
              ${FAST_READING_RANGES.map(count => `
                <a class='fast-reading-link' href='excercises/reading/fast-reading-first-${count}.pdf'
                  target='_blank' rel='noopener' aria-label='Open fast reading sheet for families 1 to ${count}'>1–${count}</a>
              `).join('')}
            </div>
          </nav>
          <a class='secondary-btn worksheet-link'
            href='excercises/writing/${family[0]}.pdf'
            target='_blank' rel='noopener'
            aria-label='Open the ${familyLabel} ${family[0]} handwriting worksheet to print'>
            Print handwriting worksheet · ${family[0]}
          </a>
        </aside>

        <section class='workspace family-lesson' aria-label='${familyLabel} lesson'>

          ${stage === 'Listening' ? `<section class='panel-card card' aria-labelledby='forms-title'>
            <h3 class='activity-title lesson-section-title' id='forms-title'>${lessonIcon('listening')}Listening</h3>
            <ol class='family-forms'>
              ${family.map((symbol, index) => `
                <li>
                  ${symbol === '-' ? `
                    <button class='family-form-btn family-form-unavailable' type='button' disabled
                      aria-label='${FORM_ORDER[index]} form unavailable'>
                      <span class='family-form-order'>${FORM_ORDER[index]}</span><strong aria-hidden='true'>-</strong>
                    </button>
                  ` : `
                    <button class='family-form-btn' type='button' data-action='family-play' data-symbol='${symbol}'
                      aria-label='Play ${FORM_ORDER[index]} form, ${symbol}'>
                      <span class='family-form-order'>${FORM_ORDER[index]}</span><strong lang='ti'>${symbol}</strong>
                    </button>
                  `}
                </li>
              `).join('')}
            </ol>
          </section>` : ''}

          ${stage === 'Listening exercise' ? `<section class='panel-card card family-exercise' aria-labelledby='exercise-title'>
            <h3 class='activity-title lesson-section-title' id='exercise-title'>
              ${lessonIcon('listening')}Listening exercise
              ${this.exerciseComplete ? `<span class='activity-complete' role='img' aria-label='Listening completed'>${lessonIcon('check')}</span>` : ''}
            </h3>
            <p class='panel-copy'>Listen to a form from this family, then choose the matching character.</p>
            ${this.exerciseComplete ? `
              <p class='helper-copy lesson-status is-complete' role='status'>${lessonIcon('check')}You answered all ${this.playableFamily.length} forms correctly!</p>
              <div class='activity-actions'>
                <button class='primary-btn lesson-icon-button' type='button' data-action='family-exercise-repeat'
                  aria-label='Repeat listening exercise' title='Repeat listening exercise'>${lessonIcon('repeat')}</button>
              </div>
            ` : exerciseTarget === null ? `
              <div class='activity-actions'>
                <button class='primary-btn lesson-icon-button' type='button' data-action='family-exercise-start'
                  aria-label='Start listening' title='Start listening'>${lessonIcon('listening')}</button>
              </div>
            ` : `
              <div class='exercise-prompt'>
                <button class='secondary-btn lesson-icon-button' type='button' data-action='family-exercise-prompt'
                  aria-label='Play sound prompt' title='Play sound prompt'>${lessonIcon('sound')}</button>
                <span class='helper-copy exercise-feedback ${this.exerciseResult === 'try-again' ? 'is-incorrect' : ''}' aria-live='polite'>${this.exerciseResult === 'advanced'
                  ? 'Correct! Listen to the next sound.'
                  : this.exerciseResult === 'try-again' ? '<span class="exercise-error-icon" aria-hidden="true">✕</span> Incorrect! Listen to the sound again and try once more.' : 'Choose the matching form.'}</span>
              </div>
              <div class='exercise-choices' role='group' aria-label='Choose the matching form'>
                ${this.playableFamily.map(symbol => `
                  <button class='symbol-btn exercise-choice' type='button' data-action='family-exercise-answer'
                    data-symbol='${symbol}' aria-label='Choose ${symbol}'><span lang='ti'>${symbol}</span>                    </button>
                `).join('')}
              </div>
            `}
          </section>` : ''}

          ${stage === 'Drag and drop' ? `<section class='panel-card card family-ordering' aria-labelledby='ordering-title'>
            <h3 class='activity-title lesson-section-title' id='ordering-title'>
              ${lessonIcon('order')}Drag and drop
              ${this.orderingEverCompleted ? `<span class='activity-complete' role='img' aria-label='Alphabet ordering completed'>${lessonIcon('check')}</span>` : ''}
            </h3>
              <p class='helper-copy exercise-feedback ${this.orderingComplete ? 'is-complete' : this.orderResult === 'wrong' ? 'is-incorrect' : ''}' role='status' aria-live='polite'>${
                this.orderingComplete ? `${lessonIcon('check')}Alphabet ordering complete!`
                : this.orderResult === 'wrong' ? '<span class="exercise-error-icon" aria-hidden="true">✕</span> That letter belongs somewhere else. Start again.'
                : this.orderResult === 'correct' ? 'Correct! Place the next letter.' : 'Place the letters in order.'}</p>
              <div class='drop-grid' role='group' aria-label='Letter order'>
                ${family.map((symbol, index) => symbol === '-' ? `
                  <button class='drop-slot is-filled family-order-placeholder' type='button' disabled
                    aria-label='Position ${index + 1}, unavailable'>
                    <span class='drop-label'>${index + 1}</span>
                    <span class='drop-value' aria-hidden='true'>-</span>
                  </button>
                ` : `
                  <button class='drop-slot ${this.orderPlaced[index] ? 'is-filled' : ''}' type='button'
                    data-action='family-order-slot' data-slot='${index}'
                    aria-label='Position ${index + 1}, ${this.orderPlaced[index] ? this.orderPlaced[index] : 'empty'}'>
                    <span class='drop-label'>${index + 1}</span>
                    <span class='drop-value' lang='ti'>${this.orderPlaced[index] || '...'}</span>
                  </button>
                `).join('')}
              </div>
              <div class='drag-bank' role='group' aria-label='Shuffled letters'>
                ${this.orderBank.filter(symbol => !this.orderPlaced.includes(symbol)).map(symbol => `
                  <button class='symbol-btn ${this.orderSelected === symbol ? 'is-correct' : ''}' type='button' draggable='true'
                    data-action='family-order-bank' data-symbol='${symbol}' aria-pressed='${this.orderSelected === symbol}'
                    aria-label='Letter ${symbol}'><span lang='ti'>${symbol}</span></button>
                `).join('')}
              </div>
              <div class='activity-actions'>
                <button class='ghost-btn lesson-icon-button' type='button' data-action='family-order-restart'
                  aria-label='Shuffle letters again' title='Shuffle letters again'>${lessonIcon('repeat')}</button>
              </div>
          </section>` : ''}

          ${this.stageIndex >= 3 ? `<section class='panel-card card reading-practice'
            id='family-reading-practice' aria-label='Reading practice'>
            ${readingWords ? `
              <h3 class='activity-title lesson-section-title'>${lessonIcon('reading')}${stage}</h3>
              <ol class='reading-combinations' aria-label='${stage} list'>
                ${readingWords.map(word => `<li class='reading-combination-card' lang='ti' dir='ltr'>${word}</li>`).join('')}
              </ol>
            ` : `
                <h3 class='activity-title lesson-section-title'>${lessonIcon('reading')}Read the following words</h3>
                <ol class='advanced-reading-words' aria-label='Advanced Reading words in frequency order'>
                  ${reading.advancedReading.map(({ word }) => `
                    <li class='advanced-reading-word'>
                      <span class='advanced-reading-text' lang='ti' dir='ltr'>${word}</span>
                    </li>
                  `).join('')}
                </ol>
            `}
          </section>` : ''}
          <nav class='lesson-navigation' aria-label='Lesson navigation'>
            <button class='secondary-btn' type='button' data-action='family-stage-previous' ${this.stageIndex === 0 ? 'disabled' : ''}>Previous</button>
            <span class='helper-copy' role='status' aria-live='polite'>${this.stageIndex + 1} / ${stages.length} · ${stage}</span>
            <button class='primary-btn' type='button' data-action='family-stage-next' ${this.stageIndex === stages.length - 1 ? 'disabled' : ''}>Next</button>
          </nav>
        </section>
      </section>
    `;
  }
}
