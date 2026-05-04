const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const WINS_TO_RETIRE = 4;
const STREAK_CAP = 2;
const MIN_PLAYERS = 2;

function matchSize() {
  const active = state.players.length - state.retired.length;
  return Math.min(4, active);
}

const state = {
  phase: 'setup',
  players: [],
  queue: [],
  currentMatch: [],
  retired: [],
  matchNumber: 0,
  history: [],
  champion: null,
  finalists: []
};

function getPublicState() {
  const retiredNames = new Set(state.retired.map(p => p.name));
  const sortedPlayers = [...state.players].sort((a, b) => b.wins - a.wins || a.matches - b.matches);
  return {
    phase: state.phase,
    players: sortedPlayers.map(p => ({
      name: p.name,
      wins: p.wins,
      matches: p.matches,
      streak: p.streak,
      isRetired: retiredNames.has(p.name)
    })),
    queue: state.queue.map(p => ({ name: p.name, wins: p.wins })),
    currentMatch: state.currentMatch.map(p => ({
      name: p.name,
      wins: p.wins,
      matches: p.matches,
      streak: p.streak
    })),
    retired: state.retired.map(p => ({ name: p.name, wins: p.wins })),
    matchNumber: state.matchNumber,
    history: state.history,
    champion: state.champion,
    finalists: state.finalists.map(p => ({
      name: p.name,
      wins: p.wins,
      matches: p.matches
    })),
    sittingOut: state.players
      .filter(p => p.sittingOut && !retiredNames.has(p.name))
      .map(p => p.name)
  };
}

function broadcast() {
  const data = JSON.stringify(getPublicState());
  wss.clients.forEach(client => {
    if (client.readyState === 1) client.send(data);
  });
}

function findPlayer(name) {
  return state.players.find(p => p.name === name);
}

function fillMatch(existing) {
  const match = [...existing];
  const size = matchSize();
  while (match.length < size && state.queue.length > 0) {
    const next = state.queue.shift();
    if (next.sittingOut) next.sittingOut = false;
    match.push(next);
  }
  return match;
}

function computeFinalists() {
  const finalists = [...state.retired];
  const targetSize = Math.min(4, state.players.length);
  if (finalists.length < targetSize) {
    const remaining = state.players
      .filter(p => !state.retired.includes(p))
      .sort((a, b) => b.wins - a.wins);
    while (finalists.length < targetSize && remaining.length > 0) {
      finalists.push(remaining.shift());
    }
  }
  return finalists;
}

// --- Routes ---

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'viewer.html'));
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});

app.get('/api/state', (_req, res) => {
  res.json(getPublicState());
});

app.post('/api/add-player', (req, res) => {
  const { name } = req.body;
  if (!name || typeof name !== 'string') return res.status(400).json({ error: 'Name required' });
  const trimmed = name.trim();
  if (!trimmed) return res.status(400).json({ error: 'Name required' });
  if (state.phase !== 'setup') return res.status(400).json({ error: 'Tournament already started' });
  if (state.players.find(p => p.name.toLowerCase() === trimmed.toLowerCase())) {
    return res.status(400).json({ error: 'Duplicate name' });
  }
  state.players.push({ name: trimmed, wins: 0, matches: 0, streak: 0, sittingOut: false });
  broadcast();
  res.json({ ok: true });
});

app.post('/api/remove-player', (req, res) => {
  const { name } = req.body;
  if (state.phase !== 'setup') return res.status(400).json({ error: 'Tournament already started' });
  const idx = state.players.findIndex(p => p.name === name);
  if (idx === -1) return res.status(404).json({ error: 'Player not found' });
  state.players.splice(idx, 1);
  broadcast();
  res.json({ ok: true });
});

app.post('/api/start-tournament', (_req, res) => {
  if (state.phase !== 'setup') return res.status(400).json({ error: 'Already started' });
  if (state.players.length < MIN_PLAYERS) return res.status(400).json({ error: `Need at least ${MIN_PLAYERS} players` });

  for (let i = state.players.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.players[i], state.players[j]] = [state.players[j], state.players[i]];
  }
  state.queue = [...state.players];
  const size = matchSize();
  state.currentMatch = state.queue.splice(0, size);
  state.matchNumber = 1;
  state.phase = 'match';
  broadcast();
  res.json({ ok: true });
});

app.post('/api/select-winner', (req, res) => {
  const { name } = req.body;
  if (state.phase !== 'match') return res.status(400).json({ error: 'Not in match phase' });

  const winnerIdx = state.currentMatch.findIndex(p => p.name === name);
  if (winnerIdx === -1) return res.status(400).json({ error: 'Player not in current match' });

  const winner = state.currentMatch[winnerIdx];
  winner.wins++;
  winner.streak++;
  winner.matches++;

  const losers = state.currentMatch.filter((_, i) => i !== winnerIdx);
  losers.forEach(p => { p.streak = 0; p.matches++; });

  state.history.push({
    match: state.matchNumber,
    players: state.currentMatch.map(p => p.name),
    winner: winner.name
  });

  if (winner.wins >= WINS_TO_RETIRE) {
    state.retired.push(winner);
    winner.streak = 0;

    const activeAfterRetire = state.players.length - state.retired.length;
    if (state.retired.length >= 4 || activeAfterRetire < MIN_PLAYERS) {
      state.finalists = computeFinalists();
      state.phase = 'finals';
      broadcast();
      return res.json({ ok: true, phase: 'finals' });
    }

    state.queue.push(...losers);
    state.currentMatch = fillMatch([]);
  } else if (winner.streak >= STREAK_CAP) {
    winner.sittingOut = true;
    winner.streak = 0;
    state.queue.push(...losers);
    state.queue.push(winner);
    state.currentMatch = fillMatch([]);
  } else {
    state.queue.push(...losers);
    state.currentMatch = fillMatch([winner]);
  }

  state.matchNumber++;

  const active = state.players.length - state.retired.length;
  if (active < MIN_PLAYERS) {
    state.finalists = computeFinalists();
    state.phase = 'finals';
  }

  broadcast();
  res.json({ ok: true, phase: state.phase });
});

app.post('/api/select-finalist', (req, res) => {
  const { name } = req.body;
  if (state.phase !== 'finals') return res.status(400).json({ error: 'Not in finals phase' });

  const champion = state.finalists.find(p => p.name === name);
  if (!champion) return res.status(400).json({ error: 'Not a finalist' });

  champion.wins++;
  champion.matches++;
  state.finalists.forEach(p => {
    if (p.name !== name) p.matches++;
  });

  state.champion = champion.name;
  state.phase = 'champion';
  broadcast();
  res.json({ ok: true });
});

app.post('/api/reset', (_req, res) => {
  state.phase = 'setup';
  state.players.forEach(p => {
    p.wins = 0;
    p.matches = 0;
    p.streak = 0;
    p.sittingOut = false;
  });
  state.queue = [];
  state.currentMatch = [];
  state.retired = [];
  state.matchNumber = 0;
  state.history = [];
  state.champion = null;
  state.finalists = [];
  broadcast();
  res.json({ ok: true });
});

wss.on('connection', (ws) => {
  ws.send(JSON.stringify(getPublicState()));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Tournament server running at http://localhost:${PORT}`);
  console.log(`Admin panel: http://localhost:${PORT}/admin`);
});
