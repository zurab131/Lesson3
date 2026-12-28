import type { EffectTheme } from '../state/settings';

/**
 * Мягкие спецэффекты поверх игры: щепотка блёсток над открытой буквой и тёплые искры
 * вокруг рисунка, когда слово угадано. Блёстки летят в перспективе: в стороны и на игрока.
 * Холст живёт только пока есть что рисовать, касаниям не мешает.
 */
export interface Spot {
  x: number;
  y: number;
  /** Через сколько миллисекунд очередь дойдёт до этого места. */
  delay: number;
}

interface Particle {
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  /** На сколько пикселей улетит, постепенно замедляясь. */
  dx: number;
  dy: number;
  /** На сколько опустится (или поднимется, если меньше нуля) к концу. */
  fall: number;
  from: number;
  to: number;
  start: number;
  life: number;
  spin: number;
  alpha: number;
  /** Проявляется плавно, а не сразу. */
  soft: boolean;
}

/** Кусочек фольги в объёме. Экран — плоскость z = 0, к игроку z растёт. */
interface Flake {
  /** Рисунки одной блёстки при разном наклоне к свету. */
  foil: Foil;
  x: number;
  y: number;
  dx: number;
  dy: number;
  dz: number;
  fall: number;
  /** Точка схода: от неё всё разлетается при приближении. */
  eyeX: number;
  eyeY: number;
  size: number;
  start: number;
  life: number;
  /** Начальный поворот и скорость кувыркания. */
  turn: number;
  tumble: number;
  spin: number;
}

interface Foil {
  dark: HTMLCanvasElement;
  plain: HTMLCanvasElement;
  bright: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  /** Та же блёстка вблизи, не в фокусе. */
  near: HTMLCanvasElement;
}

/** Тёплый вечерний свет и немного светлячков. На светлом фоне искры темнее, иначе их не видно. */
const DUST: Record<EffectTheme, readonly string[]> = {
  dark: ['#ffe2a6', '#ffc873', '#ffb08a', '#e9f09a', '#f6e8cc'],
  light: ['#d9a02c', '#d97a48', '#6f9a3c', '#c9596e', '#c4a65a'],
  soft: ['#e0a95a', '#d98f86', '#a78bc9', '#9dbd6a', '#d9b98f'],
};

/** Больше частиц слабый телефон плавно не покажет. */
const LIMIT = 260;
const FLAKES = 380;
/** Расстояние от глаза до экрана, в размерах вспышки. */
const EYE = 7;
/** Если телефон не успевает, блёсток становится меньше. */
let quality = 1;
const slow = (t: number) => 1 - (1 - t) ** 3;
const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const between = (a: number, b: number) => a + Math.random() * (b - a);

function sprite(size: number, draw: (c: CanvasRenderingContext2D, r: number) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size / 2);
  return canvas;
}

function radial(c: CanvasRenderingContext2D, r: number, stops: readonly (readonly [number, string])[], shift = 0): void {
  const gradient = c.createRadialGradient(r - r * shift, r - r * shift * 1.2, 0, r, r, r);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  c.fillStyle = gradient;
  c.fillRect(0, 0, r * 2, r * 2);
}

function hexagon(c: CanvasRenderingContext2D, x: number, y: number, size: number, turn = 0): void {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = turn + (i * Math.PI) / 3;
    c.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
  }
  c.closePath();
}

/** Шестигранная блёстка: tint затемняет или высветляет фольгу. */
const flakeSprite = (color: string, tint: string, halo: boolean) =>
  sprite(64, (c, r) => {
    if (halo) radial(c, r, [[0, '#ffffff70'], [0.45, '#ffffff38'], [1, '#ffffff00']]);
    hexagon(c, r, r, r * 0.5);
    c.fillStyle = color;
    c.fill();
    c.fillStyle = tint;
    c.fill();
    // Фаска: верхний край светлый, нижний тёмный. Так кусочек кажется толстым.
    const edge = c.createLinearGradient(0, r * 0.5, 0, r * 1.5);
    edge.addColorStop(0, '#ffffffe0');
    edge.addColorStop(0.5, '#ffffff00');
    edge.addColorStop(1, '#1c264438');
    c.lineWidth = r * 0.12;
    c.strokeStyle = edge;
    c.stroke();
  });

