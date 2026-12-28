// Раскладывает слова по уровням, трудностям и дням. Запускалась один раз: выпущенные уровни не меняются.
// Запуск: node tools/make-levels.mjs (файл data.ts должен отсутствовать)
import { existsSync, writeFileSync } from 'node:fs';
import { createRandom, randomBelow } from '../src/engine/prng.ts';
import { EN } from '../src/words/en.ts';
import { RU } from '../src/words/ru.ts';

const OUT = 'src/levels/data.ts';
if (existsSync(OUT)) throw new Error('Уровни уже созданы и менять их нельзя');

/** Буквы от частых к редким: в таком порядке их пробует неторопливый игрок. */
const COMMON = { ru: 'ОЕАИНТСРВЛКМДПУЯЫЬГЗБЧЙХЖШЮЦЩЭФЪ', en: 'EARIOTNSLCUDPMHGBFYWKVXZJQ' };
const shuffle = (list, seed) => {
  const random = createRandom(seed);
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) {
    const j = randomBelow(random, i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
};
/** Ошибки по дороге к последней букве; короткое слово чуть труднее. */
const score = (lang, { word }) => {
  let misses = 0;
  let left = new Set(word).size;
  for (const letter of COMMON[lang]) {
    if (left === 0) break;
    if (word.includes(letter)) left--;
    else misses++;
  }
  return misses + Math.max(0, 6 - word.length) * 1.5;
};

const result = { journey: {}, pools: {}, daily: {} };
for (const [lang, book] of [['ru', RU], ['en', EN]]) {
  const all = Object.entries(book).flatMap(([theme, text]) => text.trim().split('\n').map((line) => ({ word: line.split('|')[0], theme })));
  const sorted = shuffle(all, `g006-${lang}`).sort((a, b) => score(lang, a) - score(lang, b));
  // В путешествие идёт примерно каждое четвёртое слово: от лёгких к трудным, соседние темы разные.
  const journey = [];
  const step = sorted.length / 100;
  for (let i = 0; i < 100; i++) {
    const near = sorted.slice(Math.floor(i * step), Math.floor((i + 1) * step));
    journey.push(near.find((e) => e.theme !== journey[i - 1]?.theme) ?? near[0]);
  }
  const rest = sorted.filter((e) => !journey.includes(e));
  const size = Math.floor(rest.length / 4);
  result.journey[lang] = journey.map((e) => e.word).join(' ');
  result.pools[lang] = [0, 1, 2, 3].map((t) => shuffle(rest.slice(t * size, (t + 1) * size), `g006-${lang}-${t}`).map((e) => e.word).join(' '));
  result.daily[lang] = shuffle(rest, `g006-daily-${lang}`).map((e) => e.word).join(' ');
}
const text = (name, value) => `export const ${name} = ${JSON.stringify(value, null, 2)} as const;\n`;
writeFileSync(OUT, `/** Создано tools/make-levels.mjs. Порядок менять нельзя: по нему игроки проходят уровни. */\n${text('JOURNEY', result.journey)}${text('POOLS', result.pools)}${text('DAILY', result.daily)}`);
