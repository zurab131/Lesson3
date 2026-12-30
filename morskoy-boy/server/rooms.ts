import { parseFleet, type Fleet } from '../src/engine/fleet';
import { fire, newMatch, other, pass, replay, viewOf, type Match, type Side } from '../src/engine/match';
import { isCode, MAX_PASSES, OFFLINE_MS, PROTOCOL, TURN_MS, type Fault, type Phase, type Reason, type RoomState, type ToPhone } from '../src/net/protocol';

/** Одно соединение. Комнатам всё равно, какая под ним сеть. */
export interface Phone {
  /** По нему считаются попытки угадать код. */
  readonly address: string;
  send(message: ToPhone): void;
}

export interface Tools {
  now(): number;
  /** Криптостойкое целое 0..limit-1. */
  random(limit: number): number;
  token(): string;
}

interface Seat {
  readonly token: string;
  phone: Phone | null;
  offlineSince: number | null;
  fleet: Fleet | null;
  passes: number;
  rematch: boolean;
  gone: boolean;
}

interface Room {
  readonly code: string;
  seats: [Seat, Seat | null];
  match: Match | null;
  /** Кто начинает следующую партию; в реванше меняется. */
  first: Side;
  winner: Side | null;
  reason: Reason | null;
  turnSince: number;
  v: number;
  touched: number;
}

export const MAX_ROOMS = 2000;
/** Комната без единого действия закрывается. */
export const IDLE_ROOM_MS = 30 * 60_000;
/** До и после партии пропавшего ждут дольше: он мог уйти в мессенджер. */
export const AWAY_MS = 10 * 60_000;
/** Столько неверных кодов в минуту прощается одному адресу. */
export const MAX_GUESSES = 10;
const GUESS_WINDOW_MS = 60_000;

/** Меняется вместе с устройством записи: старую новая версия просто не прочтёт. */
const DUMP_VERSION = 1;
const REASONS: readonly Reason[] = ['fleet', 'resign', 'timeout', 'offline'];
const isSide = (v: unknown): v is Side => v === 0 || v === 1;
const isAge = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

const phaseOf = (room: Room): Phase =>
  room.winner !== null ? 'over' : room.match ? 'battle' : room.seats[1] ? 'placing' : 'waiting';

/**
 * Комнаты и партии. Сервер один решает, чей ход, куда попал выстрел и кто победил.
 * Телефон присылает только желания, а получает только то, что его игроку можно видеть.
 */
export class Rooms {
  /** Растёт с каждой переменой, которую стоит записать. */
  changes = 0;
  /** Комнаты, которые изменились после прошлой записи. */
  private dirty = new Set<string>();
  private readonly rooms = new Map<string, Room>();
  private readonly places = new Map<Phone, { room: Room; side: Side }>();
  private readonly guesses = new Map<string, { count: number; since: number }>();

  constructor(private readonly tools: Tools) {}

  /**
   * Всё, что нужно, чтобы после перезапуска сервера партии продолжились: коды, метки мест, расстановки и ходы.
   * Адресов, имён и другого об игроках здесь нет, потому что сервер их и не хранит.
   */
  dump(): string {
    return JSON.stringify({ v: DUMP_VERSION, rooms: [...this.rooms.values()].map((room) => this.pack(room)) });
  }

  /** То же по одной комнате и только то, что изменилось. `null` — комнаты больше нет. */
  takeChanges(): { code: string; text: string | null }[] {
    const codes = [...this.dirty];
    this.dirty.clear();
    return codes.map((code) => {
      const room = this.rooms.get(code);
      return { code, text: room ? JSON.stringify({ v: DUMP_VERSION, rooms: [this.pack(room)] }) : null };
    });
  }

  private pack({ code, seats, match, first, winner, reason, turnSince, v, touched }: Room): object {
    const now = this.tools.now();
    return {
      code,
      seats: seats.map(
        (seat) =>
          seat && {
            token: seat.token,
            fleet: seat.fleet,
            passes: seat.passes,
            rematch: seat.rematch,
            gone: seat.gone,
            away: seat.offlineSince === null ? null : now - seat.offlineSince,
          },
      ),
      match: match && { first: match.first, moves: match.moves },
      first,
      winner,
      reason,
      turnAge: now - turnSince,
      v,
      age: now - touched,
    };
  }

