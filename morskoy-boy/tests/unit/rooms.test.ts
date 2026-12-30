import { beforeEach, describe, expect, it } from 'vitest';
import { AWAY_MS, IDLE_ROOM_MS, MAX_GUESSES, Rooms, type Phone } from '../../server/rooms';
import { cellsOf, haloOf, randomFleet, type Fleet } from '../../src/engine/fleet';
import { createRandom } from '../../src/engine/prng';
import { OFFLINE_MS, PROTOCOL, TURN_MS, type Fault, type RoomState, type ToPhone } from '../../src/net/protocol';

let now = 0;
let count = 0;
let rooms: Rooms;
const fleets: [Fleet, Fleet] = [randomFleet(createRandom('one')), randomFleet(createRandom('two'))];
const water = (fleet: Fleet) => {
  const busy = fleet.flatMap((s) => [...cellsOf(s), ...haloOf(s)]);
  return Array.from({ length: 100 }, (_, c) => c).filter((c) => !busy.includes(c));
};

class Player implements Phone {
  inbox: ToPhone[] = [];
  constructor(readonly address = `ip${count++}`) {}
  send(message: ToPhone) {
    this.inbox.push(structuredClone(message));
  }
  say(message: Record<string, unknown>) {
    rooms.receive(this, message);
    return this;
  }
  get state(): RoomState {
    return this.inbox.filter((m) => m.t === 'state').at(-1)!.state;
  }
  get seat() {
    return this.inbox.filter((m) => m.t === 'seat').at(-1)!;
  }
  get faults(): Fault[] {
    return this.inbox.filter((m) => m.t === 'fault').map((m) => m.fault);
  }
  fire(cell: number) {
    return this.say({ t: 'fire', cell, v: this.state.v });
  }
}

function pair(): [Player, Player] {
  const [a, b] = [new Player(), new Player()];
  a.say({ t: 'create', p: PROTOCOL });
  b.say({ t: 'join', p: PROTOCOL, code: a.seat.code });
  return [a, b];
}
/** Бой начат. Первым в списке тот, чей ход. */
function battle(): { me: Player; foe: Player; target: Fleet; own: Fleet } {
  const [a, b] = pair();
  a.say({ t: 'fleet', fleet: fleets[0] });
  b.say({ t: 'fleet', fleet: fleets[1] });
  return a.state.view!.turn === 'me' ? { me: a, foe: b, target: fleets[1], own: fleets[0] } : { me: b, foe: a, target: fleets[0], own: fleets[1] };
}
const wait = (ms: number) => {
  now += ms;
  rooms.tick();
};

beforeEach(() => {
  now = 0;
  const random = createRandom('server');
  rooms = new Rooms({ now: () => now, random: (limit) => random() % limit, token: () => `token-${count++}` });
});

describe('комната', () => {
  it('создать, войти, расставить, начать', () => {
    const a = new Player().say({ t: 'create', p: PROTOCOL });
    expect(a.seat.code).toMatch(/^\d{6}$/);
    expect(a.state).toMatchObject({ phase: 'waiting', foe: null });
    const b = new Player().say({ t: 'join', p: PROTOCOL, code: a.seat.code });
    expect(a.state).toMatchObject({ phase: 'placing', foe: { online: true, ready: false } });
    a.say({ t: 'fleet', fleet: fleets[0] });
    expect(b.state).toMatchObject({ phase: 'placing', foe: { ready: true }, ready: false });
    // Чужая расстановка до начала не видна.
    expect(JSON.stringify(b.inbox)).not.toContain('vertical');
    b.say({ t: 'fleet', fleet: fleets[1] });
    expect([a.state.phase, b.state.phase]).toEqual(['battle', 'battle']);
    expect([a.state.view!.turn, b.state.view!.turn].sort()).toEqual(['foe', 'me']);
  });

  it('третий не войдёт, неверный код и старая версия отклоняются', () => {
    const [a] = pair();
    expect(new Player().say({ t: 'join', p: PROTOCOL, code: a.seat.code }).faults).toEqual(['full']);
    expect(new Player().say({ t: 'join', p: PROTOCOL, code: 'abc' }).faults).toEqual(['no-room']);
    expect(new Player().say({ t: 'create', p: 0 }).faults).toEqual(['version']);
  });

  it('код нельзя подобрать перебором', () => {
    const a = new Player().say({ t: 'create', p: PROTOCOL });
    for (let i = 0; i < MAX_GUESSES; i++) new Player('thief').say({ t: 'join', p: PROTOCOL, code: 'nope' });
    expect(new Player('thief').say({ t: 'join', p: PROTOCOL, code: a.seat.code }).faults).toEqual(['too-many']);
    now += 61_000;
    expect(new Player('thief').say({ t: 'join', p: PROTOCOL, code: a.seat.code }).state.phase).toBe('placing');
  });

  it('неправильный флот не принимается, принятый не меняется', () => {
    const [a, b] = pair();
    a.say({ t: 'fleet', fleet: fleets[0].slice(1) });
    expect(a.faults).toEqual(['bad-fleet']);
    a.say({ t: 'fleet', fleet: fleets[0] }).say({ t: 'fleet', fleet: fleets[1] });
    b.say({ t: 'fleet', fleet: fleets[1] });
    expect(a.state.view!.fleet).toEqual(fleets[0]);
  });
});

