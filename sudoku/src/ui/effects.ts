import type { EffectTheme } from '../state/settings';

/**
 * Объёмные спецэффекты поверх игры: клетки рассыпаются серебряными блёстками, мина взрывается
 * белым облаком, победа отмечается дождём цветных блёсток.
 * Блёстки летят в перспективе: в стороны и вперёд, на игрока.
 * Холст живёт только пока есть что рисовать, касаниям не мешает.
 */
export interface Spot {
  x: number;
  y: number;
  /** Через сколько миллисекунд волна дойдёт до клетки. */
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
  shadow: boolean;
}

interface Foil {
  dark: HTMLCanvasElement;
  plain: HTMLCanvasElement;
  bright: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  /** Та же блёстка вблизи, не в фокусе. */
  near: HTMLCanvasElement;
}

const LOOKS = {
  dark: {
    // Облако при луне: свет, основной цвет, тень. Чисто белое ночью слепит.
    puffs: [
      ['#dfe6f5', '#bcc7e2', '#7f8cb4'],
      ['#d9e1f2', '#b3bfdd', '#7683ad'],
      ['#e4eaf7', '#c5cfe7', '#8a97bd'],
    ],
    plate: ['#eef2fa', '#b9c5de', '#8494ba'],
    silver: ['#f2f6ff', '#dfe7f6', '#cdd8ee', '#c2cfea'],
    sparks: ['#ffe9a8', '#b8f0ff', '#ffc4ea', '#cdbcff', '#b9ffdf'],
    flash: '#ffffff',
    ring: '#e6ecf8',
  },
  soft: {
    // На светлом поле тень и серебро темнее, иначе белое на белом не видно.
    puffs: [
      ['#ffffff', '#f6f8fc', '#a9b3ca'],
      ['#ffffff', '#eef1f8', '#9da8c2'],
      ['#ffffff', '#fbfcfe', '#b6bfd3'],
    ],
    plate: ['#ffffff', '#dce2ec', '#b4bfd2'],
    silver: ['#d5dcea', '#c0cadd', '#aebbd3', '#e6ebf4'],
    sparks: ['#ff6f9c', '#ffb02e', '#35c48d', '#4f9df5', '#a06cf0'],
    flash: '#ffffff',
    ring: '#ffffff',
  },
  // Пиксельные «Раскопки»: прошлое в картинке, будущее в эффектах.
  light: {
    puffs: [
      ['#ffffff', '#f8f8f8', '#a8adb8'],
      ['#ffffff', '#f1f2f5', '#9ba2b0'],
      ['#ffffff', '#fcfcfc', '#b5bac4'],
    ],
    plate: ['#fbfcfd', '#d3d9e2', '#aab3c1'],
    silver: ['#d2d8e2', '#bcc5d3', '#aab5c7', '#e6eaf0'],
    sparks: ['#d9553a', '#e8a21c', '#2f9e6e', '#3a86c8', '#8a5cc4'],
    flash: '#ffffff',
    ring: '#ffffff',
  },
} as const satisfies Record<EffectTheme, unknown>;

/** Больше частиц слабый телефон плавно не покажет. */
const LIMIT = 260;
const FLAKES = 380;
/** Расстояние от глаза до поля, в клетках. */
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

/** Матовый клубок без блика: ровный цвет, рассеянный свет сверху и мягкая тень снизу. */
const puffSprite = ([light, base, shade]: readonly [string, string, string]) =>
  sprite(160, (c, r) => {
    radial(c, r, [[0, base], [0.66, base], [0.85, `${base}90`], [1, `${base}00`]]);
    c.globalCompositeOperation = 'source-atop';
    const paint = (x: number, y: number, size: number, color: string) => {
      const gradient = c.createRadialGradient(x, y, 0, x, y, size);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, `${color}00`);
      c.fillStyle = gradient;
      c.fillRect(0, 0, r * 2, r * 2);
    };
    paint(r * 1.35, r * 1.75, r * 1.25, shade);
    paint(r * 0.72, r * 0.6, r * 1.2, light);
  });

const glowSprite = (color: string) =>
  sprite(128, (c, r) => radial(c, r, [[0, color], [0.35, `${color}90`], [1, `${color}00`]]));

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

const shadowSprite = () => sprite(48, (c, r) => radial(c, r, [[0, '#0a103070'], [0.4, '#0a103048'], [1, '#0a103000']]));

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

