/** Двадцать картин альбома. Рисует код: мягкий морской плакат, один набор красок. */
const NS = 'http://www.w3.org/2000/svg';
export const PICTURE_WIDTH = 150;
export const PICTURE_HEIGHT = 110;

const DAY = ['#bfe3ea', '#f6ead0'];
const EVENING = ['#75609a', '#f8b985'];
const NIGHT = ['#10283f', '#35607a'];
const DEEP = ['#1f6b80', '#0f3346'];
const FOG = ['#cfdadb', '#e9ebe4'];
const PAPER = ['#f7ecd2', '#ead7ad'];

const wood = '#a9713f';
const dark = '#5f3b23';
const brass = '#e3b45f';
const cream = '#fff6e2';
const red = '#c4492f';
const ink = '#23384a';

const rect = (x: number, y: number, w: number, hh: number, fill: string, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${r}" fill="${fill}"/>`;
const disc = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const oval = (x: number, y: number, rx: number, ry: number, fill: string, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d: string, color: string, width: number, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const turn = (angle: number, x: number, y: number, inner: string) => `<g transform="rotate(${angle} ${x} ${y})">${inner}</g>`;
const at = (x: number, y: number, scale: number, inner: string) => `<g transform="translate(${x} ${y}) scale(${scale})">${inner}</g>`;

const sea = (top: number, a = '#4ea3b2', b = '#2f7f92') =>
  rect(0, top, 150, 110 - top, a) +
  [0, 1, 2].map((i) => line(`M${-10 + i * 7} ${top + 9 + i * 12}q10-6 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0`, i % 2 ? cream : b, 2, `opacity="${0.35 + i * 0.1}"`)).join('');
const sand = (top: number) => shape(`M0 ${top}q40-9 80-2t70-3V110H0z`, '#ecd3a0') + [18, 47, 86, 121].map((x, i) => disc(x, top + 16 + (i % 2) * 9, 1.4, '#c9a667')).join('');
const cloud = (x: number, y: number, s: number, fill = cream) => at(x, y, s, `<g opacity=".85">${disc(0, 0, 9, fill)}${disc(12, -4, 12, fill)}${disc(26, 0, 9, fill)}${rect(-2, 0, 30, 9, fill, 5)}</g>`);
const stars = (n: number) => Array.from({ length: n }, (_, i) => disc((i * 53 + 11) % 148, (i * 29 + 7) % 50, i % 3 ? 0.8 : 1.3, '#fff3cd')).join('');
const gull = (x: number, y: number, s: number) => at(x, y, s, line('M-16-4q9-7 16 4q7-11 16-4', ink, 3));
const boat = (hull: string) => shape('M-26 0H26L18 13H-18z', hull) + rect(-1.5, -38, 3, 38, dark) + shape('M3-36L24-4H3z', cream) + shape('M-3-30L-19-4H-3z', red);

const ART: readonly (readonly [readonly string[], string])[] = [
  [DAY, cloud(20, 24, 0.9) + sea(66) + at(76, 64, 1.5, shape('M-28-4H28L16 12H-16z', '#fffdf4') + shape('M0-30L16-4H-16z', cream) + shape('M0-30L16-4H0z', '#d9cba8') + shape('M-28-4L0 5L28-4L16 12H-16z', '#e9dcbb')) + sea(88)],
  [DAY, disc(118, 26, 13, '#ffd88a') + sea(80) + at(70, 46, 1, oval(0, 4, 24, 10, cream) + shape('M-8 0Q-34-34-56-26Q-34-12-14 8z', '#e7eef0') + shape('M4 0Q24-36 50-32Q32-12 14 7z', '#d5e0e4') + shape('M-56-26l-8-1 10 6zM50-32l9-1-11 7z', ink) + disc(24, -2, 8, cream) + shape('M31-3l11 3-11 3z', '#e8953f') + disc(26, -4, 1.6, ink) + shape('M-22 4l-15 7 17 3z', '#d5e0e4'))],
  [EVENING, sea(58) + sand(80) + turn(14, 76, 56, disc(76, 20, 7, 'none', `stroke="${ink}" stroke-width="5"`) + rect(73, 26, 6, 58, ink, 3) + rect(58, 34, 36, 6, ink, 3) + line('M48 62Q52 88 76 88Q100 88 104 62', ink, 7) + shape('M40 66l8-14 9 13zM95 65l9-13 8 14z', ink)) + line('M82 14q22-8 34 10t26 6', brass, 4, 'stroke-dasharray="1 7"')],
  [DAY, sand(84) + rect(18, 24, 6, 72, wood, 2) + rect(126, 24, 6, 72, wood, 2) + line('M21 28Q75 48 129 28', dark, 3) + Array.from({ length: 10 }, (_, i) => line(`M${26 + i * 11} ${31 + Math.sin(((i + 0.5) / 10) * Math.PI) * 8}q-5 24 2 48`, '#5a8f9a', 1.6)).join('') + [48, 58, 68, 78].map((y) => line(`M25 ${y - 8}Q75 ${y + 9} 125 ${y - 8}`, '#5a8f9a', 1.6)).join('') + [40, 75, 108].map((x) => disc(x, 41 + (x === 75 ? 3 : 0), 5, red)).join('')],
  [DAY, sea(46) + sand(62) + at(75, 72, 1.15, line('M-24 6l-14 9M-20 13l-10 11M24 6l14 9M20 13l10 11', '#a4341f', 4) + oval(0, 6, 28, 17, red) + line('M-10-9v-10M10-9v-10', '#a4341f', 3) + disc(-10, -21, 5, cream) + disc(10, -21, 5, cream) + disc(-9, -21, 2.2, ink) + disc(9, -21, 2.2, ink) + line('M-8 10q8 6 16 0', cream, 2.4) + line('M-26 0q-16-6-14-18M26 0q16-6 14-18', '#a4341f', 5) + shape('M-48-16q0-14 11-14l-3 9 9-2q-2 11-12 11zM48-16q0-14-11-14l3 9-9-2q2 11 12 11z', red))],
  [NIGHT, stars(20) + shape('M80 26L0 4V46z', '#ffe9a8', 'opacity=".55"') + sea(78, '#1d4a5b', '#35687a') + shape('M52 90q10-22 34-22t42 22z', '#3b3a3f') + shape('M74 32h20l6 44H68z', cream) + shape('M72.700 42h22.600l1.700 10H71z', red) + shape('M69.700 62h28.600l1.700 10H68.400z', red) + rect(72, 20, 24, 12, '#ffd86f', 2) + shape('M70 20h28L84 8z', ink) + rect(69, 31, 30, 4, ink, 1)],
  [EVENING, sea(56) + turn(-16, 76, 64, rect(38, 50, 62, 28, '#9ed0c4', 13) + rect(96, 57, 20, 14, '#9ed0c4', 4) + rect(114, 55, 10, 18, wood, 3) + rect(50, 55, 34, 18, PAPER[0]!, 2) + line('M55 60h22M55 64.500h18M55 69h22', wood, 1.6) + line('M44 56h44', '#ffffff', 2.5, 'opacity=".7"')) + sea(84)],
  [PAPER, line('M8 20h134M8 45h134M8 70h134M8 95h134M30 5v100M75 5v100M120 5v100', '#cdb27c', 0.8) + disc(75, 55, 42, wood) + disc(75, 55, 37, brass) + disc(75, 55, 32, cream) + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => turn(a, 75, 55, rect(74, 25, 2, a % 90 ? 5 : 9, ink))).join('') + turn(35, 75, 55, shape('M75 28l7 27H68z', red) + shape('M75 82l7-27H68z', ink)) + disc(75, 55, 4, brass)],
  [FOG, sea(78, '#9fbcc0', '#86a7ad') + shape('M52 90h46l-8-14H60z', '#b0553c') + rect(62, 40, 4, 38, ink) + rect(84, 40, 4, 38, ink) + rect(58, 36, 34, 5, ink, 2) + shape('M75 42q11 2 11 18l4 6H60l4-6q0-16 11-18z', brass) + disc(75, 69, 3.6, dark) + [[0, 26], [60, 14], [92, 52], [-10, 60]].map(([x, y]) => cloud(x!, y!, 1.5, '#ffffff')).join('')],
  [EVENING, sea(84) + [0, 45, 90, 135].map((a) => turn(a, 75, 55, rect(71.5, 8, 7, 94, wood, 3.5))).join('') + disc(75, 55, 31, 'none', `stroke="${dark}" stroke-width="9"`) + disc(75, 55, 31, 'none', `stroke="${brass}" stroke-width="2"`) + disc(75, 55, 10, dark) + disc(75, 55, 5, brass)],
  [DAY, line('M66 26q-3-16-14-16M66 26q3-16 14-16M66 26v-18', '#7dbccb', 4) + sea(74) + shape('M22 78Q26 34 72 34Q110 34 118 62Q122 48 114 38Q126 40 130 50Q138 40 146 44Q142 60 130 64Q126 82 104 88H36Q22 88 22 78z', '#3c6f8a') + shape('M24 76Q50 86 82 72Q76 90 52 90H34Q24 88 24 76z', '#dcebea') + disc(44, 62, 3, ink) + disc(45, 61, 1, cream) + line('M26 74q10 5 20 2', ink, 2) + sea(90)],
  [DAY, disc(28, 24, 11, '#ffd88a') + sea(64) + shape('M30 92q14-22 48-22t46 22z', '#ecd3a0') + line('M76 78Q72 52 86 32', wood, 7) + ['M86 32q-18-16-38-4q20-1 38 4z', 'M86 32q-22-2-32 18q16-12 32-18z', 'M86 32q14-20 36-12q-20 1-36 12z', 'M86 32q22-4 34 14q-18-10-34-14z', 'M86 32q8 10 6 28q-10-14-6-28z'].map((d, i) => shape(d, i % 2 ? '#3f8a63' : '#569f74')).join('') + disc(83, 36, 4, dark) + disc(90, 37, 4, dark)],
  [DEEP, [[22, 30], [120, 22], [132, 60]].map(([x, y]) => disc(x!, y!, 5, 'none', `stroke="${cream}" stroke-width="1.6" opacity=".6"`)).join('') + sand(88) + line('M20 100q-6-14 2-26t-2-22', '#3f8a63', 5) + [0, 72, 144, 216, 288].map((a) => turn(a, 74, 58, shape('M74 16q9 0 11 36l-11 9-11-9q2-36 11-36z', '#e98a4e') + [26, 34, 42].map((y) => disc(74, y, 1.8, cream)).join(''))).join('') + disc(74, 58, 12, '#f0a066') + disc(70, 56, 1.8, ink) + disc(78, 56, 1.8, ink) + line('M70 61q4 4 8 0', ink, 1.8)],
  [NIGHT, stars(26) + disc(75, 36, 21, '#fff0c0') + disc(69, 31, 3.4, '#ecd592') + disc(83, 41, 4.6, '#ecd592') + disc(78, 25, 2.2, '#ecd592') + sea(66, '#1d4a5b', '#2c6073') + [70, 77, 84, 91, 98, 105].map((y, i) => rect(75 - (22 - i * 2.6), y, (22 - i * 2.6) * 2, 2.6, '#ffe9a8', 1.3)).join('') + at(122, 74, 0.42, boat('#0d1f2d'))],
  [PAPER, line('M10 90Q40 60 62 82T140 34', red, 2, 'stroke-dasharray="5 5"') + line('M132 26l12 12M144 26l-12 12', red, 3.4) + turn(-24, 70, 56, rect(16, 44, 40, 26, dark, 4) + rect(52, 47, 34, 20, wood, 3) + rect(82, 50, 30, 14, brass, 3) + rect(12, 42, 8, 30, brass, 3) + rect(50, 45, 5, 24, brass, 2) + rect(80, 48, 5, 18, brass, 2) + rect(108, 48, 6, 18, dark, 2) + line('M22 50h28M58 51h20', cream, 2, 'opacity=".45"'))],
  [DEEP, [24, 34, 50].map((y, i) => disc(16 + i * 5, y, 2 + i, 'none', `stroke="${cream}" stroke-width="1.500" opacity=".7"`)).join('') + rect(76, 14, 4, 22, '#c9952f') + rect(76, 12, 14, 5, '#c9952f', 2) + shape('M60 40l5-14h26l5 14z', '#e0a63c') + rect(28, 36, 96, 40, '#f2bd54', 20) + shape('M30 56l-18-12v24z', '#c9952f') + [56, 78, 100].map((x) => disc(x, 56, 9, '#c9952f') + disc(x, 56, 6, '#bfe3ea')).join('') + line('M46 42h60', cream, 3, 'opacity=".5"') + shape('M0 110q20-16 44-8t50-4 56 0v12z', '#14414f')],
  [DAY, disc(24, 22, 10, '#fff0c0') + shape('M40 60L58 24L74 36L92 12L118 60z', '#ffffff') + shape('M92 12L118 60H88z', '#cfe4ec') + shape('M58 24L74 36L68 60H40z', '#e6f2f5') + sea(60) + shape('M34 60H124L104 96L78 104L52 90z', '#8fd0db', 'opacity=".75"') + shape('M88 60H124L104 96z', '#5fb2c2', 'opacity=".6"')],
  [DEEP, sand(94) + ['M60 60Q30 62 26 88Q24 98 14 92', 'M66 64Q48 78 50 98', 'M84 64Q102 78 98 98', 'M90 60Q120 62 124 88Q126 98 136 92', 'M75 66Q70 82 76 100'].map((d) => line(d, '#b85a78', 9)).join('') + shape('M46 50Q46 14 75 14T104 50Q104 72 75 72T46 50z', '#d1738f') + disc(64, 46, 7, cream) + disc(86, 46, 7, cream) + disc(65, 47, 3.2, ink) + disc(85, 47, 3.2, ink) + line('M68 60q7 5 14 0', '#7c3550', 2.6) + disc(58, 28, 4, '#e59bb1') + disc(70, 22, 2.6, '#e59bb1')],
  [EVENING, disc(112, 52, 15, '#ffd88a') + cloud(14, 20, 0.8, '#fbe0c4') + gull(118, 22, 0.55) + sea(74) + shape('M26 70H128L114 92H44z', wood) + shape('M26 70H128L126 75H30z', dark) + rect(56, 14, 3.4, 56, dark) + rect(86, 8, 3.4, 62, dark) + shape('M60 18Q80 32 60 48z', cream) + shape('M90 12Q114 28 90 44z', cream) + shape('M90 47Q110 56 90 67H89z', '#f1ddb6') + shape('M55 24Q32 44 34 64Q46 60 55 62z', '#f1ddb6') + shape('M89 8l-14 4 14 4z', red) + sea(90)],
  [EVENING, disc(34, 42, 12, '#ffd88a') + sea(54) + shape('M150 48Q110 44 88 62Q70 80 78 110H150z', '#6f9a6a') + rect(104, 40, 34, 28, cream) + shape('M98 42L121 22L144 42z', red) + rect(128, 22, 6, 12, dark) + rect(110, 48, 10, 10, '#ffd86f', 1) + rect(125, 50, 9, 18, wood, 1) + shape('M62 78h34v5H62z', wood) + rect(66, 80, 4, 18, dark) + rect(82, 80, 4, 18, dark) + at(40, 76, 0.62, boat(dark))],
];

/** Картина. Несобранные пятые части закрыты, их номер — номер уровня внутри пятёрки. */
export function pictureArt(index: number, parts: readonly boolean[] = [true, true, true, true, true]): SVGSVGElement {
  const [[top, bottom], inner] = ART[index]! as [[string, string], string];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${PICTURE_WIDTH} ${PICTURE_HEIGHT}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('class', 'picture');
  svg.setAttribute('aria-hidden', 'true');
  const strip = PICTURE_WIDTH / parts.length;
  const covers = parts.map((open, i) => (open ? '' : `<rect class="veil" x="${i * strip}" y="0" width="${strip + 0.3}" height="${PICTURE_HEIGHT}"/>`)).join('');
  const sky = Array.from({ length: 6 }, (_, i) => `<rect x="0" y="${i * 19}" width="150" height="20" fill="${bottom}" opacity="${i / 5}"/>`).join('');
  // Строка собрана нашим кодом из чисел и красок, чужого текста в ней нет.
  svg.innerHTML = `<rect width="150" height="110" fill="${top}"/>${sky}${inner}${covers}`;
  return svg;
}
