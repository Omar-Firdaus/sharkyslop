#!/usr/bin/env node
/**
 * Serves the water demo and relays glass-1 Muse IMU data over WebSocket.
 * Spawns glass-1/software/muse/bridge.py and forwards its JSON-line protocol.
 */

const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const LEADERBOARD_PATH = path.join(ROOT, 'data', 'leaderboard.json');
const LEADERBOARD_LIMIT = 50;
const GLASS1_ROOT = process.env.GLASS1_ROOT || path.join(process.env.HOME || '', 'Desktop/glass-1');
const BRIDGE_SCRIPT = path.join(GLASS1_ROOT, 'software/muse/bridge.py');
const VENV_PYTHON = path.join(GLASS1_ROOT, 'software/muse/.venv/bin/python3');

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.obj': 'text/plain',
  '.mp3': 'audio/mpeg',
};

let bridgeProcess = null;
let bridgeReady = false;
let autoConnectSent = false;
const clients = new Set();

function getPythonPath() {
  if (fs.existsSync(VENV_PYTHON)) return VENV_PYTHON;
  return 'python3';
}

function broadcast(data) {
  const text = typeof data === 'string' ? data : JSON.stringify(data);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(text);
    }
  }
}

function sendBridgeCommand(command) {
  if (!bridgeProcess || !bridgeProcess.stdin.writable) return false;
  bridgeProcess.stdin.write(JSON.stringify(command) + '\n');
  return true;
}

function maybeAutoConnect() {
  if (autoConnectSent || clients.size === 0) return;
  autoConnectSent = true;
  sendBridgeCommand({ command: 'connect_auto' });
}

function startBridge() {
  if (bridgeProcess) return;

  if (!fs.existsSync(BRIDGE_SCRIPT)) {
    broadcast({
      type: 'error',
      message: `Muse bridge not found at ${BRIDGE_SCRIPT}. Set GLASS1_ROOT.`,
    });
    return;
  }

  bridgeProcess = spawn(getPythonPath(), [BRIDGE_SCRIPT], {
    cwd: path.dirname(BRIDGE_SCRIPT),
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
  });

  bridgeReady = false;
  autoConnectSent = false;

  let buffer = '';
  bridgeProcess.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    let index;
    while ((index = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        bridgeReady = true;
        broadcast(msg);
      } catch (err) {
        broadcast({ type: 'error', message: `Bridge parse error: ${err.message}` });
      }
    }
  });

  bridgeProcess.stderr.on('data', (chunk) => {
    process.stderr.write(`[muse-bridge] ${chunk}`);
  });

  bridgeProcess.on('exit', (code) => {
    bridgeProcess = null;
    bridgeReady = false;
    autoConnectSent = false;
    broadcast({ type: 'status', state: 'error', message: `Muse bridge exited (${code})` });
    if (clients.size > 0) {
      setTimeout(startBridge, 2000);
    }
  });
}

function stopBridge() {
  if (!bridgeProcess) return;
  sendBridgeCommand({ command: 'stop' });
  setTimeout(() => {
    if (bridgeProcess) bridgeProcess.kill();
  }, 500);
}

function serveStatic(req, res) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(req.url.split('?')[0]);
  } catch (err) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 10000) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sanitizeUsername(name) {
  if (typeof name !== 'string') return null;
  name = name.trim();
  if (name.length < 3 || name.length > 16) return null;
  if (!/^[a-zA-Z0-9_]+$/.test(name)) return null;
  return name;
}

function defaultLeaderboard() {
  return { headset: [], desktop: [] };
}

function loadLeaderboardSync() {
  try {
    if (!fs.existsSync(LEADERBOARD_PATH)) {
      return defaultLeaderboard();
    }
    const raw = fs.readFileSync(LEADERBOARD_PATH, 'utf8');
    const data = JSON.parse(raw);
    return {
      headset: Array.isArray(data.headset) ? data.headset : [],
      desktop: Array.isArray(data.desktop) ? data.desktop : [],
    };
  } catch (err) {
    return defaultLeaderboard();
  }
}

function saveLeaderboardSync(data) {
  const dir = path.dirname(LEADERBOARD_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(LEADERBOARD_PATH, JSON.stringify(data, null, 2));
}

function sortEntries(entries) {
  return entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.time !== a.time) return b.time - a.time;
    return new Date(b.at).getTime() - new Date(a.at).getTime();
  });
}

