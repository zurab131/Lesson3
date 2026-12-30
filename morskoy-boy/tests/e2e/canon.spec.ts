import { expect, type Page } from '@playwright/test';
import { canonTests } from '../../src/canon/tests';
import { Mark } from '../../src/engine/match';
import { cellsIn, isShipCell, puzzleMarks } from '../../src/engine/puzzle';
import { puzzleOf } from '../../src/levels';

const first = puzzleOf({ kind: 'level', index: 0 });
const marks = puzzleMarks(first, []);
const water = cellsIn(first.size).filter((c) => marks[c] === Mark.UNKNOWN && !isShipCell(first, c));

canonTests({
  async start(page: Page) {
    await page.goto('/');
    await page.locator('.splash').tap();
    await page.getByRole('button', { name: 'Морские задачи' }).tap();
    await page.getByRole('button', { name: 'Уровень 1', exact: true }).tap();
    await expect(page.locator('.quest')).toBeVisible();
  },
  mistake: (page, n) => page.locator(`.stage [data-cell="${water[n]!}"]`).tap(),
  async finishHint(page: Page) {
    await page.getByRole('button', { name: 'Почему?' }).tap();
    await page.locator('.hint-panel .primary').tap();
  },
});
