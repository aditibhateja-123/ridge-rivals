import './style.css';
import { ADVENTURE, PRESETS, STAGE_COUNT, THEMES, WEATHER } from '../shared/levels.js';
import { Terrain } from './terrain.js';
import { Car, wrap } from './physics.js';
import { Bot } from './bot.js';
import { World, LANES } from './render.js';
import { CARS, carById, carStats } from './cars.js';
import { Showcase } from './garage.js';
import { sound } from './audio.js';
import * as AI from './ai.js';
import QRCode from 'qrcode';
import { Net, cleanCode } from './net.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const STEP = 1 / 240;
const TAU = Math.PI * 2;
const NAMES = { '2p': ['P1', 'P2'], ai: ['You', 'Rival'], solo: ['You'], attract: ['A', 'B'] };
const CAUSE = { head: 'CRASH!', flip: 'FLIPPED!', fuel: 'OUT OF FUEL' };
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------- save data (wallet, garage, adventure progress) ----------------
const SAVE_KEY = 'rr_save_v2';
const save = Object.assign(
  { wallet: 0, owned: ['scout'], sel: ['scout', 'scout'], stars: Array(ADVENTURE.length).fill(0), best: Number(localStorage.getItem('rr_best') || 0) },
  JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'),
);
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
const unlockedLevels = () => { let n = 1; while (n < ADVENTURE.length && save.stars[n - 1] > 0) n++; return n; };

const net = new Net();
const ONLINE = () => S.mode === 'online';
const me = () => (net.role === 'guest' ? 1 : 0); // which player this device drives online (host = 0)

const world = new World($('#gl'));
world.weather.onThunder = () => sound.play('thunder');
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);

const S = {
  screen: 'menu', mode: 'attract', stageIdx: 0, stage: null, T: null, players: [],
  totals: [0, 0], totalsBefore: [0, 0], history: [], rivalSkill: 0.55,
  rival: { name: 'Rex Ridge', taunt: '' }, nextDesign: null, paused: false,
  countdown: 0, lastCount: 0, raceTime: 0, winner: null, hurry: 0, ending: 0,
  garageFor: 0, garagePick: null,
  waitGo: false, forceAt: 0, portraitOk: false,
  online: { remoteCar: 'scout', snaps: [], run: 0, sendT: 0 },
};

