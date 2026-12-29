import { createRandom } from '../engine/prng';
import type { SceneTheme } from '../state/settings';

/** Сцены рисует код. light 0 — всё темно, 1 — место ожило. time в секундах, для медленного движения. */
type Ctx = CanvasRenderingContext2D;

interface Tint {
  sky: [string, string, string];
  sea: [string, string];
  far: string;
  land: string;
  near: string;
  /** Предметы: корпус, светлая сторона. */
  body: string;
  side: string;
  lamp: string;
  star: string;
  dim: string;
}
const TINTS: Readonly<Record<SceneTheme, Tint>> = {
  dark: { sky: ['#0b1621', '#14303f', '#2f5560'], sea: ['#143443', '#0a1a25'], far: '#1b3a48', land: '#0f222d', near: '#0a171f', body: '#24414e', side: '#36596a', lamp: '#ffc06a', star: '#f4ecd4', dim: '#33505c' },
  soft: { sky: ['#a9c8d6', '#d7e3e2', '#fbe3cd'], sea: ['#a3c6cf', '#7fa9b7'], far: '#a5bfc8', land: '#7896a2', near: '#5d7b88', body: '#4c6a78', side: '#7d9ba7', lamp: '#ffb35c', star: '#ffffff', dim: '#6d8995' },
  light: { sky: ['#8fa9a6', '#c9c39d', '#ecd7a4'], sea: ['#6f9290', '#4d706f'], far: '#94a084', land: '#66734f', near: '#454f38', body: '#5b4632', side: '#8a6d4c', lamp: '#ffd15c', star: '#fff6da', dim: '#6b5a45' },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
/** Доля света для лампы номер i из n: лампы загораются по очереди. */
const lampOf = (light: number, i: number, n: number) => Math.max(0, Math.min(1, light * n - i));

class Stage {
  readonly tint: Tint;
  constructor(readonly c: Ctx, readonly w: number, readonly h: number, readonly light: number, readonly time: number, theme: SceneTheme) {
    this.tint = TINTS[theme];
  }
  /** Единица размера предметов: сцена бывает и узкой полосой, и почти квадратом. */
  get u(): number { return Math.min(this.h, this.w * 0.62) / 100; }

  sky(horizon: number): void {
    const { c, w, tint } = this;
    const g = c.createLinearGradient(0, 0, 0, horizon);
    tint.sky.forEach((color, i) => g.addColorStop(i / 2, color));
    c.fillStyle = g;
    c.fillRect(0, 0, w, this.h);
    const random = createRandom('stars');
    const roll = () => random() / 2 ** 32;
    const count = Math.round(w / 9);
    for (let i = 0; i < count; i++) {
      const [x, y, size, phase] = [roll() * w, roll() * horizon * 0.8, 0.5 + roll() * 1.1, roll() * 6];
      c.globalAlpha = (0.25 + 0.5 * this.light) * (0.65 + 0.35 * Math.sin(this.time * 1.3 + phase)) * (1 - y / horizon);
      c.fillStyle = tint.star;
      c.fillRect(x, y, size, size);
    }
    c.globalAlpha = 1;
  }
  sea(y: number, bottom = this.h): void {
    const { c, w, tint } = this;
    const g = c.createLinearGradient(0, y, 0, bottom);
    g.addColorStop(0, tint.sea[0]);
    g.addColorStop(1, tint.sea[1]);
    c.fillStyle = g;
    c.fillRect(0, y, w, bottom - y);
    c.strokeStyle = tint.star;
    c.lineWidth = Math.max(0.7, this.u * 0.5);
    for (let i = 0; i < 9; i++) {
      const wave = y + ((bottom - y) * (i + 0.6)) / 9;
      const x = ((i * 137 + this.time * (5 + i)) % (w + 60)) - 30;
      c.globalAlpha = 0.12;
      c.beginPath();
      c.moveTo(x, wave);
      c.lineTo(x + 14 + i * 3, wave);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  /** Холмы: волнистый край, ниже сплошной цвет. */
  hills(y: number, swell: number, period: number, phase: number, color: string): void {
    const { c, w, h } = this;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 4; x += 4) c.lineTo(x, y + (Math.sin(x / period + phase) + Math.sin((x / period) * 2.1 + phase) * 0.4) * swell);
    c.lineTo(w, h);
    c.fill();
  }
  shape(color: string, ...points: number[]): void {
    const { c } = this;
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c[i ? 'lineTo' : 'moveTo'](points[i]!, points[i + 1]!);
    c.closePath();
    c.fill();
  }
  rect(color: string, x: number, y: number, w: number, h: number): void {
    this.c.fillStyle = color;
    this.c.fillRect(x, y, w, h);
  }
  line(color: string, width: number, ...points: number[]): void {
    const { c } = this;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c[i ? 'lineTo' : 'moveTo'](points[i]!, points[i + 1]!);
    c.stroke();
  }
  /** Лампа с мягким ореолом. on 0..1. */
  lamp(x: number, y: number, r: number, on: number): void {
    const { c, tint } = this;
    if (on > 0) {
      const g = c.createRadialGradient(x, y, 0, x, y, r * 6);
      g.addColorStop(0, tint.lamp);
      g.addColorStop(1, `${tint.lamp}00`);
      c.globalAlpha = 0.55 * on;
      c.fillStyle = g;
      c.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
    }
    c.globalAlpha = 1;
    c.fillStyle = tint.dim;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = on;
    c.fillStyle = tint.lamp;
    c.fill();
    c.globalAlpha = on * 0.8;
    c.fillStyle = '#fffbe8';
    c.beginPath();
    c.arc(x, y, r * 0.5, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }
  window(x: number, y: number, w: number, h: number, on: number): void {
    const { c, tint } = this;
    this.rect(tint.dim, x, y, w, h);
    c.globalAlpha = on;
    this.rect(tint.lamp, x, y, w, h);
    if (on > 0) {
      const g = c.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 3);
      g.addColorStop(0, tint.lamp);
      g.addColorStop(1, `${tint.lamp}00`);
      c.globalAlpha = on * 0.3;
      c.fillStyle = g;
      c.fillRect(x - w * 3, y - w * 3, w * 7, w * 7);
    }
    c.globalAlpha = 1;
  }
  /** Дорожка света на воде. */
  glitter(x: number, y: number, bottom: number, on: number, spread = 1): void {
    const { c, tint, u } = this;
    c.fillStyle = tint.lamp;
    const rows = 9;
    for (let i = 0; i < rows; i++) {
      const t = i / rows;
      const wide = spread * u * (4 + 13 * t) * (0.75 + 0.25 * Math.sin(this.time * 2 + i * 1.7));
      c.globalAlpha = on * (0.62 - t * 0.5);
      c.fillRect(x - wide / 2 + Math.sin(this.time + i) * u, y + (bottom - y) * t, wide, Math.max(1, u * 1.1));
    }
    c.globalAlpha = 1;
  }
  /** Радиоволны: дуги, расходящиеся от антенны. */
  waves(x: number, y: number, r: number, on: number): void {
    const { c, tint } = this;
    c.strokeStyle = tint.lamp;
    c.lineWidth = Math.max(1, this.u * 0.9);
    for (let i = 0; i < 3; i++) {
      const t = (this.time * 0.45 + i / 3) % 1;
      c.globalAlpha = on * (1 - t) * 0.8;
      for (const side of [0, Math.PI]) {
        c.beginPath();
        c.arc(x, y, r * (0.35 + t), side - 0.6, side + 0.6);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  // ---------- Предметы. (x, y) — середина основания, k — размер. ----------

  station(x: number, y: number, k: number, on: number): void {
    const { tint } = this;
    this.mast(x + 20 * k, y, 50 * k, on);
    this.rect(tint.body, x - 22 * k, y - 20 * k, 34 * k, 20 * k);
    this.rect(tint.side, x - 22 * k, y - 20 * k, 12 * k, 20 * k);
    this.shape(tint.near, x - 26 * k, y - 19 * k, x - 5 * k, y - 32 * k, x + 16 * k, y - 19 * k);
    this.window(x - 19 * k, y - 14 * k, 6 * k, 7 * k, lampOf(on, 0, 3));
    this.window(x - 5 * k, y - 14 * k, 6 * k, 7 * k, lampOf(on, 1, 3));
    this.rect(tint.near, x + 5 * k, y - 13 * k, 5 * k, 13 * k);
  }
  mast(x: number, y: number, height: number, on: number): void {
    const { tint } = this;
    const [thin, half] = [Math.max(0.8, height * 0.022), height * 0.13];
    this.line(tint.side, thin, x - half, y, x, y - height, x + half, y);
    for (let i = 1; i < 6; i++) {
      const [a, b] = [i / 6, (i - 1) / 6];
      const [wa, wb] = [half * (1 - a), half * (1 - b)];
      this.line(tint.side, thin * 0.7, x - wb, y - height * b, x + wa, y - height * a, x - wa, y - height * a, x + wb, y - height * b);
    }
    this.lamp(x, y - height, height * 0.045, lampOf(on, 1, 2));
    if (on > 0.6) this.waves(x, y - height, height * 0.34, (on - 0.6) * 2.5);
  }
  lighthouse(x: number, y: number, k: number, on: number, beam = true): void {
    const { c, tint } = this;
    const top = y - 58 * k;
    if (beam && on > 0) {
      // Луч медленно качается над морем.
      for (const [turn, power] of [[Math.PI, 1], [0, 0.55]] as const) {
        const angle = turn + Math.sin(this.time * 0.5) * 0.16;
        const length = 260 * k;
        const g = c.createRadialGradient(x, top, 0, x, top, length);
        g.addColorStop(0, tint.lamp);
        g.addColorStop(1, `${tint.lamp}00`);
        c.globalAlpha = on * 0.6 * power;
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x, top);
        c.arc(x, top, length, angle - 0.13, angle + 0.13);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    this.shape(tint.side, x - 9 * k, y, x - 6 * k, y - 50 * k, x + 6 * k, y - 50 * k, x + 9 * k, y);
    this.shape(tint.body, x, y, x, y - 50 * k, x + 6 * k, y - 50 * k, x + 9 * k, y);
    this.shape(tint.near, x - 8.300 * k, y - 12 * k, x - 7.300 * k, y - 26 * k, x + 7.300 * k, y - 26 * k, x + 8.300 * k, y - 12 * k);
    this.rect(tint.near, x - 9 * k, y - 52 * k, 18 * k, 2.500 * k);
    this.rect(tint.dim, x - 5 * k, y - 62 * k, 10 * k, 10 * k);
    this.shape(tint.near, x - 7 * k, y - 62 * k, x, y - 70 * k, x + 7 * k, y - 62 * k);
    this.lamp(x, top + 1 * k, 3.400 * k, on);
  }
  ship(x: number, y: number, k: number, on: number): void {
    const { tint } = this;
    const bob = Math.sin(this.time * 0.8) * k;
    y += bob;
    this.shape(tint.near, x - 46 * k, y - 14 * k, x + 48 * k, y - 16 * k, x + 38 * k, y + 1 * k, x - 38 * k, y + 1 * k);
    this.rect(tint.side, x - 26 * k, y - 24 * k, 42 * k, 9.500 * k);
    this.rect(tint.body, x - 18 * k, y - 32 * k, 20 * k, 8.500 * k);
    this.shape(tint.body, x + 5 * k, y - 24 * k, x + 7 * k, y - 37 * k, x + 14 * k, y - 37 * k, x + 15 * k, y - 24 * k);
    this.line(tint.side, k, x - 24 * k, y - 24 * k, x - 24 * k, y - 54 * k);
    this.line(tint.side, k * 0.6, x - 24 * k, y - 52 * k, x - 45 * k, y - 15 * k);
    this.line(tint.side, k * 0.6, x - 24 * k, y - 52 * k, x + 46 * k, y - 16 * k);
    for (let i = 0; i < 5; i++) this.window(x + (-23 + i * 7.500) * k, y - 21.500 * k, 3.600 * k, 3.600 * k, lampOf(on, i, 6));
    this.window(x - 15 * k, y - 30 * k, 13 * k, 4 * k, lampOf(on, 4, 6));
    this.lamp(x - 24 * k, y - 54 * k, 1.900 * k, lampOf(on, 5, 6));
    if (on > 0.9) this.waves(x - 24 * k, y - 54 * k, 15 * k, on);
  }
  dish(x: number, y: number, k: number, turn: number, on: number): void {
    const { c, tint } = this;
    this.shape(tint.body, x - 6 * k, y, x - 1.500 * k, y - 18 * k, x + 1.500 * k, y - 18 * k, x + 6 * k, y);
    c.save();
    c.translate(x, y - 20 * k);
    c.rotate(turn);
    c.fillStyle = tint.side;
    c.beginPath();
    c.arc(0, -5 * k, 14 * k, 0.35, Math.PI - 0.35);
    c.closePath();
    c.fill();
    this.line(tint.side, k, -9 * k, 0, 0, -13 * k, 9 * k, 0);
    this.lamp(0, -13 * k, 2 * k, on);
    c.restore();
  }
  observatory(x: number, y: number, k: number, on: number): void {
    const { c, tint } = this;
    const open = on;
    if (on > 0) {
      c.globalAlpha = on * 0.42;
      const g = c.createLinearGradient(x, y - 30 * k, x + 60 * k, y - 130 * k);
      g.addColorStop(0, tint.lamp);
      g.addColorStop(1, `${tint.lamp}00`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x + 4 * k, y - 34 * k); c.lineTo(x + 50 * k, y - 140 * k); c.lineTo(x + 96 * k, y - 120 * k); c.lineTo(x + 12 * k, y - 28 * k);
      c.fill();
      c.globalAlpha = 1;
    }
    this.rect(tint.body, x - 21 * k, y - 16 * k, 42 * k, 16 * k);
    this.rect(tint.side, x - 21 * k, y - 16 * k, 14 * k, 16 * k);
    c.fillStyle = tint.side;
    c.beginPath();
    c.arc(x, y - 17 * k, 20 * k, Math.PI, 0);
    c.fill();
    c.fillStyle = tint.near;
    c.beginPath();
    c.moveTo(x, y - 17 * k);
    c.arc(x, y - 17 * k, 20 * k, -Math.PI * 0.42 - open * 0.08, -Math.PI * 0.42 + 0.08 + open * 0.36);
    c.fill();
    if (open > 0.2) this.line(tint.lamp, 4.500 * k * open, x + 2 * k, y - 20 * k, x + 13 * k * open, y - 20 * k - 22 * k * open);
    for (let i = 0; i < 3; i++) this.window(x + (-15 + i * 12) * k, y - 11 * k, 5 * k, 6 * k, lampOf(on, i, 3));
  }
  aurora(bottom: number, on: number): void {
    if (on <= 0) return;
    const { c, w } = this;
    [['#66e0b0', 0], ['#7ab8f0', 1.9], ['#d38de0', 3.700]].forEach(([color, phase], band) => {
      for (let x = 0; x < w; x += 5) {
        const a = x / (w * 0.17) + (phase as number) + this.time * 0.14;
        const y = bottom * (0.42 + band * 0.09 + 0.12 * Math.sin(a) + 0.05 * Math.sin(a * 2.3));
        const tall = bottom * (0.3 + 0.12 * Math.sin(a * 1.7 + band));
        const g = c.createLinearGradient(0, y - tall, 0, y);
        g.addColorStop(0, `${color as string}00`);
        g.addColorStop(1, color as string);
        c.globalAlpha = on * (0.34 - band * 0.07) * (0.7 + 0.3 * Math.sin(a * 3.1));
        c.fillStyle = g;
        c.fillRect(x, y - tall, 5.500, tall);
      }
    });
    c.globalAlpha = 1;
  }
  constellation(x: number, y: number, k: number, on: number): void {
    const points = [[0, 0], [18, -9], [33, -4], [46, 6], [64, 3], [72, 19], [50, 22]] as const;
    points.forEach(([px, py], i) => {
      const next = points[i + 1];
      const lit = lampOf(on, i, points.length);
      if (next && lit > 0) {
        this.c.globalAlpha = lit * 0.65;
        this.line(this.tint.star, k * 0.6, x + px * k, y + py * k, x + mix(px, next[0], lit) * k, y + mix(py, next[1], lit) * k);
        this.c.globalAlpha = 1;
      }
      this.lamp(x + px * k, y + py * k, k * 1.300, 0.25 + 0.75 * lit);
    });
  }
}

/** Весь мир игры: каждая глава зажигает своё место. lit — свет восьми глав, 0..1. */
export function drawWorld(c: Ctx, w: number, h: number, lit: readonly number[], time: number, theme: SceneTheme, level = 0.6): void {
  const total = lit.reduce((a, b) => a + b, 0) / 8;
  const s = new Stage(c, w, h, total, time, theme);
  const k = s.u;
  const horizon = h * level;
  s.sky(horizon);
  s.aurora(horizon, lit[5]!);
  s.hills(horizon - 12 * k, 7 * k, 44 * k, 1.2, s.tint.far);
  // Гора с обсерваторией.
  s.shape(s.tint.far, w * 0.46, horizon + 2, w * 0.62, horizon - 27 * k, w * 0.68, horizon - 27 * k, w * 0.86, horizon + 2);
  s.observatory(w * 0.65, horizon - 26 * k, k * 0.42, lit[6]!);
  s.sea(horizon);
  // Остров антенн вдали.
  s.shape(s.tint.land, w * 0.3, horizon + 5 * k, w * 0.36, horizon - 2 * k, w * 0.48, horizon - 2 * k, w * 0.54, horizon + 5 * k);
  [0.36, 0.42, 0.48].forEach((x, i) => s.dish(w * x, horizon - 1 * k, k * 0.42, 0.5 - i * 0.25, lampOf(lit[4]!, i, 3)));
  s.glitter(w * 0.55, horizon + 16 * k, h, lit[3]! * 0.7);
  s.ship(w * 0.55, horizon + 17 * k, k * 0.46, lit[3]!);
  // Правый мыс с маяком.
  s.glitter(w * 0.82, horizon + 12 * k, h, lit[2]!);
  s.shape(s.tint.near, w * 0.7, h, w * 0.79, horizon + 9 * k, w * 0.92, horizon + 4 * k, w, horizon + 7 * k, w, h);
  s.lighthouse(w * 0.87, horizon + 8 * k, k * 0.92, lit[2]!);
  // Левый берег со станцией и кабелем.
  s.shape(s.tint.near, 0, h, 0, horizon - 2 * k, w * 0.18, horizon + 2 * k, w * 0.33, horizon + 15 * k, w * 0.42, h);
  s.station(w * 0.15, horizon + 4 * k, k * 0.95, lit[0]!);
  const cable = [w * 0.17, horizon + 8 * k, w * 0.2, horizon + 24 * k, w * 0.34, h - 7 * k, w * 0.66, h - 7 * k, w * 0.8, horizon + 22 * k, w * 0.86, horizon + 11 * k];
  c.globalAlpha = 0.6;
  s.line(s.tint.dim, Math.max(1, k * 1.200), ...cable);
  c.globalAlpha = lit[1]!;
  s.line(s.tint.lamp, Math.max(1, k * 1.200), ...cable);
  c.globalAlpha = 1;
  for (let i = 0; i < 4; i++) s.lamp(w * (0.34 + i * 0.107), h - 7 * k, k * 1.800, lampOf(lit[1]!, i, 4));
  if (lit[7]! > 0.02) {
    // Последняя глава: линия сигнала проходит над всей сетью.
    const nodes = [[0.21, -47], [0.42, -20], [0.53, -8], [0.65, -44], [0.87, -46]] as const;
    c.lineWidth = Math.max(1.200, k * 1.100);
    c.strokeStyle = s.tint.lamp;
    for (let i = 0; i < 4; i++) {
      const on = lampOf(lit[7]!, i, 4);
      if (on <= 0) continue;
      const [[x0, y0], [x1, y1]] = [nodes[i]!, nodes[i + 1]!];
      c.globalAlpha = on * 0.9;
      c.beginPath();
      c.moveTo(x0 * w, horizon + y0 * k);
      c.quadraticCurveTo(((x0 + x1) / 2) * w, horizon + (Math.min(y0, y1) - 22) * k, x1 * w, horizon + y1 * k);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
}

/** Сцена главы. */
export function drawChapter(c: Ctx, w: number, h: number, chapter: number, light: number, time: number, theme: SceneTheme): void {
  if (chapter === 7) {
    drawWorld(c, w, h, [0, 1, 2, 3, 4, 5, 6].map((i) => 0.25 + 0.75 * lampOf(light, i, 8)).concat(lampOf(light, 7, 8)), time, theme);
    return;
  }
  const s = new Stage(c, w, h, light, time, theme);
  const { tint, u } = s;
  const ground = h * 0.8;
  if (chapter === 0) {
    s.sky(ground);
    s.hills(ground - 12 * u, 6 * u, 40 * u, 0.4, tint.far);
    s.hills(ground - 1 * u, 3 * u, 50 * u, 2.2, tint.near);
    s.station(w / 2 - 6 * u, ground + 1 * u, u * 1.25, light);
  } else if (chapter === 1) {
    // Разрез земли: кабель идёт от станции к берегу, на нём зажигаются узлы.
    const top = h * 0.34;
    s.sky(top);
    s.sea(top - 2 * u, h);
    s.shape(tint.land, 0, h, 0, top, w * 0.72, top + 2 * u, w * 0.86, top + 14 * u, w, h);
    s.shape(tint.near, 0, h, 0, top + 9 * u, w * 0.7, top + 11 * u, w * 0.84, top + 26 * u, w * 0.95, h);
    s.station(w * 0.15, top + 1 * u, u * 0.62, 0.4 + light * 0.6);
    const nodes = [[0.17, 0.4], [0.17, 0.66], [0.33, 0.66], [0.33, 0.86], [0.5, 0.86], [0.5, 0.6], [0.66, 0.6], [0.66, 0.8], [0.82, 0.8]] as const;
    s.line(tint.dim, 2.600 * u, ...nodes.flatMap(([x, y]) => [x * w, y * h]));
    nodes.forEach(([x, y], i) => {
      const on = lampOf(light, i, nodes.length);
      const next = nodes[i + 1];
      if (next && on > 0) s.line(tint.lamp, 2 * u, x * w, y * h, mix(x, next[0], on) * w, mix(y, next[1], on) * h);
    });
    nodes.forEach(([x, y], i) => s.lamp(x * w, y * h, 3 * u, lampOf(light, i, nodes.length)));
  } else if (chapter === 2) {
    const sea = h * 0.7;
    s.sky(sea);
    s.sea(sea);
    s.glitter(w * 0.27, sea + 3 * u, h, light, 2.4);
    s.shape(tint.near, w * 0.5, h, w * 0.54, sea + 2 * u, w * 0.6, sea - 4 * u, w * 0.7, sea - 3 * u, w * 0.8, sea + 6 * u, w * 0.9, h);
    s.lighthouse(w * 0.64, sea - 2 * u, u * 0.92, light);
    // Туман редеет, когда зажигается маяк.
    c.fillStyle = tint.star;
    for (let i = 0; i < 4; i++) {
      c.globalAlpha = (1 - light) * 0.13 + 0.03;
      const x = ((i * 0.31 + time * 0.008) % 1.300) * w - w * 0.15;
      c.beginPath();
      c.ellipse(x, sea - (4 + i * 9) * u, w * 0.26, 6 * u, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  } else if (chapter === 3) {
    const sea = h * 0.68;
    s.sky(sea);
    s.hills(sea - 3 * u, 3 * u, 40 * u, 0.8, tint.far);
    s.sea(sea);
    s.glitter(w * 0.5, sea + 14 * u, h, light);
    s.ship(w * 0.5, sea + 13 * u, u * 1.050, light);
  } else if (chapter === 4) {
    const sea = h * 0.78;
    s.sky(sea);
    s.sea(sea);
    c.fillStyle = tint.near;
    c.beginPath();
    c.ellipse(w / 2, sea + 6 * u, Math.min(w * 0.46, 90 * u), 15 * u, 0, Math.PI, 0);
    c.fill();
    const span = Math.min(w * 0.36, 66 * u);
    [-1, -0.5, 0.45, 1].forEach((x, i) => {
      const on = lampOf(light, i, 4);
      // Тарелки поворачиваются к небу.
      s.dish(w / 2 + x * span, sea - (Math.abs(x) < 0.6 ? 7 : 2) * u, u * (Math.abs(x) < 0.6 ? 1.050 : 0.8), mix(1.300, 0.15 - x * 0.35, on), on);
    });
    s.mast(w / 2, sea - 8 * u, 52 * u, light);
  } else if (chapter === 5) {
    s.sky(ground);
    s.aurora(ground, light);
    s.constellation(w / 2 - 36 * u, h * 0.2, u, light);
    s.shape(tint.far, w * 0.02, ground, w * 0.2, ground - 26 * u, w * 0.34, ground - 8 * u, w * 0.55, ground - 33 * u, w * 0.78, ground - 6 * u, w * 0.9, ground - 18 * u, w, ground);
    s.hills(ground - 2 * u, 2 * u, 60 * u, 1, theme === 'dark' ? '#8fb0b8' : '#eef4f3');
    s.station(w * 0.5, ground + 5 * u, u * 0.62, 0.35 + light * 0.65);
  } else {
    s.sky(ground);
    s.shape(tint.far, 0, h, w * 0.1, ground - 14 * u, w * 0.3, ground - 4 * u, w * 0.5, h);
    s.shape(tint.near, w * 0.1, h, w * 0.4, ground - 9 * u, w * 0.6, ground - 9 * u, w * 0.94, h);
    s.observatory(w / 2, ground - 7 * u, u * 1.100, light);
  }
}

/** Живая картинка: сама плавно зажигает свет и экономит батарею, когда ничего не меняется. */
export class SceneView {
  readonly canvas = document.createElement('canvas');
  private light: number;
  private target: number;
  private frame = 0;
  private last = 0;
  private speed = 1;
  private readonly began = performance.now();

  constructor(
    private readonly theme: SceneTheme,
    private readonly still: boolean,
    private readonly paint: (c: Ctx, w: number, h: number, light: number, time: number, theme: SceneTheme) => void,
    light = 0,
    /** Двигаются волны и луч, пока картинка на экране. */
    private readonly alive = false,
  ) {
    this.light = this.target = light;
    this.canvas.className = `scene-art ${theme === 'light' ? 'pixels' : ''}`;
    this.canvas.setAttribute('aria-hidden', 'true');
  }

  resize(width: number, height: number): void {
    // «Вахтенный журнал» рисуется крупными пикселями.
    const scale = this.theme === 'light' ? 1 / 3 : Math.min(2, window.devicePixelRatio || 1);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.canvas.width = Math.max(1, Math.round(width * scale));
    this.canvas.height = Math.max(1, Math.round(height * scale));
    this.draw();
    if (this.alive) this.run();
  }

  /** Меняет свет. seconds — за сколько. */
  shine(light: number, seconds = 0.8): void {
    this.target = light;
    this.speed = Math.abs(light - this.light) / Math.max(0.01, seconds);
    if (this.still) this.finish();
    else this.run();
  }

  finish(): void {
    this.light = this.target;
    this.draw();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private run(): void {
    if (this.frame || this.still) return;
    this.last = performance.now();
    const step = (now: number) => {
      this.frame = 0;
      if (!this.canvas.isConnected) return;
      const moving = this.light !== this.target;
      // Спокойным волнам хватает пятнадцати кадров в секунду.
      if (moving || now - this.last > 66) {
        const by = (this.speed * Math.min(100, now - this.last)) / 1000;
        this.light = this.light < this.target ? Math.min(this.target, this.light + by) : Math.max(this.target, this.light - by);
        this.last = now;
        this.draw();
      }
      if (this.alive || this.light !== this.target) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private draw(): void {
    const { width, height } = this.canvas;
    const c = this.canvas.getContext('2d')!;
    c.globalAlpha = 1;
    this.paint(c, width, height, this.light, this.still ? 1.2 : (performance.now() - this.began) / 1000, this.theme);
  }
}
