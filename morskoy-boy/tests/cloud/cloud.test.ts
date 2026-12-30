// Сервер комнат на настоящем движке Cloudflare (workerd), который работает здесь же, без интернета.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { rolldown } from 'rolldown';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { networkOf } from '../../server/network';
import { cellsOf, haloOf, randomFleet, type Fleet } from '../../src/engine/fleet';
import { createRandom } from '../../src/engine/prng';
import { PROTOCOL, type Fault, type RoomState, type ToPhone } from '../../src/net/protocol';

/** Настоящие сроки — минуты. Для проверки часов они уменьшены в 30 раз, остальное то же. */
const SHORT = 30;
const fleets: [Fleet, Fleet] = [randomFleet(createRandom('one')), randomFleet(createRandom('two'))];
const water = (fleet: Fleet) => Array.from({ length: 100 }, (_, c) => c).filter((c) => !fleet.some((s) => cellsOf(s).includes(c) || haloOf(s).includes(c)));

async function bundle(short: boolean): Promise<string> {
  const build = await rolldown({
    input: 'server/cloud.ts',
    external: ['cloudflare:workers'],
    plugins: [
      {
        name: 'short-clock',
        transform: (code) =>
          short ? code.replace(/(const (?:TURN_MS|OFFLINE_MS|SILENCE_MS|AWAY_MS) = )([\d_ *]+);/g, (_, head: string, value: string) => `${head}(${value}) / ${SHORT};`) : code,
      },
    ],
  });
  const { output } = await build.generate({ format: 'esm' });
  return output[0].code;
}

const start = async (script: string, folder: string) => {
  const cloud = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script,
    compatibilityDate: '2026-12-01',
    name: 'rooms',
    durableObjects: { HALL: { className: 'Hall', useSQLite: true } },
    resourcePersistencePath: folder,
    telemetry: { enabled: false },
  }));
  return { cloud, url: await cloud.ready };
};
type Cloud = Awaited<ReturnType<typeof start>>;

class Player {
  inbox: ToPhone[] = [];
  closed: number | null = null;
  private constructor(readonly socket: WebSocket) {
    socket.on('message', (data) => this.inbox.push(JSON.parse(String(data)) as ToPhone));
    socket.on('close', (code) => (this.closed = code));
    socket.on('error', () => undefined);
  }
  static async open({ url }: Cloud): Promise<Player> {
    const socket = new WebSocket(new URL('/ws', url).href.replace('http', 'ws'));
    const player = new Player(socket);
    await new Promise((done, fail) => socket.on('open', done).on('error', fail));
    return player;
  }
  say(message: Record<string, unknown>) {
    this.socket.send(JSON.stringify({ p: PROTOCOL, ...message }));
  }
  get state(): RoomState | undefined {
    return this.inbox.filter((m) => m.t === 'state').at(-1)?.state;
  }
  get seat() {
    return this.inbox.filter((m) => m.t === 'seat').at(-1)!;
  }
  get faults(): Fault[] {
    return this.inbox.filter((m) => m.t === 'fault').map((m) => m.fault);
  }
  async until(check: (state: RoomState) => boolean, ms = 5000): Promise<RoomState> {
    await expect.poll(() => !!this.state && check(this.state), { timeout: ms, interval: 15 }).toBe(true);
    return this.state!;
  }
  async fire(cell: number): Promise<RoomState> {
    const { v } = this.state!;
    this.say({ t: 'fire', cell, v });
    return this.until((s) => s.v > v);
  }
}

async function battle(cloud: Cloud): Promise<{ me: Player; foe: Player; target: Fleet }> {
  const [a, b] = [await Player.open(cloud), await Player.open(cloud)];
  a.say({ t: 'create' });
  await a.until((s) => s.phase === 'waiting');
  b.say({ t: 'join', code: a.seat.code });
  await b.until((s) => s.phase === 'placing');
  a.say({ t: 'fleet', fleet: fleets[0] });
  b.say({ t: 'fleet', fleet: fleets[1] });
  await Promise.all([a, b].map((p) => p.until((s) => s.phase === 'battle')));
  return a.state!.view!.turn === 'me' ? { me: a, foe: b, target: fleets[1] } : { me: b, foe: a, target: fleets[0] };
}