/** Размывает рисунок, уменьшая и снова увеличивая его. */
const blurred = (image: HTMLCanvasElement) => {
  const small = sprite(9, (c) => c.drawImage(image, 0, 0, 9, 9));
  return sprite(64, (c) => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(small, 0, 0, 64, 64);
  });
};

const foilOf = (color: string): Foil => {
  const bright = flakeSprite(color, '#ffffff8c', false);
  return {
    dark: flakeSprite(color, '#2a386030', false),
    plain: flakeSprite(color, '#ffffff00', false),
    bright,
    flash: flakeSprite(color, '#ffffffa8', true),
    near: blurred(bright),
  };
};

/** Щепотка самых мелких блёсток: много крупинок в одном рисунке, чтобы телефону было легко. */
const dustSprite = (colors: readonly string[]) =>
  sprite(128, (c, r) => {
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const far = Math.sqrt(Math.random()) * r * 0.9;
      hexagon(c, r + Math.cos(angle) * far, r + Math.sin(angle) * far, between(1.4, 3.6), angle);
      c.fillStyle = any(colors);
      c.fill();
    }
  });

export class Effects {
  readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d')!;
  private readonly foils: Foil[];
  private readonly dust: HTMLCanvasElement[];
  private particles: Particle[] = [];
  private flakes: Flake[] = [];
  private last = 0;
  private pace = 16;
  private frame = 0;
  private scale = 1;
  /** Расстояние до глаза в пикселях. */
  private eye = 300;

  constructor(private readonly host: HTMLElement, theme: EffectTheme) {
    this.canvas.className = 'effects';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.foils = DUST[theme].map(foilOf);
    this.dust = Array.from({ length: 6 }, () => dustSprite(DUST[theme]));
    host.append(this.canvas);
  }

  /** Из каждого места поднимается щепотка искр и медленно оседает. */
  sparkle(spots: readonly Spot[], size: number): void {
    this.eye = size * EYE;
    const each = Math.max(5, Math.min(18, Math.floor((150 * quality) / spots.length)));
    for (const { x, y, delay } of spots) {
      this.add(any(this.dust), {
        x, y,
        dy: -size * 0.25, fall: size * 0.7,
        from: size * 0.7, to: size * between(1.3, 1.8),
        start: delay + 40, life: between(800, 1150), spin: between(-0.7, 0.7), soft: true, alpha: 0.7,
      });
      for (let i = 0; i < each; i++) {
        const ahead = i % 3 === 0;
        this.fling(any(this.foils), {
          x: x + between(-0.42, 0.42) * size,
          y: y + between(-0.42, 0.42) * size,
          dx: between(-0.8, 0.8) * size,
          dy: between(-1.1, 0.3) * size,
          dz: size * (ahead ? between(2.4, 4.6) : between(0.5, 2)),
          fall: size * between(0.6, 1.6),
          eyeX: x,
          eyeY: y,
          size: size * between(0.05, 0.11),
          start: delay + between(30, 200),
          life: between(900, 1500),
        });
      }
    }
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.particles = [];
    this.flakes = [];
    this.canvas.remove();
  }

  private add(image: HTMLCanvasElement, change: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'from' | 'to' | 'life'>): void {
    if (this.particles.length >= LIMIT) return;
    const { start = 0 } = change;
    this.particles.push({
      dx: 0, dy: 0, fall: 0, spin: 0, alpha: 1, soft: false,
      ...change,
      sprite: image,
      start: performance.now() + start,
    });
    this.wake();
  }

  private fling(foil: Foil, flake: Omit<Flake, 'foil' | 'turn' | 'tumble' | 'spin'>): void {
    if (this.flakes.length >= FLAKES) return;
    this.flakes.push({
      ...flake,
      foil,
      start: performance.now() + flake.start,
      turn: Math.random() * Math.PI * 2,
      tumble: between(7, 17) * (Math.random() < 0.5 ? -1 : 1),
      spin: between(-3, 3),
    });
    this.wake();
  }

