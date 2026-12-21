// POST /api/coach — "Pit Crew": personalised tips after each stage, grounded in the knowledge base (RAG).
import { chatJSON, readBody } from './_lib/llm.js';
import { retrieveMany } from './_lib/rag.js';

const CAUSE_QUERY = {
  head: 'crashed landing on head after jump, nose angle in the air, air control',
  flip: 'flipped over backwards wheelie on steep climb, too much gas',
  fuel: 'ran out of fuel, fuel can management',
};

function summarise(p, stage) {
  const deaths = Array.isArray(p.deaths) ? p.deaths.slice(0, 6) : [];
  return {
    name: String(p.name || 'Player').slice(0, 16),
    human: !!p.human,
    finished: !!p.finished,
    time: Number(p.time) || null,
    distance: Math.round(Number(p.distance) || 0),
    coins: Number(p.coins) || 0,
    flips: Number(p.flips) || 0,
    livesLost: deaths.length,
    deaths: deaths.map((d) => ({ cause: String(d.cause), atMetre: Math.round(Number(d.x) || 0) })),
    airTime: Math.round((Number(p.airTime) || 0) * 10) / 10,
    gasPercent: Math.round(Number(p.gasPct) || 0),
    fuelCans: Number(p.fuelCans) || 0,
    car: String(p.car || '').slice(0, 20),
    stage: stage?.name, theme: stage?.theme, weather: String(stage?.weather || 'clear'),
    hurdles: [...new Set(Array.isArray(stage?.hurdles) ? stage.hurdles.map(String) : [])].slice(0, 4),
  };
}

function queryFor(p) {
  const parts = p.deaths.map((d) => CAUSE_QUERY[d.cause] || '');
  if (p.coins < 15) parts.push('collect more coins score');
  if (p.theme === 'glacier') parts.push('ice low grip');
  if (p.theme === 'lunar') parts.push('low gravity long jumps');
  if (p.theme === 'canyon') parts.push('canyon drops crests');
  if (p.weather === 'rain' || p.weather === 'storm') parts.push('rain slick grip thunderstorm');
  if (p.weather === 'snow' || p.weather === 'blizzard') parts.push('snow blizzard fog headwind');
  if (p.weather === 'sand') parts.push('sandstorm headwind fuel');
  if (p.hurdles.length && p.deaths.length) parts.push(`hurdles ${p.hurdles.join(' ')} crash`);
  if (p.hurdles.includes('ramp')) parts.push('ramp jumps');
  if (p.livesLost >= 2) parts.push('choosing a car garage');
  if (!p.deaths.length && p.flips === 0) parts.push('flip tricks points airtime');
  if (!p.finished && !p.deaths.length) parts.push('momentum steep hills speed');
  return parts.filter(Boolean).join('; ') || 'general driving tips landing';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const body = readBody(req);
  const stage = body.stage || {};
  const players = (Array.isArray(body.players) ? body.players : []).slice(0, 2).map((p) => summarise(p, stage));
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 200) : '';
  if (!players.length && !question) return res.status(400).json({ error: 'players or question required' });

  const queries = question ? [question] : players.map(queryFor);
  const { results, method } = await retrieveMany(queries, { k: 3, tag: 'coach' });
  const seen = new Map();
  results.flat().forEach((h) => seen.set(h.id, h));
  const snippets = [...seen.values()];
  const sources = snippets.map((h) => ({ id: h.id, title: h.title, score: h.score }));

  const system = [
    'You are "Pit Crew", the coach inside the 3D hill-climb racing game Ridge Rivals.',
    'Ground every statement ONLY in the KNOWLEDGE snippets; never invent controls or rules.',
    'Be specific to the telemetry (cause of crash, metre, coins). Friendly, punchy, max 22 words per tip.',
    'Reply as JSON only.',
  ].join(' ');

  const user = question
    ? `KNOWLEDGE:\n${snippets.map((s) => `[${s.id}] ${s.text}`).join('\n')}\n\nPLAYER QUESTION: ${question}\n\nReturn {"answer": string (max 45 words), "source": "<id you used most>"}`
    : `KNOWLEDGE:\n${snippets.map((s) => `[${s.id}] ${s.text}`).join('\n')}\n\nTELEMETRY:\n${JSON.stringify(players)}\n\n` +
      `Return {"tips":[{"player": "<name>", "tip": string, "source": "<snippet id>"}]} with exactly one tip per player, in the same order. ` +
      'For a bot player, write a short line about what the human can learn from it instead.';

  try {
    const { json, model } = await chatJSON({ system, user, maxTokens: 700, temperature: 0.6 });
    if (question) {
      return res.status(200).json({ answer: String(json.answer || '').slice(0, 400), source: json.source, sources, retrieval: method, model, ai: true });
    }
    const tips = players.map((p, i) => {
      const t = Array.isArray(json.tips) ? json.tips[i] : null;
      return { player: p.name, tip: String(t?.tip || results[i]?.[0]?.tip || '').slice(0, 220), source: t?.source || results[i]?.[0]?.id };
    });
    return res.status(200).json({ tips, sources, retrieval: method, model, ai: true });
  } catch (err) {
    // LLM down: still answer from the retrieved knowledge (retrieval-only mode)
    if (question) return res.status(200).json({ answer: snippets[0]?.tip || 'Ask me about landing, fuel, flips or climbs.', source: snippets[0]?.id, sources, retrieval: method, ai: false, error: String(err.message || err) });
    const tips = players.map((p, i) => ({ player: p.name, tip: results[i]?.[0]?.tip || 'Keep both wheels down and grab every fuel can.', source: results[i]?.[0]?.id }));
    return res.status(200).json({ tips, sources, retrieval: method, ai: false, error: String(err.message || err) });
  }
}
