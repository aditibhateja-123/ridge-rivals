// Shared by the browser game and the serverless AI functions.

export const THEMES = {
  meadow: {
    label: 'Meadow',
    sky: ['#4fb0ff', '#dff3ff'], fog: '#cfe9ff',
    grass: '#79c44f', grass2: '#5aa43a', track: '#b88a57', dirt: '#7a4f32', dirt2: '#4f3220',
    far: '#86aac6', tree: '#2f8a52', trunk: '#6b4226', decor: 'pine',
  },
  canyon: {
    label: 'Canyon',
    sky: ['#ff8f4f', '#ffe2bd'], fog: '#ffcfa3',
    grass: '#e2914f', grass2: '#c7733a', track: '#b8652f', dirt: '#9a4424', dirt2: '#5e2614',
    far: '#c56a42', tree: '#5d9a3e', trunk: '#7a5230', decor: 'cactus',
  },
  glacier: {
    label: 'Glacier',
    sky: ['#7fc2ff', '#f2f9ff'], fog: '#e4f2ff',
    grass: '#f3f8ff', grass2: '#d6e7f5', track: '#a9d4ee', dirt: '#6f8aa0', dirt2: '#41566a',
    far: '#a8c2dc', tree: '#2f6d5a', trunk: '#5a4636', decor: 'snowpine',
  },
  lunar: {
    label: 'Lunar',
    sky: ['#05081a', '#272d58'], fog: '#151a3a',
    grass: '#b9b9c6', grass2: '#9797a6', track: '#868695', dirt: '#5a5a68', dirt2: '#34343f',
    far: '#3f456e', tree: '#8a8a96', trunk: '#555', decor: 'rock',
  },
};

// Hand-made stages: stage 1 always uses these, later stages fall back to them
// when the AI is offline.
export const PRESETS = [
  { name: 'Green Ridge', theme: 'meadow', length: 520, amp: 6.5, freq: 0.017, rough: 0.25, maxSlope: 0.58, trend: 0.03, grip: 1.15, gravity: 1, fuelEvery: 160, coinEvery: 38, nitroEvery: 230, seed: 11 },
  { name: 'Rust Canyon', theme: 'canyon', length: 680, amp: 10, freq: 0.021, rough: 0.42, maxSlope: 0.75, trend: 0.045, grip: 1.05, gravity: 1, fuelEvery: 200, coinEvery: 36, nitroEvery: 210, seed: 27 },
  { name: 'Frostbite Pass', theme: 'glacier', length: 780, amp: 12.5, freq: 0.025, rough: 0.58, maxSlope: 0.84, trend: 0.06, grip: 0.9, gravity: 1, fuelEvery: 230, coinEvery: 34, nitroEvery: 190, seed: 43 },
];

// Difficulty bands. Every AI-designed stage is clamped into the band for its
// slot, so stage N+1 is always harder than stage N whatever the model says.
export const BANDS = [
  { length: [450, 600], amp: [4, 8], freq: [0.012, 0.02], rough: [0.1, 0.35], maxSlope: [0.45, 0.62], trend: [0.02, 0.04], grip: [1.08, 1.25], gravity: [0.9, 1], fuelEvery: [140, 180], coinEvery: [34, 44], nitroEvery: [200, 260] },
  { length: [600, 760], amp: [8, 12], freq: [0.018, 0.025], rough: [0.3, 0.55], maxSlope: [0.64, 0.8], trend: [0.035, 0.055], grip: [0.98, 1.12], gravity: [0.6, 1], fuelEvery: [175, 220], coinEvery: [32, 42], nitroEvery: [190, 240] },
  { length: [700, 900], amp: [11, 15], freq: [0.022, 0.03], rough: [0.45, 0.72], maxSlope: [0.78, 0.9], trend: [0.05, 0.07], grip: [0.86, 1.02], gravity: [0.55, 1], fuelEvery: [210, 250], coinEvery: [30, 40], nitroEvery: [170, 220] },
];

export const STAGE_COUNT = 3;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Make any stage object safe to play: known theme, every number inside the band.
export function sanitizeStage(raw, index, fallback = PRESETS[index]) {
  const band = BANDS[Math.min(index, BANDS.length - 1)];
  const out = { ...fallback };
  if (raw && typeof raw === 'object') {
    if (typeof raw.name === 'string' && raw.name.trim()) out.name = raw.name.trim().slice(0, 28);
    if (THEMES[raw.theme]) out.theme = raw.theme;
    for (const key of Object.keys(band)) {
      const v = Number(raw[key]);
      if (Number.isFinite(v)) out[key] = v;
    }
    if (Number.isFinite(Number(raw.seed))) out.seed = Math.floor(Number(raw.seed));
  }
  for (const [key, [lo, hi]] of Object.entries(band)) out[key] = clamp(Number(out[key]) || lo, lo, hi);
  // Low gravity belongs to the moon only; elsewhere keep it Earth-like.
  out.gravity = out.theme === 'lunar' ? clamp(out.gravity, 0.55, 0.72) : clamp(out.gravity, 0.92, 1);
  out.length = Math.round(out.length);
  return out;
}