describe('бой', () => {
  it('скрытые корабли никогда не уходят сопернику, пока партия идёт', () => {
    const { me, target } = battle();
    const biggest = target.find((s) => s.size === 4)!;
    me.fire(biggest.cell);
    const { view } = me.state;
    expect(view!.foeSunk).toEqual([]);
    expect(view!.foeRest).toEqual([]);
    const { fleet: _, ...rest } = view!;
    expect(JSON.stringify({ ...me.state, view: rest })).not.toContain('vertical');
  });

  it('чужой ход, повтор и устаревшее состояние ничего не меняют', () => {
    const { me, foe, target } = battle();
    foe.fire(0);
    expect(foe.state.view!.shots).toBe(0);
    const { v } = me.state;
    const cell = target.find((s) => s.size === 4)!.cell;
    me.say({ t: 'fire', cell, v });
    // То же сообщение дошло дважды, второе — уже старое.
    me.say({ t: 'fire', cell: water(target)[0], v });
    me.fire(cell);
    expect(me.state.view).toMatchObject({ shots: 1, turn: 'me' });
    for (const bad of [-1, 100, '5', null, 1.5]) me.say({ t: 'fire', cell: bad, v: me.state.v });
    expect(me.state.view!.shots).toBe(1);
  });

  it('победа, раскрытие полей и реванш с другим первым ходом', () => {
    const { me, foe, target, own } = battle();
    for (const cell of target.flatMap(cellsOf)) me.fire(cell);
    expect(me.state).toMatchObject({ phase: 'over', reason: 'fleet', view: { winner: 'me' } });
    expect(foe.state.view!.winner).toBe('foe');
    expect(foe.state.view!.foeRest).toHaveLength(own.length);
    me.say({ t: 'rematch' });
    expect(foe.state).toMatchObject({ phase: 'over', foe: { rematch: true } });
    foe.say({ t: 'rematch' });
    expect(me.state).toMatchObject({ phase: 'placing', ready: false, view: null, reason: null });
    me.say({ t: 'fleet', fleet: own });
    foe.say({ t: 'fleet', fleet: target });
    expect(foe.state.view!.turn).toBe('me');
  });

  it('время хода: очередь переходит, третий пропуск подряд — поражение', () => {
    const { me, foe, own } = battle();
    const miss = water(own);
    wait(TURN_MS - 1);
    expect(me.state.view!.turn).toBe('me');
    wait(1);
    expect(foe.state.view!.turn).toBe('me');
    foe.fire(miss[0]!);
    wait(TURN_MS);
    foe.fire(miss[1]!);
    expect(me.state.phase).toBe('battle');
    wait(TURN_MS);
    expect(foe.state).toMatchObject({ phase: 'over', reason: 'timeout', view: { winner: 'me' } });
  });

  it('обрыв: место ждёт, вернуться можно только со своим ключом', () => {
    const { me, foe, target } = battle();
    me.fire(target[0]!.cell);
    const { code, token } = me.seat;
    rooms.drop(me);
    expect(foe.state).toMatchObject({ foe: { online: false }, graceMs: OFFLINE_MS });
    expect(new Player().say({ t: 'resume', p: PROTOCOL, code, token: 'чужой' }).faults).toEqual(['no-room']);
    const back = new Player().say({ t: 'resume', p: PROTOCOL, code, token });
    expect(back.state.view!.shots).toBe(1);
    expect(foe.state).toMatchObject({ foe: { online: true }, graceMs: null });
    // Второе окно вытесняет первое.
    new Player().say({ t: 'resume', p: PROTOCOL, code, token });
    expect(back.faults).toEqual(['replaced']);
    back.fire(water(target)[0]!);
    expect(foe.state.view!.turn).toBe('foe');
  });

  it('не вернулся за две минуты — победа соперника', () => {
    const { foe, me } = battle();
    rooms.drop(me);
    wait(OFFLINE_MS);
    expect(foe.state).toMatchObject({ phase: 'over', reason: 'offline', view: { winner: 'me' } });
  });

  it('сдался — соперник победил, реванша нет', () => {
    const { me, foe } = battle();
    me.say({ t: 'leave' });
    expect(foe.state).toMatchObject({ phase: 'over', reason: 'resign', foe: { gone: true }, view: { winner: 'me' } });
    foe.say({ t: 'rematch' });
    expect(foe.state.phase).toBe('over');
    foe.say({ t: 'leave' });
    expect(rooms.size).toBe(0);
  });
});