// ---------------- input ----------------
const keys = new Set();
const touch = [{ gas: false, brake: false }, { gas: false, brake: false }];
const KEYSETS = [
  { gas: ['KeyD', 'KeyW'], brake: ['KeyA', 'KeyS'] },
  { gas: ['ArrowRight', 'ArrowUp'], brake: ['ArrowLeft', 'ArrowDown'] },
];
addEventListener('keydown', (e) => {
  sound.unlock();
  if (e.target.tagName === 'INPUT') return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && S.screen === 'race') togglePause();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointerdown', () => sound.unlock(), { capture: true });
addEventListener('blur', () => { keys.clear(); if (S.screen === 'race' && !S.paused && !ONLINE()) togglePause(); });
document.addEventListener('click', (e) => { if (e.target.closest('button')) sound.play('click'); });

$$('.pview').forEach((pv) => {
  const i = Number(pv.dataset.p);
  $$('.pedal', pv).forEach((btn) => {
    const act = btn.dataset.act;
    const ids = new Set();
    const on = (e) => { e.preventDefault(); ids.add(e.pointerId); touch[i][act] = true; btn.classList.add('down'); try { btn.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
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
  const sets = S.mode === '2p' ? [i] : [0, 1];
  for (const k of sets) {
    gas = gas || KEYSETS[k].gas.some((c) => keys.has(c));
    brake = brake || KEYSETS[k].brake.some((c) => keys.has(c));
  }
  return { gas, brake };
}

// ---------------- players ----------------
function makePlayer(i, human, carDef) {
  const T = S.T;
  const p = {
    idx: i, name: S.mode === 'online' ? (i === me() ? 'You' : 'Friend') : NAMES[S.mode]?.[i] || `P${i + 1}`, human, carDef,
    remote: S.mode === 'online' && i !== me(),
    bot: human ? null : new Bot(S.rivalSkill),
    car: new Car(carDef.spec),
    lives: 3, fuel: 100, coins: 0, flips: 0, fuelCans: 0,
    airT: 0, airRot: 0, airTime: 0, best: 0, cp: 0,
    deaths: [], done: false, finished: false, time: null,
    crashT: 0, stuckT: 0, fuelT: 0, gasT: 0, totalT: 0, landCD: 0,
    inp: { gas: 0, brake: 0 },
    coinTaken: new Uint8Array(T.coins.length),
    fuelTaken: new Uint8Array(T.fuels.length),
    nitroTaken: new Uint8Array(T.nitros.length),
  };
  placeAt(p, 2);
  return p;
}

function placeAt(p, x) {
  const T = S.T, sp = p.car.spec;
  const lift = sp.radius + sp.rest * 0.75 - sp.wheels[0].y + 0.15;
  p.car.reset(x, T.h(x) + lift, Math.atan(T.slope(x)));
  p.airT = 0; p.airRot = 0; p.stuckT = 0; p.fuelT = 0;
}

function score(p) {
  return Math.floor(Math.max(0, p.best)) + p.coins * 10 + p.flips * 50 + (p.finished ? 200 : 0) + (S.winner === p && S.mode !== 'solo' ? 100 : 0);
}

function banner(p, text, kind = '') {
  const el = $(`.pview[data-p="${p.idx}"] .banner`);
  if (!el || S.screen !== 'race') return;
  el.textContent = text;
  el.className = `banner ${kind}`;
  void el.offsetWidth;
  el.classList.add('show');
}

const sfx = (p, name) => { if (S.mode !== 'attract' && (p.human || name === 'crash')) sound.play(name); };

function crash(p, cause) {
  p.lives -= 1;
  p.deaths.push({ cause, x: Math.round(p.car.x) });
  p.crashT = 1.4;
  sfx(p, 'crash');
  banner(p, p.lives > 0 ? CAUSE[cause] : `${CAUSE[cause]} · OUT`, 'bad');
}

function stepPlayer(p, dt, attract = false) {
  const T = S.T, car = p.car;
  if (p.crashT > 0) {
    p.crashT -= dt;
    car.step(dt, { gas: 0, brake: 0 }, T, false);
    p.inp = { gas: 0, brake: 0 };
    if (p.crashT <= 0) {
      if (p.lives > 0) { placeAt(p, p.cp + 1); p.fuel = 100; }
      else p.done = true;
    }
    return;
  }
  if (p.done) {
    car.step(dt, { gas: 0, brake: 0 }, T, true);
    if (car.grounded) { car.vx *= 1 - 2.5 * dt; car.vy *= 1 - 2.5 * dt; }
    p.inp = { gas: 0, brake: 0 };
    return;
  }
  const racing = S.countdown <= 0;
  const inp = !racing ? { gas: 0, brake: 0 } : p.human ? humanInput(p.idx) : p.bot.input(car, T, dt);
  p.inp = inp;
  const fuelOk = p.fuel > 0;
  car.step(dt, inp, T, fuelOk);
  if (!racing) return;
  p.fuel = Math.max(0, p.fuel - dt * (inp.gas && fuelOk ? 3.0 * car.spec.fuelUse : 0.3));
  p.totalT += dt;
  if (inp.gas) p.gasT += dt;
  p.landCD -= dt;
  if (!car.wasGrounded && car.grounded && car.impact > 4 && p.landCD <= 0) { sfx(p, car.impact > 7 ? 'land' : 'bump'); p.landCD = 0.3; }

  // airtime + flips
  if (car.grounded === 0 && !car.hullContact) {
    p.airT += dt; p.airRot += car.w * dt; p.airTime += dt;
  } else {
    if (p.airT > 0.3 && !car.headHit) {
      const f = Math.floor((Math.abs(p.airRot) + 0.7) / TAU);
      if (f > 0) { p.flips += f; sfx(p, 'flip'); banner(p, f > 1 ? `${f}× FLIP +${50 * f}` : 'FLIP! +50', 'good'); }
    }
    p.airT = 0; p.airRot = 0;
  }

  // pickups
  const reach = car.spec.radius > 0.6 ? 2.8 : 2;
  for (let i = 0; i < T.coins.length; i++) {
    const c = T.coins[i];
    if (p.coinTaken[i] || Math.abs(c.x - car.x) > 1.6 || Math.abs(c.y - car.y) > reach) continue;
    p.coinTaken[i] = 1; p.coins++;
    netPick(p, 'c', i);
    sfx(p, 'coin');
  }
  for (let i = 0; i < T.fuels.length; i++) {
    const f = T.fuels[i];
    if (p.fuelTaken[i] || Math.abs(f.x - car.x) > 1.8 || Math.abs(f.y - car.y) > reach + 0.2) continue;
    p.fuelTaken[i] = 1; p.fuel = 100; p.fuelCans++;
    netPick(p, 'f', i);
    sfx(p, 'fuel');
    banner(p, 'FUEL FULL', 'good');
  }
  for (let i = 0; i < T.nitros.length; i++) {
    const f = T.nitros[i];
    if (p.nitroTaken[i] || Math.abs(f.x - car.x) > 1.8 || Math.abs(f.y - car.y) > reach + 0.2) continue;
    p.nitroTaken[i] = 1; car.nitro = 3;
    netPick(p, 'n', i);
    sfx(p, 'nitro');
    banner(p, 'NITRO!', 'boost');
  }

  p.best = Math.max(p.best, car.x);
  for (const cpx of T.checkpoints) if (cpx <= car.x && cpx > p.cp) p.cp = cpx;

  if (car.x >= T.length) {
    p.finished = true; p.done = true; p.time = S.raceTime;
    const first = !S.winner;
    if (first) S.winner = p;
    if (!attract) {
      if (p.human) sound.play('finish');
      banner(p, S.mode === 'solo' || ONLINE() ? 'FINISH!' : first ? 'FIRST! +300' : 'FINISHED +200', 'good');
    }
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
  if (p.fuel <= 0) p.fuelT += dt * (car.speed < 0.8 ? 1 : 0.35); else p.fuelT = 0;
  if (p.fuelT > 2) cause = 'fuel';
  if (cause) crash(p, cause);
}

// ---------------- stages ----------------
function carsForMode() {
  const p1 = carById(save.sel[0]);
  if (S.mode === '2p') return [p1, carById(save.sel[1])];
  if (S.mode === 'solo') return [p1];
  if (ONLINE()) { const theirs = carById(S.online.remoteCar); return me() === 0 ? [p1, theirs] : [theirs, p1]; }
  return [p1, p1]; // vs AI and attract: same car, fair race
}

function setupStage(cfg, humans) {
  S.stage = cfg;
  S.T = new Terrain(cfg);
  world.setStage(S.T, cfg.theme, cfg.weather || THEMES[cfg.theme].weather);
  const defs = carsForMode();
  world.setCars(defs);
  S.players = defs.map((d, i) => makePlayer(i, humans[i], d));
  S.raceTime = 0; S.winner = null; S.hurry = 0; S.ending = 0;
}

function startAttract() {
  S.mode = 'attract';
  const pool = [ADVENTURE[0], ADVENTURE[2], ADVENTURE[3], ADVENTURE[6], ADVENTURE[1]];
  const cfg = { ...pool[Math.floor(Math.random() * pool.length)], seed: Math.floor(Math.random() * 1e5), length: 2000 };
  S.rivalSkill = 0.8;
  setupStage(cfg, [false, false]);
  S.players[1].bot.skill = 0.6;
  S.countdown = 0;
  sound.stopEngines();
  sound.setAmbient(null);
}

function startMatch(mode) {
  S.mode = mode;
  S.stageIdx = 0;
  S.totals = [0, 0];
  S.history = [];
  S.rivalSkill = 0.5;
  S.rival = { name: 'Rex Ridge', taunt: 'Try to keep up.' };
  S.nextDesign = null;
  loadStage(0, PRESETS[0], '');
}

function startSolo(level) {
  S.mode = 'solo';
  S.stageIdx = level;
  S.totals = [0, 0];
  loadStage(level, ADVENTURE[level], '');
}

function loadStage(idx, cfg, note) {
  S.stageIdx = idx;
  S.totalsBefore = [...S.totals];
  const solo = S.mode === 'solo';
  setupStage(cfg, solo ? [true] : [true, S.mode === '2p' || ONLINE()]);
  S.online.snaps = [];
  S.waitGo = ONLINE();
  $('#btnRestart').classList.toggle('hidden', ONLINE());
  const wx = WEATHER[cfg.weather] || WEATHER.clear;
  $('#introNo').textContent = solo ? `Level ${idx + 1} / ${ADVENTURE.length}` : `Stage ${idx + 1} / ${STAGE_COUNT}`;
  $('#introName').textContent = cfg.name;
  $('#introWeather').textContent = `${wx.icon} ${THEMES[cfg.theme].label} · ${wx.label}${wx.wind ? ' · headwind' : ''}${cfg.gravity < 0.9 ? ' · low gravity' : ''}`;
  $('#introNote').innerHTML = note ? `<span class="ai-badge">AI</span> ${esc(note)}` : idx === 0 && !solo ? 'Warm-up. Learn the air control.' : '';
  $('#introRival').innerHTML = S.mode === 'ai' && S.rival.taunt ? `<b class="c1">${esc(S.rival.name)}:</b> “${esc(S.rival.taunt)}”`
    : ONLINE() ? '<span class="thinking">Syncing with your friend…</span>' : '';
  $('#hudStage').textContent = `${solo ? 'L' : ''}${idx + 1} ${cfg.name}`;
  show('intro');
  S.screen = 'intro';
  setHud(true);
  S.countdown = 4.2;
  S.lastCount = 5;
  S.paused = false;
  sound.startEngines(S.players.length, S.mode === '2p' ? [-0.6, 0.6] : [0, 0.2]);
  sound.setAmbient(cfg.weather || 'clear');
}

function telemetry(p) {
  return {
    name: p.name, human: p.human, finished: p.finished, time: p.time && Math.round(p.time * 10) / 10,
    distance: Math.round(Math.min(p.best, S.T.length)), coins: p.coins, flips: p.flips,
    deaths: p.deaths, airTime: p.airTime, gasPct: p.totalT ? (p.gasT / p.totalT) * 100 : 0, fuelCans: p.fuelCans,
    car: p.carDef.name,
  };
}

function addCoins(n) {
  save.wallet += n;
  persist();
  updateWallet();
}

function endStage() {
  S.screen = 'results';
  setHud(false);
  sound.stopEngines();
  const ps = S.players;
  if (ONLINE()) {
    const fin = ps.filter((p) => p.finished).sort((a, b) => a.time - b.time);
    S.winner = fin[0] || null;
  }
  const scores = ps.map(score);
  scores.forEach((s, i) => { S.totals[i] = S.totalsBefore[i] + s; });
  const solo = S.mode === 'solo';
  const humansCoins = ps.filter((p) => p.human && !p.remote).reduce((n, p) => n + p.coins, 0);
  let earned = humansCoins;
  let starsHtml = '';

  if (solo) {
    const p = ps[0];
    const stars = p.finished ? 1 + (p.deaths.length === 0 ? 1 : 0) + (p.coins >= 0.6 * S.T.coins.length ? 1 : 0) : 0;
    if (p.finished) earned += 20 * stars;
    save.stars[S.stageIdx] = Math.max(save.stars[S.stageIdx], stars);
    save.best = Math.max(save.best, scores[0]);
    starsHtml = `<div class="stars">${'★'.repeat(stars)}<span>${'★'.repeat(3 - stars)}</span></div>`;
    $('#resTitle').innerHTML = p.finished ? `Level ${S.stageIdx + 1} cleared!` : 'Out of lives';
    sound.play(p.finished ? 'finish' : 'lose');
  } else {
    let win = S.winner;
    if (!win) win = scores[0] === scores[1] ? null : ps[scores[0] > scores[1] ? 0 : 1];
    S.history.push({
      stage: S.stage.name, theme: S.stage.theme,
      players: ps.map((p) => ({ name: p.name, human: p.human, finished: p.finished, livesLost: p.deaths.length, causes: p.deaths.map((d) => d.cause), time: p.time, coins: p.coins })),
    });
    if (S.mode === 'ai') {
      const you = ps[0], bot = ps[1];
      if (win === you && you.deaths.length <= 1) S.rivalSkill += 0.12;
      else if (win === bot && (you.deaths.length >= 2 || !you.finished)) S.rivalSkill -= 0.12;
      else if (win === bot) S.rivalSkill -= 0.04;
      S.rivalSkill = Math.min(0.95, Math.max(0.25, S.rivalSkill));
    }
    $('#resTitle').innerHTML = win ? `<span class="c${win.idx}">${win.name}</span> ${win.name === 'You' ? 'win' : 'wins'} the stage` : 'Dead heat';
  }
  addCoins(earned);
  persist();

  $('#resKicker').textContent = solo ? `Level ${S.stageIdx + 1} · ${S.stage.name}` : `Stage ${S.stageIdx + 1} / ${STAGE_COUNT} · ${S.stage.name}`;
  $('#resStars').innerHTML = starsHtml;
  $('#resCoins').innerHTML = `+${earned} <i>🪙</i> <span class="muted">wallet ${save.wallet}</span>`;
  $('#resScores').innerHTML = ps.map((p, i) => scoreCard(p, scores[i], S.totals[i], p === S.winner)).join('');
  const lastMatch = !solo && S.stageIdx >= STAGE_COUNT - 1;
  const lastLevel = solo && S.stageIdx >= ADVENTURE.length - 1;
  const canNext = solo ? save.stars[S.stageIdx] > 0 && !lastLevel : true;
  $('#btnNext').textContent = solo ? (lastLevel ? 'All levels done!' : 'Next level') : lastMatch ? 'Final results' : 'Next stage';
  $('#btnNext').disabled = !canNext;
  $('#btnMenu').textContent = solo ? 'Levels' : ONLINE() ? 'Leave' : 'Menu';
  const guest = ONLINE() && me() === 1;
  $('#btnRetry').classList.toggle('hidden', guest);
  if (guest) { $('#btnNext').disabled = true; $('#btnNext').textContent = 'Host picks next…'; }
  $('#askAnswer').textContent = '';
  $('#coachTips').innerHTML = '<div class="thinking">Pit Crew is reviewing your run…</div>';
  $('#coachMeta').textContent = '';
  show('results');

  const payload = { stage: { name: S.stage.name, theme: S.stage.theme, weather: S.stage.weather, hurdles: S.T.hurdles.map((h) => h.type) }, players: ps.map(telemetry) };
  AI.coach(payload).then(renderCoach).catch(() => renderCoach({ tips: AI.localTips(payload.players), sources: [], retrieval: 'offline', ai: false }));

  if (!solo && !lastMatch && !guest) {
    S.nextDesign = AI.designStage({ index: S.stageIdx + 1, mode: S.mode, history: S.history, rivalSkill: S.rivalSkill }).catch(() => null);
  }
}

function scoreCard(p, s, total, first) {
  const solo = S.mode === 'solo';
  const rows = [
    ['Car', esc(p.carDef.name)],
    ['Distance', `${Math.round(Math.min(p.best, S.T.length))} m`],
    ['Coins', `${p.coins} × 10`],
    ['Flips', `${p.flips} × 50`],
    ['Finish', p.finished ? `+200${first && !solo ? ' +100' : ''}` : p.lives <= 0 ? 'out of lives' : '—'],
    ['Lives lost', `${p.deaths.length}`],
  ];
  return `<div class="card c${p.idx}b">
    <div class="card-h"><b class="c${p.idx}">${esc(p.name)}</b>${p.time ? `<span class="mono">${fmt(p.time)}</span>` : ''}</div>
    ${rows.map(([k, v]) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`).join('')}
    <div class="kv big"><span>Score</span><span>${s}</span></div>
    ${solo ? '' : `<div class="kv total"><span>Match</span><span>${total}</span></div>`}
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
  if (S.mode === 'solo') {
    if (S.stageIdx < ADVENTURE.length - 1) startSolo(S.stageIdx + 1);
    return;
  }
  if (ONLINE() && me() !== 0) return;
  if (S.stageIdx >= STAGE_COUNT - 1) {
    if (ONLINE()) net.send({ t: 'final', totals: S.totals });
    return showFinal();
  }
  const idx = S.stageIdx + 1;
  $('#introNo').textContent = `Stage ${idx + 1} / ${STAGE_COUNT}`;
  $('#introName').textContent = 'Designing…';
  $('#introWeather').textContent = '';
  $('#introNote').innerHTML = '<span class="ai-badge">AI</span> Track Architect is building your next stage';
  $('#introRival').textContent = '';
  show('intro');
  const d = await S.nextDesign;
  S.nextDesign = null;
  if (d && d.stage) {
    if (d.rival?.name) S.rival = d.rival;
    hostOrLoad(idx, d.stage, d.ai ? d.note : '');
  } else {
    hostOrLoad(idx, { ...PRESETS[idx] }, '');
  }
}

function showFinal() {
  S.screen = 'final';
  const ps = S.players;
  const [a, b] = S.totals;
  const w = a === b ? -1 : a > b ? 0 : 1;
  $('#finalTitle').innerHTML = w < 0 ? 'Dead heat!' : `<span class="c${w}">${esc(ps[w].name)}</span> ${ps[w].name === 'You' ? 'win' : 'wins'} the match`;
  $('#finalScores').innerHTML = ps.map((p, i) => `<div class="card c${i}b"><div class="card-h"><b class="c${i}">${esc(p.name)}</b></div><div class="kv big"><span>Total</span><span>${S.totals[i]}</span></div></div>`).join('');
  const humanBest = Math.max(...ps.filter((p) => p.human && !p.remote).map((p) => S.totals[p.idx]));
  const guest = ONLINE() && me() === 1;
  $('#btnAgain').disabled = guest;
  $('#btnAgain').textContent = guest ? 'Host can rematch' : 'Play again';
  const prev = save.best;
  if (humanBest > prev) { save.best = humanBest; persist(); }
  $('#finalBest').textContent = humanBest > prev ? `New best score: ${humanBest}!` : `Best score: ${prev}`;
  sound.play('finish');
  show('final');
}

function retryStage() {
  if (S.mode === 'solo') return startSolo(S.stageIdx);
  if (ONLINE() && me() !== 0) return;
  S.totals = [...S.totalsBefore];
  S.history.pop();
  hostOrLoad(S.stageIdx, S.stage, '');
}

// online: the host tells the guest which stage to build, then both start together
function hostOrLoad(idx, cfg, note) {
  if (ONLINE()) {
    S.online.run += 1;
    net.send({ t: 'stage', idx, cfg, note, totals: S.totals, run: S.online.run });
  }
  loadStage(idx, cfg, note);
}

function goMenu() {
  if (ONLINE() || net.role) net.close();
  S.paused = false;
  setHud(false);
  S.screen = 'menu';
  show('menu');
  updateWallet();
  startAttract();
}

function togglePause() {
  if (ONLINE()) {
    // online races cannot freeze time for the other player: just show the menu over the race
    if (S.screen !== 'race') return;
    show($('#pause').classList.contains('active') ? null : 'pause');
    return;
  }
  if (S.screen !== 'race' && !S.paused) return;
  S.paused = !S.paused;
  if (S.paused) { show('pause'); sound.stopEngines(); }
  else { show(null); sound.startEngines(S.players.length, S.mode === '2p' ? [-0.6, 0.6] : [0, 0.2]); }
}

// ---------------- level select ----------------
function showLevels() {
  S.screen = 'levels';
  const open = unlockedLevels();
  $('#levelGrid').innerHTML = ADVENTURE.map((lv, i) => {
    const locked = i >= open;
    const st = save.stars[i] || 0;
    const wx = WEATHER[lv.weather];
    return `<button class="lvl ${locked ? 'locked' : ''} t-${lv.theme}" data-lvl="${i}" ${locked ? 'disabled' : ''}>
      <span class="n">${i + 1}</span><span class="wx">${locked ? '🔒' : wx.icon}</span>
      <b>${esc(lv.name)}</b><span class="st">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span></button>`;
  }).join('');
  $$('.lvl').forEach((b) => b.addEventListener('click', () => startSolo(Number(b.dataset.lvl))));
  show('levels');
}

// ---------------- garage ----------------
let showcase = null;
function showGarage() {
  S.screen = 'garage';
  if (!showcase) showcase = new Showcase($('#garageCanvas'));
  S.garagePick = save.sel[S.garageFor];
  renderGarage();
  show('garage');
}

function renderGarage() {
  const pick = carById(S.garagePick);
  showcase.show(pick, S.garageFor);
  $$('.gfor button').forEach((b) => b.classList.toggle('on', Number(b.dataset.for) === S.garageFor));
  $('#garageWallet').textContent = save.wallet;
  $('#carList').innerHTML = CARS.map((c) => {
    const owned = save.owned.includes(c.id);
    const selected = save.sel[S.garageFor] === c.id;
    return `<button class="carcard ${c.id === pick.id ? 'on' : ''}" data-car="${c.id}">
      <b>${esc(c.name)}</b><span class="tag ${owned ? 'own' : ''}">${selected ? 'Driving' : owned ? 'Owned' : `🪙 ${c.price}`}</span></button>`;
  }).join('');
  $$('.carcard').forEach((b) => b.addEventListener('click', () => { S.garagePick = b.dataset.car; renderGarage(); }));
  const stats = carStats(pick);
  $('#carName').textContent = pick.name;
  $('#carBlurb').textContent = pick.blurb;
  $('#carStats').innerHTML = Object.entries(stats).map(([k, v]) => `<div class="stat"><span>${k}</span><i><b style="width:${Math.round(v * 100)}%"></b></i></div>`).join('');
  const owned = save.owned.includes(pick.id);
  const selected = save.sel[S.garageFor] === pick.id;
  const btn = $('#carAction');
  btn.disabled = selected;
  btn.classList.toggle('poor', !owned && save.wallet < pick.price);
  btn.textContent = selected ? `Driving (P${S.garageFor + 1})` : owned ? `Drive as P${S.garageFor + 1}` : `Buy · 🪙 ${pick.price}`;
}

$('#carAction').addEventListener('click', () => {
  const pick = carById(S.garagePick);
  if (!save.owned.includes(pick.id)) {
    if (save.wallet < pick.price) {
      sound.play('deny');
      const need = pick.price - save.wallet;
      $('#carBlurb').textContent = `You need ${need} more coins. Collect coins in any mode.`;
      return;
    }
    save.wallet -= pick.price;
    save.owned.push(pick.id);
    sound.play('buy');
  }
  save.sel[S.garageFor] = pick.id;
  persist();
  updateWallet();
  renderGarage();
});
$$('.gfor button').forEach((b) => b.addEventListener('click', () => { S.garageFor = Number(b.dataset.for); S.garagePick = save.sel[S.garageFor]; renderGarage(); }));

function updateWallet() {
  $$('.wallet').forEach((el) => { el.textContent = save.wallet; });
  $('#best').textContent = `Best ${save.best}`;
  const done = save.stars.filter((s) => s > 0).length;
  $('#advProgress').textContent = `${done}/${ADVENTURE.length} · ${save.stars.reduce((a, b) => a + b, 0)}★`;
}

// ---------------- UI wiring ----------------
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}
function setHud(on) {
  $('#hud').classList.toggle('hidden', !on);
  $('#hud').classList.toggle('solo', S.mode !== '2p');
  $('#hud').classList.toggle('single', S.mode === 'solo');
}

$$('[data-mode]').forEach((b) => b.addEventListener('click', () => { tryFullscreen(); startMatch(b.dataset.mode); }));
$('#btnAdventure').addEventListener('click', () => { tryFullscreen(); showLevels(); });
$('#btnOnline').addEventListener('click', showOnline);
$('#btnGarage').addEventListener('click', showGarage);
$$('[data-go="menu"]').forEach((b) => b.addEventListener('click', goMenu));
$('#btnNext').addEventListener('click', nextStage);
$('#btnRetry').addEventListener('click', retryStage);
$('#btnMenu').addEventListener('click', () => (S.mode === 'solo' ? showLevels() : goMenu()));
$('#btnAgain').addEventListener('click', () => (ONLINE() ? startOnlineMatch() : startMatch(S.mode)));
$('#btnPause').addEventListener('click', togglePause);
$('#btnResume').addEventListener('click', togglePause);
$('#btnRestart').addEventListener('click', () => { S.paused = false; show(null); if (S.mode === 'solo') startSolo(S.stageIdx); else loadStage(S.stageIdx, S.stage, ''); });
$$('.mute').forEach((b) => b.addEventListener('click', () => { sound.unlock(); sound.setMuted(!sound.muted); syncMute(); }));
function syncMute() { $$('.mute').forEach((b) => { b.textContent = sound.muted ? '🔇' : '🔊'; }); }
document.addEventListener('visibilitychange', () => { if (document.hidden && S.screen === 'race' && !S.paused && !ONLINE()) togglePause(); });

// ---------------- layout + HUD ----------------
function views() {
  const W = innerWidth, H = innerHeight;
  if (S.mode !== '2p' || S.screen === 'menu') return [{ x: 0, y: 0, w: W, h: H }];
  if (H / 2 >= 260) return [{ x: 0, y: 0, w: W, h: Math.floor(H / 2) }, { x: 0, y: Math.floor(H / 2), w: W, h: H - Math.floor(H / 2) }];
  return [{ x: 0, y: 0, w: Math.floor(W / 2), h: H }, { x: Math.floor(W / 2), y: 0, w: W - Math.floor(W / 2), h: H }];
}

const hudEls = $$('.pview').map((pv) => ({
  root: pv, lives: $('.lives', pv), fuel: $('.fuel i', pv), coins: $('.coins b', pv), score: $('.score', pv), tag: $('.tagp', pv),
}));

function updateHud(vs) {
  const T = S.T;
  const local = ONLINE() ? me() : 0;
  hudEls.forEach((h, i) => {
    const v = S.mode === '2p' ? vs[i] : i === local ? vs[0] : null;
    const p = S.players[i];
    const show2 = v && p;
    h.root.style.display = show2 ? '' : 'none';
    if (!show2) return;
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
    m.style.display = p ? '' : 'none';
    if (p) m.style.left = `${Math.min(100, Math.max(0, (Math.max(p.best, p.car.x) / T.length) * 100))}%`;
  });
  const t = $('#hudTimer');
  t.textContent = S.hurry > 0 ? `⏱ ${Math.ceil(S.hurry)}` : fmt(S.raceTime);
  t.classList.toggle('hurry', S.hurry > 0);
}

function updateEngines() {
  if (S.mode === 'attract' || !(S.screen === 'race' || S.screen === 'intro') || S.paused) return;
  S.players.forEach((p, i) => {
    const car = p.car;
    const air = car.grounded === 0;
    const rpm = Math.min(1, car.speed / 24 + (air && p.inp.gas ? 0.35 : 0) + (car.nitro > 0 ? 0.2 : 0));
    const thr = p.crashT > 0 || p.done ? 0 : p.inp.gas ? 1 : 0;
    sound.engine(i, rpm, thr, p.remote ? 0.3 : p.human ? 1 : 0.45);
  });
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
  const running = !S.paused && ['race', 'intro', 'menu', 'garage', 'levels', 'online'].includes(S.screen);

  if (running && S.T) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 20) {
      for (const p of S.players) if (!p.remote) stepPlayer(p, STEP, S.mode === 'attract');
      if (S.screen === 'race' && S.countdown <= 0) S.raceTime += STEP;
      acc -= STEP; steps++;
    }
    if (steps >= 20) acc = 0;
    if (ONLINE()) onlineTick(dt);

    if (S.mode === 'attract') {
      for (const p of S.players) {
        if (p.done || p.car.x > 600) { p.done = false; p.finished = false; placeAt(p, 2); p.coinTaken.fill(0); p.fuelTaken.fill(0); p.nitroTaken.fill(0); p.cp = 0; world.camState[0] = null; }
        p.lives = 3;
        p.fuel = Math.max(p.fuel, 60);
      }
      S.winner = null;
    }

    if ((S.screen === 'intro' || S.screen === 'race') && S.countdown > 0 && !S.waitGo) {
      S.countdown -= dt;
      if (S.countdown < 3.2 && S.screen === 'intro') { S.screen = 'race'; show(null); }
      const n = Math.ceil(S.countdown);
      if (n <= 3 && n < S.lastCount && n > 0) { sound.play('beep'); S.lastCount = n; }
      cd.textContent = S.countdown <= 0 ? '' : n <= 3 ? String(n) : '';
      if (S.countdown <= 0) { sound.play('go'); cd.textContent = 'GO!'; cd.classList.add('go'); setTimeout(() => { cd.textContent = ''; cd.classList.remove('go'); }, 700); }
    }

    if (S.screen === 'race' && S.countdown <= 0) {
      const ps = S.players;
      if (!S.ending) {
        const allDone = ps.every((p) => p.done);
        if (S.winner && !allDone && S.hurry === 0) S.hurry = 20;
        if (S.hurry > 0) {
          S.hurry -= dt;
          // the remote car is finished by its own device, never by us
          if (S.hurry <= 0) { S.hurry = -1; S.forceAt = S.raceTime; ps.forEach((p) => { if (!p.remote) p.done = true; }); }
        }
        if (S.raceTime > 300) ps.forEach((p) => { if (!p.remote) p.done = true; });
        // online safety net: stop waiting for a friend whose final update never arrives
        if (ONLINE() && S.hurry === -1 && S.raceTime - S.forceAt > 6) ps.forEach((p) => { p.done = true; });
        if (ps.every((p) => p.done)) S.ending = 1.8;
      } else if (S.ending > 0) {
        S.ending -= dt;
        if (S.ending <= 0) {
          if (!ONLINE()) endStage();
          else if (me() === 0) { net.send({ t: 'end', run: S.online.run, stats: ps.map(statsOf) }); endStage(); }
          // the guest waits for the host's 'end' so both screens show the same result
        }
      }
    }
  }

  if (S.T) {
    const vs = views();
    S.players.forEach((p, i) => world.syncCar(i, p.car, !(p.crashT > 0 && p.crashT < 0.5 && Math.floor(p.crashT * 12) % 2)));
    world.updatePickups(S.mode === 'attract' ? [] : S.players, S.paused ? 0 : dt);
    vs.forEach((v, i) => {
      let target = i;
      if (S.mode === 'attract') target = S.players[0].car.x >= S.players[1].car.x ? 0 : 1;
      if (ONLINE()) target = me();
      const p = S.players[target];
      world.updateCamera(i, p.car, LANES[target], S.paused ? 0 : dt, v.w / v.h, S.mode === 'attract');
    });
    if (vs.length === 1) world.cars.forEach((_, k) => world.setGhost(k, ONLINE() && k !== me()));
    world.render(vs, vs.length > 1);
    if (S.screen === 'race' || S.screen === 'intro') updateHud(vs);
    updateEngines();
  }
  if (S.screen === 'garage' && showcase) showcase.render(dt);
}

function checkRotate() {
  const portraitPhone = isTouch && innerHeight > innerWidth && innerWidth < 600;
  const racing = S.screen === 'race' || S.screen === 'intro';
  $('#rotate').classList.toggle('hidden', !(portraitPhone && racing && !S.portraitOk));
}
setInterval(checkRotate, 400);
addEventListener('orientationchange', () => setTimeout(checkRotate, 300));
$('#btnPortrait').addEventListener('click', () => { S.portraitOk = true; checkRotate(); });

// full screen + landscape lock on phones (Android; iPhone Safari ignores it, the rotate hint covers that)
function tryFullscreen() {
  if (!isTouch) return;
  const d = document.documentElement;
  if (document.fullscreenElement || !d.requestFullscreen) return;
  d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}

let toastT = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.add('hidden'), 3800);
}

