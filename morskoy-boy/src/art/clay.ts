import { createRandom, randomBelow } from '../engine/prng';

/** Свет, основной цвет, тень. */
export type Tone = readonly [string, string, string];

/** Мягкий объём: матовые шары и подушки со светом сверху слева. */
export class Clay {
  readonly canvas = document.createElement('canvas');
  readonly context: CanvasRenderingContext2D;
  private readonly random;

  constructor(readonly width: number, readonly height: number, className: string) {
    // Очень большой холст рисуем чуть грубее, чтобы беречь память телефона.
    const scale = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4_000_000 / (width * height)));
    this.canvas.width = Math.ceil(width * scale);
    this.canvas.height = Math.ceil(height * scale);
    this.canvas.className = `${className} clay`;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.context = this.canvas.getContext('2d')!;
    this.context.scale(this.canvas.width / width, this.canvas.height / height);
    this.random = createRandom(className);
  }

  pick(from: number, to: number): number {
    return from + (randomBelow(this.random, 1000) / 1000) * (to - from);
  }

  /** Мягкая тень под тем, что нарисует draw. */
  shaded(color: string, blur: number, draw: () => void): void {
    const c = this.context;
    c.save();
    c.shadowColor = color;
    c.shadowBlur = blur * 2;
    c.shadowOffsetY = blur;
    draw();
    c.restore();
  }

  vertical(top: number, bottom: number, colors: readonly string[]): CanvasGradient {
    const gradient = this.context.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }

  fill(colors: readonly string[], bottom = this.height): void {
    this.context.fillStyle = this.vertical(0, bottom, colors);
    this.context.fillRect(0, 0, this.width, this.height);
  }

  ball(x: number, y: number, r: number, [light, base, dark]: Tone): void {
    const c = this.context;
    const gradient = c.createRadialGradient(x - r * 0.35, y - r * 0.45, 0, x, y, r * 1.1);
    gradient.addColorStop(0, light);
    gradient.addColorStop(0.55, base);
    gradient.addColorStop(1, dark);
    c.fillStyle = gradient;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  /** Сияние без края. */
  glow(x: number, y: number, r: number, color: string, alpha: number): void {
    const c = this.context;
    const gradient = c.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, `${color}00`);
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = gradient;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  slab(x: number, y: number, w: number, h: number, r: number, tone: Tone): void {
    const c = this.context;
    c.fillStyle = this.vertical(y, y + h, tone);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.fill();
  }

  stars(count: number, height: number): void {
    for (let i = 0; i < count; i++) {
      const [x, y] = [this.pick(0, this.width), this.pick(0, height)];
      const r = this.pick(0.7, 1.7);
      if (i % 5 === 0) this.glow(x, y, r * 6, '#ffe9b8', 0.5);
      this.context.fillStyle = i % 3 ? '#b9c3f2' : '#fff3cf';
      this.context.beginPath();
      this.context.arc(x, y, r, 0, Math.PI * 2);
      this.context.fill();
    }
  }
}
