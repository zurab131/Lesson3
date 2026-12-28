import type { Fleet } from '../engine/fleet';
import type { View } from '../engine/match';

/** Правила разговора телефона с сервером. Меняются только вместе с номером. */
export const PROTOCOL = 1;
export const CODE_LENGTH = 6;
export const isCode = (v: unknown): v is string => typeof v === 'string' && /^\d{6}$/.test(v);

/** Столько даётся на один ход. */
export const TURN_MS = 90_000;
/** Столько ходов подряд можно пропустить: следующий пропуск — поражение. */
export const MAX_PASSES = 2;
/** Столько соперник ждёт того, у кого пропала связь. */
export const OFFLINE_MS = 120_000;

export type ToServer =
  | { t: 'create'; p: number }
  | { t: 'join'; p: number; code: string }
  | { t: 'resume'; p: number; code: string; token: string }
  | { t: 'fleet'; fleet: Fleet }
  /** `v` — номер состояния, которое видел игрок. Выстрел по устаревшему не засчитывается. */
  | { t: 'fire'; cell: number; v: number }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'ping' };

export type Phase = 'waiting' | 'placing' | 'battle' | 'over';
/** Почему кончилась партия: флот открыт, сдался, долго не ходил, пропала связь. */
export type Reason = 'fleet' | 'resign' | 'timeout' | 'offline';

export interface RoomState {
  v: number;
  phase: Phase;
  code: string;
  /** Мой флот принят. */
  ready: boolean;
  foe: { online: boolean; ready: boolean; rematch: boolean; gone: boolean } | null;
  /** Я уже попросил реванш. */
  rematch: boolean;
  view: View | null;
  /** Сколько осталось на ход, мс. */
  turnMs: number | null;
  /** Через сколько закончится ожидание пропавшего соперника, мс. */
  graceMs: number | null;
  reason: Reason | null;
}

export type Fault =
  | 'no-room'
  | 'full'
  | 'too-many'
  | 'busy'
  | 'version'
  | 'bad-fleet'
  /** Комната закрыта: соперник ушёл до начала или все долго молчали. */
  | 'closed'
  /** В ту же комнату вошли с другого окна. */
  | 'replaced';

export type ToPhone =
  | { t: 'seat'; code: string; token: string }
  | { t: 'state'; state: RoomState }
  | { t: 'fault'; fault: Fault }
  | { t: 'pong' };