describe('уборка', () => {
  it('хозяин может уйти в мессенджер, но пустая комната живёт не вечно', () => {
    const a = new Player().say({ t: 'create', p: PROTOCOL });
    rooms.drop(a);
    wait(AWAY_MS + 1);
    expect(rooms.size).toBe(1);
    wait(IDLE_ROOM_MS);
    expect(rooms.size).toBe(0);
  });

  it('ушёл до начала — второму говорят, что комната закрыта', () => {
    const [a, b] = pair();
    a.say({ t: 'leave' });
    expect(b.faults).toEqual(['closed']);
    expect(rooms.size).toBe(0);
  });

  it('мусор не роняет сервер', () => {
    const [a] = pair();
    for (const junk of [null, 1, 'x', [], {}, { t: 'fleet' }, { t: 'fire' }, { t: {} }, { t: 'join' }, { t: 'constructor' }]) rooms.receive(a, junk);
    expect(rooms.size).toBe(1);
  });
});

describe('перезапуск сервера', () => {
  const restart = () => {
    const text = rooms.dump();
    now += 500_000;
    const random = createRandom('second');
    rooms = new Rooms({ now: () => now, random: (limit) => random() % limit, token: () => `token-${count++}` });
    rooms.load(text);
    return text;
  };

  it('партия продолжается с того же места, простой никому не засчитан', () => {
    const { me, foe, target } = battle();
    me.fire(cellsOf(target[0]!)[0]!);
    wait(10_000);
    const [before, foeBefore] = [me.state, foe.state];
    const seats = [me.seat, foe.seat];
    restart();
    const [a, b] = seats.map(({ code, token }) => new Player().say({ t: 'resume', p: PROTOCOL, code, token })) as [Player, Player];
    expect(a.state.view).toEqual(before.view);
    expect(b.state.view).toEqual(foeBefore.view);
    expect(a.state).toMatchObject({ phase: 'battle', turnMs: TURN_MS - 10_000, graceMs: null, foe: { online: true } });
    a.fire(cellsOf(target[0]!)[1]!);
    expect(a.state.view!.shots).toBe(2);
    // Чужая метка в комнату по-прежнему не пускает.
    expect(new Player().say({ t: 'resume', p: PROTOCOL, code: a.seat.code, token: 'x' }).faults).toEqual(['no-room']);
  });

  it('кто не вернулся после перезапуска, проигрывает через две минуты', () => {
    const { me } = battle();
    const { code, token } = me.seat;
    restart();
    const a = new Player().say({ t: 'resume', p: PROTOCOL, code, token });
    wait(OFFLINE_MS + 1);
    expect(a.state).toMatchObject({ phase: 'over', reason: 'offline', view: { winner: 'me' } });
  });

  it('в записи нет ничего лишнего, испорченная запись не роняет сервер и не создаёт комнат', () => {
    battle();
    const text = restart();
    const [room] = JSON.parse(text).rooms;
    expect(Object.keys(room).sort()).toEqual(['age', 'code', 'first', 'match', 'reason', 'seats', 'turnAge', 'v', 'winner']);
    expect(Object.keys(room.seats[0]).sort()).toEqual(['away', 'fleet', 'gone', 'passes', 'rematch', 'token']);
    expect(text).not.toContain('ip');
    const fresh = () => new Rooms({ now: () => 0, random: () => 0, token: () => 't' });
    const broken = [{ code: 'x' }, { seats: [] }, { seats: [null, null] }, { first: 2 }, { match: { first: 0, moves: [999] } }, { match: { first: 0, moves: [0, 0, 0] } }, { winner: 5 }, { turnAge: -1 }, { v: null }];
    for (const part of broken) {
      const target = fresh();
      target.load(JSON.stringify({ v: 1, rooms: [{ ...room, ...part }] }));
      expect(target.size, JSON.stringify(part)).toBe(0);
    }
    for (const junk of ['', '{', 'null', '[]', '{"v":2,"rooms":[]}', '{"v":1,"rooms":[null,1,"x",[]]}']) {
      const target = fresh();
      target.load(junk);
      expect(target.size).toBe(0);
    }
  });
});

