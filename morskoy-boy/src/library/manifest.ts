import type { Manifest } from './schema';

/**
 * Полка «Библиотека GRIDMORO», канон G-CELL-R01. Данные лежат внутри игры и обновляются с новой версией.
 * Игра получает кнопку магазина, только когда её страница там действительно есть.
 */
export const MANIFEST: Manifest = {
  schemaVersion: 1,
  catalogVersion: '2026.12.28',
  games: [
    {
      gameId: 'G001',
      title: { ru: 'Сапёр', en: 'Minesweeper' },
      description: { ru: 'Найдите мины по числам.', en: 'Find the mines by the numbers.' },
      categories: ['logic'],
      icon: 'mines',
      status: 'soon',
      stores: {},
      publishedAt: null,
    },
    {
      gameId: 'G002',
      title: { ru: 'Шарики', en: 'Color Lines' },
      description: { ru: 'Соберите пять шариков в линию.', en: 'Line up five balls of one colour.' },
      categories: ['logic'],
      icon: 'balls',
      status: 'soon',
      stores: {},
      publishedAt: null,
    },
    {
      gameId: 'G003',
      title: { ru: 'Судоку', en: 'Sudoku' },
      description: { ru: 'Расставьте цифры в часовой мастерской.', en: 'Place the digits in the clock workshop.' },
      categories: ['numbers', 'logic'],
      icon: 'sudoku',
      status: 'soon',
      stores: {},
      publishedAt: null,
    },
    {
      gameId: 'G004',
      title: { ru: 'Десятка', en: 'Number Match' },
      description: { ru: 'Зачёркивайте пары в числовой тетради.', en: 'Cross out pairs in a notebook of numbers.' },
      categories: ['numbers'],
      icon: 'ten',
      status: 'soon',
      stores: {},
      publishedAt: null,
    },
    {
      gameId: 'G005',
      title: { ru: 'Морской бой', en: 'Sea Battle' },
      description: { ru: 'Найдите чужой флот. С роботом или с другом.', en: 'Find the other fleet. Play a robot or a friend.' },
      categories: ['logic'],
      icon: 'sea',
      status: 'soon',
      stores: {},
      publishedAt: null,
    },
  ],
};
