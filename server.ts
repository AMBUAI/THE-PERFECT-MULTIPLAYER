import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { WEAPON_CATALOG } from './shared/weapons.ts';
import { GameRoomManager } from './server/GameRoomManager.ts';
import { PersistenceStore } from './server/PersistenceStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isDev = process.env.NODE_ENV !== 'production';
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// Sliding-window rate limiter per IP for REST API endpoints
const ipRequestBuckets = new Map<string, number[]>();
function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${ip}:${req.path}`;
    const now = Date.now();
    const hits = (ipRequestBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      res.status(429).json({ error: 'Rate limit exceeded — please wait a moment.' });
      return;
    }
    hits.push(now);
    ipRequestBuckets.set(key, hits);
    if (ipRequestBuckets.size > 5000) {
      for (const [k, v] of ipRequestBuckets.entries()) {
        if (v.length === 0 || now - v[v.length - 1] >= windowMs) {
          ipRequestBuckets.delete(k);
        }
      }
    }
    next();
  };
}

// Optional CORS headers when frontend & backend are deployed on separate origins
app.use('/api', (req, res, next) => {
  const allowedOrigin = process.env.CORS_ORIGIN?.trim() || '*';
  res.header('Access-Control-Allow-Origin', allowedOrigin);
  res.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use('/api', createRateLimiter(160, 60_000));

function extractBearerToken(req: express.Request): string | undefined {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return undefined;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : undefined;
}

const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 64 * 1024,
});

const store = new PersistenceStore();
await store.init();

const roomManager = new GameRoomManager(store);

// REST API Endpoints
app.get('/api/health', (_req, res) => {
  const stats = roomManager.getStats();
  res.json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    activeRooms: stats.activeRooms,
    totalPlayers: stats.totalPlayers,
    humanPlayers: stats.humanPlayers,
    activeMatches: stats.activeMatches,
    timestamp: Date.now(),
  });
});

app.get('/api/weapons', (_req, res) => {
  res.json(WEAPON_CATALOG);
});

app.get('/api/rooms', (_req, res) => {
  res.json({
    rooms: roomManager.listPublicRooms(),
  });
});

app.get('/api/rooms/:code', (req, res) => {
  const rawCode = typeof req.params.code === 'string' ? req.params.code.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{4,6}$/.test(rawCode)) {
    res.status(400).json({ error: 'Invalid room code format (expected 5 alphanumeric characters)' });
    return;
  }
  const preview = roomManager.getRoomPreviewByCode(rawCode);
  if (!preview) {
    res.status(404).json({ error: 'Room not found or match closed' });
    return;
  }
  res.json({ exists: true, ...preview });
});

app.post('/api/players/upsert', (req, res) => {
  const bearerToken = extractBearerToken(req);
  const result = roomManager.upsertPlayerProfile(req.body || {}, bearerToken);
  if (!result) {
    res.status(400).json({ error: 'Valid publicCode is required' });
    return;
  }
  if (result.unauthorized) {
    res.status(401).json({ error: 'Unauthorized: invalid or missing session token' });
    return;
  }
  res.json({
    ok: true,
    player: result.record,
    recoveryKey: result.recoveryKey,
    sessionToken: result.sessionToken,
  });
});

app.post('/api/players/restore', createRateLimiter(12, 60_000), (req, res) => {
  const { publicCode, recoveryKey } = req.body || {};
  const restored = roomManager.restorePlayerByRecoveryKey(publicCode, recoveryKey);
  if (!restored) {
    res.status(403).json({ error: 'Invalid Operator ID or Recovery Key' });
    return;
  }
  res.json({
    ok: true,
    player: restored.record,
    sessionToken: restored.sessionToken,
  });
});

app.get('/api/players/:publicCode', (req, res) => {
  const player = roomManager.getPlayerByPublicCode(req.params.publicCode);
  if (!player) {
    res.status(404).json({ error: 'Operator not found' });
    return;
  }
  res.json({ player });
});

function isCallerAuthorized(publicCode: unknown, bearerToken?: string): boolean {
  if (typeof publicCode !== 'string' || !publicCode.trim()) return false;
  const code = publicCode.trim();
  if (!store.hasSessionCredential(code)) return true;
  return store.verifyBearerToken(code, bearerToken);
}

app.post('/api/friends', (req, res) => {
  const { myPublicCode, friendCode } = req.body || {};
  if (!isCallerAuthorized(myPublicCode, extractBearerToken(req))) {
    res.status(401).json({ error: 'Unauthorized: valid session token required' });
    return;
  }
  const friend = roomManager.addFriend(myPublicCode, friendCode);
  if (!friend) {
    res.status(400).json({ error: 'Valid myPublicCode and friendCode are required (or user is blocked)' });
    return;
  }
  res.json({ ok: true, friend });
});

app.delete('/api/friends', (req, res) => {
  const { myPublicCode, friendCode } = req.body || {};
  if (!isCallerAuthorized(myPublicCode, extractBearerToken(req))) {
    res.status(401).json({ error: 'Unauthorized: valid session token required' });
    return;
  }
  const removed = roomManager.removeFriend(myPublicCode, friendCode);
  if (!removed) {
    res.status(400).json({ error: 'Valid myPublicCode and friendCode are required' });
    return;
  }
  res.json({ ok: true });
});

app.get('/api/friends/:publicCode', (req, res) => {
  const friends = roomManager.getFriends(req.params.publicCode);
  res.json({ friends });
});

app.post('/api/players/block', (req, res) => {
  const { myPublicCode, targetCode, unblock } = req.body || {};
  if (!isCallerAuthorized(myPublicCode, extractBearerToken(req))) {
    res.status(401).json({ error: 'Unauthorized: valid session token required' });
    return;
  }
  const ok = unblock
    ? roomManager.unblockPlayer(myPublicCode, targetCode)
    : roomManager.blockPlayer(myPublicCode, targetCode);
  if (!ok) {
    res.status(400).json({ error: 'Valid myPublicCode and targetCode are required' });
    return;
  }
  res.json({ ok: true, blocked: roomManager.getBlockedCodes(myPublicCode) });
});

app.get('/api/players/blocked/:publicCode', (req, res) => {
  res.json({ blocked: roomManager.getBlockedCodes(req.params.publicCode) });
});

app.post('/api/players/report', createRateLimiter(10, 60_000), (req, res) => {
  const { reporterCode, targetCode, reason, category } = req.body || {};
  if (!isCallerAuthorized(reporterCode, extractBearerToken(req))) {
    res.status(401).json({ error: 'Unauthorized: valid session token required' });
    return;
  }
  const result = roomManager.reportPlayer(reporterCode, targetCode, reason, category);
  if (!result) {
    res.status(400).json({ error: 'Valid reporterCode, targetCode, and reason are required' });
    return;
  }
  if ('duplicate' in result && result.duplicate) {
    res.status(429).json({ error: 'You already submitted a report for this operator recently. Please wait 5 minutes.' });
    return;
  }
  const reportId = 'id' in result ? result.id : result.record?.id;
  res.json({ ok: true, reportId });
});

// WebSocket Connection Routing & Heartbeat
interface TrackedSocket extends WebSocket {
  isAlive?: boolean;
}

wss.on('connection', (ws: TrackedSocket) => {
  ws.isAlive = true;
  roomManager.handleConnection(ws);

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (data) => {
    roomManager.handleMessage(ws, data as Buffer);
  });

  ws.on('close', () => {
    roomManager.handleDisconnect(ws);
  });

  ws.on('error', () => {
    roomManager.handleDisconnect(ws);
  });
});

const heartbeatInterval = setInterval(() => {
  for (const client of wss.clients) {
    const tracked = client as TrackedSocket;
    if (tracked.isAlive === false) {
      roomManager.handleDisconnect(tracked);
      tracked.terminate();
      continue;
    }
    tracked.isAlive = false;
    tracked.ping();
  }
}, 30_000);

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

// Vite middleware in dev, static production bundle in production
async function startServer() {
  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (normalized.includes('/models/') || normalized.includes('/draco/')) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          } else if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/manifest.json')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path === '/ws') {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`[The Perfect Multiplayer] Server listening on http://${HOST}:${PORT} (${isDev ? 'dev' : 'production'})`);
  });
}

async function shutdown() {
  clearInterval(heartbeatInterval);
  roomManager.dispose();
  await store.dispose();
  wss.close();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

startServer();