// ---------------- online play ----------------
const STAT_KEYS = ['best', 'coins', 'flips', 'finished', 'time', 'lives', 'deaths', 'airTime', 'gasT', 'totalT', 'fuelCans', 'done', 'fuel', 'cp'];
function statsOf(p) { const o = {}; for (const k of STAT_KEYS) o[k] = p[k]; return o; }
const r3 = (v) => Math.round(v * 1000) / 1000;

function netPick(p, k, i) { if (ONLINE() && !p.remote) net.send({ t: 'p', k, i, run: S.online.run }); }

function startOnlineMatch() {
  if (!net.connected || me() !== 0) return;
  S.mode = 'online';
  S.stageIdx = 0;
  S.totals = [0, 0];
  S.history = [];
  S.nextDesign = null;
  hostOrLoad(0, { ...PRESETS[0], seed: Math.floor(Math.random() * 1e5) }, '');
}

function goRace() {
  S.waitGo = false;
  $('#introRival').innerHTML = '';
}

// called every frame while online: send our car, draw theirs from buffered snapshots
function onlineTick(dt) {
  const O = S.online;
  if (!S.players.length) return;
  if ((S.screen === 'race' || S.screen === 'intro') && net.connected) {
    O.sendT -= dt;
    if (O.sendT <= 0) {
      O.sendT = 0.05; // 20 updates per second
      const p = S.players[me()], c = p.car;
      net.send({ t: 's', run: O.run, k: [c.x, c.y, c.a, c.susp[0], c.susp[1], c.wheelSpin[0], c.wheelSpin[1], c.vx, c.vy].map(r3).concat([p.inp.gas ? 1 : 0, c.nitro > 0 ? 1 : 0]), st: statsOf(p), cr: r3(p.crashT) });
    }
  }
  const rp = S.players[1 - me()];
  const sn = O.snaps;
  if (!rp || !sn.length) return;
  const rt = performance.now() - 120; // draw 120 ms in the past so there are two snapshots to blend
  let a = sn[0], b = sn[0];
  for (let i = sn.length - 1; i > 0; i--) if (sn[i - 1].at <= rt) { a = sn[i - 1]; b = sn[i]; break; }
  const t = b.at === a.at ? 1 : Math.min(1, Math.max(0, (rt - a.at) / (b.at - a.at)));
  const L = (i) => a.k[i] + (b.k[i] - a.k[i]) * t;
  const c = rp.car;
  c.x = L(0); c.y = L(1); c.a = a.k[2] + wrap(b.k[2] - a.k[2]) * t;
  c.susp[0] = L(3); c.susp[1] = L(4); c.wheelSpin[0] = L(5); c.wheelSpin[1] = L(6); c.vx = L(7); c.vy = L(8);
  rp.inp = { gas: b.k[9], brake: 0 };
  c.nitro = b.k[10];
}