  /**
   * Возвращает комнаты из записи. Всё, что не сходится с правилами, пропускается.
   * Без `writtenAt` время простоя никому не засчитано. С ним часы идут дальше с минуты записи: так просыпается
   * сервер, который просто дремал между ходами. Тогда нужно вернуть живые соединения (`attach`) и позвать `settle`.
   */
  load(text: string, writtenAt?: number): void {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return;
    }
    const { v, rooms } = (raw ?? {}) as { v?: unknown; rooms?: unknown };
    if (v !== DUMP_VERSION || !Array.isArray(rooms)) return;
    for (const item of rooms.slice(0, MAX_ROOMS)) {
      const room = this.revive(item, writtenAt);
      if (room) this.rooms.set(room.code, room);
    }
  }

  private revive(raw: unknown, writtenAt?: number): Room | null {
    const now = writtenAt ?? this.tools.now();
    const { code, seats, match, first, winner, reason, turnAge, v, age } = (raw ?? {}) as Record<string, unknown>;
    if (!isCode(code) || !Array.isArray(seats) || seats.length !== 2 || !isSide(first) || !isAge(turnAge) || !isAge(age) || !isAge(v)) return null;
    const seat = (data: unknown): Seat | null => {
      const { token, fleet, passes, rematch, gone, away } = (data ?? {}) as Record<string, unknown>;
      if (typeof token !== 'string' || token.length === 0 || !isAge(passes)) return null;
      const offlineSince = writtenAt === undefined ? now : isAge(away) ? now - away : null;
      return { token, phone: null, offlineSince, fleet: parseFleet(fleet), passes, rematch: rematch === true, gone: gone === true };
    };
    const [one, two] = [seat(seats[0]), seat(seats[1])];
    if (!one || (seats[1] !== null && !two)) return null;
    let game: Match | null = null;
    if (match !== null) {
      const saved = match as { first?: unknown; moves?: unknown };
      if (!one.fleet || !two?.fleet || !isSide(saved.first) || !Array.isArray(saved.moves)) return null;
      game = replay([one.fleet, two.fleet], saved.first, saved.moves);
      if (!game) return null;
    }
    if (winner !== null && (!isSide(winner) || !game)) return null;
    const why = REASONS.find((r) => r === reason) ?? null;
    return { code, seats: [one, two], match: game, first, winner, reason: why, turnSince: now - turnAge, v, touched: now - age };
  }

  /** Соединение пережило сон сервера: место снова за ним, никому ничего не сообщается. */
  attach(phone: Phone, code: string, token: string): boolean {
    const room = this.rooms.get(code);
    const side = room?.seats.findIndex((seat) => seat && !seat.gone && !seat.phone && seat.token === token) ?? -1;
    if (!room || side < 0) return false;
    const seat = room.seats[side]!;
    seat.phone = phone;
    this.places.set(phone, { room, side: side as Side });
    if (seat.offlineSince !== null) {
      seat.offlineSince = null;
      this.tell(room);
    }
    return true;
  }

  /** После `attach`: кто не нашёлся, тот не в сети с этой минуты. */
  settle(): void {
    for (const room of this.rooms.values()) {
      const lost = room.seats.filter((seat) => seat && !seat.gone && !seat.phone && seat.offlineSince === null);
      if (!lost.length) continue;
      for (const seat of lost) seat!.offlineSince = this.tools.now();
      this.tell(room);
    }
  }

  /** Когда часам снова будет что делать. Раньше звать `tick` незачем. */
  nextDue(): number {
    let due = Infinity;
    for (const room of this.rooms.values()) {
      due = Math.min(due, room.touched + IDLE_ROOM_MS);
      if (phaseOf(room) === 'battle') due = Math.min(due, room.turnSince + TURN_MS);
      for (const seat of room.seats) if (seat && seat.offlineSince !== null) due = Math.min(due, seat.offlineSince + this.patience(room));
    }
    return due;
  }

  /** Помнит ли сервер чьи-то неверные коды. Пока помнит, засыпать нельзя. */
  get isWatchful(): boolean {
    return this.guesses.size > 0;
  }

  get size(): number {
    return this.rooms.size;
  }

  /** Непонятное сообщение молча пропускается: вреда от него нет. */
  receive(phone: Phone, raw: unknown): void {
    if (typeof raw !== 'object' || raw === null) return;
    const message = raw as Record<string, unknown>;
    const { t } = message;
    if (t === 'ping') return phone.send({ t: 'pong' });
    if (t === 'create' || t === 'join' || t === 'resume') {
      if (message.p !== PROTOCOL) return this.fault(phone, 'version');
      if (this.places.has(phone)) return;
      if (t === 'create') return this.create(phone);
      if (t === 'join') return this.join(phone, message.code);
      return this.resume(phone, message.code, message.token);
    }
    const place = this.places.get(phone);
    if (!place) return;
    const { room, side } = place;
    room.touched = this.tools.now();
    if (t === 'fleet') this.setFleet(room, side, message.fleet, phone);
    else if (t === 'fire') this.fire(room, side, message.cell, message.v);
    else if (t === 'rematch') this.rematch(room, side);
    else if (t === 'leave') this.leave(room, side);
  }

  /** Соединение пропало. Место остаётся за игроком. */
  drop(phone: Phone): void {
    const place = this.places.get(phone);
    if (!place) return;
    this.places.delete(phone);
    const seat = place.room.seats[place.side]!;
    seat.phone = null;
    seat.offlineSince = this.tools.now();
    this.tell(place.room);
  }

  /** Часы сервера: зовутся примерно раз в секунду. */
  tick(): void {
    const now = this.tools.now();
    for (const [address, { since }] of this.guesses) if (now - since > GUESS_WINDOW_MS) this.guesses.delete(address);
    for (const room of [...this.rooms.values()]) {
      const phase = phaseOf(room);
      const limit = this.patience(room);
      const missing = room.seats
        .map((seat, side) => ({ side: side as Side, since: seat?.offlineSince ?? null }))
        .filter((s): s is { side: Side; since: number } => s.since !== null && now - s.since >= limit)
        .sort((a, b) => a.since - b.since);
      if (now - room.touched >= IDLE_ROOM_MS || (missing.length > 0 && phase !== 'battle')) {
        this.close(room);
      } else if (phase === 'battle' && missing.length > 0) {
        this.finish(room, other(missing[0]!.side), 'offline');
      } else if (phase === 'battle' && now - room.turnSince >= TURN_MS) {
        this.timeout(room);
      }
    }
  }

  /** Сколько ждать пропавшего. Хозяин пустой комнаты сейчас отправляет код другу: её ограничивает только общий срок. */
  private patience(room: Room): number {
    const phase = phaseOf(room);
    return phase === 'battle' ? OFFLINE_MS : phase === 'waiting' ? Infinity : AWAY_MS;
  }

  private create(phone: Phone): void {
    if (this.rooms.size >= MAX_ROOMS) return this.fault(phone, 'busy');
    let code: string;
    do code = String(this.tools.random(1_000_000)).padStart(6, '0');
    while (this.rooms.has(code));
    const now = this.tools.now();
    const room: Room = {
      code,
      seats: [this.seat(), null],
      match: null,
      first: this.tools.random(2) as Side,
      winner: null,
      reason: null,
      turnSince: now,
      v: 0,
      touched: now,
    };
    this.rooms.set(code, room);
    this.sit(phone, room, 0);
  }

  private join(phone: Phone, code: unknown): void {
    if (this.isGuessing(phone)) return this.fault(phone, 'too-many');
    const room = isCode(code) ? this.rooms.get(code) : undefined;
    if (!room) {
      this.countGuess(phone);
      return this.fault(phone, 'no-room');
    }
    if (room.seats[1]) {
      this.countGuess(phone);
      return this.fault(phone, 'full');
    }
    room.seats[1] = this.seat();
    room.touched = this.tools.now();
    this.sit(phone, room, 1);
  }

  private resume(phone: Phone, code: unknown, token: unknown): void {
    if (this.isGuessing(phone)) return this.fault(phone, 'too-many');
    const room = isCode(code) ? this.rooms.get(code) : undefined;
    const side = room?.seats.findIndex((seat) => seat && !seat.gone && seat.token === token) ?? -1;
    if (!room || side < 0) {
      this.countGuess(phone);
      return this.fault(phone, 'no-room');
    }
    const old = room.seats[side]!.phone;
    if (old) {
      this.places.delete(old);
      this.fault(old, 'replaced');
    }
    this.sit(phone, room, side as Side);
  }

  private isGuessing({ address }: Phone): boolean {
    const guess = this.guesses.get(address);
    return !!guess && guess.count >= MAX_GUESSES && this.tools.now() - guess.since <= GUESS_WINDOW_MS;
  }

  private countGuess({ address }: Phone): void {
    const now = this.tools.now();
    const guess = this.guesses.get(address);
    if (guess && now - guess.since <= GUESS_WINDOW_MS) guess.count++;
    else this.guesses.set(address, { count: 1, since: now });
  }

  private seat(): Seat {
    return { token: this.tools.token(), phone: null, offlineSince: null, fleet: null, passes: 0, rematch: false, gone: false };
  }

  private sit(phone: Phone, room: Room, side: Side): void {
    const seat = room.seats[side]!;
    seat.phone = phone;
    seat.offlineSince = null;
    this.places.set(phone, { room, side });
    phone.send({ t: 'seat', code: room.code, token: seat.token });
    this.tell(room);
  }

  private setFleet(room: Room, side: Side, raw: unknown, phone: Phone): void {
    const seat = room.seats[side]!;
    if (phaseOf(room) !== 'placing' || seat.fleet) return;
    const fleet = parseFleet(raw);
    if (!fleet) return this.fault(phone, 'bad-fleet');
    seat.fleet = fleet;
    const [one, two] = room.seats;
    if (one.fleet && two?.fleet) {
      room.match = newMatch([one.fleet, two.fleet], room.first);
      room.turnSince = this.tools.now();
    }
    this.tell(room);
  }

  private fire(room: Room, side: Side, cell: unknown, v: unknown): void {
    const next = room.match && room.winner === null && v === room.v && typeof cell === 'number' ? fire(room.match, side, cell) : null;
    if (!next) {
      // Телефон отстал или ошибся: пусть увидит, как всё на самом деле.
      room.seats[side]!.phone?.send({ t: 'state', state: this.stateFor(room, side) });
      return;
    }
    room.match = next;
    room.seats[side]!.passes = 0;
    room.turnSince = this.tools.now();
    if (next.winner !== null) this.finish(room, next.winner, 'fleet');
    else this.tell(room);
  }

  private timeout(room: Room): void {
    const { turn } = room.match!;
    const seat = room.seats[turn]!;
    seat.passes++;
    if (seat.passes > MAX_PASSES) return this.finish(room, other(turn), 'timeout');
    room.match = pass(room.match!);
    room.turnSince = this.tools.now();
    this.tell(room);
  }

  private finish(room: Room, winner: Side, reason: Reason): void {
    room.winner = winner;
    room.reason = reason;
    room.touched = this.tools.now();
    this.tell(room);
  }

  private rematch(room: Room, side: Side): void {
    const [one, two] = room.seats;
    if (phaseOf(room) !== 'over' || !two || one.gone || two.gone) return;
    room.seats[side]!.rematch = true;
    if (one.rematch && two.rematch) {
      for (const seat of [one, two]) Object.assign(seat, { fleet: null, rematch: false, passes: 0 });
      room.match = null;
      room.winner = null;
      room.reason = null;
      room.first = other(room.first);
    }
    this.tell(room);
  }

  private leave(room: Room, side: Side): void {
    const seat = room.seats[side]!;
    const phase = phaseOf(room);
    if (seat.phone) this.places.delete(seat.phone);
    seat.phone = null;
    seat.gone = true;
    const foe = room.seats[other(side)];
    if (phase === 'waiting' || phase === 'placing' || !foe || foe.gone) this.close(room);
    else if (phase === 'battle') this.finish(room, other(side), 'resign');
    else this.tell(room);
  }

  private close(room: Room): void {
    this.changes++;
    this.dirty.add(room.code);
    this.rooms.delete(room.code);
    for (const seat of room.seats) {
      if (!seat?.phone) continue;
      this.places.delete(seat.phone);
      this.fault(seat.phone, 'closed');
    }
  }

  private fault(phone: Phone, fault: Fault): void {
    phone.send({ t: 'fault', fault });
  }

  private tell(room: Room): void {
    this.changes++;
    this.dirty.add(room.code);
    room.v++;
    room.seats.forEach((seat, side) => seat?.phone?.send({ t: 'state', state: this.stateFor(room, side as Side) }));
  }

  private stateFor(room: Room, side: Side): RoomState {
    const now = this.tools.now();
    const me = room.seats[side]!;
    const foe = room.seats[other(side)];
    const phase = phaseOf(room);
    return {
      v: room.v,
      phase,
      code: room.code,
      ready: me.fleet !== null,
      foe: foe && { online: foe.phone !== null, ready: foe.fleet !== null, rematch: foe.rematch, gone: foe.gone },
      rematch: me.rematch,
      view: room.match && viewOf(room.match, side, room.winner),
      turnMs: phase === 'battle' ? Math.max(0, TURN_MS - (now - room.turnSince)) : null,
      graceMs: phase === 'battle' && foe && foe.offlineSince !== null ? Math.max(0, OFFLINE_MS - (now - foe.offlineSince)) : null,
      reason: room.reason,
    };
  }
}
