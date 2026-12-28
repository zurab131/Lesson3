import { gameIcon } from './icons';
import { storeLink, type GameCard, type Manifest, type Store } from './schema';

/** Полка не знает ни правил игры, ни её сохранений: ей хватает списка, языка и подписей. */
export interface ShelfOptions {
  current: string;
  language: 'ru' | 'en';
  store: Store;
  labels: { here: string; soon: string; open: string };
}

function el(tag: string, className: string, ...children: (Node | string)[]): HTMLElement {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

function card(game: GameCard, { current, language, store, labels }: ShelfOptions): HTMLElement {
  const link = storeLink(game, store);
  const here = game.gameId === current;
  let foot: HTMLElement;
  if (here) foot = el('span', 'shelf-mark here', labels.here);
  else if (link) {
    foot = el('a', 'button shelf-open', labels.open);
    foot.setAttribute('href', link);
    foot.setAttribute('target', '_blank');
    foot.setAttribute('rel', 'noopener noreferrer');
  } else foot = el('span', 'shelf-mark', labels.soon);
  const element = el(
    'article',
    `shelf-card${here ? ' current' : ''}`,
    gameIcon(game.icon),
    el('div', 'shelf-text', el('h2', '', game.title[language]), el('p', '', game.description[language]), foot),
  );
  element.dataset.game = game.gameId;
  return element;
}

export const shelf = (manifest: Manifest, options: ShelfOptions): HTMLElement[] => manifest.games.map((game) => card(game, options));
