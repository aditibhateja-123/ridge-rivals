# Ridge Rivals

A 3D hill-climb racer. Climb a 10-level Adventure alone, race a friend split-screen on one device, race a friend **online from their own phone** (room code or QR), or race an AI rival that adapts to you. Coins you collect buy six different cars in the Garage. Levels have logs, rocks, crates and ramps, and real weather: rain, thunderstorms, snow, blizzards, sandstorms and volcanic ash. AI designs the next match stage, and an AI "Pit Crew" coach uses RAG to explain how you crashed.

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
| Concept | Drive up a mountain and reach the flag without landing on your head |
| Player mode | **Adventure** (solo, 10 levels), **2 Players** on one device (split-screen), **Online** (two devices, human vs human), or **vs AI** rival |
| Levels | 10 Adventure levels from Sunny Meadow to Moon Base. Each is longer and steeper, with less grip, more hurdles and harsher weather. The 3-stage match gets harder each stage too |
| Lives | 3 per level; respawn at the last checkpoint flag (every 100 m) |
| Scoring | 1 point per metre, 10 per coin, 50 per flip, 200 for finishing, 100 for finishing first. Adventure gives up to 3 stars per level (finish, no lives lost, 60% of coins) |
| Win / lose | Adventure: finish to unlock the next level, or lose all 3 lives. Match: highest total after 3 stages wins |
| Replay | Retry, Next level, level select, Play again; progress, stars, wallet and cars are saved in the browser |
| Economy | Coins go to a wallet (+20 bonus coins per star) and buy 6 cars with their own physics (speed, grip, air control, fuel use) |
| Hurdles | Logs, rock piles, crate stacks and jump ramps are part of the physics ground |
| Weather | Rain and storms (less grip, lightning, headwind), snow, blizzard (fog and wind), sandstorm, volcanic ash; low gravity on the Moon |
| Sound | Synthesized engine per car plus effects (coins, fuel, nitro, flips, landings, crashes, thunder, countdown) and weather ambience, with a mute button |
| Mobile | On-screen GAS/BRAKE pedals, multi-touch, landscape and portrait layouts, notch-safe HUD, full screen + landscape lock on Android, "Add to Home Screen" opens full screen in landscape |
| Timer | Race clock, plus a 20 s "hurry" countdown once someone finishes |
| Power-ups | Fuel cans and nitro bottles |

## Online play (two devices)

1. One player taps **Online → Host a game**. A 4-letter room code and a QR code appear.
2. The friend scans the QR (or opens the link, or types the code under **Online → Join**).
3. The host taps **Start race**. Both play the same 3-stage match, each on their own screen; the other car is shown as a see-through ghost in the next lane.

How it works (`src/net.js`):

- Browsers connect directly with **WebRTC** (PeerJS). PeerJS's free public server only introduces the two browsers; if a network blocks direct links, PeerJS's TURN relay carries the data.
- Each device simulates its own car and sends 20 updates per second (position, angle, suspension, wheels, lives, coins, fuel). The other car is drawn 120 ms in the past and blended between updates, so it moves smoothly.
- The **host is in charge of the match**: it picks or asks the AI Track Architect for each stage, sends it to the guest, starts both countdowns together, decides when the stage ends and sends the final numbers so both screens show the same result.
- If the friend's connection drops (closed tab or 9 s of silence) the other player gets a message and returns to the menu.
- Coins you collect online go into your own wallet.

## Where the AI is

1. **AI rival driver** (`src/bot.js`, runs locally every physics tick)
   - Reads the terrain ahead and lifts off the gas when a wheelie gets too steep.
   - In the air, it predicts its landing point and rotates to match that slope.
   - A `skill` value (0 to 1) sets its reaction delay, speed discipline and landing accuracy.
   - **Adaptive difficulty:** after each stage, skill goes up if you won cleanly and down if you struggled (`endStage` in `src/main.js`).
2. **Track Architect** (`api/track.js`, LLM + RAG)
   - After a stage, the game sends what happened (who finished, lives lost, crash causes).
   - The server retrieves level-design rules from the knowledge base, and the LLM designs the next stage as JSON: hill height, roughness, slope, grip, gravity, fuel spacing, **weather, hurdle density and hurdle types**, theme and name. It also writes a one-line note and a rival taunt.
   - **Guardrail:** every number is clamped into a difficulty band for that stage slot (`shared/levels.js`), so stage N+1 is always harder and always playable. Weather is checked against the theme (no snow in the desert, Moon is always clear) and ramps are kept out of the first stage. If the AI fails, a hand-built stage is used.
3. **Pit Crew coach** (`api/coach.js`, LLM + RAG)
   - Turns each player's telemetry (crash cause and metre, coins, flips, airtime, gas use, car, weather, hurdles on the level) into a search query.
   - It retrieves the matching facts about the game's physics, and the LLM writes one tip per player that cites its source.
   - Players can also type a question ("how do I flip?") and get an answer grounded in the knowledge base.

### RAG details

- Knowledge base: `api/_lib/kb.js`. It holds 21 coach chunks (physics, techniques, hurdles, ramps, each weather type, the six cars) and 10 design chunks (difficulty, hurdle density, weather rules).
- Retrieval (`api/_lib/rag.js`) is **hybrid**: `0.65 × cosine similarity` (embeddings from `google/gemini-embedding-001`) plus `0.35 × BM25` keyword score, top-k = 3 or 4.
- If embeddings fail, retrieval falls back to BM25 alone. If the LLM fails, the coach returns the retrieved chunk's own tip. The game never breaks when the AI is offline.

### Models

- Chat: `google/gemini-3.8-flash` via OpenRouter (the key's guardrails allow Gemini). Reasoning is set to `minimal`, so replies take about 2 to 4 seconds.
- JSON mode is on, and output is parsed and validated on the server.
- Embeddings: `google/gemini-embedding-001`.

### How it was tested

- A headless physics simulation ran the AI bot at skills 0.3 / 0.6 / 0.9 and a "full throttle" driver on every stage.
- Results: every stage is finishable, and the harder stages punish holding the gas.
- A second simulation drove all 6 cars through Adventure levels 1, 3, 5, 7 and 10 with hurdles. Every car finishes every level; the Lunar Rover's air control was toned down after it head-crashed too often.
- Online: two browser tabs as two devices — hosting, joining by link, a wrong code, synced stages (including an AI-designed one), the same results on both screens, and a friend disconnecting mid-race.
- In the browser: full matches in both modes, Adventure clear with stars and coins, buying and selecting cars, every weather type, and phone layouts (split-screen and touch pedals).

## Project map

```
index.html            screens (menu, levels, garage, intro, HUD, results, final, pause)
src/main.js           game loop, rules, scoring, wallet + save, UI flow
src/physics.js        2D rigid-body car: suspension, traction, air control, wind, crashes
src/terrain.js        seeded procedural hills, hurdles, pickups
src/cars.js           6 cars: specs, prices, detailed 3D models
src/render.js         Three.js world: shadows, sky, terrain, hurdles, split-screen cameras
src/weather.js        rain, snow, sand, ash particles, lightning
src/audio.js          synthesized engine, effects and ambience (Web Audio)
src/garage.js         3D turntable in the Garage
src/net.js            online play: rooms, WebRTC connection, messages
public/               app icons + web manifest (full screen, landscape)
src/bot.js            AI rival driver
src/ai.js             browser calls to /api
api/track.js          Track Architect (LLM + RAG)
api/coach.js          Pit Crew coach (LLM + RAG)
api/_lib/             OpenRouter client, retrieval, knowledge base
shared/levels.js      themes, weather, 10 Adventure levels, match stages, difficulty bands
```
