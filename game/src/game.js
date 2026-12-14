// Dawnlight Pond — a quiet fishing game.
// Cast with a charged throw, wait for the bite, then work the fish in without
// snapping the line. Sell the day's catch, upgrade bait and rod, fill the log.
// Mouse / touch / Space to play; S shop, L log, M mute, Esc close panels.
//
// Screenshot scenes: ?shot=cast|fight|catch|shop&seed=<n> builds a fixed,
// seeded moment of real play and holds it, so a capture is the game itself.

const W = 1280, H = 720;
const WATER_Y = 452;            // surface line
const DOCK_X = 268;             // end of the dock
const ROD_TIP = { x: 356, y: 300 };
const DAY_SECONDS = 300;

// ---------- seeded random ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? (parseInt(params.get('seed'), 10) || 1) : (Math.random() * 1e9) | 0;
const rnd = mulberry32(seed);
const rr = (lo, hi) => lo + rnd() * (hi - lo);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- species ----------
const SPECIES = [
  { name: 'Pebble Minnow',  rarity: 0, kg: [0.05, 0.3],  coins: 4,   body: '#9db8a4', belly: '#e8f0e2', fin: '#6f8f7a', pattern: 'plain',  fight: 0.5 },
  { name: 'Sunperch',       rarity: 0, kg: [0.2, 0.9],   coins: 9,   body: '#e8a33d', belly: '#f7ddae', fin: '#c46a1e', pattern: 'stripes', fight: 0.8 },
  { name: 'Mist Carp',      rarity: 0, kg: [0.6, 2.4],   coins: 14,  body: '#8fa3b8', belly: '#dfe8f0', fin: '#5d748c', pattern: 'scales', fight: 1.0 },
  { name: 'Reed Pike',      rarity: 1, kg: [0.8, 3.2],   coins: 26,  body: '#5f7d4f', belly: '#d9e4c4', fin: '#3f5a33', pattern: 'spots',  fight: 1.3 },
  { name: 'Amber Trout',    rarity: 1, kg: [0.5, 1.8],   coins: 32,  body: '#c97b4a', belly: '#f2ddc4', fin: '#9a5527', pattern: 'spots',  fight: 1.2 },
  { name: 'Lantern Catfish',rarity: 1, kg: [1.2, 4.5],   coins: 38,  body: '#5a5f7d', belly: '#c9cbe0', fin: '#3c4059', pattern: 'plain',  fight: 1.5 },
  { name: 'Glass Eel',      rarity: 2, kg: [0.4, 1.4],   coins: 70,  body: '#bfe3dd', belly: '#eefaf6', fin: '#7fb5ab', pattern: 'plain',  fight: 1.4, eel: true },
  { name: 'Ember Koi',      rarity: 2, kg: [1.0, 3.6],   coins: 95,  body: '#e4572e', belly: '#fdeeda', fin: '#b23a17', pattern: 'patches', fight: 1.6 },
  { name: 'Moon Sturgeon',  rarity: 2, kg: [3.0, 9.0],   coins: 140, body: '#7d8ca3', belly: '#e6ecf4', fin: '#54657c', pattern: 'scales', fight: 2.0 },
  { name: 'Aurora Salmon',  rarity: 3, kg: [2.0, 6.5],   coins: 260, body: '#7fc7a5', belly: '#f6e8ee', fin: '#4d9273', pattern: 'stripes', fight: 2.2 },
  { name: 'Old King Carp',  rarity: 3, kg: [6.0, 14.0],  coins: 420, body: '#c9a227', belly: '#f4e7bd', fin: '#96750f', pattern: 'scales', fight: 2.6 },
];
const RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Legendary'];
const RARITY_COLORS = ['#b8c4b0', '#7fc7a5', '#6db3e8', '#f2c14e'];

const BAITS = [
  { name: 'Garden Worm',  price: 0,   biteSpeed: 1.0, luck: 0 },
  { name: 'Honey Grub',   price: 40,  biteSpeed: 1.35, luck: 1 },
  { name: 'Glow Lure',    price: 120, biteSpeed: 1.7, luck: 2 },
  { name: 'Golden Fly',   price: 300, biteSpeed: 2.1, luck: 3 },
];
const RODS = [
  { name: 'Bamboo Rod',  price: 0,   strength: 1.0, reel: 1.0 },
  { name: 'Carbon Rod',  price: 150, strength: 1.45, reel: 1.25 },
  { name: 'Pro Rod',     price: 400, strength: 2.0, reel: 1.55 },
];

// ---------- state ----------
const S = {
  mode: 'title',            // title idle charging flying waiting bite fight caught dayend
  panel: null,              // shop | log
  t: 0,
  day: 1, dayT: 0.12,       // dayT 0..1 across the day
  coins: 25,
  bait: 0, rod: 0,
  catchesToday: 0, kgToday: 0, bestToday: null,
  log: [],                  // {species, kg, coins, day}
  power: 0, powerDir: 1,
  bobber: null,             // {x,y,vx,vy,landed,depth}
  biteTimer: 0, biteWindow: 0, nibble: 0,
  hooked: null,             // {species, kg, dist, tension, stamina, surge, surgeT, snapT}
  card: null,               // last catch for the card
  message: '', messageT: 0,
  muted: false,
  held: false,
  fishShadows: [],
  ripples: [], particles: [], dragonflies: [], clouds: [], birds: [],
  shake: 0,
};
for (let i = 0; i < 9; i++) S.fishShadows.push(newShadow(true));
for (let i = 0; i < 6; i++) S.clouds.push({ x: rr(0, W), y: rr(36, 170), s: rr(0.6, 1.5), v: rr(2, 6) });
for (let i = 0; i < 3; i++) S.dragonflies.push({ x: rr(500, 1150), y: rr(360, 440), p: rr(0, 9) });

function newShadow(anywhere) {
  return {
    x: anywhere ? rr(430, 1240) : (rnd() < 0.5 ? 400 : 1260),
    y: rr(WATER_Y + 46, H - 60),
    dir: rnd() < 0.5 ? 1 : -1,
    speed: rr(14, 34),
    size: rr(0.55, 1.5),
    phase: rr(0, 9),
    interested: false,
  };
}

