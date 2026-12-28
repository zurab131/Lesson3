import type { EffectTheme } from '../state/settings';

/**
 * Мягкие спецэффекты поверх игры: с потопленного корабля слетает морская и латунная
 * пыль, а после победы блёстки на миг складываются в якорь.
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
  /** Куда прилететь и немного постоять, прежде чем рассеяться. */
  goal?: { x: number; y: number };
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

/** Морская пена, серебро и немного латуни. На светлом поле они темнее, иначе их не видно. */
const DUST: Record<EffectTheme, readonly string[]> = {
  dark: ['#dcebec', '#a9c8cd', '#f0cf98', '#d9b27a', '#c5d6d8'],
  light: ['#7c9499', '#9db3b5', '#b98a4a', '#5f7f88', '#c8ab78'],
  soft: ['#7fa9b0', '#a4c6ca', '#d99a72', '#e2bd8a', '#9fb7bb'],
};

/** Больше частиц слабый телефон плавно не покажет. */
const LIMIT = 260;
const FLAKES = 380;
/** Расстояние от глаза до поля, в клетках. */
const EYE = 7;
/** Если телефон не успевает, блёсток становится меньше. */
let quality = 1;
/** Доли полёта: когда «10» собрано и когда начинает рассеиваться. */
const GATHER = 0.3;
const STAY = 0.56;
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

export class Effects {
  readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d')!;
  private readonly foils: Foil[];
  private readonly shadow = shadowSprite();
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

  /** По готовым клеткам идёт волна, за ней слетает тонкая пыль. */
  wave(spots: readonly Spot[], cell: number): void {
    this.eye = cell * EYE;
    const from = spots.find((spot) => spot.delay === 0) ?? spots[0];
    if (!from) return;
    const each = Math.max(3, Math.min(9, Math.floor((150 * quality) / spots.length)));
    for (const { x, y, delay } of spots) {
      this.add(any(this.dust), {
        x, y,
        dy: -cell * 0.25, fall: cell * 0.7,
        from: cell * 0.7, to: cell * between(1.3, 1.8),
        start: delay + 40, life: between(800, 1150), spin: between(-0.7, 0.7), soft: true, alpha: 0.7,
      });
      for (let i = 0; i < each; i++) {
        const ahead = i % 3 === 0;
        this.fling(any(this.foils), {
          x: x + between(-0.42, 0.42) * cell,
          y: y + between(-0.42, 0.42) * cell,
          dx: between(-0.8, 0.8) * cell,
          dy: between(-1.1, 0.3) * cell,
          dz: cell * (ahead ? between(2.4, 4.6) : between(0.5, 2)),
          fall: cell * between(0.6, 1.6),
          eyeX: from.x,
          eyeY: from.y,
          size: cell * between(0.06, 0.13),
          start: delay + between(30, 200),
          life: between(900, 1500),
          shadow: i % 3 === 0,
        });
      }
    }
  }

  /** Победа: блёстки поднимаются с поля, складываются в якорь и рассеиваются. */
  anchor(left: number, top: number, width: number, height: number): void {
    const [x, y, r] = [left + width / 2, top + height / 2, Math.min(width, height) * 0.36];
    this.eye = r * 2.4;
    // Пыль прошлой волны уступает место: иначе якорю не хватит блёсток.
    this.particles = [];
    this.flakes = [];
    const goals: { x: number; y: number }[] = [];
    const dot = (dx: number, dy: number) => goals.push({ x: x + (dx + between(-0.03, 0.03)) * r, y: y + (dy + between(-0.03, 0.03)) * r });
    const spread = (count: number, place: (t: number, i: number) => void) => {
      const n = Math.round(count * quality);
      for (let i = 0; i < n; i++) place(i / n, i);
    };
    spread(52, (t) => dot(Math.cos(t * Math.PI * 2) * 0.17, -0.78 + Math.sin(t * Math.PI * 2) * 0.17));
    spread(84, (t, i) => dot((i % 2) * 0.1 - 0.05, -0.58 + t * 1.46));
    spread(40, (t, i) => dot(-0.36 + t * 0.72, -0.4 + (i % 2) * 0.09));
    // Лапы: дуга снизу и наконечники.
    spread(110, (t, i) => dot(Math.cos((0.08 + t * 0.84) * Math.PI) * (0.78 - (i % 2) * 0.1), 0.2 + Math.sin((0.08 + t * 0.84) * Math.PI) * (0.7 - (i % 2) * 0.1)));
    for (const side of [-1, 1]) spread(26, (t, i) => dot(side * (0.92 - t * 0.38), (i % 2 ? 0.44 : 0.16) + (i % 2 ? -0.02 : t * 0.2)));
    for (const goal of goals) {
      this.fling(any(this.foils), {
        x: left + Math.random() * width,
        y: top + Math.random() * height,
        goal,
        dx: (goal.x - x) * between(0.1, 0.7) + between(-0.2, 0.2) * r,
        dy: (goal.y - y) * between(0.1, 0.5) - between(0, 0.3) * r,
        dz: r * between(0.3, 1.5),
        fall: r * between(0.1, 0.5),
        eyeX: x,
        eyeY: y,
        size: r * between(0.026, 0.046),
        start: between(0, 160),
        life: between(2500, 2900),
        shadow: false,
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
    const { goal } = f;
    // С целью у полёта три части: прилететь, постоять, рассеяться. Без цели только последняя.
    const come = goal ? slow(Math.min(1, t / GATHER)) : 1;
    const leave = goal ? Math.max(0, (t - STAY) / (1 - STAY)) : t;
    const move = goal ? leave ** 1.6 : slow(t);
    const eye = this.eye;
    const lift = goal ? Math.sin(come * Math.PI) * eye * 0.22 : 0;
    const z = Math.min(f.dz * move + lift, eye * 0.86);
    // Чем ближе к глазу, тем крупнее и тем дальше от точки схода.
    const near = eye / (eye - z);
    const flatX = (goal ? f.x + (goal.x - f.x) * come : f.x) + f.dx * move;
    const flatY = (goal ? f.y + (goal.y - f.y) * come : f.y) + f.dy * move + f.fall * leave * leave;
    const x = (f.eyeX + (flatX - f.eyeX) * near) * this.scale;
    const y = (f.eyeY + (flatY - f.eyeY) * near) * this.scale;
    // Рисунок вдвое больше самой блёстки: вокруг неё место для сияния.
    const size = f.size * near * 2 * this.scale;
    // Мягкий фон: блёстки плавно проступают, никогда не бывают плотными и долго тают.
    const melt = goal ? leave ** 1.3 : t < 0.35 ? 0 : ((t - 0.35) / 0.65) ** 1.3;
    const fade = (goal ? 0.78 : 0.62) * Math.min(1, t * 7) * (1 - melt);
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
