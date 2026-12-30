// Тот же сервер комнат для Cloudflare Workers. Правила — в rooms.ts, здесь только соединения, запись и часы.
//
// Все комнаты живут в одном объекте Hall. Между ходами он засыпает: соединения держит Cloudflare,
// а партии лежат в его базе. Проснувшись, он читает их и продолжает.
import { DurableObject } from 'cloudflare:workers';
import type { ToPhone } from '../src/net/protocol';
import { networkOf } from './network';
import { Rooms, type Phone } from './rooms';

interface Env {
  HALL: DurableObjectNamespace<Hall>;
}

const MAX_PHONES = 5000;
const MAX_MESSAGE = 4096;
/** Столько сообщений подряд прощается, дальше одно место освобождается каждые 100 мс. */
const BURST = 30;
/** Живой телефон напоминает о себе каждые 20 секунд. */
const SILENCE_MS = 50_000;
/** Неверные коды помнятся минуту: на это время сон отменяется, иначе счёт бы сбросился. */
const WATCH_MS = 61_000;
const PLAIN = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

/** Хранится при соединении и переживает сон. Больше об игроке не известно ничего. */
interface Card {
  id: string;
  address: string;
  /** Когда соединились. */
  since: number;
  code?: string;
  token?: string;
}

class Line implements Phone {
  budget = BURST;
  refilled = Date.now();
  /** После сна сервера точнее известно только из ответов на «я здесь». */
  lastSeen: number;

  constructor(readonly socket: WebSocket, readonly card: Card, private readonly outbox: (() => void)[]) {
    this.lastSeen = card.since;
  }

  get address(): string {
    return this.card.address;
  }

  /** Уходит только после записи: игрок не увидит хода, который сервер мог бы забыть. */
  send(message: ToPhone): void {
    if (message.t === 'seat') this.remember(message.code, message.token);
    else if (message.t === 'fault' && (message.fault === 'closed' || message.fault === 'replaced')) this.remember();
    const text = JSON.stringify(message);
    this.outbox.push(() => this.socket.readyState === WebSocket.OPEN && this.socket.send(text));
  }

  private remember(code?: string, token?: string): void {
    Object.assign(this.card, { code, token });
    this.socket.serializeAttachment(this.card);
  }
}