// ---------- audio (synthesised, starts on first input) ----------
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (S.muted || !audio()) return;
  const t0 = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, gain = 0.1, freq = 900, delay = 0) {
  if (S.muted || !audio()) return;
  const t0 = AC.currentTime + delay;
  const len = Math.max(1, (AC.sampleRate * dur) | 0);
  const buf = AC.createBuffer(1, len, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(AC.destination); src.start(t0);
}
const sfx = {
  cast() { noiseBurst(0.35, 0.06, 1400); },
  plop() { tone(420, 0.16, 'sine', 0.14, 140); noiseBurst(0.12, 0.05, 700); },
  nibble() { tone(880, 0.07, 'triangle', 0.06); },
  bite() { tone(1175, 0.12, 'triangle', 0.16); tone(1568, 0.18, 'triangle', 0.14, null, 0.09); noiseBurst(0.2, 0.09, 1000); },
  reel() { tone(rr(1800, 2200), 0.03, 'square', 0.015); },
  splash() { noiseBurst(0.3, 0.12, 800); },
  snap() { tone(1600, 0.1, 'square', 0.1, 300); noiseBurst(0.15, 0.1, 2000); },
  caught(rarity) { [523, 659, 784, 1047].slice(0, 3 + rarity).forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, null, i * 0.09)); },
  coin() { tone(1568, 0.09, 'square', 0.05); tone(2093, 0.16, 'square', 0.05, null, 0.07); },
  buy() { sfx.coin(); tone(784, 0.2, 'triangle', 0.1, null, 0.12); },
  denied() { tone(220, 0.18, 'triangle', 0.1, 180); },
};

// ---------- helpers ----------
function say(msg, seconds = 2.6) { S.message = msg; S.messageT = seconds; }
function addRipple(x, y, big = false) { S.ripples.push({ x, y, r: big ? 8 : 4, a: 0.55, big }); }
function splash(x, y, n = 16, spread = 130) {
  for (let i = 0; i < n; i++) S.particles.push({
    x, y, vx: rr(-spread, spread), vy: rr(-260, -60), life: rr(0.35, 0.8), t: 0, r: rr(1.6, 3.6),
  });
}
function pickSpecies(distance01) {
  const luck = BAITS[S.bait].luck + distance01 * 1.6 + (S.dayT > 0.82 || S.dayT < 0.16 ? 0.7 : 0);
  const weights = SPECIES.map(sp => {
    const base = [46, 17, 6, 1.6][sp.rarity];
    return base * Math.pow(1 + luck * 0.55, sp.rarity);
  });
  let total = weights.reduce((a, b) => a + b, 0), roll = rnd() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}

// ---------- game flow ----------
function startCastCharge() {
  if (S.mode !== 'idle' || S.panel) return;
  S.mode = 'charging'; S.power = 0; S.powerDir = 1;
}
function releaseCast() {
  if (S.mode !== 'charging') return;
  const p = S.power;
  S.mode = 'flying';
  S.bobber = { x: ROD_TIP.x, y: ROD_TIP.y, vx: 260 + p * 620, vy: -330 - p * 190, landed: false };
  sfx.cast();
}
function bobberLands() {
  const b = S.bobber;
  b.landed = true; b.y = WATER_Y + 3;
  S.mode = 'waiting';
  const dist01 = clamp((b.x - 430) / 780, 0, 1);
  const nearFish = S.fishShadows.some(f => Math.abs(f.x - b.x) < 130);
  S.biteTimer = rr(2.2, 6.5) / BAITS[S.bait].biteSpeed * (nearFish ? 0.55 : 1.15);
  S.nibble = 0;
  splash(b.x, WATER_Y, 12, 80); addRipple(b.x, WATER_Y + 4, true); sfx.plop();
}
function startBite() {
  S.mode = 'bite'; S.biteWindow = 0.85;
  splash(S.bobber.x, WATER_Y, 20, 110); addRipple(S.bobber.x, WATER_Y + 4, true); sfx.bite();
}
function hookFish() {
  const dist01 = clamp((S.bobber.x - 430) / 780, 0, 1);
  const sp = pickSpecies(dist01);
  const kg = rr(sp.kg[0], sp.kg[1]) * rr(0.85, 1.15);
  S.hooked = {
    species: sp, kg,
    dist: 0.35 + dist01 * 0.6,
    tension: 22, stamina: 55 + sp.fight * 42 + kg * 4,
    surge: 0, surgeT: rr(1.2, 2.6), snapT: 0,
    x: S.bobber.x, y: WATER_Y + 60,
  };
  S.mode = 'fight';
  splash(S.bobber.x, WATER_Y, 26, 150); sfx.splash();
  say('Hooked! Hold to reel, ease off when it surges.', 2.2);
}
function landFish() {
  const h = S.hooked, sp = h.species;
  const coins = Math.max(1, Math.round(sp.coins * (0.7 + h.kg / sp.kg[1] * 0.7)));
  S.coins += coins; S.catchesToday++; S.kgToday += h.kg;
  if (!S.bestToday || h.kg > S.bestToday.kg) S.bestToday = { species: sp, kg: h.kg };
  S.log.unshift({ species: sp, kg: h.kg, coins, day: S.day });
  S.card = { species: sp, kg: h.kg, coins };
  S.mode = 'caught'; S.hooked = null; S.bobber = null;
  splash(DOCK_X + 130, WATER_Y, 30, 170); sfx.caught(sp.rarity); sfx.coin();
}
function loseFish(why) {
  S.mode = 'idle'; S.hooked = null; S.bobber = null;
  if (why === 'snap') { sfx.snap(); say('The line snapped! A stronger rod would hold.', 3); }
  else say('It slipped the hook…', 2.4);
}
function endDay() {
  S.mode = 'dayend'; S.hooked = null; S.bobber = null; S.panel = null;
}
function nextDay() {
  S.day++; S.dayT = 0.04; S.catchesToday = 0; S.kgToday = 0; S.bestToday = null;
  S.mode = 'idle';
  say(`Day ${S.day} — the pond is glassy and full of promise.`, 3);
}

