// Shared by the browser game and the serverless AI functions.

export const THEMES = {
  meadow: {
    label: 'Meadow', weather: 'clear',
    sky: ['#3d9cf0', '#cfe9ff'], fog: '#cbe4f7', sun: '#fff3d6', clouds: '#ffffff',
    grass: '#6fb544', grass2: '#4f9632', track: '#a98058', dirt: '#7a5233', dirt2: '#4f3220',
    far: '#7c9fbd', tree: '#2f7d47', trunk: '#5e3b22', decor: 'pine', tufts: '#5aa23a',
  },
  forest: {
    label: 'Forest', weather: 'rain',
    sky: ['#56677a', '#aeb9c4'], fog: '#97a4b0', sun: null, clouds: '#8792a0',
    grass: '#4d8a36', grass2: '#376b27', track: '#6e5038', dirt: '#5a3d27', dirt2: '#3a2618',
    far: '#5f7184', tree: '#1f5a35', trunk: '#4a2e1b', decor: 'pine', tufts: '#3f7a2c',
  },
  desert: {
    label: 'Desert', weather: 'clear',
    sky: ['#3f8fe0', '#f6dfb2'], fog: '#f0d7a8', sun: '#fff1c4', clouds: '#ffffff',
    grass: '#e3bd78', grass2: '#d2a35d', track: '#c99a5c', dirt: '#b77d45', dirt2: '#7d4f2a',
    far: '#d6a56c', tree: '#5d8a3e', trunk: '#7a5230', decor: 'cactus', tufts: '#b8a25a',
  },
  canyon: {
    label: 'Canyon', weather: 'clear',
    sky: ['#f08a4a', '#ffe0b5'], fog: '#ffcf9f', sun: '#fff0c8', clouds: '#fff3e6',
    grass: '#d98648', grass2: '#bd6a35', track: '#b4652f', dirt: '#963f22', dirt2: '#5c2513',
    far: '#c06640', tree: '#5d9a3e', trunk: '#7a5230', decor: 'cactus', tufts: '#a98c4a',
  },
  storm: {
    label: 'Storm', weather: 'storm',
    sky: ['#1d2533', '#56616f'], fog: '#3f4855', sun: null, clouds: '#3a4250',
    grass: '#4a7a3a', grass2: '#34592a', track: '#5a4532', dirt: '#4a3324', dirt2: '#2c1d14',
    far: '#3a4555', tree: '#1d4a2e', trunk: '#3b2616', decor: 'pine', tufts: '#3a6a2c',
  },
  glacier: {
    label: 'Glacier', weather: 'snow',
    sky: ['#7fb6e6', '#eef6ff'], fog: '#dfeaf5', sun: '#ffffff', clouds: '#f4f8ff',
    grass: '#f2f7fc', grass2: '#d5e4f1', track: '#b7d3e6', dirt: '#6f8aa0', dirt2: '#41566a',
    far: '#a8c2dc', tree: '#2a5f4f', trunk: '#4e3c2e', decor: 'snowpine', tufts: null,
  },
  volcano: {
    label: 'Volcano', weather: 'ash',
    sky: ['#2a0d0a', '#a3361a'], fog: '#5a2216', sun: null, clouds: '#3a1a14',
    grass: '#3a3332', grass2: '#2a2423', track: '#4a3a36', dirt: '#2b2220', dirt2: '#1a1312',
    far: '#4a1c14', tree: '#2a2220', trunk: '#1a1210', decor: 'lava', tufts: null,
  },
  lunar: {
    label: 'Lunar', weather: 'clear',
    sky: ['#03050f', '#1b2046'], fog: '#10142e', sun: '#ffffff', clouds: null, stars: true,
    grass: '#b6b6c2', grass2: '#9393a2', track: '#85859a', dirt: '#5a5a68', dirt2: '#34343f',
    far: '#3a3f66', tree: '#8a8a96', trunk: '#555', decor: 'rock', tufts: null,
  },
};

// Weather changes the look, the sound and the driving: grip multiplier and wind (m/s², negative = headwind).
export const WEATHER = {
  clear: { label: 'Clear', icon: '☀️', grip: 1, wind: 0 },
  rain: { label: 'Rain', icon: '🌧️', grip: 0.92, wind: 0 },
  storm: { label: 'Thunderstorm', icon: '⛈️', grip: 0.88, wind: -1.1 },
  snow: { label: 'Snow', icon: '🌨️', grip: 0.93, wind: 0 },
  blizzard: { label: 'Blizzard', icon: '❄️', grip: 0.88, wind: -1.5 },
  sand: { label: 'Sandstorm', icon: '🌪️', grip: 0.95, wind: -1.7 },
  ash: { label: 'Ash fall', icon: '🌋', grip: 1, wind: 0 },
};

