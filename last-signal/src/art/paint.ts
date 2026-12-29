import { createRandom, randomBelow } from '../engine/prng';

/** Холст из крупных пикселей. Все рисунки игры создаются кодом, готовых картинок нет. */
export class Paint {
  readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly random;

  constructor(readonly width: number, readonly height: number, seed = 'art') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.context = this.canvas.getContext('2d')!;
    this.random = createRandom(seed);
  }

  /** Случайное целое от from до to, не включая to. Повторяется при каждом рисовании. */
  pick(from: number, to: number): number {
    return Math.floor(from) + randomBelow(this.random, Math.max(1, Math.floor(to - from)));
  }

  rect(x: number, y: number, w: number, h: number, color: string): void {
    this.context.fillStyle = color;
    this.context.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  disc(cx: number, cy: number, r: number, color: string): void {
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(Math.max(0, r * r + r * 0.6 - y * y)));
      this.rect(cx - w, cy + y, 2 * w + 1, 1, color);
    }
  }

  /** Рисунок из строк: каждому символу свой цвет, точка прозрачна. */
  sprite(x: number, y: number, rows: readonly string[], colors: Record<string, string>): void {
    rows.forEach((row, dy) =>
      [...row].forEach((symbol, dx) => colors[symbol] && this.rect(x + dx, y + dy, 1, 1, colors[symbol]!)),
    );
  }

  /** Полосы неба с шахматной границей. */
  sky(height: number, colors: readonly string[]): void {
    colors.forEach((color, i) => {
      const top = Math.round((height * i) / colors.length);
      this.rect(0, top, this.width, Math.ceil(height / colors.length) + 1, color);
      if (i > 0) for (let x = i % 2; x < this.width; x += 2) this.rect(x, top - 1, 1, 1, color);
    });
  }

  /** Волнистый край: всё ниже заливается цветом. */
  hills(y: number, swell: number, period: number, phase: number, color: string, bottom = this.height): void {
    for (let x = 0; x < this.width; x++) {
      const wave = Math.sin(x / period + phase) + Math.sin((x / period) * 2.3 + phase) * 0.35;
      const top = Math.round(y + wave * swell);
      this.rect(x, top, 1, bottom - top, color);
    }
  }

  cloud(x: number, y: number, w: number, color: string): void {
    this.rect(x, y, w, 2, color);
    this.rect(x + w * 0.2, y - 2, w * 0.5, 2, color);
  }

  cutOut(x: number, y: number, w: number, h: number): void {
    this.context.clearRect(x, y, w, h);
  }
}
