// POST /api/track — "Track Architect": designs the next stage from how the players did (adaptive difficulty + RAG).
import { chatJSON, readBody } from './_lib/llm.js';
import { retrieveMany } from './_lib/rag.js';
import { BANDS, HURDLE_TYPES, PRESETS, THEMES, WEATHER, sanitizeStage } from '../shared/levels.js';

const CAUSES = { head: 'landed on head after a jump', flip: 'flipped over backwards on a climb', fuel: 'ran out of fuel' };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const body = readBody(req);
  const index = Math.max(1, Math.min(BANDS.length - 1, Number(body.index) || 1));
  const history = (Array.isArray(body.history) ? body.history : []).slice(-3).map((h) => ({
    stage: String(h.stage || '').slice(0, 30),
    theme: String(h.theme || ''),
    players: (Array.isArray(h.players) ? h.players : []).slice(0, 2).map((p) => ({
      name: String(p.name || '').slice(0, 16), human: !!p.human, finished: !!p.finished,
      livesLost: Number(p.livesLost) || 0, causes: (Array.isArray(p.causes) ? p.causes : []).slice(0, 6).map((c) => CAUSES[c] || 'crash'),
      time: Number(p.time) || null, coins: Number(p.coins) || 0,
    })),
  }));
  const mode = body.mode === 'ai' ? 'ai' : '2p';
  const last = history[history.length - 1];
  const humans = last ? last.players.filter((p) => p.human) : [];
  const lost = humans.reduce((n, p) => n + p.livesLost, 0) / Math.max(1, humans.length);
  const finishedAll = humans.length && humans.every((p) => p.finished);
  const fuelDeaths = humans.some((p) => p.causes.includes(CAUSES.fuel));

  // Retrieval query is built from what actually happened in the last stage.
  const q = [
    'difficulty curve, harder than previous stage',
    lost >= 2 || !finishedAll ? 'players struggle lost lives, keep it fair' : 'players dominate no crashes, push difficulty',
    fuelDeaths ? 'fair fuel spacing, ran out of fuel' : '',
    'themes grip slope',
    lost >= 2 ? 'hurdle density low, gentle weather' : 'hurdle density high, harsher weather',
  ].filter(Boolean).join('; ');
  const { results, method } = await retrieveMany([q, 'weather must suit the theme; hurdle density and hurdleTypes'], { k: 4, tag: 'design' });
  const seenR = new Map();
  results.flat().forEach((r) => seenR.set(r.id, r));
  results[0] = [...seenR.values()].slice(0, 6);
  const rules = results[0];
  const band = BANDS[index];
  const prevTheme = last?.theme;

  const system = 'You are the Track Architect AI for Ridge Rivals, a 3D hill-climb racing game. You design one stage as strict JSON. Follow the DESIGN RULES exactly and keep every number inside BOUNDS.';
  const user = [
    `Design stage ${index + 1} of ${BANDS.length}. Mode: ${mode === 'ai' ? 'human vs AI rival' : 'two humans'}.`,
    `DESIGN RULES:\n${rules.map((r) => `[${r.id}] ${r.text}`).join('\n')}`,
    `BOUNDS (min,max): ${JSON.stringify(band)}`,
    `Themes allowed: ${Object.keys(THEMES).filter((t) => t !== prevTheme).join(', ')} (previous was ${prevTheme || 'none'}).`,
    `Weather options: ${Object.keys(WEATHER).join(', ')}. Hurdle types: ${HURDLE_TYPES.join(', ')}.`,
    `HISTORY: ${JSON.stringify(history)}`,
    'Return JSON: {"name": string, "theme": string, "weather": string, "hurdles": n, "hurdleTypes": [string], "length": n, "amp": n, "freq": n, "rough": n, "maxSlope": n, "trend": n, "grip": n, "gravity": n, "fuelEvery": n, "coinEvery": n, "nitroEvery": n,',
    '"note": "one sentence (max 18 words) telling the players what you changed and why", "rival": {"name": "2 words", "taunt": "max 12 words"}}',
  ].join('\n\n');

  const fallback = { ...PRESETS[index], seed: Math.floor(Math.random() * 1e6) };
  try {
    const { json, model } = await chatJSON({ system, user, maxTokens: 700, temperature: 0.9 });
    let stage = sanitizeStage({ ...json, seed: Math.floor(Math.random() * 1e6) }, index, fallback);
    if (stage.theme === prevTheme) stage = { ...stage, theme: PRESETS[index].theme === prevTheme ? 'lunar' : PRESETS[index].theme };
    stage = sanitizeStage(stage, index, fallback);
    return res.status(200).json({
      stage,
      note: String(json.note || '').slice(0, 160),
      rival: { name: String(json.rival?.name || 'Rex Ridge').slice(0, 20), taunt: String(json.rival?.taunt || '').slice(0, 90) },
      rules: rules.map((r) => ({ id: r.id, title: r.title })),
      retrieval: method, model, ai: true,
    });
  } catch (err) {
    return res.status(200).json({
      stage: sanitizeStage(fallback, index, fallback),
      note: 'Hand-built stage (AI offline).',
      rival: { name: 'Rex Ridge', taunt: 'See you at the flag!' },
      rules: rules.map((r) => ({ id: r.id, title: r.title })),
      retrieval: method, ai: false, error: String(err.message || err),
    });
  }
}
