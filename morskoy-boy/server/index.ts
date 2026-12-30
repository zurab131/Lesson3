// Сервер игры: раздаёт саму игру из dist/ и ведёт комнаты по адресу /ws.
// Запуск: npm start. Порт — переменная PORT, по умолчанию 8787.
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { Rooms, type Phone } from './rooms';

const PORT = Number(process.env.PORT ?? 8787);
const ROOT = resolve(process.env.STATIC_DIR ?? 'dist');
/** За своим прокси настоящий адрес игрока лежит в заголовке. Без прокси ему верить нельзя. */
const BEHIND_PROXY = process.env.TRUST_PROXY === '1';
const MAX_PHONES = 5000;
/** Столько сообщений подряд прощается, дальше одно место освобождается каждые 100 мс. */
const BURST = 30;
/** Живой телефон напоминает о себе каждые 20 секунд. */
const SILENCE_MS = 50_000;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

const rooms = new Rooms({ now: () => performance.now(), random: (limit) => randomInt(limit), token: () => randomBytes(16).toString('hex') });

/** Файл для незаконченных партий. Без него перезапуск сервера их обрывает. */
const STATE_FILE = process.env.STATE_FILE ?? '';
let written = 0;
function saveRooms(): void {
  if (!STATE_FILE) return;
  const { changes } = rooms;
  try {
    // Сначала рядом, потом на место: обрыв посреди записи не портит прежнюю. В файле расстановки, поэтому он только для сервера.
    writeFileSync(`${STATE_FILE}.new`, rooms.dump(), { mode: 0o600 });
    renameSync(`${STATE_FILE}.new`, STATE_FILE);
    written = changes;
  } catch (error) {
    console.error('Не удалось сохранить партии', error);
  }
}
if (STATE_FILE) {
  try {
    rooms.load(readFileSync(STATE_FILE, 'utf8'));
  } catch {
    // Первый запуск: файла ещё нет.
  }
}

const web = createServer(async (request, response) => {
  const end = (status: number, body: string | Buffer = '', type = '.txt', cache = 'no-cache') => {
    response.writeHead(status, {
      'Content-Type': TYPES[type] ?? 'application/octet-stream',
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') return end(405);
  let path: string;
  try {
    path = decodeURIComponent(new URL(request.url ?? '/', 'http://game').pathname);
  } catch {
    return end(400);
  }
  if (path === '/health') return end(200, 'ok');
  const file = resolve(ROOT, `.${path === '/' ? '/index.html' : path}`);
  if (!file.startsWith(ROOT + sep) || path.includes('\0')) return end(404);
  try {
    end(200, await readFile(file), extname(file), path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  } catch {
    end(404);
  }
});

const sockets = new WebSocketServer({ server: web, path: '/ws', maxPayload: 4096, perMessageDeflate: false });
const lastSeen = new Map<WebSocket, number>();

const addressOf = (request: IncomingMessage) =>
  (BEHIND_PROXY && String(request.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim()) || (request.socket.remoteAddress ?? '');

sockets.on('connection', (socket, request) => {
  if (sockets.clients.size > MAX_PHONES) return socket.close(1013);
  const phone: Phone = {
    address: addressOf(request),
    send: (message) => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
    },
  };
  let budget = BURST;
  let refilled = performance.now();
  lastSeen.set(socket, refilled);
  socket.on('message', (data, isBinary) => {
    const now = performance.now();
    budget = Math.min(BURST, budget + (now - refilled) / 100) - 1;
    refilled = now;
    if (budget < 0 || isBinary) return socket.close(1008);
    lastSeen.set(socket, now);
    let message: unknown;
    try {
      message = JSON.parse(String(data));
    } catch {
      return socket.close(1007);
    }
    rooms.receive(phone, message);
  });
  socket.on('error', () => undefined);
  socket.on('close', () => {
    lastSeen.delete(socket);
    rooms.drop(phone);
  });
});

setInterval(() => {
  const now = performance.now();
  for (const [socket, at] of lastSeen) if (now - at > SILENCE_MS) socket.terminate();
  rooms.tick();
  if (rooms.changes !== written) saveRooms();
}, 1000);

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    saveRooms();
    process.exit(0);
  });
}

web.listen(PORT, () => console.log(`Морской бой: http://localhost:${PORT}`));
