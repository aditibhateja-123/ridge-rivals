# Ridge Rivals

A 3D two-player hill-climb race. Two buggies race the same mountain side by side. You can play split-screen on one device, or against an AI rival that adapts to you. AI designs stages 2 and 3, and an AI "Pit Crew" coach uses RAG to explain how you crashed.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173 (use the "Network" URL to test on a phone on the same Wi-Fi).
The API key is read from `.env.local`, which git ignores:

```
OPENROUTER_API_KEY=sk-or-...
OPENROUTER_MODEL=google/gemini-3.8-flash
```

## Deploy to Vercel

```bash
vercel                # first time: link the project
vercel env add OPENROUTER_API_KEY production
vercel --prod
```

Vercel builds the Vite frontend into `dist/` and turns every file in `api/` into a serverless function. The key lives only on the server and never reaches the browser.

## Hackathon checklist

| Requirement | How the game meets it |
|---|---|
| Concept | A race up a mountain: reach the flag first without landing on your head |
| Player mode | 2 humans on one device (split-screen) **or** human vs AI rival |
| Levels | 3 stages, each harder (taller hills, steeper slopes, less grip, fuel further apart) |
| Lives | 3 per stage; respawn at the last checkpoint flag (every 100 m) |
| Scoring | 1 point per metre, 10 per coin, 50 per flip, 200 for finishing, 100 for finishing first |
| Win / lose | Highest total after 3 stages wins. Losing all 3 lives ends your stage |
| Replay | Retry stage, Play again, best score saved |
| Mobile | On-screen GAS/BRAKE pedals for each player, multi-touch |
| Timer | Race clock, plus a 20 s "hurry" countdown once someone finishes |
| Power-ups | Fuel cans and nitro bottles |

## Where the AI is

1. **AI rival driver** (`src/bot.js`, runs locally every physics tick)
   - Reads the terrain ahead and lifts off the gas when a wheelie gets too steep.
   - In the air, it predicts its landing point and rotates to match that slope.
   - A `skill` value (0 to 1) sets its reaction delay, speed discipline and landing accuracy.
   - **Adaptive difficulty:** after each stage, skill goes up if you won cleanly and down if you struggled (`endStage` in `src/main.js`).
2. **Track Architect** (`api/track.js`, LLM + RAG)
   - After a stage, the game sends what happened (who finished, lives lost, crash causes).
   - The server retrieves level-design rules from the knowledge base, and the LLM designs the next stage as JSON: hill height, roughness, slope, grip, gravity, fuel spacing, theme and name. It also writes a one-line note and a rival taunt.
   - **Guardrail:** every number is clamped into a difficulty band for that stage slot (`shared/levels.js`), so stage N+1 is always harder and always playable. If the AI fails, a hand-built stage is used.
3. **Pit Crew coach** (`api/coach.js`, LLM + RAG)
   - Turns each player's telemetry (crash cause and metre, coins, flips, airtime, gas use) into a search query.
   - It retrieves the matching facts about the game's physics, and the LLM writes one tip per player that cites its source.
   - Players can also type a question ("how do I flip?") and get an answer grounded in the knowledge base.

### RAG details

- Knowledge base: `api/_lib/kb.js`. It holds 15 coach chunks (game physics, techniques, stage types) and 8 design chunks (difficulty rules).
- Retrieval (`api/_lib/rag.js`) is **hybrid**: `0.65 × cosine similarity` (embeddings from `google/gemini-embedding-001`) plus `0.35 × BM25` keyword score, top-k = 3 or 4.
- If embeddings fail, retrieval falls back to BM25 alone. If the LLM fails, the coach returns the retrieved chunk's own tip. The game never breaks when the AI is offline.

### Models

- Chat: `google/gemini-3.8-flash` via OpenRouter (the key's guardrails allow Gemini). Reasoning is set to `minimal`, so replies take about 2 to 4 seconds.
- JSON mode is on, and output is parsed and validated on the server.
- Embeddings: `google/gemini-embedding-001`.

### How it was tested

- A headless physics simulation ran the AI bot at skills 0.3 / 0.6 / 0.9 and a "full throttle" driver on every stage.
- Results: every stage is finishable, and the harder stages punish holding the gas.
- In the browser, full 3-stage matches were played in both modes, along with phone layouts (split-screen and touch pedals).

## Project map

```
index.html            screens (menu, intro, HUD, results, final, pause)
src/main.js           game loop, rules, scoring, UI flow
src/physics.js        2D rigid-body buggy: suspension, traction, air control, crashes
src/terrain.js        seeded procedural hills + pickups
src/render.js         Three.js world, low-poly buggy, split-screen cameras
src/bot.js            AI rival driver
src/ai.js             browser calls to /api
api/track.js          Track Architect (LLM + RAG)
api/coach.js          Pit Crew coach (LLM + RAG)
api/_lib/             OpenRouter client, retrieval, knowledge base
shared/levels.js      themes, preset stages, difficulty bands
```
