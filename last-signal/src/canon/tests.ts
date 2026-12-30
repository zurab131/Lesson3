import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { FREE_HINTS, HEARTS } from './rules';
import { canonTexts } from './texts';

const t = canonTexts.ru;
const canon = JSON.parse(readFileSync('canon.json', 'utf8')) as { gameId: string; hearts: true | string; hints: true | string; levels: true | string };
const catalog = JSON.parse(readFileSync('src/library/catalog.json', 'utf8')) as { games: { gameId: string; trial?: string }[] };

/** Столько разных ошибок делают проверки: на каждой, начиная с третьей, выбор обязан быть одинаковым. */
const MANY_MISTAKES = 11;
/** Меньше уровней не бывает ни в одной игре, с первой версии. */
const LEVELS = 100;

/** Что игра рассказывает о себе, чтобы общие проверки могли в неё сыграть. */
export interface CanonGame {
  /** Открыть новое поле на русском языке и дойти до него. */
  start(page: Page): Promise<void>;
  /** Сделать ошибку номер n (с нуля). Нужны одиннадцать разных, один и тот же номер повторяет ту же ошибку. */
  mistake(page: Page, n: number): Promise<void>;
  /** Довести начатый совет до конца, если у него несколько шагов. Первое касание кнопки уже сделано. */
  finishHint(page: Page): Promise<void>;
}

