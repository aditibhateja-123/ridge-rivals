import './style.css';
import { PRESETS, STAGE_COUNT, THEMES } from '../shared/levels.js';
import { Terrain } from './terrain.js';
import { Car, wrap } from './physics.js';
import { Bot } from './bot.js';
import { World, LANES } from './render.js';
import * as AI from './ai.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const STEP = 1 / 240;
const TAU = Math.PI * 2;
const NAMES = { '2p': ['P1', 'P2'], ai: ['You', 'Rival'] };
const CAUSE = { head: 'HEAD CRASH!', flip: 'FLIPPED!', fuel: 'OUT OF FUEL' };
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const world = new World($('#gl'));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);

const S = {
  screen: 'menu',
  mode: '2p',
  stageIdx: 0,
  stage: null,
  T: null,
  players: [],
  totals: [0, 0],
  totalsBefore: [0, 0],
  history: [],
  rivalSkill: 0.55,
  rival: { name: 'Rex Ridge', taunt: '' },
  nextDesign: null,
  paused: false,
  countdown: 0,
  raceTime: 0,
  winner: null,
  hurry: 0,
  ending: 0,
  aiOnline: false,
};

// ---------------- input ----------------
const keys = new Set();
const touch = [{ gas: false, brake: false }, { gas: false, brake: false }];
const KEYSETS = [
  { gas: ['KeyD', 'KeyW'], brake: ['KeyA', 'KeyS'] },
  { gas: ['ArrowRight', 'ArrowUp'], brake: ['ArrowLeft', 'ArrowDown'] },
];
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && S.screen === 'race') togglePause();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (S.screen === 'race' && !S.paused) togglePause(); });