export class Hall extends DurableObject<Env> {
  private readonly rooms = new Rooms({ now: () => Date.now(), random: randomBelow, token: () => hex(crypto.getRandomValues(new Uint8Array(16))) });
  private readonly lines = new Map<string, Line>();
  private readonly outbox: (() => void)[] = [];
  private armed: number | null = null;
  private watching = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // На «я здесь» Cloudflare отвечает сам, не будя объект.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
    void ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS rooms (code INTEGER PRIMARY KEY, text TEXT NOT NULL, at INTEGER NOT NULL)');
      for (const { text, at } of ctx.storage.sql.exec<{ text: string; at: number }>('SELECT text, at FROM rooms')) this.rooms.load(text, at);
      for (const socket of ctx.getWebSockets()) {
        if (socket.readyState !== WebSocket.OPEN) continue;
        const line = this.lineOf(socket);
        if (line?.card.code && line.card.token) this.rooms.attach(line, line.card.code, line.card.token);
      }
      this.rooms.settle();
      this.armed = await ctx.storage.getAlarm();
      this.flush();
    });
  }

  override fetch(request: Request): Response {
    if (this.ctx.getWebSockets().length >= MAX_PHONES) return new Response('busy', { status: 503, headers: PLAIN });
    const { 0: theirs, 1: ours } = new WebSocketPair();
    const card: Card = { id: crypto.randomUUID(), since: Date.now(), address: networkOf(request.headers.get('CF-Connecting-IP') ?? '') };
    this.ctx.acceptWebSocket(ours);
    ours.serializeAttachment(card);
    this.lineOf(ours);
    this.arm(Date.now() + SILENCE_MS);
    return new Response(null, { status: 101, webSocket: theirs });
  }

  override webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): void {
    const line = this.lineOf(socket);
    if (!line) return;
    const now = Date.now();
    line.budget = Math.min(BURST, line.budget + (now - line.refilled) / 100) - 1;
    line.refilled = line.lastSeen = now;
    if (line.budget < 0 || typeof data !== 'string') return this.hangUp(line, 1008);
    if (data.length > MAX_MESSAGE) return this.hangUp(line, 1009);
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return this.hangUp(line, 1007);
    }
    // Будильник может чуть опоздать: просроченный ход не должен из-за этого пройти.
    this.rooms.tick();
    this.rooms.receive(line, message);
    this.flush();
  }

  override webSocketClose(socket: WebSocket): void {
    this.gone(socket);
  }

  override webSocketError(socket: WebSocket): void {
    this.gone(socket);
  }

  /** Будильник: просроченные ходы, пропавшие игроки, пустые комнаты и замолчавшие соединения. */
  override alarm(): void {
    this.armed = null;
    const now = Date.now();
    let next = Infinity;
    for (const socket of this.ctx.getWebSockets()) {
      const line = socket.readyState === WebSocket.OPEN ? this.lineOf(socket) : null;
      if (!line) continue;
      const seen = Math.max(line.lastSeen, this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0);
      if (now - seen >= SILENCE_MS) this.hangUp(line, 1001);
      else next = Math.min(next, seen + SILENCE_MS);
    }
    this.rooms.tick();
    this.flush();
    this.arm(next);
  }

  private lineOf(socket: WebSocket): Line | null {
    const card = socket.deserializeAttachment() as Card | null;
    if (!card) return null;
    let line = this.lines.get(card.id);
    if (!line) this.lines.set(card.id, (line = new Line(socket, card, this.outbox)));
    return line;
  }

  private hangUp(line: Line, code: number): void {
    this.lines.delete(line.card.id);
    this.rooms.drop(line);
    this.flush();
    line.socket.close(code);
  }

  private gone(socket: WebSocket): void {
    const line = this.lineOf(socket);
    if (!line) return;
    this.lines.delete(line.card.id);
    this.rooms.drop(line);
    this.flush();
  }

  /** Сначала запись, потом ответы игрокам, потом часы. */
  private flush(): void {
    const at = Date.now();
    for (const { code, text } of this.rooms.takeChanges()) {
      try {
        if (text) this.ctx.storage.sql.exec('INSERT OR REPLACE INTO rooms (code, text, at) VALUES (?, ?, ?)', Number(code), text, at);
        else this.ctx.storage.sql.exec('DELETE FROM rooms WHERE code = ?', Number(code));
      } catch (error) {
        // Дневной запас записи кончился: партия идёт дальше в памяти.
        console.error('Не удалось сохранить партию', error);
      }
    }
    for (const send of this.outbox.splice(0)) send();
    this.arm(this.rooms.nextDue());
    this.watch();
  }

  /** Переставляет будильник, только если нужно раньше: лишняя перестановка — лишняя запись. */
  private arm(at: number): void {
    if (at === Infinity || (this.armed !== null && this.armed <= at)) return;
    this.armed = at;
    this.ctx.storage.setAlarm(Math.max(at, Date.now() + 50)).catch((error: unknown) => {
      this.armed = null;
      console.error('Не удалось завести часы', error);
    });
  }

  private watch(): void {
    if (this.watching || !this.rooms.isWatchful) return;
    this.watching = true;
    setTimeout(() => {
      this.watching = false;
      this.rooms.tick();
      this.flush();
    }, WATCH_MS);
  }
}

export default {
  fetch(request, env): Response | Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'GET') return new Response('', { status: 405, headers: PLAIN });
    if (url.pathname === '/health') return new Response('ok', { headers: PLAIN });
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('', { status: 426, headers: PLAIN });
      return env.HALL.get(env.HALL.idFromName('hall'), { locationHint: 'eeur' }).fetch(request);
    }
    // Ссылка-приглашение. Сама игра здесь не размещена, поэтому объясняем, что делать с кодом.
    const code = url.pathname === '/' ? url.searchParams.get('room') : null;
    if (code && /^\d{6}$/.test(code)) {
      return new Response(`Морской бой. Откройте игру, выберите «С другом» и введите код: ${code}\n\nSea Battle. Open the game, choose “Friend” and enter the code: ${code}\n`, { headers: PLAIN });
    }
    return new Response('', { status: 404, headers: PLAIN });
  },
} satisfies ExportedHandler<Env>;

/** Ровное случайное число: хвост, который дал бы перекос, отбрасывается. */
function randomBelow(limit: number): number {
  const top = 2 ** 32 - (2 ** 32 % limit);
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box);
  while (box[0]! >= top);
  return box[0]! % limit;
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