net.on('connected', () => {
  net.send({ t: 'hello', car: save.sel[0], v: 2 });
  if (net.role === 'host') {
    lobbyStatus('Friend joined!', 'good');
    $('#btnStartOnline').classList.remove('hidden');
  } else {
    lobbyStatus('Connected! Waiting for the host to start…', 'good');
  }
});
net.on('hello', (m) => {
  S.online.remoteCar = CARS.some((c) => c.id === m.car) ? m.car : 'scout';
  $('#lobbyCar').textContent = `You drive ${carById(save.sel[0]).name} · friend drives ${carById(S.online.remoteCar).name}`;
});
net.on('stage', (m) => {
  if (net.role !== 'guest' || !m.cfg) return;
  S.mode = 'online';
  S.online.run = m.run;
  S.totals = Array.isArray(m.totals) ? m.totals.slice(0, 2) : [0, 0];
  if (m.idx === 0) S.history = [];
  loadStage(m.idx, m.cfg, m.note || '');
  net.send({ t: 'ready', run: m.run });
});
net.on('ready', (m) => {
  if (net.role !== 'host' || !S.waitGo || m.run !== S.online.run) return;
  net.send({ t: 'go', run: m.run });
  goRace();
});
net.on('go', (m) => { if (m.run === S.online.run) goRace(); });
net.on('s', (m) => {
  if (!ONLINE() || m.run !== S.online.run || !Array.isArray(m.k)) return;
  const sn = S.online.snaps;
  sn.push({ at: performance.now(), k: m.k });
  if (sn.length > 30) sn.shift();
  const rp = S.players[1 - me()];
  if (!rp || S.screen === 'results') return;
  for (const k of STAT_KEYS) if (k in (m.st || {})) rp[k] = m.st[k];
  rp.crashT = Number(m.cr) || 0;
  if (rp.finished && !S.winner) S.winner = rp; // starts the 20 s hurry clock
});
net.on('p', (m) => {
  if (!ONLINE() || m.run !== S.online.run) return;
  const rp = S.players[1 - me()];
  const arr = rp && { c: rp.coinTaken, f: rp.fuelTaken, n: rp.nitroTaken }[m.k];
  if (arr && m.i >= 0 && m.i < arr.length) arr[m.i] = 1;
});
net.on('end', (m) => {
  if (net.role !== 'guest' || m.run !== S.online.run || S.screen !== 'race') return;
  (m.stats || []).slice(0, 2).forEach((st, i) => { for (const k of STAT_KEYS) if (k in st) S.players[i][k] = st[k]; });
  endStage();
});
net.on('final', (m) => {
  if (net.role !== 'guest') return;
  if (Array.isArray(m.totals)) S.totals = m.totals.slice(0, 2);
  showFinal();
});
net.on('full', () => { lobbyStatus('That game already has two players.', 'bad'); net.close(); resetLobby(false); });
net.on('error', (msg) => toast(msg));
net.on('close', () => {
  if (S.screen === 'online') { lobbyStatus('Your friend left.', 'bad'); net.close(); resetLobby(false); return; }
  if (ONLINE()) { toast('Your friend disconnected'); goMenu(); }
});