$$('.pview').forEach((pv) => {
  const i = Number(pv.dataset.p);
  $$('.pedal', pv).forEach((btn) => {
    const act = btn.dataset.act;
    const ids = new Set();
    const on = (e) => { e.preventDefault(); ids.add(e.pointerId); touch[i][act] = true; try { btn.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } btn.classList.add('down'); };
    const off = (e) => { ids.delete(e.pointerId); if (!ids.size) { touch[i][act] = false; btn.classList.remove('down'); } };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('lostpointercapture', off);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
});

function humanInput(i) {
  let gas = touch[i].gas, brake = touch[i].brake;
  const sets = S.mode === 'ai' ? [0, 1] : [i];
  for (const k of sets) {
    gas = gas || KEYSETS[k].gas.some((c) => keys.has(c));
    brake = brake || KEYSETS[k].brake.some((c) => keys.has(c));
  }
  return { gas, brake };
}

// ---------------- players ----------------
function makePlayer(i, human, skill) {
  const T = S.T;
  const p = {
    idx: i, name: NAMES[S.mode]?.[i] || `P${i + 1}`, human,
    bot: human ? null : new Bot(skill),
    car: new Car(),
    lives: 3, fuel: 100, coins: 0, flips: 0, fuelCans: 0,
    airT: 0, airRot: 0, airTime: 0, best: 0, cp: 0,
    deaths: [], done: false, finished: false, time: null,
    crashT: 0, stuckT: 0, fuelT: 0, gasT: 0, totalT: 0,
    coinTaken: new Uint8Array(T.coins.length),
    fuelTaken: new Uint8Array(T.fuels.length),
    nitroTaken: new Uint8Array(T.nitros.length),
  };
  placeAt(p, 2);
  return p;
}

function placeAt(p, x) {
  const T = S.T;
  p.car.reset(x, T.h(x) + 0.95, Math.atan(T.slope(x)));
  p.airT = 0; p.airRot = 0; p.stuckT = 0; p.fuelT = 0;
}

function score(p) {
  return Math.floor(Math.max(0, p.best)) + p.coins * 10 + p.flips * 50 + (p.finished ? 200 : 0) + (S.winner === p ? 100 : 0);
}

function banner(p, text, kind = '') {
  const el = $(`.pview[data-p="${p.idx}"] .banner`);
  if (!el || S.screen !== 'race') return;
  el.textContent = text;
  el.className = `banner ${kind}`;
  void el.offsetWidth;
  el.classList.add('show');
}

function crash(p, cause) {
  p.lives -= 1;
  p.deaths.push({ cause, x: Math.round(p.car.x) });
  p.crashT = 1.4;
  banner(p, p.lives > 0 ? CAUSE[cause] : `${CAUSE[cause]} · OUT`, 'bad');
}

function stepPlayer(p, dt, attract = false) {
  const T = S.T, car = p.car;
  if (p.crashT > 0) {
    p.crashT -= dt;
    car.step(dt, { gas: 0, brake: 0 }, T, false);
    if (p.crashT <= 0) {
      if (p.lives > 0) { placeAt(p, p.cp + 1); p.fuel = 100; }
      else p.done = true;
    }
    return;
  }
  if (p.done) {
    // roll to a stop past the line (brake would mean reverse)
    car.step(dt, { gas: 0, brake: 0 }, T, true);
    if (car.grounded) { car.vx *= 1 - 2.5 * dt; car.vy *= 1 - 2.5 * dt; }
    return;
  }
  const racing = S.countdown <= 0;
  const inp = !racing ? { gas: 0, brake: 0 } : p.human ? humanInput(p.idx) : p.bot.input(car, T, dt);
  const fuelOk = p.fuel > 0;
  car.step(dt, inp, T, fuelOk);
  if (!racing) return;
  p.fuel = Math.max(0, p.fuel - dt * (inp.gas && fuelOk ? 3.0 : 0.3));
  p.totalT += dt;
  if (inp.gas) p.gasT += dt;

  // airtime + flips
  if (car.grounded === 0 && !car.hullContact) {
    p.airT += dt; p.airRot += car.w * dt; p.airTime += dt;
  } else {
    if (p.airT > 0.3 && !car.headHit) {
      const f = Math.floor((Math.abs(p.airRot) + 0.7) / TAU);
      if (f > 0) { p.flips += f; banner(p, f > 1 ? `${f}× FLIP +${50 * f}` : 'FLIP! +50', 'good'); }
    }
    p.airT = 0; p.airRot = 0;
  }

  // pickups
  for (let i = 0; i < T.coins.length; i++) {
    const c = T.coins[i];
    if (p.coinTaken[i] || Math.abs(c.x - car.x) > 1.6 || Math.abs(c.y - car.y) > 2) continue;
    p.coinTaken[i] = 1; p.coins++;
  }
  for (let i = 0; i < T.fuels.length; i++) {
    const f = T.fuels[i];
    if (p.fuelTaken[i] || Math.abs(f.x - car.x) > 1.8 || Math.abs(f.y - car.y) > 2.2) continue;
    p.fuelTaken[i] = 1; p.fuel = 100; p.fuelCans++;
    banner(p, 'FUEL FULL', 'good');
  }
  for (let i = 0; i < T.nitros.length; i++) {
    const f = T.nitros[i];
    if (p.nitroTaken[i] || Math.abs(f.x - car.x) > 1.8 || Math.abs(f.y - car.y) > 2.2) continue;
    p.nitroTaken[i] = 1; car.nitro = 3;
    banner(p, 'NITRO!', 'boost');
  }

  p.best = Math.max(p.best, car.x);
  for (const cpx of T.checkpoints) if (cpx <= car.x && cpx > p.cp) p.cp = cpx;

  if (car.x >= T.length) {
    p.finished = true; p.done = true; p.time = S.raceTime;
    if (!S.winner) S.winner = p;
    if (!attract) banner(p, S.winner === p ? 'FIRST! +300' : 'FINISHED +200', 'good');
    return;
  }

  // crash detection
  let cause = null;
  if (car.headHit) cause = 'head';
  const rel = Math.abs(wrap(car.a - Math.atan(T.slope(car.x))));
  if (rel > 1.8 && car.hullContact && car.speed < 2.5) p.stuckT += dt;
  else if (rel > 1.2 && car.speed < 0.3) p.stuckT += dt * 0.5;
  else p.stuckT = 0;
  if (p.stuckT > 1.5) cause = 'flip';
  // empty tank: die after 2 s stopped, or ~6 s of rolling around
  if (p.fuel <= 0) p.fuelT += dt * (car.speed < 0.8 ? 1 : 0.35); else p.fuelT = 0;
  if (p.fuelT > 2) cause = 'fuel';
  if (cause) crash(p, cause);
}

// ---------------- stages ----------------
function setupStage(cfg, humans) {
  S.stage = cfg;
  S.T = new Terrain(cfg);
  world.setStage(S.T, cfg.theme, 2);
  world.setCars(2);
  S.players = [0, 1].map((i) => makePlayer(i, humans[i], S.rivalSkill));
  S.raceTime = 0; S.winner = null; S.hurry = 0; S.ending = 0;
}

function startAttract() {
  S.mode = 'attract';
  const cfg = { ...PRESETS[Math.floor(Math.random() * 3)], seed: Math.floor(Math.random() * 1e5), length: 2000 };
  S.rivalSkill = 0.8;
  setupStage(cfg, [false, false]);
  S.players[1].bot.skill = 0.6;
  S.countdown = 0;
}

async function startMatch(mode) {
  S.mode = mode;
  S.stageIdx = 0;
  S.totals = [0, 0];
  S.history = [];
  S.rivalSkill = 0.5;
  S.rival = { name: 'Rex Ridge', taunt: 'Try to keep up.' };
  S.nextDesign = null;
  await loadStage(0, PRESETS[0], '');
}

async function loadStage(idx, cfg, note) {
  S.stageIdx = idx;
  S.totalsBefore = [...S.totals];
  setupStage(cfg, [true, S.mode === '2p']);
  $('#introNo').textContent = `Stage ${idx + 1} / ${STAGE_COUNT} · ${THEMES[cfg.theme].label}`;
  $('#introName').textContent = cfg.name;
  $('#introNote').innerHTML = note ? `<span class="ai-badge">AI</span> ${esc(note)}` : idx === 0 ? 'Warm-up. Learn the air control.' : '';
  $('#introRival').innerHTML = S.mode === 'ai' && S.rival.taunt ? `<b class="c1">${esc(S.rival.name)}:</b> “${esc(S.rival.taunt)}”` : '';
  $('#hudStage').textContent = `${idx + 1}/${STAGE_COUNT} ${cfg.name}`;
  show('intro');
  S.screen = 'intro';
  setHud(true);
  S.countdown = 4.2;
  S.paused = false;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function telemetry(p) {
  return {
    name: p.name, human: p.human, finished: p.finished, time: p.time && Math.round(p.time * 10) / 10,
    distance: Math.round(Math.min(p.best, S.T.length)), coins: p.coins, flips: p.flips,
    deaths: p.deaths, airTime: p.airTime, gasPct: p.totalT ? (p.gasT / p.totalT) * 100 : 0, fuelCans: p.fuelCans,
  };
}

function endStage() {
  S.screen = 'results';
  setHud(false);
  const ps = S.players;
  const scores = ps.map(score);
  scores.forEach((s, i) => { S.totals[i] = S.totalsBefore[i] + s; });
  let win = S.winner;
  if (!win) win = scores[0] === scores[1] ? null : ps[scores[0] > scores[1] ? 0 : 1];

  S.history.push({
    stage: S.stage.name, theme: S.stage.theme,
    players: ps.map((p) => ({ name: p.name, human: p.human, finished: p.finished, livesLost: p.deaths.length, causes: p.deaths.map((d) => d.cause), time: p.time, coins: p.coins })),
  });

  // adaptive difficulty for the AI rival (rule-based, runs locally)
  if (S.mode === 'ai') {
    const you = ps[0], bot = ps[1];
    if (win === you && you.deaths.length <= 1) S.rivalSkill += 0.12;
    else if (win === bot && (you.deaths.length >= 2 || !you.finished)) S.rivalSkill -= 0.12;
    else if (win === bot) S.rivalSkill -= 0.04;
    S.rivalSkill = Math.min(0.95, Math.max(0.25, S.rivalSkill));
  }

  const last = S.stageIdx >= STAGE_COUNT - 1;
  $('#resKicker').textContent = `Stage ${S.stageIdx + 1} / ${STAGE_COUNT} · ${S.stage.name}`;
  $('#resTitle').innerHTML = win ? `<span class="c${win.idx}">${win.name}</span> ${win.name === 'You' ? 'win' : 'wins'} the stage` : 'Dead heat';
  $('#resScores').innerHTML = ps.map((p, i) => scoreCard(p, scores[i], S.totals[i], p === S.winner)).join('');
  $('#btnNext').textContent = last ? 'Final results' : 'Next stage';
  $('#askAnswer').textContent = '';
  $('#coachTips').innerHTML = '<div class="thinking">Pit Crew is reviewing your run…</div>';
  $('#coachMeta').textContent = '';
  show('results');

  const payload = { stage: { name: S.stage.name, theme: S.stage.theme }, players: ps.map(telemetry) };
  AI.coach(payload).then(renderCoach).catch(() => renderCoach({ tips: AI.localTips(payload.players), sources: [], retrieval: 'offline', ai: false }));

  if (!last) {
    S.nextDesign = AI.designStage({ index: S.stageIdx + 1, mode: S.mode, history: S.history, rivalSkill: S.rivalSkill })
      .catch(() => null);
  }
}

function scoreCard(p, s, total, first) {
  const rows = [
    ['Distance', `${Math.round(Math.min(p.best, S.T.length))} m`],
    ['Coins', `${p.coins} × 10`],
    ['Flips', `${p.flips} × 50`],
    ['Finish', p.finished ? `+200${first ? ' +100' : ''}` : p.lives <= 0 ? 'out of lives' : '—'],
    ['Lives lost', `${p.deaths.length}`],
  ];
  return `<div class="card c${p.idx}b">
    <div class="card-h"><b class="c${p.idx}">${esc(p.name)}</b>${p.time ? `<span class="mono">${fmt(p.time)}</span>` : ''}</div>
    ${rows.map(([k, v]) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`).join('')}
    <div class="kv big"><span>Stage</span><span>${s}</span></div>
    <div class="kv total"><span>Match</span><span>${total}</span></div>
  </div>`;
}

function renderCoach(r) {
  const color = (name) => (S.players.findIndex((p) => p.name === name) === 1 ? 'c1' : 'c0');
  const tips = (r.tips || []).map((t) => `<div class="tip"><b class="${color(t.player)}">${esc(t.player)}</b> ${esc(t.tip)}${t.source ? ` <span class="src">${esc(t.source)}</span>` : ''}</div>`).join('');
  $('#coachTips').innerHTML = tips || '<div class="tip">No tips this time.</div>';
  const src = (r.sources || []).map((s) => s.title).slice(0, 4).join(' · ');
  $('#coachMeta').textContent = r.ai ? `RAG: ${src}` : src ? `offline · ${src}` : 'offline';
  $('#coachMeta').title = `retrieval: ${r.retrieval || 'n/a'}${r.model ? ` · model: ${r.model}` : ''}`;
}

$('#askForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('#askInput').value.trim();
  if (!q) return;
  $('#askAnswer').innerHTML = '<span class="thinking">…</span>';
  try {
    const r = await AI.coach({ question: q });
    $('#askAnswer').innerHTML = `${esc(r.answer)} ${r.source ? `<span class="src">${esc(r.source)}</span>` : ''}`;
  } catch {
    $('#askAnswer').textContent = 'Pit Crew is offline. Tip: in the air, tap brake to lower the nose.';
  }
});

async function nextStage() {
  if (S.stageIdx >= STAGE_COUNT - 1) return showFinal();
  const idx = S.stageIdx + 1;
  $('#introNo').textContent = `Stage ${idx + 1} / ${STAGE_COUNT}`;
  $('#introName').textContent = 'Designing…';
  $('#introNote').innerHTML = '<span class="ai-badge">AI</span> Track Architect is building your next stage';
  $('#introRival').textContent = '';
  show('intro');
  const d = await S.nextDesign;
  S.nextDesign = null;
  if (d && d.stage) {
    if (d.rival?.name) S.rival = d.rival;
    await loadStage(idx, d.stage, d.ai ? d.note : '');
  } else {
    await loadStage(idx, { ...PRESETS[idx] }, '');
  }
}

function showFinal() {
  S.screen = 'final';
  const ps = S.players;
  const [a, b] = S.totals;
  const w = a === b ? -1 : a > b ? 0 : 1;
  $('#finalTitle').innerHTML = w < 0 ? 'Dead heat!' : `<span class="c${w}">${esc(ps[w].name)}</span> ${ps[w].name === 'You' ? 'win' : 'wins'} the match`;
  $('#finalScores').innerHTML = ps.map((p, i) => `<div class="card c${i}b"><div class="card-h"><b class="c${i}">${esc(p.name)}</b></div><div class="kv big"><span>Total</span><span>${S.totals[i]}</span></div></div>`).join('');
  const humanBest = Math.max(...ps.filter((p) => p.human).map((p) => S.totals[p.idx]));
  const prev = Number(localStorage.getItem('rr_best') || 0);
  if (humanBest > prev) localStorage.setItem('rr_best', String(humanBest));
  $('#finalBest').textContent = humanBest > prev ? `New best score: ${humanBest}!` : `Best score: ${prev}`;
  show('final');
}

function retryStage() {
  S.totals = [...S.totalsBefore];
  S.history.pop();
  loadStage(S.stageIdx, S.stage, '');
}

function goMenu() {
  S.paused = false;
  setHud(false);
  S.screen = 'menu';
  $('#best').textContent = `Best ${localStorage.getItem('rr_best') || 0}`;
  show('menu');
  startAttract();
}

function togglePause() {
  if (S.screen !== 'race' && !S.paused) return;
  S.paused = !S.paused;
  if (S.paused) show('pause'); else show(null);
}

// ---------------- UI wiring ----------------
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}
function setHud(on) {
  $('#hud').classList.toggle('hidden', !on);
  $('#hud').classList.toggle('solo', S.mode === 'ai');
}

$$('.mode').forEach((b) => b.addEventListener('click', () => startMatch(b.dataset.mode)));
$('#btnNext').addEventListener('click', nextStage);
$('#btnRetry').addEventListener('click', retryStage);
$('#btnMenu').addEventListener('click', goMenu);
$('#btnAgain').addEventListener('click', () => startMatch(S.mode));
$('#btnPause').addEventListener('click', togglePause);
$('#btnResume').addEventListener('click', togglePause);
$('#btnRestart').addEventListener('click', () => { S.paused = false; show(null); retryStageFromPause(); });
$$('[data-go="menu"]').forEach((b) => b.addEventListener('click', goMenu));
document.addEventListener('visibilitychange', () => { if (document.hidden && S.screen === 'race' && !S.paused) togglePause(); });

function retryStageFromPause() {
  loadStage(S.stageIdx, S.stage, '');
}

// ---------------- layout + HUD ----------------
function views() {
  const W = innerWidth, H = innerHeight;
  if (S.screen === 'menu' || S.mode === 'ai' || S.mode === 'attract') return [{ x: 0, y: 0, w: W, h: H }];
  if (H / 2 >= 260) return [{ x: 0, y: 0, w: W, h: Math.floor(H / 2) }, { x: 0, y: Math.floor(H / 2), w: W, h: H - Math.floor(H / 2) }];
  return [{ x: 0, y: 0, w: Math.floor(W / 2), h: H }, { x: Math.floor(W / 2), y: 0, w: W - Math.floor(W / 2), h: H }];
}

const hudEls = $$('.pview').map((pv) => ({
  root: pv,
  lives: $('.lives', pv), fuel: $('.fuel i', pv), coins: $('.coins b', pv), score: $('.score', pv),
  tag: $('.tagp', pv),
}));

function updateHud(vs) {
  const T = S.T;
  hudEls.forEach((h, i) => {
    const v = vs[i], p = S.players[i];
    h.root.style.display = v ? '' : 'none';
    if (!v || !p) return;
    Object.assign(h.root.style, { left: `${v.x}px`, top: `${v.y}px`, width: `${v.w}px`, height: `${v.h}px` });
    h.root.classList.toggle('under-top', v.y === 0);
    h.tag.textContent = p.name;
    h.lives.textContent = '❤'.repeat(Math.max(0, p.lives)) + '♡'.repeat(Math.max(0, 3 - p.lives));
    h.fuel.style.width = `${p.fuel}%`;
    h.fuel.parentElement.classList.toggle('low', p.fuel < 25);
    h.coins.textContent = p.coins;
    h.score.textContent = score(p);
  });
  $$('.progress .mk').forEach((m, i) => {
    const p = S.players[i];
    m.style.left = `${Math.min(100, Math.max(0, (Math.max(p.best, p.car.x) / T.length) * 100))}%`;
  });
  const t = $('#hudTimer');
  t.textContent = S.hurry > 0 ? `⏱ ${Math.ceil(S.hurry)}` : fmt(S.raceTime);
  t.classList.toggle('hurry', S.hurry > 0);
}

// ---------------- main loop ----------------
let last = performance.now();
let acc = 0;
const cd = $('#countdown');

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
  requestAnimationFrame(frame);
}

function tick(dt) {
  world.resize();
  const running = !S.paused && (S.screen === 'race' || S.screen === 'intro' || S.screen === 'menu');

  if (running && S.T) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 20) {
      for (const p of S.players) stepPlayer(p, STEP, S.screen === 'menu');
      if (S.screen === 'race' && S.countdown <= 0) S.raceTime += STEP;
      acc -= STEP; steps++;
    }
    if (steps >= 20) acc = 0;

    if (S.screen === 'menu') {
      // attract mode: loop forever
      for (const p of S.players) {
        if (p.done || p.car.x > 600) { p.done = false; p.finished = false; p.lives = 3; p.fuel = 100; placeAt(p, 2); p.coinTaken.fill(0); p.fuelTaken.fill(0); p.nitroTaken.fill(0); p.cp = 0; world.camState[0] = null; }
        if (p.lives < 3) p.lives = 3;
        p.fuel = Math.max(p.fuel, 60);
      }
      S.winner = null;
    }

    if (S.screen === 'intro' || S.screen === 'race') {
      if (S.countdown > 0) {
        S.countdown -= dt;
        if (S.countdown < 3.2 && S.screen === 'intro') { S.screen = 'race'; show(null); }
        const n = Math.ceil(S.countdown);
        cd.textContent = S.countdown <= 0 ? '' : n <= 3 ? String(n) : '';
        if (S.countdown <= 0) { cd.textContent = 'GO!'; cd.classList.add('go'); setTimeout(() => { cd.textContent = ''; cd.classList.remove('go'); }, 700); }
      }
    }

    if (S.screen === 'race' && S.countdown <= 0) {
      const ps = S.players;
      if (!S.ending) {
        const allDone = ps.every((p) => p.done);
        if (S.winner && !allDone && S.hurry === 0) S.hurry = 20;
        if (S.hurry > 0) {
          S.hurry -= dt;
          if (S.hurry <= 0) { S.hurry = -1; ps.forEach((p) => { p.done = true; }); }
        }
        if (S.raceTime > 240) ps.forEach((p) => { p.done = true; });
        if (ps.every((p) => p.done)) S.ending = 1.8;
      } else {
        S.ending -= dt;
        if (S.ending <= 0) endStage();
      }
    }
  }

  if (S.T) {
    const vs = views();
    S.players.forEach((p, i) => world.syncCar(i, p.car, !(p.crashT > 0 && p.crashT < 0.5 && Math.floor(p.crashT * 12) % 2)));
    world.updatePickups(S.mode === 'attract' ? [] : S.players, dt);
    vs.forEach((v, i) => {
      let target = i;
      if (S.screen === 'menu') target = S.players[0].car.x >= S.players[1].car.x ? 0 : 1;
      const p = S.players[target];
      world.updateCamera(i, p.car, LANES[target], S.paused ? 0 : dt, v.w / v.h, S.screen === 'menu');
    });
    world.render(vs, vs.length > 1);
    if (vs.length === 1) world.cars.forEach((_, k) => world.setGhost(k, false));
    if (S.screen === 'race' || S.screen === 'intro') updateHud(vs);
  }
}

// rotate hint for phones in portrait during 2P
function checkRotate() {
  const portraitPhone = isTouch && innerHeight > innerWidth && innerWidth < 600;
  $('#rotate').classList.toggle('hidden', !(portraitPhone && S.mode === '2p' && (S.screen === 'race' || S.screen === 'intro')));
}
setInterval(checkRotate, 500);

// boot
$('#best').textContent = `Best ${localStorage.getItem('rr_best') || 0}`;
startAttract();
requestAnimationFrame(frame);
AI.health().then((h) => {
  S.aiOnline = !!h.ok;
  const el = $('#aiStatus');
  el.textContent = h.ok ? 'AI online' : 'AI offline · built-in levels';
  el.classList.toggle('on', !!h.ok);
});

// handy for debugging in the console
window.RR = S;
// test hook: advance the game by `sec` seconds at 60 fps
window.RRstep = (sec) => { for (let i = 0; i < sec * 60; i++) tick(1 / 60); };