/** Клетка, ставшая серебряной за миг до того, как рассыпаться. */
const plateSprite = (colors: readonly string[], round: number) =>
  sprite(96, (c, r) => {
    const gradient = c.createLinearGradient(0, 0, r * 2, r * 2);
    gradient.addColorStop(0, colors[0]!);
    gradient.addColorStop(0.5, colors[1]!);
    gradient.addColorStop(1, colors[2]!);
    c.fillStyle = gradient;
    const [a, b, k] = [3, r * 2 - 3, r * 2 * round];
    c.beginPath();
    c.moveTo(a + k, a);
    c.arcTo(b, a, b, b, k);
    c.arcTo(b, b, a, b, k);
    c.arcTo(a, b, a, a, k);
    c.arcTo(a, a, b, a, k);
    c.fill();
  });

const ringSprite = (color: string) =>
  sprite(256, (c, r) => radial(c, r, [[0, `${color}00`], [0.62, `${color}00`], [0.86, `${color}b0`], [1, `${color}00`]]));

export class Effects {
  readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d')!;
  private readonly puffs: HTMLCanvasElement[];
  private readonly silver: Foil[];
  private readonly colors: Foil[];
  private readonly shadow = shadowSprite();
  private readonly dust: HTMLCanvasElement[];
  private readonly plate: HTMLCanvasElement;
  private readonly flash: HTMLCanvasElement;
  private readonly ring: HTMLCanvasElement;
  private particles: Particle[] = [];
  private flakes: Flake[] = [];
  private last = 0;
  private pace = 16;
  private frame = 0;
  private scale = 1;
  /** Расстояние до глаза в пикселях. */
  private eye = 300;

  constructor(private readonly host: HTMLElement, theme: EffectTheme) {
    const look = LOOKS[theme];
    this.canvas.className = 'effects';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.puffs = look.puffs.map(puffSprite);
    this.silver = look.silver.map(foilOf);
    this.colors = look.sparks.map(foilOf);
    this.dust = Array.from({ length: 6 }, () => dustSprite(look.silver));
    this.plate = plateSprite(look.plate, theme === 'light' ? 0.14 : 0.28);
    this.flash = glowSprite(look.flash);
    this.ring = ringSprite(look.ring);
    host.append(this.canvas);
  }

  /** Клетки по волне вспыхивают серебром и разлетаются блёстками в стороны и на игрока. */
  reveal(spots: readonly Spot[], cell: number): void {
    this.eye = cell * EYE;
    const from = spots.find((spot) => spot.delay === 0) ?? spots[0];
    if (!from) return;
    const each = spots.length === 1 ? 14 : Math.max(4, Math.min(9, Math.floor((FLAKES * quality) / spots.length)));
    for (const { x, y, delay } of spots) {
      const far = Math.hypot(x - from.x, y - from.y) || 1;
      const windX = ((x - from.x) / far) * cell * 0.4;
      const windY = ((y - from.y) / far) * cell * 0.4;
      this.add(this.plate, { x, y, from: cell, to: cell * 0.8, start: delay, life: 340, alpha: 0.34, soft: true });
      this.add(any(this.dust), {
        x, y,
        dx: windX, dy: windY - cell * 0.2, fall: cell * 0.4,
        from: cell * 0.8, to: cell * between(1.7, 2.4),
        start: delay + 70, life: between(700, 1000), spin: between(-0.9, 0.9), soft: true,
      });
      for (let i = 0; i < each; i++) {
        // Каждая третья летит прямо на игрока, остальные больше в стороны.
        const ahead = i % 3 === 0;
        this.fling(any(this.silver), {
          x: x + between(-0.42, 0.42) * cell,
          y: y + between(-0.42, 0.42) * cell,
          dx: windX + between(-0.9, 0.9) * cell,
          dy: windY + between(-1, 0.7) * cell,
          dz: cell * (ahead ? between(3, 5.6) : between(0.6, 2.6)),
          fall: cell * between(0.4, 1.3),
          eyeX: from.x,
          eyeY: from.y,
          size: cell * between(0.06, 0.15),
          start: delay + between(60, 200),
          life: between(900, 1500),
          shadow: i % 3 === 0,
        });
      }
    }
    if (spots.length > 3) {
      this.add(this.ring, { x: from.x, y: from.y, from: cell * 0.6, to: cell * 7, life: 1000, alpha: 0.16, soft: true });
    }
  }