const nap = ({ cloud }: Cloud) => cloud.unsafeEvictDurableObject('rooms', 'Hall', { name: 'hall', webSockets: 'hibernate' });

describe('обычные сроки', () => {
  const folder = mkdtempSync(join(tmpdir(), 'hall-'));
  let script: string;
  let here: Cloud;
  beforeAll(async () => {
    script = await bundle(false);
    here = await start(script, folder);
  }, 30_000);
  afterAll(async () => {
    await here.cloud.dispose();
    rmSync(folder, { recursive: true });
  });

  it('партия до победы и реванш', async () => {
    const { me, foe, target } = await battle(here);
    for (const cell of target.flatMap(cellsOf)) await me.fire(cell);
    expect(me.state).toMatchObject({ phase: 'over', reason: 'fleet', view: { winner: 'me' } });
    me.say({ t: 'rematch' });
    foe.say({ t: 'rematch' });
    await me.until((s) => s.phase === 'placing');
  });

  it('сон посреди партии: соединения живы, ход, поле и чужие корабли на месте', async () => {
    const { me, foe, target } = await battle(here);
    await me.fire(cellsOf(target[0]!)[0]!);
    await foe.until((s) => s.view!.shots === 0 && s.v === me.state!.v);
    const heard = [me.inbox.length, foe.inbox.length];
    await nap(here);
    const after = await me.fire(cellsOf(target[0]!)[1]!);
    expect(after.view).toMatchObject({ shots: 2, turn: 'me', foeRest: [] });
    // Проснувшись, сервер не прислал ничего лишнего: по одному ответу на выстрел.
    await foe.until((s) => s.v === after.v);
    expect([me.inbox.length, foe.inbox.length]).toEqual(heard.map((n) => n + 1));
    expect([me.closed, foe.closed]).toEqual([null, null]);
  });

  it('«я здесь» получает ответ и во сне', async () => {
    const player = await Player.open(here);
    await nap(here);
    player.socket.send('{"t":"ping"}');
    await expect.poll(() => player.inbox).toEqual([{ t: 'pong' }]);
  });

  it('ушёл во сне: соперник узнаёт, вернуться можно только со своей меткой', async () => {
    const { me, foe } = await battle(here);
    const { code, token } = me.seat;
    await nap(here);
    me.socket.close();
    await foe.until((s) => !s.foe!.online);
    const back = await Player.open(here);
    back.say({ t: 'resume', code, token });
    await back.until((s) => s.phase === 'battle');
    await foe.until((s) => s.foe!.online);
    // Второе окно вытесняет первое, и сон этого не отменяет.
    const second = await Player.open(here);
    second.say({ t: 'resume', code, token });
    await expect.poll(() => back.faults).toEqual(['replaced']);
    await nap(here);
    const { v } = foe.state!;
    back.say({ t: 'leave' });
    second.say({ t: 'leave' });
    const end = await foe.until((s) => s.v > v);
    expect(end).toMatchObject({ reason: 'resign', view: { winner: 'me' } });
    // Последним: после неверной метки сервер минуту не спит, чтобы не забыть счёт попыток.
    const thief = await Player.open(here);
    thief.say({ t: 'resume', code, token: 'чужая' });
    await expect.poll(() => thief.faults).toEqual(['no-room']);
  });

  it('перезапуск: оба возвращаются на ту же доску', async () => {
    const { me, foe, target } = await battle(here);
    const before = (await me.fire(cellsOf(target[0]!)[0]!)).view;
    const seats = [me.seat, foe.seat];
    await here.cloud.dispose();
    here = await start(script, folder);
    const [a, b] = [await Player.open(here), await Player.open(here)];
    a.say({ t: 'resume', code: seats[0]!.code, token: seats[0]!.token });
    b.say({ t: 'resume', code: seats[1]!.code, token: seats[1]!.token });
    await b.until((s) => s.foe!.online);
    expect(a.state!.view).toEqual(before);
    await a.fire(water(target)[0]!);
    expect((await b.until((s) => s.view!.turn === 'me')).view!.fleet).toEqual(target);
  }, 20_000);

  it('мусор, большое сообщение и поток сообщений закрывают только своё соединение', async () => {
    const { me, foe, target } = await battle(here);
    const bad: [string | Buffer, number][] = [['{', 1007], [Buffer.from([1]), 1008], [JSON.stringify({ t: 'x'.repeat(5000) }), 1009]];
    for (const [data, code] of bad) {
      const player = await Player.open(here);
      player.socket.send(data);
      await expect.poll(() => player.closed).toBe(code);
    }
    const loud = await Player.open(here);
    for (let i = 0; i < 60; i++) loud.say({ t: 'нет' });
    await expect.poll(() => loud.closed).toBe(1008);
    await me.fire(cellsOf(target[0]!)[0]!);
    expect(foe.closed).toBeNull();
  });

  it('код перебором не подобрать', async () => {
    const { me } = await battle(here);
    let last: Player | undefined;
    for (let i = 0; i < 12; i++) {
      last = await Player.open(here);
      last.say({ t: 'join', code: 'нет' });
      await expect.poll(() => last!.faults.length).toBe(1);
    }
    expect(last!.faults).toEqual(['too-many']);
    last = await Player.open(here);
    last.say({ t: 'join', code: me.seat.code });
    await expect.poll(() => last!.faults).toEqual(['too-many']);
  });

  it('страницы: проверка жизни, приглашение и ничего лишнего', async () => {
    const get = async (path: string) => {
      const answer = await fetch(new URL(path, here.url));
      return [answer.status, await answer.text()] as const;
    };
    expect(await get('/health')).toEqual([200, 'ok']);
    expect((await get('/?room=012345'))[1]).toContain('введите код: 012345');
    for (const path of ['/', '/?room=<b>', '/?room=1234567', '/server/cloud.ts']) expect(await get(path)).toEqual([404, '']);
    expect((await get('/ws'))[0]).toBe(426);
  });
});