  private wake(): void {
    if (this.frame) return;
    this.last = 0;
    this.scale = Math.min(1.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.ceil(this.host.clientWidth * this.scale);
    this.canvas.height = Math.ceil(this.host.clientHeight * this.scale);
    this.frame = requestAnimationFrame(this.draw);
  }

  private readonly draw = (): void => {
    const c = this.context;
    const now = performance.now();
    if (this.last > 0) {
      this.pace += (Math.min(100, now - this.last) - this.pace) * 0.08;
      if (this.pace > 22 && quality > 0.35) {
        quality = Math.max(0.35, quality * 0.8);
        this.pace = 17;
      }
    }
    this.last = now;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.particles = this.particles.filter((p) => now < p.start + p.life);
    for (const p of this.particles) {
      const t = (now - p.start) / p.life;
      if (t < 0) continue;
      const move = slow(t);
      const size = (p.from + (p.to - p.from) * (p.to > p.from ? move : t * t)) * this.scale;
      const x = (p.x + p.dx * move) * this.scale;
      const y = (p.y + p.dy * move + p.fall * t * t) * this.scale;
      const fade = (t < 0.45 ? 1 : 1 - ((t - 0.45) / 0.55) ** 1.5) * (p.soft ? Math.min(1, t * 5) : 1);
      c.globalAlpha = Math.max(0, p.alpha * fade);
      const angle = p.spin * t;
      c.setTransform(Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), x, y);
      c.drawImage(p.sprite, -size / 2, -size / 2, size, size);
    }
    this.flakes = this.flakes.filter((f) => now < f.start + f.life);
    for (const f of this.flakes) this.drawFlake(c, f, (now - f.start) / f.life);
    this.frame = this.particles.length + this.flakes.length > 0 ? requestAnimationFrame(this.draw) : 0;
  };

  private drawFlake(c: CanvasRenderingContext2D, f: Flake, t: number): void {
    if (t < 0) return;
    const move = slow(t);
    const eye = this.eye;
    const z = Math.min(f.dz * move, eye * 0.86);
    // Чем ближе к глазу, тем крупнее и тем дальше от точки схода.
    const near = eye / (eye - z);
    const flatX = f.x + f.dx * move;
    const flatY = f.y + f.dy * move + f.fall * t * t;
    const x = (f.eyeX + (flatX - f.eyeX) * near) * this.scale;
    const y = (f.eyeY + (flatY - f.eyeY) * near) * this.scale;
    // Рисунок вдвое больше самой блёстки: вокруг неё место для сияния.
    const size = f.size * near * 2 * this.scale;
    // Мягкий фон: блёстки плавно проступают, никогда не бывают плотными и долго тают.
    const melt = t < 0.35 ? 0 : ((t - 0.35) / 0.65) ** 1.3;
    const fade = 0.62 * Math.min(1, t * 7) * (1 - melt);
    if (fade <= 0) return;


    const turn = f.turn + f.tumble * t;
    const light = Math.cos(turn - 0.5);
    const { foil } = f;
    let image = light > 0.86 ? foil.flash : light > 0.45 ? foil.bright : light > -0.3 ? foil.plain : foil.dark;
    let alpha = fade;
    if (near > 2.3) {
      image = foil.near;
      alpha *= Math.max(0.25, 1 - (near - 2.3) / 3) * 0.6;
    }
    const flat = image === foil.flash ? 1 : Math.max(0.2, Math.abs(Math.cos(turn)));
    // Поймав свет, блёстка сияет шире себя.
    const wide = image === foil.flash ? size * 1.2 : size;
    const angle = f.spin * t + f.turn;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    c.globalAlpha = alpha;
    c.setTransform(cos, sin, -sin * flat, cos * flat, x, y);
    c.drawImage(image, -wide / 2, -wide / 2, wide, wide);
  }
}
