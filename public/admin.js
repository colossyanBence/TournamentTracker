let selectedWinnerName = null;
let selectedFinalistName = null;
let currentState = null;

async function api(endpoint, body) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  if (!res.ok) alert(data.error || 'Something went wrong');
  return data;
}

async function loadState() {
  const res = await fetch('/api/state');
  currentState = await res.json();
  render(currentState);
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function render(s) {
  currentState = s;
  selectedWinnerName = null;
  selectedFinalistName = null;

  if (s.phase === 'setup') renderSetup(s);
  else if (s.phase === 'match') renderMatch(s);
  else if (s.phase === 'finals') renderFinals(s);
  else if (s.phase === 'champion') renderChampion(s);
}

// --- Setup ---

function renderSetup(s) {
  showScreen('setup-screen');
  const list = document.getElementById('player-list');
  list.innerHTML = s.players.map(p =>
    `<li>${p.name}<button class="remove-btn" onclick="removePlayer('${p.name.replace(/'/g, "\\'")}')">&times;</button></li>`
  ).join('');
  document.getElementById('player-count').textContent = s.players.length;
  document.getElementById('start-btn').disabled = s.players.length < 2;
}

async function addPlayer() {
  const input = document.getElementById('player-name-input');
  const name = input.value.trim();
  if (!name) return;
  await api('/api/add-player', { name });
  input.value = '';
  input.focus();
}

async function removePlayer(name) {
  await api('/api/remove-player', { name });
}

async function startTournament() {
  await api('/api/start-tournament');
}

document.getElementById('player-name-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') addPlayer();
});

// --- Match ---

function renderMatch(s) {
  showScreen('match-screen');
  document.getElementById('match-number').textContent = s.matchNumber;
  document.getElementById('confirm-winner-btn').disabled = true;

  const noticeEl = document.getElementById('sitting-out-notice');
  if (s.sittingOut.length > 0) {
    noticeEl.innerHTML = `<div class="sitting-out">Sitting out this round (streak cap): ${s.sittingOut.join(', ')}</div>`;
  } else {
    noticeEl.innerHTML = '';
  }

  const arena = document.getElementById('match-arena');
  arena.innerHTML = s.currentMatch.map(p => `
    <div class="match-player" data-name="${p.name}" onclick="selectWinner('${p.name.replace(/'/g, "\\'")}')">
      ${p.streak >= 1 ? `<span class="streak-badge">${p.streak} streak</span>` : ''}
      <div class="name">${p.name}</div>
      <div class="stats">${p.wins} wins &middot; ${p.matches} played</div>
    </div>
  `).join('');

  const queueCard = document.getElementById('queue-section');
  if (s.players.length < 5) {
    queueCard.style.display = 'none';
  } else {
    queueCard.style.display = '';
    const queueList = document.getElementById('queue-list');
    queueList.innerHTML = s.queue.length > 0
      ? s.queue.map(p => `<li>${p.name} (${p.wins}W)</li>`).join('')
      : '<li style="color:#484f58;">Empty</li>';
  }

  renderRetired(s);
  renderScoreboard(s);
  renderHistory(s);
}

function selectWinner(name) {
  selectedWinnerName = name;
  document.querySelectorAll('.match-player').forEach(el => {
    el.classList.toggle('selected', el.dataset.name === name);
  });
  document.getElementById('confirm-winner-btn').disabled = false;
}

async function confirmWinner() {
  if (!selectedWinnerName) return;
  document.getElementById('confirm-winner-btn').disabled = true;
  await api('/api/select-winner', { name: selectedWinnerName });
}

function renderRetired(s) {
  const section = document.getElementById('retired-section');
  const list = document.getElementById('retired-list');
  if (s.retired.length > 0) {
    section.style.display = 'block';
    list.innerHTML = s.retired.map(p => `<li>${p.name} (${p.wins}W)</li>`).join('');
  } else {
    section.style.display = 'none';
  }
}

function renderScoreboard(s) {
  document.getElementById('scoreboard-body').innerHTML = s.players.map(p => `
    <tr style="${p.isRetired ? 'color:#ffd700;' : ''}">
      <td>${p.name} ${p.isRetired ? '&#11088;' : ''}</td>
      <td>${p.wins}</td>
      <td>${p.matches}</td>
    </tr>
  `).join('');
}

function renderHistory(s) {
  const log = document.getElementById('history-log');
  log.innerHTML = [...s.history].reverse().map(h =>
    `<div class="entry">Match #${h.match}: ${h.players.join(', ')} &rarr; <span class="winner-name">${h.winner}</span></div>`
  ).join('');
}

// --- Finals ---

function renderFinals(s) {
  showScreen('finals-screen');
  document.getElementById('crown-btn').disabled = true;

  const container = document.getElementById('finals-players');
  container.innerHTML = s.finalists.map(p => `
    <div class="finals-player" data-name="${p.name}" onclick="selectFinalist('${p.name.replace(/'/g, "\\'")}')">
      <div class="name">${p.name}</div>
      <div class="stats">${p.wins} wins &middot; ${p.matches} matches</div>
    </div>
  `).join('');
}

function selectFinalist(name) {
  selectedFinalistName = name;
  document.querySelectorAll('.finals-player').forEach(el => {
    el.classList.toggle('selected', el.dataset.name === name);
  });
  document.getElementById('crown-btn').disabled = false;
}

async function crownChampion() {
  if (!selectedFinalistName) return;
  document.getElementById('crown-btn').disabled = true;
  await api('/api/select-finalist', { name: selectedFinalistName });
}

// --- Champion ---

function renderChampion(s) {
  showScreen('champion-screen');
  document.getElementById('champion-name').textContent = s.champion;

  document.getElementById('final-scoreboard-body').innerHTML = s.players.map((p, i) => `
    <tr style="${p.name === s.champion ? 'color:#ffd700; font-weight:700;' : ''}">
      <td>${i + 1}</td>
      <td>${p.name} ${p.name === s.champion ? '&#127942;' : p.isRetired ? '&#11088;' : ''}</td>
      <td>${p.wins}</td>
      <td>${p.matches}</td>
    </tr>
  `).join('');
}

async function resetTournament() {
  await api('/api/reset');
}

// --- WebSocket for live sync ---

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);
  ws.onmessage = (e) => {
    const s = JSON.parse(e.data);
    render(s);
  };
  ws.onclose = () => setTimeout(connectWS, 2000);
}

loadState();
connectWS();
