import { describe, expect, it } from 'vitest';
import { apply, adviceFor, CLUES, eraseStick, hiddenLetters, newGame, replay, statusOf, triesLeft, TRIES } from '../../src/engine/game';
import { STICKS } from '../../src/art/gallows';
import { dictionaries } from '../../src/i18n';
import { dailyPuzzle, freePuzzle, journeyWords, LEVEL_COUNT, levelPuzzle, makePuzzle, poolOf, TIER_COUNT, TIERS } from '../../src/levels';
import { shiftMonth } from '../../src/levels/days';
import { ALPHABET, KEY_ROWS, WORDS } from '../../src/words';

const LANGS = ['ru', 'en'] as const;

describe.each(LANGS)('слова: %s', (lang) => {
  const all = [...WORDS[lang].values()];

  it('их не меньше трёхсот, буквы есть на клавишах, длина от 3 до 12', () => {
    expect(all.length).toBeGreaterThanOrEqual(300);
    for (const { word } of all) {
      expect(word).toMatch(/^.{3,12}$/);
      for (const letter of word) expect(ALPHABET[lang], word).toContain(letter);
    }
    expect(KEY_ROWS[lang].reduce((sum, n) => sum + n)).toBe(ALPHABET[lang].length);
  });

  it('подсказки есть, влезают на экран и само слово не называют', () => {
    for (const { word, foggy, exact, theme } of all) {
      expect(dictionaries[lang].wordThemes[theme]).toBeTruthy();
      for (const clue of [foggy, exact]) {
        expect(clue.length, word).toBeGreaterThan(5);
        expect(clue.length, clue).toBeLessThanOrEqual(70);
        expect(clue.toUpperCase().replace(/Ё/g, 'Е').split(/[^A-ZА-Я]+/), clue).not.toContain(word);
      }
    }
  });

  it('религиозной темы нет', () => {
    const bad = /библ(?!иотек)|евангел|церк|церкв|храм|монаст|молитв|свят|икон[аыу]|апостол|пророк|ангел|bible|church|gospel|prophet|angel|holy|saint|pray/i;
    for (const { word, foggy, exact } of all) expect(`${word} ${foggy} ${exact}`).not.toMatch(bad);
  });

  it('в путешествии сто разных слов, наборы трудностей с ним не пересекаются', () => {
    const journey = journeyWords(lang);
    expect(new Set(journey).size).toBe(LEVEL_COUNT);
    const pools = Array.from({ length: TIER_COUNT }, (_, tier) => poolOf(lang, tier));
    const used = [...journey, ...pools.flat()];
    expect(new Set(used).size).toBe(used.length);
    for (const word of used) expect(WORDS[lang].has(word), word).toBe(true);
  });

  it('пока набор не пройден, слово не повторяется; между повторами не меньше половины набора', () => {
    for (let tier = 0; tier < TIER_COUNT; tier++) {
      const size = poolOf(lang, tier).length;
      const seen = new Map<string, number>();
      for (let i = 0; i < size * 5; i++) {
        const { word } = freePuzzle(lang, tier, i);
        if (seen.has(word)) expect(i - seen.get(word)!).toBeGreaterThanOrEqual(Math.floor(size / 2));
        seen.set(word, i);
        if (i === size - 1) expect(seen.size).toBe(size);
      }
    }
  });

  it('угадать всегда остаётся хотя бы две буквы', () => {
    for (const word of WORDS[lang].keys()) for (const tier of TIERS) expect(hiddenLetters(newGame(makePuzzle(word, tier))).length, word).toBeGreaterThanOrEqual(2);
    expect(levelPuzzle(lang, 0).opened.length).toBeGreaterThan(levelPuzzle(lang, 50).opened.length);
  });

  it('задачи дня полгода не повторяются', () => {
    const words = Array.from({ length: 6 }, (_, m) => shiftMonth('2026-12', m)).flatMap((month) => Array.from({ length: 28 }, (_, d) => dailyPuzzle(lang, `${month}-${String(d + 1).padStart(2, '0')}`).word));
    expect(new Set(words).size).toBe(words.length);
  });
});

describe('правила', () => {
  const start = newGame({ word: 'КОШКА', opened: [], clues: 1 });

  it('открываются все места буквы, повтор ничего не стоит', () => {
    const one = apply(start, 'К');
    expect([one.found, triesLeft(one)]).toEqual([['К'], TRIES]);
    expect(apply(one, 'К')).toBe(one);
    const miss = apply(one, 'Ю');
    expect(triesLeft(miss)).toBe(TRIES - 1);
    expect(apply(miss, 'Ю')).toBe(miss);
  });

  it('девять ошибок — девять палочек, потом ходов нет', () => {
    expect(STICKS).toBe(TRIES);
    let game = start;
    for (const letter of 'БВГДЕЖЗИ') game = apply(game, letter);
    expect([statusOf(game), triesLeft(game)]).toEqual(['playing', 1]);
    game = apply(game, 'Й');
    expect([statusOf(game), triesLeft(game)]).toEqual(['stuck', 0]);
    expect(apply(game, 'К')).toBe(game);
    game = eraseStick(game);
    expect([statusOf(game), triesLeft(game)]).toEqual(['playing', 1]);
    expect(eraseStick(game)).toBe(game);
  });

  it('совет: подсказка точнее, потом буквы, и так до победы', () => {
    let game = start;
    const steps: string[] = [];
    while (statusOf(game) === 'playing') {
      steps.push(adviceFor(game));
      game = apply(game, adviceFor(game));
    }
    expect(steps).toEqual(['?', '!К', '!О', '!Ш', '!А']);
    expect([game.clues, statusOf(game)]).toEqual([CLUES, 'won']);
    expect(replay(start.puzzle, 0, game.moves)).toEqual(game);
    expect(replay(start.puzzle, 1, game.moves)).toBeNull();
    expect(replay(start.puzzle, 0, ['К', 'К'])).toBeNull();
  });
});