// ---------- update ----------
function update(dt) {
  S.t += dt;
  if (S.messageT > 0) S.messageT -= dt;
  S.shake = Math.max(0, S.shake - dt * 26);

  if (S.mode !== 'title' && S.mode !== 'dayend') {
    S.dayT += dt / DAY_SECONDS;
    if (S.dayT >= 1) { endDay(); }
  }

  for (const c of S.clouds) { c.x += c.v * dt; if (c.x > W + 160) c.x = -160; }
  for (const d of S.dragonflies) { d.p += dt; d.x += Math.sin(d.p * 0.7) * 26 * dt; d.y += Math.cos(d.p * 1.7) * 14 * dt; }
  for (const f of S.fishShadows) {
    f.phase += dt * 6;
    let tx = null;
    if ((S.mode === 'waiting' || S.mode === 'bite') && S.bobber) {
      const near = S.fishShadows.reduce((a, b) => Math.abs(b.x - S.bobber.x) < Math.abs(a.x - S.bobber.x) ? b : a);
      if (f === near) tx = S.bobber.x;
    }
    if (tx !== null) {
      const dx = tx - f.x;
      f.dir = dx >= 0 ? 1 : -1;
      f.x += clamp(dx, -1, 1) * 46 * dt;
      f.y += ((WATER_Y + 42) - f.y) * dt * 0.8;
    } else {
      f.x += f.dir * f.speed * dt;
      f.y += Math.sin(f.phase * 0.6) * 7 * dt;
      if (f.x < 410) f.dir = 1;
      if (f.x > 1252) f.dir = -1;
      f.y = clamp(f.y, WATER_Y + 34, H - 46);
    }
  }
  S.ripples = S.ripples.filter(r => (r.r += dt * (r.big ? 46 : 30), r.a -= dt * 0.55, r.a > 0));
  S.particles = S.particles.filter(p => {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 760 * dt;
    return p.t < p.life && p.y < WATER_Y + 26;
  });
  if (rnd() < dt * 0.5) addRipple(rr(460, 1240), WATER_Y + rr(6, 60));

  switch (S.mode) {
    case 'charging': {
      S.power += S.powerDir * dt * 1.15;
      if (S.power >= 1) { S.power = 1; S.powerDir = -1; }
      if (S.power <= 0) { S.power = 0; S.powerDir = 1; }
      break;
    }
    case 'flying': {
      const b = S.bobber;
      b.vy += 980 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y >= WATER_Y && b.vy > 0) bobberLands();
      break;
    }
    case 'waiting': {
      S.biteTimer -= dt;
      S.nibble -= dt;
      if (S.biteTimer < 1.4 && S.nibble <= 0) {
        S.nibble = rr(0.35, 0.8);
        addRipple(S.bobber.x, WATER_Y + 4); sfx.nibble();
      }
      if (S.biteTimer <= 0) startBite();
      break;
    }
    case 'bite': {
      S.biteWindow -= dt;
      if (S.biteWindow <= 0) {
        S.mode = 'idle'; S.bobber = null;
        say('Too slow — it took the bait and left.', 2.4);
      }
      break;
    }
    case 'fight': {
      const h = S.hooked, rod = RODS[S.rod];
      h.surgeT -= dt;
      if (h.surgeT <= 0) { h.surge = rr(0.7, 1.5); h.surgeT = rr(1.6, 3.4) / h.species.fight; splash(h.x, WATER_Y, 10, 90); }
      h.surge = Math.max(0, h.surge - dt * 0.9);
      const pull = h.species.fight * (0.55 + h.surge * 1.5);
      if (S.held) {
        h.dist -= dt * 0.085 * rod.reel * (1.15 - h.species.fight * 0.16);
        h.tension += dt * (21 * pull) / rod.strength;
        h.stamina -= dt * (7 + pull * 3);
        if (rnd() < dt * 9) sfx.reel();
      } else {
        h.dist += dt * 0.028 * pull;
        h.tension -= dt * 42;
        h.stamina -= dt * 1.2;
      }
      h.tension = clamp(h.tension, 0, 112);
      h.dist = clamp(h.dist, 0, 1);
      if (h.tension >= 100) { h.snapT += dt; S.shake = 3; } else h.snapT = Math.max(0, h.snapT - dt * 2);
      if (h.snapT > 0.55 * rod.strength) { loseFish('snap'); break; }
      if (h.stamina <= 0) h.dist -= dt * 0.22;      // spent fish comes in easy
      h.x = lerp(DOCK_X + 128, 1210, h.dist);
      h.y = WATER_Y + 34 + Math.sin(S.t * 7) * 8 + h.dist * 46;
      if (rnd() < dt * (2 + h.surge * 7)) { splash(h.x, WATER_Y, 7, 80); addRipple(h.x, WATER_Y + 4); }
      if (h.dist <= 0.015) landFish();
      break;
    }
  }
}

// ---------- palette by time of day ----------
function mixHex(a, b, t) {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}
function palette() {
  const t = S.dayT;
  // dawn (0) -> morning (.25) -> afternoon (.7) -> dusk (1)
  const stops = [
    { at: 0.0, skyTop: '#5d7ba6', skyLow: '#f6c98b', sun: '#ffd9a0', hill: '#4a6076', waterTop: '#7fa8b8', waterDeep: '#2c4a5e' },
    { at: 0.3, skyTop: '#6db3e8', skyLow: '#dff2f7', sun: '#fff3c4', hill: '#5d7d68', waterTop: '#8fc7cf', waterDeep: '#2e5a66' },
    { at: 0.72, skyTop: '#5ea4dd', skyLow: '#fdeec9', sun: '#ffe9a8', hill: '#55755f', waterTop: '#86bcc4', waterDeep: '#2b5563' },
    { at: 1.0, skyTop: '#4a4a7d', skyLow: '#f49a6b', sun: '#ffb37a', hill: '#3d4457', waterTop: '#7d93a8', waterDeep: '#26384c' },
  ];
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1].at) i++;
  const a = stops[i], b = stops[i + 1], f = clamp((t - a.at) / (b.at - a.at), 0, 1);
  const out = {};
  for (const k of Object.keys(a)) if (k !== 'at') out[k] = mixHex(a[k], b[k], f);
  return out;
}

// ---------- drawing ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
addEventListener('resize', fitCanvas); fitCanvas();

