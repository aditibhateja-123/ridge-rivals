// GET /api/health — lets the menu show whether the AI is reachable.
import { MODEL } from './_lib/llm.js';

export default function handler(req, res) {
  res.status(200).json({ ok: !!process.env.OPENROUTER_API_KEY, model: MODEL() });
}
