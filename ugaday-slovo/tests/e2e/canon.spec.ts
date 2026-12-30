import { canonTests } from '../../src/canon/tests';
import { journeyWords } from '../../src/levels';
import { ALPHABET } from '../../src/words';

/** Последний уровень: ни букв, ни подсказок в начале нет, советов хватает на все проверки. */
const LEVEL = 99;
const word = journeyWords('ru')[LEVEL]!;
const wrong = [...ALPHABET.ru].filter((letter) => !word.includes(letter));

canonTests({
  start: async (page) => {
    await page.goto('/');
    await page.evaluate((count) => {
      const done = Object.fromEntries(Array.from({ length: count }, (_, i) => [i, { bestMs: 60_000, clean: true }]));
      localStorage.setItem('CapacitorStorage.progress.ru', JSON.stringify(done));
      localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ language: 'ru' }));
    }, LEVEL);
    await page.reload();
    await page.locator('.splash').tap();
    await page.locator('.menu .button').first().tap();
    await page.locator('.level').nth(LEVEL).tap();
  },
  mistake: async (page, n) => {
    await page.locator('.guarded').waitFor({ state: 'detached' });
    await page.locator('.key', { hasText: new RegExp(`^${wrong[n]}$`) }).tap({ force: true });
  },
  finishHint: async () => undefined,
});
