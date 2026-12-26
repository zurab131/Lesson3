export const MOVE_TOLERANCE_PX = 10;

export interface GestureHandlers {
  tap(cell: number): void;
  longPress(cell: number): void;
  holdMs: number;
}

interface Press {
  pointerId: number;
  cell: number;
  element: HTMLElement;
  x: number;
  y: number;
  timer: number;
}

/**
 * Один обработчик на всё поле. Одно касание даёт не более одного действия:
 * после долгого нажатия, сдвига или второго пальца отпускание ничего не делает.
 */
export function attachGestures(board: HTMLElement, handlers: GestureHandlers): () => void {
  let press: Press | null = null;
  let lastPointerAt = -Infinity;
  const fingers = new Set<number>();

  const cellOf = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>('[data-cell]') : null;

  const cancel = () => {
    if (!press) return;
    clearTimeout(press.timer);
    press.element.classList.remove('pressed');
    press = null;
  };

  // Ход делается по касанию. Без этого браузер следом пошлёт click туда, где палец,
  // и нажмёт кнопку итога, которая только что там появилась.
  board.addEventListener('touchend', (event) => {
    if (event.cancelable) event.preventDefault();
  });
  board.addEventListener('pointerdown', (event) => {
    lastPointerAt = performance.now();
    if (event.isPrimary) fingers.clear();
    fingers.add(event.pointerId);
    cancel();
    const element = cellOf(event.target);
    if (fingers.size > 1 || !element || event.button !== 0) return;
    const cell = Number(element.dataset.cell);
    // Отпускание придёт сюда, даже если палец ушёл за край поля.
    element.setPointerCapture(event.pointerId);
    element.classList.add('pressed');
    press = {
      pointerId: event.pointerId,
      cell,
      element,
      x: event.clientX,
      y: event.clientY,
      timer: window.setTimeout(() => {
        cancel();
        handlers.longPress(cell);
      }, handlers.holdMs),
    };
  });

  const moved = (event: PointerEvent, from: Press) =>
    Math.hypot(event.clientX - from.x, event.clientY - from.y) > MOVE_TOLERANCE_PX;
  board.addEventListener('pointermove', (event) => {
    if (press && event.pointerId === press.pointerId && moved(event, press)) cancel();
  });

  board.addEventListener('pointerup', (event) => {
    lastPointerAt = performance.now();
    fingers.delete(event.pointerId);
    if (!press || event.pointerId !== press.pointerId) return;
    const { cell } = press;
    // Занятый телефон может не прислать движение, а сразу отпускание в другом месте.
    const slid = moved(event, press);
    cancel();
    if (!slid) handlers.tap(cell);
  });

  board.addEventListener('pointercancel', (event) => {
    fingers.delete(event.pointerId);
    cancel();
  });

  // Нажатие из программы чтения с экрана или с клавиатуры приходит без касания.
  board.addEventListener('click', (event) => {
    const element = cellOf(event.target);
    if (element && performance.now() - lastPointerAt > 700) handlers.tap(Number(element.dataset.cell));
  });
  board.addEventListener('contextmenu', (event) => event.preventDefault());

  return cancel;
}