export const HURDLE_TYPES = ['log', 'rock', 'crate', 'ramp'];

// Single-player adventure: 10 levels, each harder than the last.
export const ADVENTURE = [
  { name: 'Sunny Meadow', theme: 'meadow', weather: 'clear', length: 450, amp: 5, freq: 0.016, rough: 0.2, maxSlope: 0.5, trend: 0.025, grip: 1.15, gravity: 1, fuelEvery: 150, coinEvery: 32, nitroEvery: 240, hurdles: 0.6, hurdleTypes: ['log'], seed: 101 },
  { name: 'Pine Drizzle', theme: 'forest', weather: 'rain', length: 520, amp: 6.5, freq: 0.018, rough: 0.3, maxSlope: 0.58, trend: 0.03, grip: 1.12, gravity: 1, fuelEvery: 160, coinEvery: 32, nitroEvery: 230, hurdles: 0.9, hurdleTypes: ['log', 'rock'], seed: 102 },
  { name: 'Golden Dunes', theme: 'desert', weather: 'clear', length: 560, amp: 8, freq: 0.014, rough: 0.2, maxSlope: 0.62, trend: 0.03, grip: 1.05, gravity: 1, fuelEvery: 170, coinEvery: 32, nitroEvery: 220, hurdles: 1.0, hurdleTypes: ['rock', 'ramp'], seed: 103 },
  { name: 'Rust Canyon', theme: 'canyon', weather: 'clear', length: 600, amp: 10, freq: 0.021, rough: 0.42, maxSlope: 0.72, trend: 0.045, grip: 1.08, gravity: 1, fuelEvery: 185, coinEvery: 32, nitroEvery: 210, hurdles: 1.2, hurdleTypes: ['rock', 'ramp', 'crate'], seed: 104 },
  { name: 'Thunder Ridge', theme: 'storm', weather: 'storm', length: 640, amp: 10, freq: 0.022, rough: 0.45, maxSlope: 0.72, trend: 0.045, grip: 1.1, gravity: 1, fuelEvery: 190, coinEvery: 32, nitroEvery: 200, hurdles: 1.3, hurdleTypes: ['log', 'crate', 'rock'], seed: 105 },
  { name: 'Sandstorm Flats', theme: 'desert', weather: 'sand', length: 660, amp: 9, freq: 0.02, rough: 0.4, maxSlope: 0.72, trend: 0.04, grip: 1.08, gravity: 1, fuelEvery: 195, coinEvery: 32, nitroEvery: 200, hurdles: 1.4, hurdleTypes: ['rock', 'crate', 'ramp'], seed: 106 },
  { name: 'Frozen Pass', theme: 'glacier', weather: 'snow', length: 700, amp: 11.5, freq: 0.024, rough: 0.5, maxSlope: 0.76, trend: 0.055, grip: 1.0, gravity: 1, fuelEvery: 205, coinEvery: 30, nitroEvery: 190, hurdles: 1.4, hurdleTypes: ['log', 'rock'], seed: 107 },
  { name: 'Whiteout', theme: 'glacier', weather: 'blizzard', length: 720, amp: 12, freq: 0.025, rough: 0.55, maxSlope: 0.8, trend: 0.06, grip: 0.98, gravity: 1, fuelEvery: 215, coinEvery: 30, nitroEvery: 185, hurdles: 1.6, hurdleTypes: ['crate', 'log', 'ramp'], seed: 108 },
  { name: 'Ember Peak', theme: 'volcano', weather: 'ash', length: 760, amp: 13.5, freq: 0.026, rough: 0.62, maxSlope: 0.85, trend: 0.065, grip: 1.02, gravity: 1, fuelEvery: 225, coinEvery: 30, nitroEvery: 180, hurdles: 1.8, hurdleTypes: ['rock', 'ramp', 'crate'], seed: 109 },
  { name: 'Moon Base', theme: 'lunar', weather: 'clear', length: 820, amp: 14, freq: 0.024, rough: 0.6, maxSlope: 0.88, trend: 0.065, grip: 1.0, gravity: 0.62, fuelEvery: 235, coinEvery: 28, nitroEvery: 170, hurdles: 2.0, hurdleTypes: ['ramp', 'rock', 'crate'], seed: 110 },
];