/** Обязательный набор серии. Библия клеточных игр, глава «Обязательный набор». */
export function canonTests(game: CanonGame): void {
  const hearts = (page: Page) => page.locator('.hearts');
  const left = (page: Page, count: number) => expect(hearts(page)).toHaveAttribute('aria-label', `${t.hearts}: ${count} ${t.of} ${HEARTS}`);
  const button = (page: Page, name: string) => page.locator('.sheet').last().getByRole('button', { name });
  const title = (page: Page) => page.locator('.sheet').last().locator('h2');
  const badge = (page: Page) => page.locator('.hint-button [role=img]');
  const loseAll = async (page: Page) => {
    for (let n = 0; n < HEARTS; n++) await game.mistake(page, n);
    await expect(title(page)).toHaveText(t.noHearts);
  };

  test.describe('Канон', () => {
    test('заставка: знак и имя игры, уходит через две секунды', async ({ page }) => {
      await page.goto('/');
      const began = Date.now();
      await expect(page.locator('.splash')).toContainText('GRIDMORO');
      await expect(page.locator('.splash')).toHaveCount(0, { timeout: 5000 });
      expect(Date.now() - began).toBeGreaterThan(1200);
    });

    test('«Наши игры»: кнопка в меню, на полке вся серия, эта игра на месте и со ссылкой', async ({ page }) => {
      await page.goto('/');
      await page.locator('.splash').tap();
      const entry = page.getByRole('button', { name: /Наши игры|Our games/ });
      await expect(entry.locator('img')).toHaveCount(3);
      await entry.tap();
      await expect(page.locator('.library')).toBeVisible();
      await expect(page.locator('.library')).toContainText(/Вы здесь|You are here/);
      expect(catalog.games.find((g) => g.gameId === canon.gameId)?.trial, 'ссылка на папку игры').toMatch(/^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]+$/);
    });

    if (canon.levels === true) test('не меньше ста уровней', async ({ page }) => {
      await page.goto('/');
      await page.locator('.splash').tap();
      await page.locator('.menu .button').first().tap();
      expect(await page.locator('.level').count()).toBeGreaterThanOrEqual(LEVELS);
    });

    test('четыре оформления и два языка', async ({ page }) => {
      await page.goto('/');
      await page.locator('.splash').tap();
      await page.getByRole('button', { name: /Настройки|Settings/ }).tap();
      const options = await page.locator('.sheet select').evaluateAll((all) => all.map((e) => (e as HTMLSelectElement).options.length));
      expect(options).toContain(4);
      await expect(page.locator('.sheet select option', { hasText: /^(Русский|English)$/ })).toHaveCount(2);
    });

    if (canon.hearts === true) {
      test('три сердечка: ошибка забирает одно, повтор той же ошибки — нет', async ({ page }) => {
        await game.start(page);
        await left(page, 3);
        await game.mistake(page, 0);
        await left(page, 2);
        await game.mistake(page, 0);
        await left(page, 2);
        await game.mistake(page, 1);
        await left(page, 1);
        await expect(page.locator('.sheet')).toHaveCount(0);
      });

      test('третья ошибка: реклама или конец; отказ заканчивает игру', async ({ page }) => {
        await game.start(page);
        await loseAll(page);
        await left(page, 0);
        await button(page, t.giveUp).tap();
        await expect(page.locator('.result')).toContainText(t.gameOver);
        await expect(page.locator('.guarded')).toHaveCount(0);
        await page.getByRole('button', { name: t.again }).tap();
        await left(page, 3);
      });

      test('награда только за досмотренную рекламу, выбор переживает перезапуск', async ({ page }) => {
        await game.start(page);
        await loseAll(page);
        await button(page, t.tryForAd).tap();
        await expect(title(page)).toHaveText(t.testTitle);
        await button(page, t.testClosed).tap();
        await left(page, 0);
        await button(page, t.tryForAd).tap();
        for (const outcome of [t.testNoFill, t.testOffline, t.testFailed]) {
          await button(page, outcome).tap();
          await expect(page.locator('.sheet').last()).toContainText(t.noAd);
          await left(page, 0);
          await button(page, t.tryForAd).tap();
        }
        // Приложение закрыли прямо во время ролика: награды нет, выбор на месте, реклама сама не запускается.
        await page.reload();
        await page.locator('.splash').tap();
        await page.getByRole('button', { name: /Продолжить/ }).tap();
        await expect(title(page)).toHaveText(t.noHearts);
        await button(page, t.tryForAd).tap();
        await button(page, t.testRewarded).tap();
        await expect(page.locator('.sheet')).toHaveCount(0);
        await left(page, 1);
      });

      test('с третьей по одиннадцатую ошибку выбор один и тот же, потолка нет', async ({ page }) => {
        test.setTimeout(90_000);
        await game.start(page);
        await loseAll(page);
        for (let n = HEARTS; n < MANY_MISTAKES; n++) {
          await expect(title(page)).toHaveText(t.noHearts);
          await expect(button(page, t.giveUp)).toBeVisible();
          await button(page, t.tryForAd).tap();
          await button(page, t.testRewarded).tap();
          await expect(page.locator('.sheet')).toHaveCount(0);
          await left(page, 1);
          await game.mistake(page, n);
        }
        await expect(title(page)).toHaveText(t.noHearts);
        await expect(page.locator('.result')).toHaveCount(0);
      });

      test('долгая загрузка: видно, чего ждём, можно не ждать; без ответа партия возвращается сама', async ({ page }) => {
        test.setTimeout(60_000);
        await game.start(page);
        await loseAll(page);
        for (const patient of [false, true]) {
          await button(page, t.tryForAd).tap();
          await button(page, t.testSlow).tap();
          await expect(title(page)).toHaveText(t.noHearts);
          await button(page, t.tryForAd).tap();
          await expect(title(page)).toHaveText(t.adLoading);
          if (!patient) await button(page, t.dontWait).tap();
          await expect(title(page)).toHaveText(t.noHearts, { timeout: 20_000 });
          if (patient) await expect(page.locator('.sheet').last()).toContainText(t.noAd);
          await left(page, 0);
        }
        await button(page, t.tryForAd).tap();
        await button(page, t.testRewarded).tap();
        await left(page, 1);
      });

      test('двойное нажатие просит один ролик и даёт одну попытку', async ({ page }) => {
        await game.start(page);
        await loseAll(page);
        await button(page, t.tryForAd).evaluate((e: HTMLElement) => { e.click(); e.click(); });
        await expect(page.locator('.sheet', { hasText: t.testTitle })).toHaveCount(1);
        await button(page, t.testRewarded).evaluate((e: HTMLElement) => { e.click(); e.click(); });
        await expect(page.locator('.sheet')).toHaveCount(0);
        await game.mistake(page, HEARTS);
        await expect(title(page)).toHaveText(t.noHearts);
      });
    }

    if (canon.hints === true) {
      test('три совета бесплатно, счёт на кнопке, четвёртый и пятый только за рекламу', async ({ page }) => {
        await game.start(page);
        for (let n = 0; n < FREE_HINTS; n++) {
          await expect(badge(page)).toHaveText(String(FREE_HINTS - n));
          await page.locator('.hint-button').tap();
          await expect(page.locator('.sheet')).toHaveCount(0);
          await game.finishHint(page);
        }
        for (let n = 0; n < 2; n++) {
          await expect(badge(page)).toHaveAttribute('aria-label', t.forAd);
          await page.locator('.hint-button').tap();
          await expect(title(page)).toHaveText(t.noHints);
          await button(page, t.noHint).tap();
          await expect(page.locator('.sheet')).toHaveCount(0);
          await page.locator('.hint-button').tap();
          await button(page, t.hintForAd).tap();
          await button(page, t.testOffline).tap();
          await expect(page.locator('.sheet').last()).toContainText(t.noAdHint);
          await button(page, t.hintForAd).tap();
          await button(page, t.testClosed).tap();
          await expect(title(page)).toHaveText(t.noHints);
          await button(page, t.hintForAd).tap();
          await button(page, t.testRewarded).tap();
          await expect(page.locator('.sheet')).toHaveCount(0);
          await game.finishHint(page);
        }
      });
    }

    test('купить нельзя: кнопки оплаты нет, пока магазин не подключён', async ({ page }) => {
      await page.goto('/');
      await page.locator('.splash').tap();
      await expect(page.locator('body')).not.toContainText(/купить|buy/i);
      await page.getByRole('button', { name: /Настройки|Settings/ }).tap();
      await expect(page.locator('body')).not.toContainText(/купить|buy/i);
    });

    test('игра не выходит в сеть', async ({ page }) => {
      const outside: string[] = [];
      page.on('request', (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) outside.push(r.url()); });
      await game.start(page);
      expect(outside).toEqual([]);
    });
  });
}