function lobbyStatus(text, kind = '') {
  const el = $('#lobbyStatus');
  el.textContent = text;
  el.className = `status ${kind}`;
}

function resetLobby(clearStatus = true) {
  $('#lobbyStart').classList.remove('hidden');
  $('#lobbyHost').classList.add('hidden');
  $('#btnStartOnline').classList.add('hidden');
  if (clearStatus) lobbyStatus('');
  $('#lobbyCar').textContent = `Your car: ${carById(save.sel[0]).name} (change it in the Garage)`;
}

function showOnline() {
  S.screen = 'online';
  show('online');
  resetLobby();
}

const joinLink = (code) => `${location.origin}${location.pathname}?join=${code}`;

$('#btnHost').addEventListener('click', async () => {
  tryFullscreen();
  lobbyStatus('Creating a room…');
  $('#lobbyStart').classList.add('hidden');
  try {
    const code = await net.host();
    $('#lobbyHost').classList.remove('hidden');
    $('#roomCode').textContent = code;
    $('#roomLink').textContent = joinLink(code).replace(/^https?:\/\//, '');
    QRCode.toCanvas($('#qr'), joinLink(code), { width: 132, margin: 1, color: { dark: '#0b1230', light: '#ffffff' } }).catch(() => {});
    lobbyStatus('Waiting for your friend… scan the QR or enter the code on their phone.');
  } catch (e) {
    resetLobby(false);
    lobbyStatus(e.message, 'bad');
  }
});

async function doJoin(code) {
  const c = cleanCode(code);
  lobbyStatus(`Joining ${c}…`);
  $('#lobbyStart').classList.add('hidden');
  try {
    await net.join(c);
  } catch (e) {
    resetLobby(false);
    lobbyStatus(e.message, 'bad');
  }
}
$('#joinForm').addEventListener('submit', (e) => { e.preventDefault(); tryFullscreen(); doJoin($('#joinCode').value); });
$('#joinCode').addEventListener('input', (e) => { e.target.value = cleanCode(e.target.value); });
$('#btnStartOnline').addEventListener('click', () => { tryFullscreen(); startOnlineMatch(); });
$('#btnLeave').addEventListener('click', goMenu);
$('#btnShare').addEventListener('click', async () => {
  const url = joinLink(net.code);
  try {
    if (navigator.share) await navigator.share({ title: 'Ridge Rivals', text: `Race me in Ridge Rivals! Code ${net.code}`, url });
    else { await navigator.clipboard.writeText(url); toast('Link copied'); }
  } catch { /* user closed the share sheet */ }
});

// boot
syncMute();
updateWallet();
startAttract();
const joinParam = new URLSearchParams(location.search).get('join');
if (joinParam) {
  history.replaceState(null, '', location.pathname);
  showOnline();
  $('#joinCode').value = cleanCode(joinParam);
  doJoin(joinParam);
}
requestAnimationFrame(frame);
AI.health().then((h) => {
  const el = $('#aiStatus');
  el.textContent = h.ok ? 'AI online' : 'AI offline';
  el.classList.toggle('on', !!h.ok);
});

// debugging + automated tests
window.RR = S;
window.RRsave = save;
window.RRworld = world;
window.RRnet = net;
window.RRstep = (sec) => { for (let i = 0; i < sec * 60; i++) tick(1 / 60); };