// Hand-made match stages (2 players / vs AI): stage 1 always uses these, later stages
// fall back to them when the AI is offline.
export const PRESETS = [
  { name: 'Green Ridge', theme: 'meadow', weather: 'clear', length: 520, amp: 6.5, freq: 0.017, rough: 0.25, maxSlope: 0.58, trend: 0.03, grip: 1.15, gravity: 1, fuelEvery: 160, coinEvery: 34, nitroEvery: 230, hurdles: 0.6, hurdleTypes: ['log'], seed: 11 },
  { name: 'Rust Canyon', theme: 'canyon', weather: 'clear', length: 680, amp: 10, freq: 0.021, rough: 0.42, maxSlope: 0.75, trend: 0.045, grip: 1.05, gravity: 1, fuelEvery: 200, coinEvery: 34, nitroEvery: 210, hurdles: 1.1, hurdleTypes: ['rock', 'log', 'crate'], seed: 27 },
  { name: 'Frostbite Pass', theme: 'glacier', weather: 'snow', length: 780, amp: 12.5, freq: 0.025, rough: 0.58, maxSlope: 0.8, trend: 0.06, grip: 0.98, gravity: 1, fuelEvery: 225, coinEvery: 32, nitroEvery: 190, hurdles: 1.5, hurdleTypes: ['log', 'crate', 'ramp'], seed: 43 },
];

// Difficulty bands. Every AI-designed stage is clamped into the band for its
// slot, so stage N+1 is always harder than stage N whatever the model says.
export const BANDS = [
  { length: [450, 600], amp: [4, 8], freq: [0.012, 0.02], rough: [0.1, 0.35], maxSlope: [0.45, 0.62], trend: [0.02, 0.04], grip: [1.08, 1.25], gravity: [0.9, 1], fuelEvery: [140, 180], coinEvery: [32, 42], nitroEvery: [200, 260], hurdles: [0.4, 0.8] },
  { length: [600, 760], amp: [8, 12], freq: [0.018, 0.025], rough: [0.3, 0.55], maxSlope: [0.64, 0.8], trend: [0.035, 0.055], grip: [1.0, 1.12], gravity: [0.6, 1], fuelEvery: [175, 220], coinEvery: [30, 40], nitroEvery: [190, 240], hurdles: [0.9, 1.4] },
  { length: [700, 900], amp: [11, 15], freq: [0.022, 0.03], rough: [0.45, 0.72], maxSlope: [0.76, 0.88], trend: [0.05, 0.07], grip: [0.94, 1.05], gravity: [0.55, 1], fuelEvery: [210, 245], coinEvery: [28, 38], nitroEvery: [170, 220], hurdles: [1.3, 2.0] },
];

export const STAGE_COUNT = 3;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Make any stage object safe to play: known theme/weather, every number inside the band.
export function sanitizeStage(raw, index, fallback = PRESETS[index]) {
  const band = BANDS[Math.min(index, BANDS.length - 1)];
  const out = { ...fallback };
  if (raw && typeof raw === 'object') {
    if (typeof raw.name === 'string' && raw.name.trim()) out.name = raw.name.trim().slice(0, 28);
    if (THEMES[raw.theme]) out.theme = raw.theme;
    out.weather = WEATHER[raw.weather] ? raw.weather : THEMES[out.theme].weather;
    for (const key of Object.keys(band)) {
      const v = Number(raw[key]);
      if (Number.isFinite(v)) out[key] = v;
    }
    if (Number.isFinite(Number(raw.seed))) out.seed = Math.floor(Number(raw.seed));
    if (Array.isArray(raw.hurdleTypes)) {
      const ht = [...new Set(raw.hurdleTypes.map(String).filter((t) => HURDLE_TYPES.includes(t)))].slice(0, 3);
      if (ht.length) out.hurdleTypes = ht;
    }
  }
  for (const [key, [lo, hi]] of Object.entries(band)) out[key] = clamp(Number(out[key]) || lo, lo, hi);
  // Low gravity belongs to the moon only; elsewhere keep it Earth-like.
  out.gravity = out.theme === 'lunar' ? clamp(out.gravity, 0.55, 0.72) : clamp(out.gravity, 0.92, 1);
  // weather that makes no sense for the place
  if (out.theme === 'lunar') out.weather = 'clear';
  if (['snow', 'blizzard'].includes(out.weather) && !['glacier'].includes(out.theme)) out.weather = 'rain';
  if (out.weather === 'sand' && !['desert', 'canyon'].includes(out.theme)) out.weather = 'storm';
  if (out.weather === 'ash' && out.theme !== 'volcano') out.weather = 'clear';
  if (!WEATHER[out.weather]) out.weather = 'clear';
  // ramps are too punishing in the opening stage
  if (index === 0 && out.hurdleTypes) out.hurdleTypes = out.hurdleTypes.filter((t) => t !== 'ramp');
  if (!out.hurdleTypes || !out.hurdleTypes.length) out.hurdleTypes = index === 0 ? ['log'] : index === 1 ? ['log', 'rock'] : ['rock', 'crate', 'ramp'];
  out.length = Math.round(out.length);
  return out;
}
