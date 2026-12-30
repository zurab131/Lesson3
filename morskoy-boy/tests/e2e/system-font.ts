import type { Page } from '@playwright/test';

/**
 * Крупный системный шрифт так, как его делает Android WebView: растёт корень и каждый размер в px и vw.
 * Раньше тесты увеличивали только корень и не заметили слипшихся подписей на 320 dp.
 */
export async function systemFont(page: Page, zoom: number): Promise<void> {
  await page.route('**/*.css', async (route) => {
    const answer = await route.fetch();
    const css = (await answer.text()).replace(/font-size:[^;}]*/g, (rule) =>
      rule.replace(/(\d*\.?\d+)(px|vw)/g, (_, n: string, unit: string) => `${Number(n) * zoom}${unit}`));
    await route.fulfill({ response: answer, body: `${css}\nhtml{font-size:${zoom * 100}%}` });
  });
}