function rankEntry(entries, entry) {
  for (let i = 0; i < entries.length; i++) {
    const row = entries[i];
    if (row.score > entry.score) continue;
    if (row.score < entry.score) return i + 1;
    if (row.time > entry.time) continue;
    if (row.time < entry.time) return i + 1;
    if (new Date(row.at).getTime() >= new Date(entry.at).getTime()) return i + 1;
  }
  return entries.length;
}

function handleLeaderboardGet(req, res, url) {
  const mode = url.searchParams.get('mode') === 'desktop' ? 'desktop' : 'headset';
  const board = loadLeaderboardSync();
  const entries = sortEntries(board[mode].slice()).slice(0, LEADERBOARD_LIMIT);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ mode, entries }));
}

async function handleLeaderboardPost(req, res) {
  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, reason: 'invalid_json' }));
    return;
  }

  const username = sanitizeUsername(payload.username);
  const mode = payload.mode === 'desktop' ? 'desktop' : 'headset';
  const pickles = Math.max(0, Math.min(9999, Number(payload.pickles) || 0));
  const bonus = Math.max(-9999, Math.min(9999, Number(payload.bonus) || 0));
  const time = Math.max(0, Math.min(99999, Number(payload.time) || 0));
  const score = Math.max(-9999, Math.min(19998, Number(payload.score) || (pickles + bonus)));

  if (!username) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, reason: 'invalid_username' }));
    return;
  }

  const board = loadLeaderboardSync();
  const entry = {
    username,
    pickles,
    bonus,
    time,
    score,
    at: new Date().toISOString(),
  };

  board[mode].push(entry);
  board[mode] = sortEntries(board[mode]).slice(0, LEADERBOARD_LIMIT);
  saveLeaderboardSync(board);

  const rank = rankEntry(board[mode], entry);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, rank, mode, entry }));
}

async function handleRequest(req, res) {
  const host = req.headers.host || `localhost:${PORT}`;
  const url = new URL(req.url, `http://${host}`);

  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, port: PORT }));
    return;
  }

  if (url.pathname === '/api/leaderboard') {
    if (req.method === 'GET') {
      handleLeaderboardGet(req, res, url);
      return;
    }
    if (req.method === 'POST') {
      await handleLeaderboardPost(req, res);
      return;
    }
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, reason: 'method_not_allowed' }));
    return;
  }

  serveStatic(req, res);
}

const server = http.createServer(handleRequest);
const wss = new WebSocket.Server({ server, path: '/imu' });

wss.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use.`);
    process.exit(1);
  }
  throw err;
});

wss.on('connection', (ws) => {
  clients.add(ws);
  startBridge();

  ws.send(JSON.stringify({
    type: 'status',
    state: bridgeReady ? 'ready' : 'starting',
    message: 'Connected to IMU relay',
  }));

  maybeAutoConnect();

  ws.on('message', (raw) => {
    try {
      const command = JSON.parse(raw.toString());
      sendBridgeCommand(command);
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON command' }));
    }
  });

  ws.on('close', () => {
    clients.delete(ws);
    if (clients.size === 0) {
      stopBridge();
    }
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use.`);
    console.error('Stop the existing server: npm run stop');
    console.error('Or use another port: PORT=8081 npm start');
    process.exit(1);
  }
  throw err;
});

function portInUse(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(true));
    probe.once('listening', () => probe.close(() => resolve(false)));
    probe.listen(port);
  });
}

async function isGameServerRunning(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/`, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

async function main() {
  if (await portInUse(PORT)) {
    if (await isGameServerRunning(PORT)) {
      console.log(`Server already running on http://localhost:${PORT}`);
      console.log('Stop it first with: npm run stop');
      process.exit(0);
    }
    console.error(`Port ${PORT} is in use, but the game server is not responding.`);
    console.error('Try: npm run stop && npm start');
    console.error('Or use another port: PORT=8081 npm start');
    process.exit(1);
  }

  server.listen(PORT, () => {
    console.log(`WebGL Water + Muse IMU: http://localhost:${PORT}`);
    console.log(`IMU WebSocket: ws://localhost:${PORT}/imu`);
    console.log(`Glass-1 bridge: ${BRIDGE_SCRIPT}`);
  });
}

main();
