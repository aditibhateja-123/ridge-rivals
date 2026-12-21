// Thin OpenRouter client. Runs only on the server (Vercel function / Vite dev middleware).
const BASE = 'https://openrouter.ai/api/v1';

export const MODEL = () => process.env.OPENROUTER_MODEL || 'google/gemini-3.8-flash';
export const EMBED_MODEL = () => process.env.OPENROUTER_EMBED_MODEL || 'google/gemini-embedding-001';

function key() {
  const k = process.env.OPENROUTER_API_KEY;
  if (!k) throw new Error('OPENROUTER_API_KEY is not set');
  return k;
}

function headers() {
  return { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', 'X-Title': 'Ridge Rivals' };
}

export async function chatJSON({ system, user, maxTokens = 900, temperature = 0.7, timeoutMs = 11000 }) {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: headers(),
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: MODEL(),
      max_tokens: maxTokens,
      temperature,
      reasoning: { effort: 'minimal' },
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `OpenRouter HTTP ${res.status}`);
  const text = data?.choices?.[0]?.message?.content || '';
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Model did not return JSON');
  return { json: JSON.parse(text.slice(a, b + 1)), model: data.model || MODEL() };
}

export async function embed(texts, timeoutMs = 6000) {
  const res = await fetch(`${BASE}/embeddings`, {
    method: 'POST',
    headers: headers(),
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ model: EMBED_MODEL(), input: texts }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(data.data)) throw new Error(data?.error?.message || `Embeddings HTTP ${res.status}`);
  return data.data.sort((x, y) => x.index - y.index).map((d) => d.embedding);
}

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}
