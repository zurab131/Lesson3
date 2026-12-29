import type { Theme } from '../state/settings';

/** Цвета холста с полем. Порядок линий тот же, что у знаков: круг, треугольник, квадрат… */
export interface Palette {
  board: string;
  cell: string;
  cellEdge: string;
  /** Знак на станции. */
  sign: string;
  lines: readonly string[];
  /** Сияние вокруг линий: 0 — нет. */
  glow: number;
  mark: string;
  bad: string;
}

export const PALETTES: Readonly<Record<Theme, Palette>> = {
  dark: {
    board: '#0c161e',
    cell: '#1a2a36',
    cellEdge: '#22343f',
    sign: '#0c161e',
    lines: ['#ffb454', '#5fc3f5', '#f2756d', '#7fdc8a', '#f7e36a', '#c79bff', '#ff9fd2', '#e9e4d6', '#4fd8c4'],
    glow: 1,
    mark: '#fff3d6',
    bad: '#ff9d8a',
  },
  light: {
    board: '#b7a27c',
    cell: '#f4ead2',
    cellEdge: '#e6d8b8',
    sign: '#fffaf0',
    lines: ['#b3480e', '#14639c', '#a81e3c', '#1f7038', '#7a5f00', '#6b35a8', '#a8287e', '#3d3a36', '#0a7070'],
    glow: 0,
    mark: '#1f2f3a',
    bad: '#a81e3c',
  },
  soft: {
    board: '#c9d8de',
    cell: '#f7fbfb',
    cellEdge: '#e4eef0',
    sign: '#ffffff',
    lines: ['#b85a12', '#1f6fae', '#bf3350', '#26793f', '#80690a', '#7345b8', '#b33a8c', '#4b5560', '#0b7a78'],
    glow: 0.45,
    mark: '#20343f',
    bad: '#bf3350',
  },
  contrast: {
    board: '#000000',
    cell: '#ffffff',
    cellEdge: '#ffffff',
    sign: '#ffffff',
    lines: ['#a34700', '#00509e', '#b00020', '#00661f', '#6b5600', '#5b14a8', '#a3006e', '#000000', '#006b6b'],
    glow: 0,
    mark: '#000000',
    bad: '#b00020',
  },
};

/** Рисунок знака в круге радиуса r. */
export function drawSign(c: CanvasRenderingContext2D, sign: number, x: number, y: number, r: number): void {
  const polygon = (points: number, turn: number, inner = 1) => {
    const count = inner === 1 ? points : points * 2;
    for (let i = 0; i < count; i++) {
      const angle = turn + (i * 2 * Math.PI) / count;
      const far = i % 2 && inner !== 1 ? r * inner : r;
      c[i ? 'lineTo' : 'moveTo'](x + Math.cos(angle) * far, y + Math.sin(angle) * far);
    }
    c.closePath();
  };
  c.beginPath();
  switch (sign) {
    case 0: c.arc(x, y, r * 0.78, 0, Math.PI * 2); break;
    case 1: y += r * 0.14; polygon(3, -Math.PI / 2); break;
    case 2: c.rect(x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44); break;
    case 3: c.moveTo(x, y - r); c.lineTo(x + r * 0.72, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.72, y); c.closePath(); break;
    case 4: polygon(5, -Math.PI / 2, 0.42); break;
    case 5: {
      const [a, b] = [r * 0.3, r * 0.9];
      c.rect(x - a, y - b, a * 2, b * 2);
      c.rect(x - b, y - a, b - a, a * 2);
      c.rect(x + a, y - a, b - a, a * 2);
      break;
    }
    case 6: c.arc(x - r * 0.08, y, r * 0.88, 0.75, Math.PI * 2 - 0.75); c.arc(x + r * 0.42, y, r * 0.66, Math.PI * 2 - 1.1, 1.1, true); c.closePath(); break;
    case 7: c.arc(x, y, r * 0.86, 0, Math.PI * 2); c.arc(x, y, r * 0.44, 0, Math.PI * 2, true); break;
    default: {
      // Две волны друг над другом.
      for (const dy of [-0.42, 0.42]) {
        const w = r * 0.25;
        const at = (t: number) => [x + (t * 2 - 1) * r * 0.95, y + dy * r + Math.sin(t * Math.PI * 2) * r * 0.27] as const;
        for (let i = 0; i <= 12; i++) { const [px, py] = at(i / 12); c[i ? 'lineTo' : 'moveTo'](px, py - w * 0.75); }
        for (let i = 12; i >= 0; i--) { const [px, py] = at(i / 12); c.lineTo(px, py + w * 0.75); }
        c.closePath();
      }
    }
  }
  c.fill();
}
