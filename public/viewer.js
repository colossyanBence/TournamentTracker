function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function render(s) {
  if (s.phase === 'setup') renderWaiting(s);
  else if (s.phase === 'match') renderMatch(s);
  else if (s.phase === 'finals') renderFinals(s);
  else if (s.phase === 'champion') renderChampion(s);
}

// --- Waiting ---

function renderWaiting(s) {
  showScreen('waiting-screen');
  const el = document.getElementById('waiting-players');
  if (s.players.length > 0) {
    el.innerHTML =
      `<p style="color:#c9d1d9; margin-bottom:8px;">${s.players.length} player(s) registered:</p>` +
      `<ul class="player-list" style="justify-content:center;">${s.players.map(p => `<li>${p.name}</li>`).join('')}</ul>`;
  } else {
    el.innerHTML = '';
  }
}

// --- Match ---

function renderMatch(s) {
  showScreen('match-screen');
  document.getElementById('match-number').textContent = s.matchNumber;

  const noticeEl = document.getElementById('sitting-out-notice');
  if (s.sittingOut.length > 0) {
    noticeEl.innerHTML = `<div class="sitting-out">Sitting out this round (streak cap): ${s.sittingOut.join(', ')}</div>`;
  } else {
    noticeEl.innerHTML = '';
  }

  const arena = document.getElementById('match-arena');
  arena.innerHTML = s.currentMatch.map(p => `
    <div class="match-player" style="cursor:default;">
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

  const section = document.getElementById('retired-section');
  const list = document.getElementById('retired-list');
  if (s.retired.length > 0) {
    section.style.display = 'block';
    list.innerHTML = s.retired.map(p => `<li>${p.name} (${p.wins}W)</li>`).join('');
  } else {
    section.style.display = 'none';
  }

  document.getElementById('scoreboard-body').innerHTML = s.players.map(p => `
    <tr style="${p.isRetired ? 'color:#ffd700;' : ''}">
      <td>${p.name} ${p.isRetired ? '&#11088;' : ''}</td>
      <td>${p.wins}</td>
      <td>${p.matches}</td>
    </tr>
  `).join('');

  const log = document.getElementById('history-log');
  log.innerHTML = [...s.history].reverse().map(h =>
    `<div class="entry">Match #${h.match}: ${h.players.join(', ')} &rarr; <span class="winner-name">${h.winner}</span></div>`
  ).join('');
}

// --- Finals ---

function renderFinals(s) {
  showScreen('finals-screen');
  const container = document.getElementById('finals-players');
  container.innerHTML = s.finalists.map(p => `
    <div class="finals-player" style="cursor:default;">
      <div class="name">${p.name}</div>
      <div class="stats">${p.wins} wins &middot; ${p.matches} matches</div>
    </div>
  `).join('');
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

// --- WebSocket ---

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);
  ws.onmessage = (e) => render(JSON.parse(e.data));
  ws.onclose = () => setTimeout(connectWS, 2000);
}

fetch('/api/state').then(r => r.json()).then(render);
connectWS();