  /** Облачный взрыв: вспышка, кольцо, полупрозрачные белые клубы и серебряные блёстки во все стороны. */
  explode(x: number, y: number, cell: number): void {
    this.eye = cell * EYE;
    this.particles = [];
    this.flakes = [];
    this.add(this.flash, { x, y, from: cell, to: cell * 7, life: 1100, alpha: 0.2, soft: true });
    this.add(this.ring, { x, y, from: cell * 0.5, to: cell * 8.5, start: 60, life: 1400, alpha: 0.22, soft: true });
    const rings = [
      { count: 11, reach: 1.75, size: 1.65, start: 0 },
      { count: 8, reach: 1.1, size: 1.9, start: 70 },
      { count: 5, reach: 0.4, size: 2, start: 140 },
    ];
    for (const { count, reach, size, start } of rings) {
      for (let i = 0; i < count; i++) {
        const angle = ((i + between(-0.2, 0.2)) / count) * Math.PI * 2;
        const far = reach * between(0.85, 1.2) * cell;
        this.add(this.puffs[i % this.puffs.length]!, {
          x,
          y,
          dx: Math.cos(angle) * far,
          dy: Math.sin(angle) * far * 0.9,
          fall: -cell * between(0.35, 0.8),
          from: cell * 0.5,
          to: cell * size * between(0.85, 1.15),
          start: start + between(0, 60),
          life: between(1500, 2100),
          spin: 0,
          alpha: 0.46,
          soft: true,
        });
      }
    }
    // Несколько клубов наплывают на игрока: растут, светлеют и тают раньше остальных.
    for (let i = 0; i < 5; i++) {
      const angle = ((i + Math.random()) / 5) * Math.PI * 2;
      this.add(this.puffs[i % this.puffs.length]!, {
        x, y,
        dx: Math.cos(angle) * cell * 2, dy: Math.sin(angle) * cell * 1.7, fall: -cell * 0.6,
        from: cell * 0.8, to: cell * between(3, 4), start: 160 + i * 35, life: 1250, alpha: 0.12, soft: true,
      });
    }
    const count = Math.round(210 * quality);
    for (let i = 0; i < count; i++) {
      // Равномерно по полусфере, обращённой к игроку.
      const angle = Math.random() * Math.PI * 2;
      const lift = Math.random() ** 0.8;
      const side = Math.sqrt(1 - lift * lift);
      const reach = cell * between(2.4, 6.2);
      this.fling(any(this.silver), {
        x, y,
        dx: Math.cos(angle) * side * reach,
        dy: Math.sin(angle) * side * reach,
        dz: lift * reach,
        fall: cell * between(0.6, 2),
        eyeX: x,
        eyeY: y,
        size: cell * between(0.07, 0.18),
        start: between(20, 190),
        life: between(1300, 2300),
        shadow: i % 3 === 0,
      });
    }
  }

  /** Лёгкое облачко под поставленным флагом. */
  flag(x: number, y: number, cell: number): void {
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      this.add(this.puffs[i % this.puffs.length]!, {
        x,
        y: y + cell * 0.2,
        dx: Math.cos(angle) * cell * 0.62,
        dy: Math.sin(angle) * cell * 0.42,
        from: cell * 0.36,
        to: cell * 0.12,
        life: 480,
        alpha: 0.8,
      });
    }
  }

  /** Победа: цветные блёстки взлетают над всем полем и летят на игрока. */
  win(left: number, top: number, width: number, height: number, cell: number): void {
    this.eye = cell * EYE;
    const count = Math.round(210 * quality);
    for (let i = 0; i < count; i++) {
      this.fling(any(i % 4 === 0 ? this.silver : this.colors), {
        x: left + Math.random() * width,
        y: top + height * between(0.2, 1),
        dx: between(-1.2, 1.2) * cell,
        dy: -between(0.8, 3.2) * cell,
        dz: cell * between(0.5, 5.4),
        fall: cell * between(1.5, 3.5),
        eyeX: left + width / 2,
        eyeY: top + height / 2,
        size: cell * between(0.09, 0.2),
        start: between(0, 800),
        life: between(1400, 2200),
        shadow: i % 3 === 0,
      });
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
    const fade = 0.62 * Math.min(1, t * 7) * (t < 0.35 ? 1 : 1 - ((t - 0.35) / 0.65) ** 1.3);
    if (fade <= 0) return;

    if (f.shadow && z < eye * 0.6) {
      const drop = z * 0.35;
      const spread = size * (0.8 + z / eye);
      c.globalAlpha = fade * 0.5 * (1 - z / (eye * 0.6));
      c.setTransform(1, 0, 0, 1, (flatX + drop * 0.5) * this.scale, (flatY + drop) * this.scale);
      c.drawImage(this.shadow, -spread / 2, -spread / 2, spread, spread);
    }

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
