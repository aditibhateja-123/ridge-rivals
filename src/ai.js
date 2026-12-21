// Browser side of the AI: talks to our own /api routes (the API key never reaches the browser).

async function post(path, body, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function health() {
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch('/api/health', { signal: ctrl.signal });
    if (!r.ok) return { ok: false };
    return await r.json();
  } catch {
    return { ok: false };
  }
}

// Track Architect: generates the next stage from how the last ones went.
export function designStage(payload) {
  return post('/api/track', payload, 14000);
}

// Pit Crew coach: RAG over the game's knowledge base + run telemetry.
export function coach(payload) {
  return post('/api/coach', payload, 14000);
}

// Offline tips if the server is unreachable (e.g. opened as plain static files).
export function localTips(players) {
  const byCause = {
    head: 'Landed on your head: in the air tap BRAKE to tip the nose down and land on both wheels.',
    flip: 'Flipped backwards: ease off GAS on steep climbs, the front wheel should stay down.',
    fuel: 'Ran dry: never skip a red fuel can, it is worth more than any coin.',
  };
  return players.map((p) => {
    const counts = {};
    for (const d of p.deaths) counts[d.cause] = (counts[d.cause] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return {
      player: p.name,
      tip: top ? byCause[top[0]] : p.coins < 15 ? 'Coins float in lines just above the track: hold a steady speed to sweep a whole line.' : 'Clean run! Try a flip off a big crest for +50.',
    };
  });
}