describe('часы, сроки короче в 30 раз', () => {
  const folder = mkdtempSync(join(tmpdir(), 'hall-'));
  let here: Cloud;
  const alive: ReturnType<typeof setInterval>[] = [];
  /** Как телефон: каждые 20 секунд (здесь — 2/3) напоминает о себе. */
  const beat = (...players: Player[]) => players.forEach((p) => alive.push(setInterval(() => p.socket.readyState === 1 && p.socket.send('{"t":"ping"}'), 20_000 / SHORT)));
  beforeAll(async () => {
    here = await start(await bundle(true), folder);
  }, 30_000);
  afterAll(async () => {
    alive.forEach(clearInterval);
    await here.cloud.dispose();
    rmSync(folder, { recursive: true });
  });

  it('никто не ходит: ход переходит сам, даже если сервер спал; потом поражение', async () => {
    const { me, foe } = await battle(here);
    beat(me, foe);
    await nap(here);
    await foe.until((s) => s.view!.turn === 'me', 6000);
    const end = await foe.until((s) => s.phase === 'over', 20_000);
    expect(end).toMatchObject({ reason: 'timeout' });
    expect([me.closed, foe.closed]).toEqual([null, null]);
  }, 30_000);

  it('сон сервера не продлевает жизнь замолчавшему соединению', async () => {
    const { me, foe } = await battle(here);
    beat(foe);
    await nap(here);
    // С запасом меньше второго срока: заново отсчёт не начинается.
    await foe.until((s) => !s.foe!.online, 1.6 * (50_000 / SHORT));
    expect(me.state!.phase).toBe('battle');
  });

  it('замолчавшее соединение закрывается, потом засчитывается поражение', async () => {
    const { me, foe, target } = await battle(here);
    beat(foe);
    await me.fire(water(target)[0]!);
    await foe.until((s) => !s.foe!.online, 5000);
    expect((await foe.until((s) => s.phase === 'over', 10_000)).view!.winner).toBe('me');
  }, 20_000);
});

it('сеть игрока: IPv4 целиком, IPv6 — первые четыре части', () => {
  expect(['1.2.3.4', '2001:db8:0:1:2:3:4:5', '2001:DB8::1', '2001:0db8:0000:0001::9', '::1', ''].map(networkOf)).toEqual([
    '1.2.3.4', '2001:db8:0:1', '2001:db8:0:0', '2001:db8:0:1', '0:0:0:0', '',
  ]);
});
