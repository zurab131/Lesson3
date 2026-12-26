/** Поля больше этого не обязаны помещаться на экран целиком. */
export const FITS = { width: 9, height: 12 };
const FRAME = 4;
/** Сколько поле видно целиком, прежде чем приблизиться. */
const LOOK_MS = 1200;
const ZOOM_MS = 850;

/**
 * Окно, через которое видно поле. Обычное поле помещается целиком. Большое показывается
 * клетками обычного размера, и его двигают пальцем: это родная прокрутка телефона, поэтому
 * она плавная, с разгоном, и сама отличает движение от нажатия.
 * Вид целиком — то же поле, уменьшенное целиком.
 */
export class Viewport {
  private overview = false;
  private moving = false;
  private timers: number[] = [];

  constructor(
    readonly stage: HTMLElement,
    private readonly board: HTMLElement,
    private readonly columns: number,
    private readonly rows: number,
    private readonly calm: boolean,
    /** Вид сменился: целиком или крупно. */
    private readonly onChange: () => void,
  ) {}

  /** Обёртка поля, которая и прокручивается. */
  private get field(): HTMLElement {
    return this.board.parentElement!;
  }

  /** Поле не помещается на экран клетками обычного размера. */
  get isWide(): boolean {
    return this.stage.classList.contains('wide');
  }

  get isOverview(): boolean {
    return this.overview;
  }

  /** Пока поле приближается, клетки едут под пальцем, и нажатия не считаются. */
  get isMoving(): boolean {
    return this.moving;
  }

  /** Клетка занимает целое число пикселей, поэтому сетка ровная на любом экране. */
  fit(): void {
    const { stage, columns, rows } = this;
    const [w, h] = [stage.clientWidth, stage.clientHeight];
    if (w === 0 || h === 0) return;
    const whole = Math.min((w - FRAME) / columns, (h - FRAME) / rows, 64);
    // Обычный размер — тот же, что на поле из девяти столбцов при любом повороте телефона.
    const usual = Math.min(64, (Math.min(w, window.innerWidth, window.innerHeight) - FRAME) / FITS.width);
    const wide = (columns > FITS.width || rows > FITS.height) && whole < Math.floor(usual);
    const middle = this.isWide ? this.middle() : null;
    stage.classList.toggle('wide', wide);
    stage.style.setProperty('--cell', `${Math.max(Math.floor(wide ? usual : whole), 16)}px`);
    if (!wide) {
      this.stop();
      this.overview = false;
      this.field.style.margin = this.board.style.transform = '';
      return;
    }
    const gap = (room: number, size: number) => Math.max(0, Math.floor((room - size) / 2));
    this.field.style.margin = `${gap(h, this.board.offsetHeight)}px ${gap(w, this.board.offsetWidth)}px`;
    if (middle) this.center(middle.x, middle.y);
    if (this.overview) this.shrink();
  }

  /** Начало уровня: сначала всё поле, потом приближение к клетке cell. */
  introduce(cell: number): void {
    if (!this.isWide) return;
    this.setOverview(true);
    this.shrink();
    this.timers.push(window.setTimeout(() => this.zoomTo([cell]), LOOK_MS));
  }

  showAll(): void {
    if (!this.isWide || this.overview) return;
    this.stop();
    this.setOverview(true);
    this.glide(() => this.shrink());
  }

  /** Приближает поле к клеткам. */
  zoomTo(cells: readonly number[]): void {
    if (!this.isWide) return;
    this.stop();
    const { x, y } = this.spot(cells);
    this.center(x, y);
    if (this.overview) this.shrink();
    this.setOverview(false);
    this.glide(() => (this.board.style.transform = 'none'));
  }

  /** Сразу, без приближения. */
  jumpTo(cells: readonly number[]): void {
    const { x, y } = this.spot(cells);
    this.center(x, y);
  }

  /** Двигает поле, если хотя бы одной из клеток не видно. */
  reveal(cells: readonly number[]): void {
    if (!this.isWide || cells.length === 0) return;
    if (this.overview) {
      this.zoomTo(cells);
      return;
    }
    const { scrollLeft: left, scrollTop: top, clientWidth: w, clientHeight: h } = this.stage;
    const size = this.cellSize;
    const visible = cells.every((cell) => {
      const { x, y } = this.spot([cell]);
      return x - size / 2 >= left && x + size / 2 <= left + w && y - size / 2 >= top && y + size / 2 <= top + h;
    });
    if (visible) return;
    const { x, y } = this.spot(cells);
    this.stage.scrollTo({ left: x - w / 2, top: y - h / 2, behavior: this.calm ? 'auto' : 'smooth' });
  }

  stop(): void {
    this.timers.forEach((timer) => window.clearTimeout(timer));
    this.timers = [];
    this.moving = false;
    this.stage.classList.remove('gliding');
    this.board.style.transition = '';
  }

  private setOverview(value: boolean): void {
    this.overview = value;
    this.stage.classList.toggle('overview', value);
    this.onChange();
  }

  private get cellSize(): number {
    return (this.board.offsetWidth - FRAME) / this.columns;
  }

  /** Середина группы клеток внутри прокручиваемой области. */
  private spot(cells: readonly number[]): { x: number; y: number } {
    const xs = cells.map((cell) => cell % this.columns);
    const ys = cells.map((cell) => Math.floor(cell / this.columns));
    const middle = (list: number[]) => (Math.min(...list) + Math.max(...list) + 1) / 2;
    return {
      x: this.field.offsetLeft + FRAME / 2 + middle(xs) * this.cellSize,
      y: this.field.offsetTop + FRAME / 2 + middle(ys) * this.cellSize,
    };
  }

  /** Что сейчас посередине экрана. */
  private middle(): { x: number; y: number } {
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = this.stage;
    return { x: scrollLeft + clientWidth / 2, y: scrollTop + clientHeight / 2 };
  }

  private center(x: number, y: number): void {
    this.stage.scrollLeft = x - this.stage.clientWidth / 2;
    this.stage.scrollTop = y - this.stage.clientHeight / 2;
  }

  /** Уменьшает поле так, чтобы оно стояло посередине экрана целиком. */
  private shrink(): void {
    const { stage, board } = this;
    const scale = Math.min(1, (stage.clientWidth - FRAME) / board.offsetWidth, (stage.clientHeight - FRAME) / board.offsetHeight);
    const { x, y } = this.middle();
    const left = x - (board.offsetWidth * scale) / 2 - this.field.offsetLeft;
    const top = y - (board.offsetHeight * scale) / 2 - this.field.offsetTop;
    board.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
  }

  private glide(change: () => void): void {
    if (this.calm) {
      change();
      return;
    }
    void this.board.offsetWidth;
    this.moving = true;
    this.stage.classList.add('gliding');
    this.board.style.transition = `transform ${ZOOM_MS}ms cubic-bezier(0.45, 0, 0.2, 1)`;
    change();
    this.timers.push(window.setTimeout(() => this.stop(), ZOOM_MS));
  }
}
