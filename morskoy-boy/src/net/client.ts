import { PROTOCOL, type Fault, type RoomState, type ToPhone, type ToServer } from './protocol';

export interface Ticket {
  code: string;
  token: string;
}
export type Wish = { t: 'create' } | { t: 'join'; code: string } | { t: 'resume'; ticket: Ticket };

export interface OnlineEvents {
  /** Место в комнате получено: его стоит запомнить, чтобы вернуться. */
  seat(ticket: Ticket): void;
  state(state: RoomState): void;
  fault(fault: Fault): void;
  /** Есть ли сейчас связь с сервером. */
  link(up: boolean): void;
}

const PING_MS = 20_000;
const PONG_MS = 10_000;
const DELAYS = [500, 1000, 2000, 4000, 8000];

/** Соединение с комнатой. Пропавшую связь восстанавливает само, пока его не закроют. */
export class OnlineRoom {
  private socket: WebSocket | null = null;
  private ticket: Ticket | null = null;
  private closed = false;
  private attempts = 0;
  private retry = 0;
  private ping = 0;
  private pong = 0;

  constructor(private readonly url: string, private readonly wish: Wish, private readonly on: OnlineEvents) {
    if (wish.t === 'resume') this.ticket = wish.ticket;
    this.connect();
  }

  send(message: ToServer): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  /** Телефон проснулся: не ждать очередной попытки. */
  wake(): void {
    if (this.closed) return;
    if (this.socket?.readyState === WebSocket.OPEN) this.beat();
    else if (this.socket?.readyState !== WebSocket.CONNECTING) {
      this.attempts = 0;
      this.connect();
    }
  }

  close(): void {
    this.closed = true;
    this.hush();
    this.socket?.close();
    this.socket = null;
  }

  private connect(): void {
    this.hush();
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url);
    } catch (error) {
      console.warn('Socket failed', error);
      this.lost();
      return;
    }
    this.socket = socket;
    // Старое соединение после замены ничего изменить не может.
    const mine = () => this.socket === socket && !this.closed;
    socket.onopen = () => {
      if (!mine()) return;
      const { ticket, wish } = this;
      if (ticket) this.send({ t: 'resume', p: PROTOCOL, ...ticket });
      else if (wish.t === 'join') this.send({ t: 'join', p: PROTOCOL, code: wish.code });
      else this.send({ t: 'create', p: PROTOCOL });
      this.ping = window.setInterval(() => this.beat(), PING_MS);
    };
    socket.onmessage = ({ data }) => {
      if (!mine()) return;
      window.clearTimeout(this.pong);
      this.pong = 0;
      let message: ToPhone;
      try {
        message = JSON.parse(String(data)) as ToPhone;
      } catch {
        return;
      }
      if (message.t === 'seat') {
        this.attempts = 0;
        this.ticket = { code: message.code, token: message.token };
        this.on.seat(this.ticket);
        this.on.link(true);
      } else if (message.t === 'state') {
        this.on.state(message.state);
      } else if (message.t === 'fault') {
        // После любого отказа, кроме неверной расстановки, комнаты для нас больше нет.
        if (message.fault !== 'bad-fleet') this.close();
        this.on.fault(message.fault);
      }
    };
    socket.onclose = () => mine() && this.lost();
  }

  /** Проверяет, жива ли связь: без ответа она считается потерянной. */
  private beat(): void {
    this.send({ t: 'ping' });
    if (!this.pong) this.pong = window.setTimeout(() => this.lost(), PONG_MS);
  }

  private lost(): void {
    const old = this.socket;
    this.socket = null;
    this.hush();
    old?.close();
    this.on.link(false);
    if (this.closed) return;
    const delay = DELAYS[Math.min(this.attempts++, DELAYS.length - 1)]!;
    this.retry = window.setTimeout(() => this.connect(), delay);
  }

  private hush(): void {
    window.clearInterval(this.ping);
    window.clearTimeout(this.pong);
    window.clearTimeout(this.retry);
    this.pong = 0;
  }
}