function drawFishShape(x, y, size, dir, sp, alpha = 1, wiggle = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir * size, size); ctx.globalAlpha = alpha;
  const wag = Math.sin(wiggle) * 0.16;
  ctx.fillStyle = sp.fin;
  ctx.beginPath(); // tail
  ctx.moveTo(-34, 0); ctx.lineTo(-56, -17 + wag * 30); ctx.lineTo(-50, 0); ctx.lineTo(-56, 17 + wag * 30);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); // dorsal fin
  ctx.moveTo(-14, -13); ctx.quadraticCurveTo(2, -27, 16, -12); ctx.quadraticCurveTo(0, -8, -14, -13); ctx.fill();
  const bodyGrad = ctx.createLinearGradient(0, -18, 0, 18);
  bodyGrad.addColorStop(0, sp.body); bodyGrad.addColorStop(0.62, sp.body); bodyGrad.addColorStop(1, sp.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  if (sp.eel) ctx.ellipse(0, 0, 52, 11, 0, 0, Math.PI * 2);
  else ctx.ellipse(0, 0, 40, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save(); ctx.clip();
  if (sp.pattern === 'stripes') {
    ctx.fillStyle = 'rgba(60,40,20,0.28)';
    for (const sx of [-24, -10, 4, 18]) ctx.fillRect(sx, -18, 6, 36);
  } else if (sp.pattern === 'spots') {
    ctx.fillStyle = 'rgba(50,35,20,0.35)';
    for (const [sx, sy] of [[-26, -6], [-12, 5], [0, -9], [12, 6], [24, -4], [-4, 10], [20, -12]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (sp.pattern === 'patches') {
    ctx.fillStyle = 'rgba(255,244,220,0.75)';
    for (const [sx, sy, r] of [[-18, -8, 11], [8, 7, 13], [26, -6, 8]]) {
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (sp.pattern === 'scales') {
    ctx.strokeStyle = 'rgba(255,255,255,0.30)'; ctx.lineWidth = 1.6;
    for (let row = -1; row <= 1; row++) for (let col = 0; col < 6; col++) {
      ctx.beginPath(); ctx.arc(-28 + col * 11 + (row % 2) * 5, row * 9, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
  }
  ctx.restore();
  ctx.fillStyle = sp.fin; // pectoral fin
  ctx.beginPath(); ctx.moveTo(8, 8); ctx.quadraticCurveTo(20, 20, 6, 21); ctx.quadraticCurveTo(2, 13, 8, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(27, -5, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d2733'; ctx.beginPath(); ctx.arc(28.4, -5, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,50,0.45)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(36, 3, 5, -0.5, 0.9); ctx.stroke(); // mouth
  ctx.restore();
}

function drawScene() {
  const pal = palette();
  ctx.save();
  if (S.shake > 0) ctx.translate(rr(-S.shake, S.shake), rr(-S.shake, S.shake) * 0.6);

  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, pal.skyTop); sky.addColorStop(1, pal.skyLow);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y + 2);

  // sun on its arc
  const sunA = Math.PI * (0.08 + S.dayT * 0.84);
  const sunX = W / 2 - Math.cos(sunA) * 520, sunY = WATER_Y - Math.sin(sunA) * 360;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  glow.addColorStop(0, 'rgba(255,240,200,0.85)'); glow.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();

  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  for (const c of S.clouds) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s * 0.62);
    for (const [cx, cy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [12, -14, 26]]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // distant hills + pine shore
  ctx.fillStyle = pal.hill;
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  ctx.quadraticCurveTo(240, 300, 520, 392); ctx.quadraticCurveTo(820, 300, 1060, 384);
  ctx.quadraticCurveTo(1200, 350, W, 396); ctx.lineTo(W, WATER_Y); ctx.closePath();
  ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = mixHex('#33523f', '#22384a', S.dayT > 0.8 ? (S.dayT - 0.8) * 3 : 0);
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  ctx.quadraticCurveTo(420, 392, 780, 424); ctx.quadraticCurveTo(1080, 404, W, 430);
  ctx.lineTo(W, WATER_Y); ctx.closePath(); ctx.fill();
  // pines on the far shore
  ctx.fillStyle = 'rgba(28,52,40,0.9)';
  for (let i = 0; i < 26; i++) {
    const px = 360 + i * 36 + Math.sin(i * 7.3) * 9;
    const ph = 44 + ((i * 37) % 30);
    const py = WATER_Y - 6 - Math.sin(i * 1.7) * 8;
    ctx.beginPath();
    ctx.moveTo(px, py - ph); ctx.lineTo(px - 11, py); ctx.lineTo(px + 11, py); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px, py - ph - 14); ctx.lineTo(px - 8, py - ph * 0.45); ctx.lineTo(px + 8, py - ph * 0.45); ctx.closePath(); ctx.fill();
  }

  // water
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, pal.waterTop); water.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = water; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path
  ctx.save(); ctx.globalAlpha = 0.30; ctx.fillStyle = pal.sun;
  for (let i = 0; i < 46; i++) {
    const gy = WATER_Y + 8 + ((i * 53) % 210);
    const gw = 16 + ((i * 29) % 46) * (0.4 + (gy - WATER_Y) / 240);
    const gx = sunX + Math.sin(i * 12.9 + S.t * 1.6) * (26 + (gy - WATER_Y) * 0.55);
    ctx.fillRect(gx - gw / 2, gy, gw, 2.6);
  }
  ctx.restore();
  // light rays under water
  ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = '#fff8dd';
  for (let i = 0; i < 5; i++) {
    const rx = 520 + i * 150 + Math.sin(S.t * 0.4 + i) * 18;
    ctx.beginPath(); ctx.moveTo(rx, WATER_Y); ctx.lineTo(rx + 54, WATER_Y);
    ctx.lineTo(rx + 130, H); ctx.lineTo(rx + 30, H); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // ambient fish shadows
  for (const f of S.fishShadows) {
    drawFishShape(f.x, f.y, f.size * 0.9, f.dir, { body: '#274b5c', belly: '#33586a', fin: '#1d3a49', pattern: 'plain' }, 0.5, f.phase);
  }
  // hooked fish under water
  if (S.mode === 'fight' && S.hooked) {
    const h = S.hooked;
    drawFishShape(h.x, h.y, 0.9 + h.kg * 0.09, -1, h.species, 0.92, S.t * 13);
  }

  // ripples + surface line
  for (const r of S.ripples) {
    ctx.strokeStyle = `rgba(255,255,255,${r.a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 16) {
    const y = WATER_Y + Math.sin(x * 0.02 + S.t * 2.2) * 1.8;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  // lily pads + reeds (right side)
  for (const [lx, ly, lr] of [[1050, 486, 30], [1128, 512, 22], [985, 522, 18], [1180, 478, 16]]) {
    ctx.fillStyle = '#4d7d4a';
    ctx.beginPath(); ctx.ellipse(lx, ly + Math.sin(S.t * 1.4 + lx) * 1.6, lr, lr * 0.34, 0, 0.35, Math.PI * 2 - 0.35); ctx.fill();
  }
  ctx.fillStyle = '#e88bb0';
  ctx.beginPath(); ctx.arc(1050, 478 + Math.sin(S.t * 1.4 + 1050) * 1.6, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3f6b3a'; ctx.lineWidth = 3.4;
  for (let i = 0; i < 9; i++) {
    const rx = 1216 + i * 8, sway = Math.sin(S.t * 1.3 + i * 1.4) * 7;
    ctx.beginPath(); ctx.moveTo(rx, WATER_Y + 26);
    ctx.quadraticCurveTo(rx + sway * 0.4, WATER_Y - 42, rx + sway, WATER_Y - 92 - (i % 3) * 16); ctx.stroke();
  }

  drawDockAndFisher();
  drawLineAndBobber();

  // splash particles
  ctx.fillStyle = 'rgba(240,250,255,0.9)';
  for (const p of S.particles) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }

  // dragonflies
  for (const d of S.dragonflies) {
    ctx.save(); ctx.translate(d.x, d.y);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    const flap = Math.sin(S.t * 42 + d.p) * 0.7;
    ctx.save(); ctx.rotate(-0.5 - flap * 0.4); ctx.beginPath(); ctx.ellipse(-9, 0, 11, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.rotate(0.5 + flap * 0.4); ctx.beginPath(); ctx.ellipse(9, 0, 11, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#2e7d8c'; ctx.beginPath(); ctx.ellipse(0, 2, 2.6, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawDockAndFisher() {
  // grassy bank left
  ctx.fillStyle = '#4a7048';
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 420);
  ctx.quadraticCurveTo(150, 428, 250, 470); ctx.quadraticCurveTo(310, 520, 300, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3c5f3c';
  for (let i = 0; i < 40; i++) {
    const gx = (i * 47) % 240, gy = 448 + ((i * 31) % 120);
    ctx.fillRect(gx, gy, 3, 10 + (i % 5) * 2);
  }
  // big pine behind fisher
  ctx.fillStyle = '#5a4230'; ctx.fillRect(52, 300, 16, 150);
  ctx.fillStyle = '#2e5440';
  for (const [cy, r] of [[250, 86], [196, 66], [146, 46]]) {
    ctx.beginPath(); ctx.arc(60, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#37634c';
  for (const [cy, r] of [[232, 60], [182, 44]]) {
    ctx.beginPath(); ctx.arc(44, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  // dock planks
  ctx.fillStyle = '#8a6742';
  ctx.fillRect(96, 446, DOCK_X - 60, 13);
  ctx.fillStyle = '#75552f';
  for (let x = 104; x < DOCK_X + 30; x += 26) ctx.fillRect(x, 446, 3, 13);
  ctx.fillStyle = '#6b4c2a';
  ctx.fillRect(150, 459, 12, 66); ctx.fillRect(DOCK_X - 6, 459, 12, 82);
  // bucket + tackle box on dock
  ctx.fillStyle = '#b8c0c8'; ctx.beginPath();
  ctx.moveTo(196, 446); ctx.lineTo(200, 420); ctx.lineTo(228, 420); ctx.lineTo(232, 446); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8d97a1'; ctx.fillRect(199, 420, 30, 5);
  ctx.fillStyle = '#c4553b'; ctx.fillRect(120, 428, 44, 18);
  ctx.fillStyle = '#a8432c'; ctx.fillRect(120, 428, 44, 6);

  // fisher (sitting on dock edge)
  const fx = 262, fy = 446;
  const lean = S.mode === 'fight' ? -0.10 - (S.hooked ? S.hooked.tension / 900 : 0)
    : S.mode === 'charging' ? 0.14 + S.power * 0.16 : 0.03;
  ctx.save(); ctx.translate(fx, fy); ctx.rotate(lean * 0.35);
  // legs dangling
  ctx.strokeStyle = '#44546e'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(26, 4); ctx.lineTo(28, 38 + Math.sin(S.t * 1.8) * 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(12, 6); ctx.lineTo(10, 40 + Math.cos(S.t * 1.6) * 3); ctx.stroke();
  // boots
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(20, 36 + Math.sin(S.t * 1.8) * 3, 20, 9);
  ctx.fillRect(2, 38 + Math.cos(S.t * 1.6) * 3, 20, 9);
  // torso (mustard sweater)
  ctx.fillStyle = '#d99a35';
  ctx.beginPath(); ctx.ellipse(-2, -52, 24, 38, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c2842a'; ctx.fillRect(-24, -26, 44, 9);
  // head + cap
  ctx.fillStyle = '#e8b48c'; ctx.beginPath(); ctx.arc(2, -104, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f6b5a';
  ctx.beginPath(); ctx.arc(2, -110, 18, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(8, -114, 26, 6);
  ctx.fillStyle = '#2c2c34'; ctx.beginPath(); ctx.arc(12, -102, 2.4, 0, Math.PI * 2); ctx.fill();
  // arm to rod grip
  ctx.strokeStyle = '#d99a35'; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(8, -72); ctx.quadraticCurveTo(34, -62, 52, -84); ctx.stroke();
  ctx.fillStyle = '#e8b48c'; ctx.beginPath(); ctx.arc(54, -86, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // rod: grip at (316,360) bending toward tip by load
  const grip = { x: 316, y: 360 };
  const bend = S.mode === 'fight' && S.hooked ? S.hooked.tension / 100 * 46
    : S.mode === 'charging' ? -S.power * 30 : 6;
  const tip = { x: ROD_TIP.x - bend * 0.35, y: ROD_TIP.y + bend };
  S._tip = tip;
  ctx.strokeStyle = '#6e4f2e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(grip.x - 26, grip.y + 30);
  ctx.quadraticCurveTo(grip.x + 26, grip.y - 34, tip.x, tip.y); ctx.stroke();
  ctx.strokeStyle = '#8a6742'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(grip.x + 8, grip.y - 16);
  ctx.quadraticCurveTo(grip.x + 30, grip.y - 38, tip.x, tip.y); ctx.stroke();
  // reel
  ctx.fillStyle = '#39424e'; ctx.beginPath(); ctx.arc(grip.x + 4, grip.y - 6, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c8d2da'; ctx.beginPath(); ctx.arc(grip.x + 4, grip.y - 6, 4, 0, Math.PI * 2); ctx.fill();
}

function drawLineAndBobber() {
  const tip = S._tip || ROD_TIP;
  let end = null;
  if (S.bobber) end = { x: S.bobber.x, y: S.bobber.y };
  else if (S.mode === 'fight' && S.hooked) end = { x: S.hooked.x, y: WATER_Y + 6 };
  else if (S.mode === 'idle' || S.mode === 'charging' || S.mode === 'title') {
    end = { x: tip.x + 6, y: tip.y + 44 + Math.sin(S.t * 2) * 3 };
  }
  if (end) {
    const taut = S.mode === 'fight';
    const sag = taut ? 6 : Math.max(10, (end.x - tip.x) * 0.16);
    ctx.strokeStyle = 'rgba(245,250,255,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag, end.x, end.y);
    ctx.stroke();
  }
  if (S.bobber) {
    const b = S.bobber;
    const bobY = b.landed ? b.y + Math.sin(S.t * 3.2) * 2.4 + (S.mode === 'bite' ? 7 : 0) : b.y;
    ctx.fillStyle = '#e8e2d4'; ctx.beginPath(); ctx.arc(b.x, bobY, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d64541'; ctx.beginPath(); ctx.arc(b.x, bobY, 7, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(b.x - 1.4, bobY - 14, 2.8, 8);
    if (S.mode === 'bite') {
      const pulse = 1 + Math.sin(S.t * 18) * 0.18;
      ctx.save(); ctx.translate(b.x, bobY - 52); ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ffb703'; ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5c3a00'; ctx.font = '900 26px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 1);
      ctx.restore();
    }
  }
}

// ---------- HUD / panels ----------
function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(18,30,40,0.88)';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4e9d4'; ctx.font = '700 27px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x + 26, y + 44);
}
function coinIcon(x, y, r = 10) {
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b98a1d'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#8a6408'; ctx.font = `900 ${r * 1.15}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('c', x, y + 1);
}

function drawHUD() {
  // top bar
  ctx.fillStyle = 'rgba(16,28,38,0.66)';
  ctx.beginPath(); ctx.roundRect(18, 16, 560, 54, 14); ctx.fill();
  coinIcon(48, 43, 12);
  ctx.fillStyle = '#fff6e0'; ctx.font = '700 24px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`${S.coins}`, 68, 44);
  ctx.fillStyle = '#cfe3ee'; ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(`🐟 ${S.catchesToday} today`, 150, 44);
  ctx.fillText(`Day ${S.day}`, 320, 44);
  // day progress
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.roundRect(408, 36, 148, 13, 7); ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.roundRect(408, 36, Math.max(13, 148 * S.dayT), 13, 7); ctx.fill();
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(408 + 148 * S.dayT, 42.5, 8, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(16,28,38,0.66)';
  ctx.beginPath(); ctx.roundRect(W - 330, 16, 312, 54, 14); ctx.fill();
  ctx.fillStyle = '#cfe3ee'; ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`${BAITS[S.bait].name} · ${RODS[S.rod].name}`, W - 306, 44);

  // context hint
  const hints = {
    title: '', idle: 'Hold mouse / Space to charge a cast — farther casts find rarer fish',
    charging: 'Release to cast!', flying: '', waiting: 'Wait for the bite…',
    bite: 'NOW! Click or press Space!', fight: S.held ? 'Reeling… watch the tension!' : 'Hold to reel — ease off on surges',
    caught: 'Click to keep fishing', dayend: '',
  };
  if (S.panel === 'shop') drawShop();
  else if (S.panel === 'log') drawLog();
  else if (hints[S.mode]) {
    ctx.font = '600 21px system-ui, sans-serif';
    const tw = ctx.measureText(hints[S.mode]).width;
    ctx.fillStyle = 'rgba(16,28,38,0.62)';
    ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2 - 22, H - 58, tw + 44, 42, 12); ctx.fill();
    ctx.fillStyle = '#fdf6e3'; ctx.textAlign = 'center';
    ctx.fillText(hints[S.mode], W / 2, H - 36);
  }
  if (S.messageT > 0 && S.message) {
    ctx.font = '700 24px system-ui, sans-serif';
    const tw = ctx.measureText(S.message).width;
    ctx.fillStyle = 'rgba(16,28,38,0.78)';
    ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2 - 24, 92, tw + 48, 46, 13); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center';
    ctx.fillText(S.message, W / 2, 116);
  }

  if (S.mode === 'charging') {
    const x = 470, y = H - 118, w = 340;
    ctx.fillStyle = 'rgba(16,28,38,0.7)';
    ctx.beginPath(); ctx.roundRect(x - 14, y - 34, w + 28, 62, 12); ctx.fill();
    ctx.fillStyle = '#fdf6e3'; ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('CAST POWER', x, y - 12);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#7fc7a5'); grad.addColorStop(0.65, '#f2c14e'); grad.addColorStop(1, '#e4572e');
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 16, 8); ctx.fill();
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(x, y, Math.max(16, w * S.power), 16, 8); ctx.fill();
  }
  if (S.mode === 'fight' && S.hooked) {
    const h = S.hooked, x = 440, y = 92, w = 400;
    ctx.fillStyle = 'rgba(16,28,38,0.74)';
    ctx.beginPath(); ctx.roundRect(x - 16, y - 36, w + 32, 92, 13); ctx.fill();
    ctx.fillStyle = '#fdf6e3'; ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`LINE TENSION${h.surge > 0.25 ? '  —  IT SURGES!' : ''}`, x, y - 14);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
    const tc = h.tension > 82 ? '#e4572e' : h.tension > 58 ? '#f2c14e' : '#7fc7a5';
    ctx.fillStyle = tc;
    ctx.beginPath(); ctx.roundRect(x, y, Math.max(17, w * clamp(h.tension, 0, 100) / 100), 17, 8); ctx.fill();
    ctx.fillStyle = '#cfe3ee'; ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Fish distance', x, y + 40);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.roundRect(x + 112, y + 29, w - 112, 11, 6); ctx.fill();
    ctx.fillStyle = '#6db3e8';
    ctx.beginPath(); ctx.roundRect(x + 112, y + 29, Math.max(11, (w - 112) * h.dist), 11, 6); ctx.fill();
  }
  if (S.mode === 'caught' && S.card) drawCatchCard();
  if (S.mode === 'title') drawTitle();
  if (S.mode === 'dayend') drawDayEnd();
}

function drawCatchCard() {
  const { species: sp, kg, coins } = S.card;
  const x = W / 2 - 250, y = 128, w = 500, h = 330;
  panel(x, y, w, h, 'You caught…');
  ctx.fillStyle = RARITY_COLORS[sp.rarity];
  ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(RARITY_NAMES[sp.rarity].toUpperCase(), x + w - 26, y + 44);
  // little pond backdrop for the fish
  const g = ctx.createLinearGradient(0, y + 66, 0, y + 206);
  g.addColorStop(0, '#8fc7cf'); g.addColorStop(1, '#2e5a66');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x + 26, y + 66, w - 52, 140, 12); ctx.fill();
  drawFishShape(W / 2, y + 138 + Math.sin(S.t * 3) * 4, 2.5, 1, sp, 1, S.t * 8);
  ctx.fillStyle = '#fdf6e3'; ctx.font = '800 36px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(sp.name, W / 2, y + 252);
  ctx.font = '600 22px system-ui, sans-serif'; ctx.fillStyle = '#cfe3ee';
  ctx.fillText(`${kg.toFixed(2)} kg`, W / 2 - 90, y + 292);
  coinIcon(W / 2 + 52, y + 285, 11);
  ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'left';
  ctx.fillText(`+${coins}`, W / 2 + 70, y + 292);
}

const shopRows = [];
function drawShop() {
  const x = W / 2 - 330, y = 64, w = 660, h = 552;
  panel(x, y, w, h, 'Tackle Shop');
  coinIcon(x + w - 120, y + 36, 11);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '700 23px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`${S.coins}`, x + w - 100, y + 38);
  shopRows.length = 0;
  const section = (label, items, owned, top, kind) => {
    ctx.fillStyle = '#9fc3d8'; ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText(label, x + 26, top);
    items.forEach((item, i) => {
      const ry = top + 16 + i * 54;
      const isOwned = i <= owned, isCurrent = i === owned;
      ctx.fillStyle = isCurrent ? 'rgba(127,199,165,0.20)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath(); ctx.roundRect(x + 22, ry, w - 44, 48, 10); ctx.fill();
      ctx.fillStyle = '#fdf6e3'; ctx.font = '700 21px system-ui, sans-serif';
      ctx.fillText(item.name, x + 40, ry + 25);
      ctx.fillStyle = '#b9cfdd'; ctx.font = '500 16px system-ui, sans-serif';
      const desc = kind === 'bait'
        ? `bites ×${item.biteSpeed.toFixed(2)} · luck +${item.luck}`
        : `line strength ×${item.strength.toFixed(2)} · reel ×${item.reel.toFixed(2)}`;
      ctx.fillText(desc, x + 250, ry + 25);
      ctx.textAlign = 'right';
      if (isCurrent) { ctx.fillStyle = '#7fc7a5'; ctx.font = '800 18px system-ui, sans-serif'; ctx.fillText('IN USE', x + w - 40, ry + 25); }
      else if (isOwned) { ctx.fillStyle = '#9fc3d8'; ctx.font = '700 18px system-ui, sans-serif'; ctx.fillText('USE', x + w - 40, ry + 25); }
      else {
        coinIcon(x + w - 108, ry + 24, 10);
        ctx.fillStyle = S.coins >= item.price ? '#ffe9a8' : '#e08a7a';
        ctx.font = '800 20px system-ui, sans-serif';
        ctx.fillText(`${item.price}`, x + w - 40, ry + 25);
      }
      ctx.textAlign = 'left';
      shopRows.push({ x: x + 22, y: ry, w: w - 44, h: 48, kind, index: i });
    });
  };
  section('BAIT — faster bites, rarer fish', BAITS, S.bait, y + 78, 'bait');
  section('ROD — stronger line, faster reel', RODS, S.rod, y + 78 + 16 + 4 * 54 + 24, 'rod');
  ctx.fillStyle = '#9fc3d8'; ctx.font = '600 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Click a row to buy / use · S or Esc to close', W / 2, y + h - 24);
}

function drawLog() {
  const x = W / 2 - 320, y = 96, w = 640, h = 500;
  panel(x, y, w, h, 'Catch Log');
  const totalKg = S.log.reduce((a, e) => a + e.kg, 0);
  const totalCoins = S.log.reduce((a, e) => a + e.coins, 0);
  ctx.fillStyle = '#cfe3ee'; ctx.font = '600 19px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText(`${S.log.length} fish · ${totalKg.toFixed(1)} kg · ${totalCoins} coins`, x + w - 26, y + 38);
  ctx.textAlign = 'left';
  if (!S.log.length) {
    ctx.fillStyle = '#9fc3d8'; ctx.font = '600 21px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Nothing yet — the pond is waiting.', W / 2, y + 200);
  }
  S.log.slice(0, 8).forEach((e, i) => {
    const ry = y + 72 + i * 46;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.roundRect(x + 22, ry, w - 44, 40, 9); ctx.fill();
    drawFishShape(x + 78, ry + 20, 0.52, 1, e.species, 1, i * 2);
    ctx.fillStyle = RARITY_COLORS[e.species.rarity];
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(e.species.name, x + 140, ry + 21);
    ctx.fillStyle = '#cfe3ee'; ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(`${e.kg.toFixed(2)} kg`, x + 380, ry + 21);
    ctx.fillText(`Day ${e.day}`, x + 478, ry + 21);
    coinIcon(x + w - 92, ry + 20, 9);
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'right';
    ctx.fillText(`${e.coins}`, x + w - 40, ry + 21);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#9fc3d8'; ctx.font = '600 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('L or Esc to close', W / 2, y + h - 24);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(14,24,34,0.34)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fdf6e3';
  ctx.font = '900 92px Georgia, "Times New Roman", serif';
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillText('Dawnlight Pond', W / 2, 238);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.font = '600 26px system-ui, sans-serif'; ctx.fillStyle = '#ffe9c9';
  ctx.fillText('Cast far, wait quietly, and mind the line when it surges.', W / 2, 292);
  ctx.font = '500 21px system-ui, sans-serif'; ctx.fillStyle = '#e8f2f7';
  ctx.fillText('Hold to charge a cast · release to throw · click fast on the bite', W / 2, 344);
  ctx.fillText('Hold to reel · ease off on surges · S shop · L log · M mute', W / 2, 378);
  const pulse = 0.75 + Math.sin(S.t * 3) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = '800 30px system-ui, sans-serif'; ctx.fillStyle = '#ffd97a';
  ctx.fillText('Click or press Space to start fishing', W / 2, 452);
  ctx.globalAlpha = 1;
}

function drawDayEnd() {
  ctx.fillStyle = 'rgba(14,20,36,0.55)'; ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 280, y = 140, w = 560, h = 380;
  panel(x, y, w, h, `Day ${S.day} — dusk settles`);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const rows = [
    ['Fish caught', `${S.catchesToday}`],
    ['Total weight', `${S.kgToday.toFixed(2)} kg`],
    ['Best catch', S.bestToday ? `${S.bestToday.species.name} · ${S.bestToday.kg.toFixed(2)} kg` : '—'],
    ['Coins in pocket', `${S.coins}`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 104 + i * 52;
    ctx.fillStyle = '#9fc3d8'; ctx.font = '600 21px system-ui, sans-serif';
    ctx.fillText(k, x + 36, ry);
    ctx.fillStyle = '#fdf6e3'; ctx.font = '800 24px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(v, x + w - 36, ry);
    ctx.textAlign = 'left';
  });
  if (S.bestToday) drawFishShape(W / 2, y + 318, 1.15, 1, S.bestToday.species, 1, S.t * 6);
  const pulse = 0.75 + Math.sin(S.t * 3) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = '800 25px system-ui, sans-serif'; ctx.fillStyle = '#ffd97a'; ctx.textAlign = 'center';
  ctx.fillText('Click for a new dawn', W / 2, y + h - 34);
  ctx.globalAlpha = 1;
}

function draw() {
  drawScene();
  drawHUD();
}

// ---------- input ----------
function press() {
  audio();
  if (S.panel) return;
  S.held = true;
  if (S.mode === 'title') { S.mode = 'idle'; say('Hold to charge your first cast.', 2.6); return; }
  if (S.mode === 'dayend') { nextDay(); return; }
  if (S.mode === 'caught') { S.mode = 'idle'; S.card = null; return; }
  if (S.mode === 'idle') startCastCharge();
  else if (S.mode === 'bite') hookFish();
}
function release() {
  S.held = false;
  if (S.mode === 'charging') releaseCast();
}
canvas.addEventListener('pointerdown', e => {
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) / rect.width * W;
  const my = (e.clientY - rect.top) / rect.height * H;
  if (S.panel === 'shop') {
    const row = shopRows.find(r => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
    if (row) { buyOrUse(row.kind, row.index); return; }
    return;
  }
  if (S.panel) return;
  press();
});
addEventListener('pointerup', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); if (!S.panel) press(); }
  else if (k === 's') { if (S.mode === 'idle' || S.mode === 'title') S.panel = S.panel === 'shop' ? null : 'shop'; }
  else if (k === 'l') { if (S.mode === 'idle' || S.mode === 'title') S.panel = S.panel === 'log' ? null : 'log'; }
  else if (k === 'escape') S.panel = null;
  else if (k === 'm') { S.muted = !S.muted; say(S.muted ? 'Sound off' : 'Sound on', 1.4); }
});
addEventListener('keyup', e => { if (e.key === ' ') release(); });

