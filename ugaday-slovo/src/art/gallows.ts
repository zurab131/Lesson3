/** Классический рисунок мелом: девять палочек, по одной за ошибку. Линии чуть неровные, как от руки. */
const SVG = 'http://www.w3.org/2000/svg';

const LINES: readonly string[] = [
  // Столб с основанием, перекладина с подпоркой, верёвка
  'M72 318Q68 180 71 28M36 319Q74 314 122 319',
  'M58 31Q140 27 214 30M72 82Q96 56 122 32',
  'M204 31Q206 52 204 74',
  // Голова, туловище, ноги, руки
  'M204 75A26 26 0 1 0 204.100 75Z',
  'M204 128Q207 170 204 212',
  'M204 212Q192 240 176 268L167 269',
  'M204 212Q218 240 233 267L242 268',
  'M205 146Q188 165 170 186',
  'M205 146Q221 164 240 184',
];
export const STICKS = LINES.length;
const FACE = 'M195 96V99M213 96V99M196 113H212';
/** Слово угадано: человечек стоит рядом на своих ногах и машет. */
const FREE = 'M190 146A26 26 0 1 0 190.100 146ZM190 199Q192 230 190 262M190 262Q180 292 170 318M190 262Q202 292 212 318';
const FREE_FACE = 'M181 167V170M199 167V170M179 181Q190 193 201 181';
const WAVE = ['M191 218Q168 216 146 192', 'M191 218Q214 216 236 192'];

const path = (d: string, name = '') => `<path pathLength="1" class="${name}" d="${d}"/>`;
const freeMan = `<g class="free">${path(FREE)}${path(FREE_FACE, 'thin')}${WAVE.map((d, i) => path(d, `wave${i}`)).join('')}</g>`;
/** Сколько палочек занимает сама виселица. */
const FRAME = 3;

function sketch(body: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '26 14 232 316');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = body;
  return svg;
}

/** Доска с рисунком. Для программы чтения с экрана скрыта: число попыток сказано словами. */
export class Gallows {
  readonly element = document.createElement('div');
  private readonly svg = sketch('');
  private shown = -1;
  private state = '';

  constructor() {
    this.element.className = 'slate';
    this.element.append(this.svg);
  }

  /** sticks — сколько палочек уже нарисовано. */
  render(sticks: number, status: 'playing' | 'stuck' | 'won' | 'lost'): void {
    if (this.shown === sticks && this.state === status) return;
    const won = status === 'won';
    const fresh = this.shown >= 0 && sticks > this.shown ? sticks - 1 : -1;
    const lines = LINES.slice(0, won ? Math.min(FRAME, sticks) : sticks).map((d, i) => path(d, i === fresh ? 'fresh' : ''));
    this.svg.innerHTML = lines.join('') + (won ? freeMan : sticks > FRAME ? path(FACE, 'thin') : '');
    this.shown = sticks;
    this.state = status;
  }

  /** Точки вокруг рисунка, откуда летят искры победы. */
  spots(host: HTMLElement): { x: number; y: number }[] {
    const base = host.getBoundingClientRect();
    const box = this.svg.getBoundingClientRect();
    return [0, 1, 2, 3, 4, 5].map((i) => ({
      x: box.left - base.left + box.width * (0.5 + 0.62 * Math.cos((i * Math.PI) / 3)),
      y: box.top - base.top + box.height * (0.5 + 0.36 * Math.sin((i * Math.PI) / 3)),
    }));
  }
}

/** Рисунок целиком: для правил. */
export const wholeDrawing = (): SVGSVGElement => sketch(LINES.map((d) => path(d)).join(''));

/** Доска во дворе для главного экрана: рядом с пустой виселицей машет человечек. */
export function yardBoard(): HTMLElement {
  const element = document.createElement('i');
  element.className = 'talisman slate';
  element.append(sketch(LINES.slice(0, FRAME).map((d) => path(d)).join('') + freeMan));
  return element;
}