describe('сервер дремлет между ходами', () => {
  /** Засыпает и просыпается по записям, как в Cloudflare: соединения живы, память пуста. */
  const nap = (ms: number, saved: Map<string, { text: string; at: number }>, phones: Player[]) => {
    for (const { code, text } of rooms.takeChanges()) {
      if (text) saved.set(code, { text, at: now });
      else saved.delete(code);
    }
    now += ms;
    rooms = new Rooms({ now: () => now, random: () => 0, token: () => `token-${count++}` });
    for (const { text, at } of saved.values()) rooms.load(text, at);
    for (const phone of phones) if (phone.seat) rooms.attach(phone, phone.seat.code, phone.seat.token);
    rooms.settle();
  };

  it('часы идут и во сне, лишних сообщений нет, партия та же', () => {
    const { me, foe, target } = battle();
    me.fire(cellsOf(target[0]!)[0]!);
    const heard = me.inbox.length;
    nap(30_000, new Map(), [me, foe]);
    expect(me.inbox).toHaveLength(heard);
    expect(rooms.nextDue()).toBe(now + TURN_MS - 30_000);
    expect(me.fire(cellsOf(target[0]!)[1]!).state.view!.shots).toBe(2);
    wait(rooms.nextDue() - now - 1);
    expect(me.state.view!.turn).toBe('me');
    wait(1);
    expect(foe.state.view!.turn).toBe('me');
  });

  it('пропавший до сна не получает времени заново, пропавший во сне — с пробуждения', () => {
    const { me, foe } = battle();
    const saved = new Map<string, { text: string; at: number }>();
    rooms.drop(me);
    nap(50_000, saved, [foe]);
    expect(foe.state.foe!.online).toBe(false);
    wait(OFFLINE_MS - 50_000);
    expect(foe.state).toMatchObject({ phase: 'over', reason: 'offline' });
    const other = battle();
    nap(50_000, saved, [other.foe]);
    expect(other.foe.state).toMatchObject({ foe: { online: false }, graceMs: OFFLINE_MS });
  });

  it('закрытая комната стирается, чужая или занятая метка места не даёт', () => {
    const [a, b] = pair();
    const { code, token } = a.seat;
    expect(rooms.attach(new Player(), code, 'x')).toBe(false);
    expect(rooms.attach(new Player(), code, token)).toBe(false);
    rooms.takeChanges();
    b.say({ t: 'leave' });
    expect(rooms.takeChanges()).toEqual([{ code, text: null }]);
    expect([rooms.nextDue(), rooms.isWatchful]).toEqual([Infinity, false]);
  });
});
