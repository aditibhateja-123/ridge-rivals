// Retrieval for RAG: hybrid of embedding cosine similarity and BM25 keyword score.
// If the embeddings call fails we fall back to BM25 alone, so retrieval never breaks.
import { KB } from './kb.js';
import { embed } from './llm.js';

const STOP = new Set('a an the and or of to in on at is are be it you your for with when if this that as by from so not do does no up off how what why my i me'.split(' '));
const tokenize = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w))
  .map((w) => w.replace(/(ing|ed|es|s)$/, ''));

const docs = KB.map((d) => ({ ...d, toks: tokenize(`${d.title} ${d.title} ${d.text}`) }));
const avgLen = docs.reduce((n, d) => n + d.toks.length, 0) / docs.length;
const df = new Map();
for (const d of docs) for (const t of new Set(d.toks)) df.set(t, (df.get(t) || 0) + 1);

function bm25(queryToks, d) {
  const k1 = 1.4, b = 0.75;
  let s = 0;
  for (const q of new Set(queryToks)) {
    const f = d.toks.reduce((n, t) => n + (t === q ? 1 : 0), 0);
    if (!f) continue;
    const idf = Math.log(1 + (docs.length - (df.get(q) || 0) + 0.5) / ((df.get(q) || 0) + 0.5));
    s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.toks.length) / avgLen)));
  }
  return s;
}

let kbVecs = null;
function kbVectors() {
  if (!kbVecs) {
    kbVecs = embed(docs.map((d) => `${d.title}. ${d.text}`), 9000).catch((e) => { kbVecs = null; throw e; });
  }
  return kbVecs;
}

const cos = (a, b) => {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return d / (Math.sqrt(na * nb) || 1);
};

// queries: string[]; returns one ranked hit list per query
export async function retrieveMany(queries, { k = 3, tag = 'coach' } = {}) {
  const pool = docs.map((d, i) => ({ d, i })).filter(({ d }) => d.tags.includes(tag));
  let qVecs = null, vecs = null, method = 'bm25';
  try {
    [qVecs, vecs] = await Promise.all([embed(queries), kbVectors()]);
    method = 'hybrid (embeddings + bm25)';
  } catch { /* keyword-only fallback */ }

  const results = queries.map((q, qi) => {
    const qt = tokenize(q);
    const kw = pool.map(({ d }) => bm25(qt, d));
    const maxKw = Math.max(...kw, 1e-6);
    const scored = pool.map(({ d, i }, j) => {
      const sem = qVecs ? cos(qVecs[qi], vecs[i]) : 0;
      const score = qVecs ? 0.65 * sem + 0.35 * (kw[j] / maxKw) : kw[j] / maxKw;
      return { id: d.id, title: d.title, text: d.text, tip: d.tip, score: Math.round(score * 1000) / 1000 };
    });
    return scored.sort((a, b) => b.score - a.score).slice(0, k);
  });
  return { results, method };
}