function buyOrUse(kind, index) {
  const items = kind === 'bait' ? BAITS : RODS;
  const owned = kind === 'bait' ? S.bait : S.rod;
  const item = items[index];
  if (index <= owned) {
    if (kind === 'bait') S.bait = index; else S.rod = index;
    sfx.coin(); say(`Now using ${item.name}.`, 1.8);
  } else if (S.coins >= item.price) {
    S.coins -= item.price;
    if (kind === 'bait') S.bait = index; else S.rod = index;
    sfx.buy(); say(`${item.name} — yours!`, 2.2);
  } else {
    sfx.denied(); say(`Need ${item.price - S.coins} more coins for ${item.name}.`, 2.2);
  }
}

// ---------- screenshot scenes (?shot=...) ----------
function setupShot(name) {
  S.mode = 'idle'; S.dayT = 0.14; S.coins = 186; S.catchesToday = 5;
  S.bait = 1; S.rod = 1;
  S.log = [
    { species: SPECIES[7], kg: 2.41, coins: 88, day: 1 },
    { species: SPECIES[4], kg: 1.26, coins: 30, day: 1 },
    { species: SPECIES[2], kg: 1.83, coins: 15, day: 1 },
    { species: SPECIES[1], kg: 0.62, coins: 8, day: 1 },
    { species: SPECIES[5], kg: 3.05, coins: 41, day: 1 },
  ];
  if (name === 'cast') {
    S.bobber = { x: 884, y: WATER_Y + 3, landed: true };
    S.mode = 'waiting'; S.biteTimer = 3;
    addRipple(884, WATER_Y + 4, true); addRipple(884, WATER_Y + 4);
  } else if (name === 'fight') {
    S.mode = 'fight';
    S.hooked = {
      species: SPECIES[8], kg: 6.4, dist: 0.52, tension: 68, stamina: 80,
      surge: 0.9, surgeT: 9, snapT: 0, x: 940, y: WATER_Y + 58,
    };
    S.held = false;
    splash(940, WATER_Y, 22, 130); addRipple(940, WATER_Y + 4, true);
  } else if (name === 'catch') {
    S.mode = 'caught';
    S.card = { species: SPECIES[9], kg: 4.72, coins: 238 };
    S.catchesToday = 6;
  } else if (name === 'shop') {
    S.panel = 'shop'; S.coins = 264;
    S.bobber = { x: 800, y: WATER_Y + 3, landed: true };
    S.mode = 'waiting'; S.biteTimer = 99;
  }
  // settle ambient motion deterministically, then hold the frame
  for (let i = 0; i < 90; i++) update(1 / 60);
  if (name === 'fight' && S.hooked) {
    S.hooked.tension = 71; S.hooked.surge = 0.8; S.hooked.dist = 0.52;
    S.hooked.x = lerp(DOCK_X + 128, 1210, 0.52); S.held = true;
    splash(S.hooked.x, WATER_Y, 18, 120); addRipple(S.hooked.x, WATER_Y + 4, true);
  }
  if (name === 'cast') { S.biteTimer = 3; }
}

// ---------- main loop ----------
const shot = params.get('shot');
if (shot) {
  setupShot(shot);
  draw();
} else {
  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
