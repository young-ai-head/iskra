/* ============================================================
   ИСКРА — история одного касания
   Один HTML-файл. Ни одной внешней картинки: только код, свет и звук.
   ============================================================ */
(() => {
'use strict';

// ------------------------------------------------------------
//  Basics
// ------------------------------------------------------------
const TAU = Math.PI * 2;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const pad2 = n => String(n).padStart(2, '0');
const fmtNum = n => Math.round(n).toLocaleString('ru-RU').replace(/\u00A0/g, ' ');
const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const fmtTime = sec => {
  sec = Math.max(0, sec);
  return Math.floor(sec / 60) + ':' + pad2(Math.floor(sec % 60));
};
const plural = (n, forms) => {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
};

const C = {
  white: [255, 255, 255], ice: [198, 250, 255], cyan: [126, 247, 255], blue: [126, 164, 255],
  violet: [167, 139, 250], pink: [255, 120, 179], rose: [255, 118, 137], red: [255, 80, 110],
  coral: [255, 148, 108], gold: [255, 211, 122], amber: [255, 178, 100], warm: [255, 235, 205]
};
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;

const el = {
  body: document.body,
  world: $('#world'), canvas: $('#game'), soundBtn: $('#soundBtn'), hurt: $('#hurt'), flash: $('#flash'),
  screenTitle: $('#screenTitle'), screenPause: $('#screenPause'), screenEnd: $('#screenEnd'),
  btnStart: $('#btnStart'), btnResume: $('#btnResume'), btnRestart: $('#btnRestart'), btnHome: $('#btnHome'),
  btnAgain: $('#btnAgain'), btnDownload: $('#btnDownload'), btnTitle2: $('#btnTitle2'),
  hud: $('#hud'), hudActNum: $('#hudActNum'), hudActName: $('#hudActName'), hudCenter: $('#hudCenter'),
  progLabel: $('#progLabel'), progValue: $('#progValue'), progFill: $('#progFill'),
  scoreVal: $('#scoreVal'), combo: $('#combo'), hearts: $$('#hearts .heart'),
  resWrap: $('#resWrap'), resVal: $('#resVal'), resFill: $('#resFill'),
  abPulse: $('#abPulse'), abDash: $('#abDash'), abPulseFill: $('#abPulseFill'), abDashFill: $('#abDashFill'),
  hint: $('#hint'), actCard: $('#actCard'), actKicker: $('#actKicker'), actTitle: $('#actTitle'), actSub: $('#actSub'),
  banner: $('#banner'), bannerKicker: $('#bannerKicker'), bannerTitle: $('#bannerTitle'), bannerSub: $('#bannerSub'),
  endKicker: $('#endKicker'), endTitle: $('#endTitle'), endLede: $('#endLede'), endHint: $('#endHint'),
  statScore: $('#statScore'), statTime: $('#statTime'), statCombo: $('#statCombo'), statKills: $('#statKills'),
  letterDate: $('#letterDate'), toast: $('#toast'),
  titleRecord: $('#titleRecord'), recScore: $('#recScore'), recTime: $('#recTime'), recWins: $('#recWins')
};

const ctx = el.canvas.getContext('2d', { alpha: true });

// ------------------------------------------------------------
//  Constants & tuning
// ------------------------------------------------------------
const PULSE_R = 172;
const PULSE_CD = 0.62;
const DASH_TIME = 0.16;
const DASH_CD = 1.05;
const DASH_SPEED = 1180;
const PLAYER_SPEED = 430;
const PLAYER_R = 9;
const MAX_PARTICLES = 620;
const MOTE_RES = 7;
const COMBO_WINDOW = 3.8;

const STAGES = [
  {
    num: 'АКТ I', name: 'ПРОБУЖДЕНИЕ', kicker: 'АКТ I · ПЕРВЫЙ СВЕТ', title: 'ПРОБУЖДЕНИЕ',
    sub: 'Сначала — просто быть светом.', goal: 12, maxAlive: 5,
    queue: Array.from({ length: 12 }, () => ({ type: 'shadow' })), spawnStart: 0.55, spawnStep: 0.82, intro: 1.85
  },
  {
    num: 'АКТ II', name: 'ЭХО', kicker: 'АКТ II · ТЬМА ОТВЕЧАЕТ', title: 'ЭХО',
    sub: 'Тьма учится отвечать.', goal: 18, maxAlive: 7,
    queue: ['shadow', 'wisp', 'shadow', 'eye', 'wisp', 'shadow', 'eye', 'wisp', 'shadow',
      'wisp', 'eye', 'shadow', 'shadow', 'wisp', 'shadow', 'shadow', 'wisp', 'shadow'].map(type => ({ type })),
    spawnStart: 0.5, spawnStep: 0.58, intro: 1.85
  },
  {
    num: 'ФИНАЛ', name: 'ТИШИНА', kicker: 'ФИНАЛ · СЕРДЦЕ ПУСТОТЫ', title: 'ТИШИНА',
    sub: 'У пустоты есть сердце. Разбуди его.', boss: true, intro: 2.15
  }
];
const BOSS_HP = 38;

// ------------------------------------------------------------
//  State
// ------------------------------------------------------------
const G = {
  W: 0, H: 0, dpr: 1, arena: { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 },
  mode: 'title', time: 0,
  stars: [], dust: [],
  player: null, enemies: [], bullets: [], motes: [], particles: [], rings: [], floaters: [], ghosts: [],
  boss: null,
  stage: 0, stageDef: STAGES[0], stageKills: 0, stageTime: 0, stageIntro: 0, stageState: 'idle', stageClearT: 0,
  queue: [], spawnIdx: 0,
  score: 0, chain: 0, chainT: 0, maxChain: 0, maxMult: 1, resonance: 0, kills: 0, pulses: 0, dashes: 0, hits: 0,
  runT: 0, deathT: 0, winT: 0, victory: false,
  best: null, newBest: false,
  shake: 0, hurt: 0, flash: 0,
  keys: new Set(), inputMode: 'keys', lastDir: { x: 1, y: 0 },
  pointer: { x: 0, y: 0, left: false, inside: false, type: 'mouse' },
  touch: { active: false, id: -1, x0: 0, y0: 0, x: 0, y: 0, t0: 0, moved: false },
  pulseBuffer: 0, hintLeft: 0, actCardT: 0, bannerT: 0, hints: {},
  toastTimer: 0
};
let hudCache = {};

// ------------------------------------------------------------
//  Glow sprites & drawing helpers
// ------------------------------------------------------------
const glowCache = new Map();
function glowSprite(c) {
  const key = c.join(',');
  let s = glowCache.get(key);
  if (s) return s;
  const size = 128;
  s = document.createElement('canvas'); s.width = s.height = size;
  const g = s.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, css(c, 1)); grd.addColorStop(0.22, css(c, 0.78));
  grd.addColorStop(0.52, css(c, 0.24)); grd.addColorStop(1, css(c, 0));
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  glowCache.set(key, s);
  return s;
}
function glow(x, y, r, c, a = 1) {
  const prev = ctx.globalAlpha;
  const aa = clamp(prev * a, 0, 1);
  if (aa <= 0.001 || r <= 0.2) return;
  ctx.globalAlpha = aa;
  ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prev;
}
function flare(x, y, len, thick, c, a = 1) {
  const prev = ctx.globalAlpha;
  const aa = clamp(prev * a, 0, 1);
  if (aa <= 0.001) return;
  ctx.globalAlpha = aa;
  ctx.drawImage(glowSprite(c), x - len, y - thick, len * 2, thick * 2);
  ctx.globalAlpha = prev;
}

// ------------------------------------------------------------
//  Sound — everything is synthesised in the browser
// ------------------------------------------------------------
const SOUND_MODES = {
  title: {
    scale: [62, 65, 67, 69, 72, 74, 77, 79], step: 0.42, padLevel: 0.125, vel: 0.46,
    pattern: [0, null, 2, 4, null, 3, 2, null, 4, null, 3, 2, null, 0, null, 2],
    pad: [146.83, 220, 293.66, 329.63, 440]
  },
  act1: {
    scale: [62, 65, 67, 69, 72, 74, 77, 79], step: 0.30, padLevel: 0.10, vel: 0.6,
    pattern: [0, null, 2, 4, 3, null, 4, 2, 5, null, 4, 3, 2, null, 4, null],
    pad: [146.83, 220, 293.66, 349.23, 440]
  },
  act2: {
    scale: [57, 60, 62, 64, 67, 69, 72, 74], step: 0.27, padLevel: 0.10, vel: 0.6,
    pattern: [0, null, 2, 4, 3, 2, 4, null, 5, 4, 3, 2, null, 4, 3, null],
    pad: [130.81, 174.61, 220, 261.63, 329.63]
  },
  boss: {
    scale: [60, 63, 65, 67, 70, 72, 75, 77], step: 0.235, padLevel: 0.115, vel: 0.66,
    pattern: [0, null, 0, 2, null, 1, 3, null, 2, 0, null, 3, 1, null, 4, 3],
    pad: [98, 130.81, 155.56, 196, 233.08]
  },
  victory: {
    scale: [62, 64, 66, 69, 71, 74, 78, 81], step: 0.36, padLevel: 0.15, vel: 0.55,
    pattern: [0, null, 2, 4, 3, null, 5, 4, 2, null, 4, 5, 7, null, 4, null],
    pad: [146.83, 185, 220, 293.66, 369.99]
  },
  dead: {
    scale: [57, 60, 62, 64, 67, 69, 72, 74], step: 0.62, padLevel: 0.13, vel: 0.36,
    pattern: [0, null, null, null, 2, null, null, null, 0, null, null, null, 1, null, null, null],
    pad: [110, 146.83, 174.61, 220, 261.63]
  },
  paused: {
    scale: [62, 65, 67, 69, 72], step: 0.5, padLevel: 0.05, vel: 0.3, pattern: [],
    pad: [146.83, 220, 293.66, 329.63, 440]
  }
};

class Sound {
  constructor() {
    this.ctx = null; this.master = null; this.music = null; this.sfx = null; this.delay = null; this.delaySend = null;
    this.pad = []; this.padGain = null; this.padFilter = null; this.noiseBuf = null;
    this.muted = false; this.mode = 'title'; this.step = 0; this.nextStep = 0; this.timer = null;
    this.lastCollect = 0; this.lastKill = 0; this.lastBullet = 0;
    try { this.muted = localStorage.getItem('iskra-muted') === '1'; } catch (e) { /* private mode */ }
  }
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.72;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    this.master.connect(comp); comp.connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = 0.9; this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.92; this.sfx.connect(this.master);
    // space delay
    this.delay = c.createDelay(1.2); this.delay.delayTime.value = 0.44;
    const fb = c.createGain(); fb.gain.value = 0.34;
    const dF = c.createBiquadFilter(); dF.type = 'lowpass'; dF.frequency.value = 2400;
    this.delay.connect(dF); dF.connect(fb); fb.connect(this.delay);
    const wet = c.createGain(); wet.gain.value = 0.32; dF.connect(wet); wet.connect(this.music);
    this.delaySend = c.createGain(); this.delaySend.gain.value = 0.5; this.delaySend.connect(this.delay);
    // noise buffer
    const len = Math.floor(c.sampleRate * 1.2);
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    // pad
    this.padGain = c.createGain(); this.padGain.gain.value = 0; this.padGain.connect(this.music);
    this.padFilter = c.createBiquadFilter(); this.padFilter.type = 'lowpass'; this.padFilter.frequency.value = 760; this.padFilter.Q.value = 0.6;
    this.padFilter.connect(this.padGain);
    const lfo = c.createOscillator(); lfo.frequency.value = 0.055;
    const lfoG = c.createGain(); lfoG.gain.value = 240; lfo.connect(lfoG); lfoG.connect(this.padFilter.frequency); lfo.start();
    for (let i = 0; i < 5; i++) {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 220;
      const g = c.createGain(); g.gain.value = 0.1; o.connect(g); g.connect(this.padFilter); o.start();
      this.pad.push({ o, g });
    }
    this.timer = setInterval(() => this.tick(), 70);
    this.applyMode(true);
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  setMode(mode) {
    if (!SOUND_MODES[mode]) mode = 'title';
    if (this.mode === mode) return;
    this.mode = mode;
    if (this.ctx) this.applyMode(false);
  }
  applyMode(first) {
    if (!this.ctx) return;
    const c = this.ctx, now = c.currentTime, m = SOUND_MODES[this.mode] || SOUND_MODES.title;
    for (let i = 0; i < this.pad.length; i++) {
      const f = m.pad[i] || m.pad[m.pad.length - 1];
      try { this.pad[i].o.frequency.cancelScheduledValues(now); this.pad[i].o.frequency.setTargetAtTime(f, now, 0.65); } catch (e) { /* noop */ }
    }
    try { this.padGain.gain.cancelScheduledValues(now); this.padGain.gain.setTargetAtTime(m.padLevel, now, 0.55); } catch (e) { /* noop */ }
    this.step = 0; this.nextStep = now + 0.14;
    if (first) this.padGain.gain.value = m.padLevel;
  }
  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const m = SOUND_MODES[this.mode];
    if (!m || !m.pattern.length) return;
    const now = this.ctx.currentTime;
    if (this.nextStep < now - 0.5) this.nextStep = now + 0.06;
    let guard = 0;
    while (this.nextStep < now + 0.24 && guard++ < 8) {
      this.scheduleStep(this.step, this.nextStep, m);
      this.step++; this.nextStep += m.step;
    }
  }
  scheduleStep(i, when, m) {
    const note = m.pattern[i % m.pattern.length];
    if (note !== null && note !== undefined) {
      this.pluck(m.scale[note % m.scale.length], when, m.vel * (i % 4 === 0 ? 1 : 0.76), i);
    }
    if (i % 8 === 0) this.bass(m.scale[0] - 12, when, 0.8);
    if (i % 8 === 5) this.pluck(m.scale[(i * 3 + 2) % m.scale.length] + 12, when, m.vel * 0.26, i + 2);
  }
  pluck(midi, when, vel = 1, idx = 0) {
    if (!this.ctx) return;
    const c = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.006;
    const g = c.createGain(), g2 = c.createGain();
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.105 * vel, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.9);
    g2.gain.setValueAtTime(0, when); g2.gain.linearRampToValueAtTime(0.022 * vel, when + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, when + 0.34);
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 2500; flt.Q.value = 0.4;
    o.connect(g); o2.connect(g2); g.connect(flt); g2.connect(flt);
    let out = flt;
    if (c.createStereoPanner) {
      const pan = c.createStereoPanner(); pan.pan.value = ((idx % 4) - 1.5) * 0.18;
      flt.connect(pan); out = pan;
    }
    out.connect(this.music); out.connect(this.delaySend);
    o.start(when); o2.start(when); o.stop(when + 1.1); o2.stop(when + 0.7);
  }
  bass(midi, when, vel = 1) {
    if (!this.ctx) return;
    const c = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.12 * vel, when + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 1.15);
    const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 240;
    o.connect(f2); f2.connect(g); g.connect(this.music);
    o.start(when); o.stop(when + 1.3);
  }
  tone(o = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + (o.when || 0), dur = o.dur || 0.2;
    const osc = c.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || 440, t);
    if (o.end && o.end !== o.freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.end), t + dur);
    const g = c.createGain(), v = o.vol === undefined ? 0.1 : o.vol, at = o.attack || 0.006;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.filter) {
      const f = c.createBiquadFilter(); f.type = o.filter; f.frequency.value = o.filterFreq || 1000; f.Q.value = o.q || 0.7;
      osc.connect(f); node = f;
    }
    node.connect(g);
    let out = g;
    if (c.createStereoPanner && o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    out.connect(this.sfx);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; out.connect(w); w.connect(this.delaySend); }
    osc.start(t); osc.stop(t + dur + 0.06);
  }
  noise(o = {}) {
    if (!this.ctx || !this.noiseBuf) return;
    const c = this.ctx, t = c.currentTime + (o.when || 0), dur = o.dur || 0.2;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.freq || 900, t); f.Q.value = o.q || 0.8;
    if (o.endFreq) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.endFreq), t + dur);
    const g = c.createGain(), v = o.vol === undefined ? 0.07 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + (o.attack || 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g);
    let out = g;
    if (c.createStereoPanner && o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    out.connect(this.sfx);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; out.connect(w); w.connect(this.delaySend); }
    src.start(t); src.stop(t + dur + 0.06);
  }
  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem('iskra-muted', this.muted ? '1' : '0'); } catch (e) { /* noop */ }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.05);
      } catch (e) { /* noop */ }
    }
    if (!this.muted) this.ensure();
  }
  // ---- SFX ----
  ui() { this.tone({ freq: 660, end: 940, dur: 0.07, vol: 0.035 }); }
  spark() {
    this.ensure();
    [74, 81, 86].forEach((m, i) => this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 0.9, vol: 0.045 - i * 0.008, type: 'sine', when: i * 0.055, wet: 0.7 }));
  }
  startSfx() {
    this.noise({ dur: 0.55, vol: 0.045, freq: 280, endFreq: 2100, q: 0.7, wet: 0.3 });
    this.tone({ freq: 196, end: 392, dur: 0.5, vol: 0.06, type: 'triangle', wet: 0.5 });
    [62, 69, 74].forEach((m, i) => this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 1.2, vol: 0.045, type: 'triangle', when: 0.1 + i * 0.08, wet: 0.6 }));
  }
  pulse() {
    this.tone({ freq: 520, end: 138, dur: 0.36, vol: 0.105, type: 'sine', wet: 0.35 });
    this.tone({ freq: 1040, end: 520, dur: 0.17, vol: 0.028, type: 'triangle' });
    this.noise({ dur: 0.28, vol: 0.04, freq: 1200, endFreq: 320, q: 0.9, wet: 0.3 });
  }
  kill(type) {
    const now = performance.now();
    if (now - this.lastKill < 28) return;
    this.lastKill = now;
    this.noise({ dur: 0.09, vol: 0.045, type: 'highpass', freq: 520, q: 0.6 });
    this.tone({ freq: type === 'eye' ? 196 : 140, end: 50, dur: 0.17, vol: 0.065, type: 'sine' });
    if (type === 'eye') this.tone({ freq: 620, end: 310, dur: 0.25, vol: 0.03, type: 'triangle', wet: 0.4 });
  }
  eyeHit() { this.tone({ freq: 340, end: 230, dur: 0.1, vol: 0.035, type: 'triangle' }); this.noise({ dur: 0.06, vol: 0.025, type: 'highpass', freq: 900 }); }
  collect() {
    const now = performance.now();
    if (now - this.lastCollect < 34) return;
    this.lastCollect = now;
    const notes = [74, 77, 79, 81, 84, 86, 88];
    const m = pick(notes);
    this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 0.42, vol: 0.036, type: 'triangle', attack: 0.004, wet: 0.5 });
    this.tone({ freq: 440 * Math.pow(2, (m + 12 - 69) / 12), dur: 0.22, vol: 0.012, type: 'sine', attack: 0.003 });
  }
  hurt() {
    this.noise({ dur: 0.26, vol: 0.085, type: 'lowpass', freq: 520, q: 0.5 });
    this.tone({ freq: 210, end: 55, dur: 0.36, vol: 0.11, type: 'sawtooth', filter: 'lowpass', filterFreq: 620, q: 1.2 });
    this.tone({ freq: 880, end: 440, dur: 0.12, vol: 0.025, type: 'triangle' });
  }
  dash() {
    this.noise({ dur: 0.17, vol: 0.045, freq: 380, endFreq: 2600, q: 1.1, wet: 0.25 });
    this.tone({ freq: 520, end: 1040, dur: 0.13, vol: 0.022, type: 'sine' });
  }
  supernova() {
    [62, 69, 74, 81].forEach((m, i) => this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 1.8, vol: 0.075, type: 'triangle', when: i * 0.07, wet: 0.7 }));
    this.noise({ dur: 0.85, vol: 0.075, freq: 180, endFreq: 3600, q: 0.6, wet: 0.45 });
    this.tone({ freq: 74, end: 36, dur: 1.0, vol: 0.1, type: 'sine' });
  }
  bossHit() { this.tone({ freq: 118, end: 44, dur: 0.22, vol: 0.105, type: 'sine' }); this.tone({ freq: 480, end: 240, dur: 0.1, vol: 0.028, type: 'triangle' }); this.noise({ dur: 0.07, vol: 0.03, type: 'lowpass', freq: 700 }); }
  bossShot() { this.tone({ freq: 260, end: 110, dur: 0.22, vol: 0.038, type: 'triangle', wet: 0.3 }); }
  bossRoar() { this.tone({ freq: 60, end: 44, dur: 1.2, vol: 0.1, type: 'sawtooth', filter: 'lowpass', filterFreq: 240, q: 1.2, wet: 0.35 }); this.noise({ dur: 1.0, vol: 0.085, type: 'lowpass', freq: 260, q: 0.8 }); }
  enemyShot() { this.tone({ freq: 480, end: 210, dur: 0.14, vol: 0.024, type: 'sine' }); }
  heal() { [69, 74, 78].forEach((m, i) => this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 0.6, vol: 0.04, type: 'sine', when: i * 0.07, wet: 0.6 })); }
  stageClear() {
    [62, 69, 74, 78].forEach((m, i) => this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 1.2, vol: 0.06, type: 'triangle', when: i * 0.085, wet: 0.65 }));
    this.noise({ dur: 0.5, vol: 0.028, freq: 500, endFreq: 2800, q: 0.8, wet: 0.4 });
  }
  victory() {
    [62, 66, 69, 74, 78, 81, 86, 90].forEach((m, i) => this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 2.6, vol: 0.07 - i * 0.004, type: 'triangle', when: i * 0.16, wet: 0.75 }));
    this.tone({ freq: 73.4, end: 73.4, dur: 3.0, vol: 0.09, type: 'sine' });
    [62, 66, 69, 74].forEach((m, i) => this.tone({ freq: 440 * Math.pow(2, (m - 69) / 12), dur: 3.4, vol: 0.045, type: 'sine', when: 1.25 + i * 0.09, wet: 0.8 }));
    this.noise({ dur: 1.4, vol: 0.035, freq: 300, endFreq: 3400, q: 0.5, wet: 0.5 });
  }
  death() {
    this.tone({ freq: 240, end: 42, dur: 1.2, vol: 0.1, type: 'sawtooth', filter: 'lowpass', filterFreq: 520, q: 1.1, wet: 0.35 });
    this.noise({ dur: 0.9, vol: 0.055, type: 'lowpass', freq: 420, q: 0.6 });
    this.tone({ freq: 440, end: 220, dur: 0.5, vol: 0.03, type: 'sine', wet: 0.6 });
  }
}
const audio = new Sound();

// ------------------------------------------------------------
//  Canvas setup & backdrop
// ------------------------------------------------------------
function resize() {
  G.W = window.innerWidth; G.H = window.innerHeight;
  G.dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.canvas.width = Math.round(G.W * G.dpr);
  el.canvas.height = Math.round(G.H * G.dpr);
  const side = Math.max(22, G.W * 0.034);
  const top = Math.max(104, G.H * 0.12);
  const bottom = Math.max(102, G.H * 0.115);
  const a = G.arena;
  a.x = side; a.y = top; a.w = G.W - side * 2; a.h = G.H - top - bottom;
  a.cx = a.x + a.w / 2; a.cy = a.y + a.h / 2;
  makeBackdropParticles();
  if (G.player) {
    G.player.x = clamp(G.player.x, a.x + 16, a.x + a.w - 16);
    G.player.y = clamp(G.player.y, a.y + 16, a.y + a.h - 16);
  }
  if (G.boss) { G.boss.x = clamp(G.boss.x, a.x + 80, a.x + a.w - 80); G.boss.y = clamp(G.boss.y, a.y + 80, a.y + a.h - 80); }
}
function makeBackdropParticles() {
  const area = G.W * G.H;
  const n = clamp(Math.round(area / 10500), 60, 190);
  G.stars = [];
  const tints = [C.white, C.white, C.ice, C.white, C.cyan, C.violet, C.gold, C.pink];
  for (let i = 0; i < n; i++) {
    G.stars.push({
      x: Math.random(), y: Math.random(), r: rand(0.55, 1.9), a: rand(0.18, 0.68) * (REDUCED ? 0.8 : 1),
      ph: rand(TAU), sp: rand(0.35, 1.5), big: Math.random() < 0.22, tint: pick(tints)
    });
  }
  G.dust = [];
  for (let i = 0; i < 26; i++) {
    G.dust.push({ x: Math.random(), y: Math.random(), r: rand(8, 24), a: rand(0.05, 0.16), wx: rand(0.08, 0.25), wy: rand(0.05, 0.18), ph: rand(TAU), tint: pick([C.violet, C.cyan, C.pink, C.ice]) });
  }
}

function sparkPoint() {
  const w = G.W, h = G.H;
  let x = w < 700 ? w * 0.62 : w < 900 ? w * 0.68 : w * 0.735;
  let y = w < 700 ? h * 0.67 : w < 900 ? h * 0.38 : h * 0.47;
  if (G.mode === 'title' && G.pointer.inside && G.pointer.type === 'mouse') {
    x += clamp((G.pointer.x - x) * 0.03, -22, 22);
    y += clamp((G.pointer.y - y) * 0.03, -18, 18);
  }
  return { x, y };
}

function drawBackdrop() {
  const W = G.W, H = G.H, t = G.time;
  // stars
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of G.stars) {
    const x = s.x * W, y = s.y * H;
    const tw = 0.56 + 0.44 * Math.sin(t * s.sp + s.ph);
    const a = s.a * tw;
    if (s.big) {
      glow(x, y, s.r * 5.2, s.tint, a * 0.55);
      ctx.fillStyle = css(s.tint, a); ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = css(s.tint, a); ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
    }
  }
  for (const d of G.dust) {
    const x = (d.x * W + Math.sin(t * d.wx + d.ph) * 80 + W * 4) % W;
    const y = (d.y * H + Math.cos(t * d.wy + d.ph) * 50 + H * 4) % H;
    glow(x, y, d.r, d.tint, d.a);
  }
  ctx.restore();

  // slow orbital lines — the "echo" of the world
  const c = G.mode === 'title' ? sparkPoint() : { x: G.arena.cx, y: G.arena.cy };
  const alpha = G.mode === 'title' ? 1 : 0.68;
  ctx.save(); ctx.translate(c.x, c.y);
  for (let i = 0; i < 3; i++) {
    const r = 245 + i * 152 + Math.sin(t * 0.2 + i) * 7;
    const dir = i % 2 ? -1 : 1;
    const start = t * (0.028 + i * 0.011) * dir + i * 1.3;
    ctx.beginPath(); ctx.arc(0, 0, r, start, start + Math.PI * (1.05 + i * 0.22));
    ctx.strokeStyle = css(i === 1 ? C.violet : C.cyan, 0.085 * alpha); ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.setLineDash([2, 10]); ctx.lineDashOffset = -t * 7;
  ctx.beginPath(); ctx.arc(0, 0, 332, 0, TAU); ctx.strokeStyle = css(C.ice, 0.085 * alpha); ctx.lineWidth = 1; ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

// ------------------------------------------------------------
//  Title spark
// ------------------------------------------------------------
function drawSpark(x, y, t) {
  ctx.save(); ctx.translate(x, y);
  // petals
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 2; layer++) {
    const n = layer === 0 ? 5 : 8, speed = layer === 0 ? 0.11 : -0.07, base = layer === 0 ? 122 : 74;
    for (let i = 0; i < n; i++) {
      const ang = t * speed + i * TAU / n + Math.sin(t * 0.42 + i * 1.3) * 0.12;
      const len = base + Math.sin(t * 0.62 + i * 1.9 + layer) * (layer === 0 ? 46 : 30);
      const bend = Math.sin(t * 0.5 + i * 2.1) * 0.55 + (layer === 0 ? 0.6 : -0.5);
      ctx.save(); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.28, -len * 0.34 * bend, len * 0.66, -len * 0.38 * bend, len, 0);
      ctx.bezierCurveTo(len * 0.66, len * 0.34 * bend, len * 0.28, len * 0.34 * bend, 0, 0);
      const grd = ctx.createLinearGradient(0, 0, len, 0);
      grd.addColorStop(0, css(layer === 0 ? C.cyan : C.violet, 0.24));
      grd.addColorStop(0.55, css(layer === 0 ? C.ice : C.pink, 0.085));
      grd.addColorStop(1, css(layer === 0 ? C.violet : C.cyan, 0));
      ctx.fillStyle = grd; ctx.fill();
      ctx.strokeStyle = css(layer === 0 ? C.cyan : C.pink, 0.2); ctx.lineWidth = 0.9; ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // halo rings
  ctx.save();
  ctx.strokeStyle = css(C.ice, 0.15); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, 184 + Math.sin(t * 0.7) * 6, 0, TAU); ctx.stroke();
  ctx.setLineDash([2, 11]); ctx.lineDashOffset = -t * 9;
  ctx.beginPath(); ctx.arc(0, 0, 248, 0, TAU); ctx.strokeStyle = css(C.cyan, 0.2); ctx.stroke();
  ctx.setLineDash([]);
  for (let k = 0; k < 3; k++) {
    const r = 204 + k * 46, a0 = t * (k % 2 ? -0.22 : 0.17) + k * 2.1;
    ctx.beginPath(); ctx.arc(0, 0, r, a0, a0 + 0.85 + k * 0.12);
    ctx.strokeStyle = css(k === 1 ? C.gold : C.cyan, 0.32 - k * 0.06); ctx.lineWidth = k === 1 ? 1.6 : 1.1; ctx.stroke();
  }
  ctx.restore();

  // orbiters (tilted galaxy)
  ctx.save(); ctx.rotate(-0.23);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 28; i++) {
    const ring = i % 4;
    const rad = 104 + ring * 37 + Math.sin(t * 0.33 + i * 1.7) * 7;
    const sp = (0.15 + ring * 0.052 + (i % 3 - 1) * 0.018) * (i % 2 ? 1 : -1);
    const ang = t * sp + i * 2.399;
    const ang2 = ang - 0.09 * Math.sign(sp);
    const rx = Math.cos(ang) * rad, ry = Math.sin(ang) * rad * 0.42 + Math.sin(t * 0.4 + i) * 3;
    const qx = Math.cos(ang2) * rad, qy = Math.sin(ang2) * rad * 0.42 + Math.sin(t * 0.4 + i) * 3;
    const col = i % 7 === 0 ? C.gold : i % 3 === 0 ? C.ice : i % 2 ? C.cyan : C.violet;
    ctx.strokeStyle = css(col, 0.3); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(rx, ry); ctx.stroke();
    glow(rx, ry, 10 + (i % 4) * 2.5, col, 0.8);
    ctx.fillStyle = css(C.white, 0.95); ctx.beginPath(); ctx.arc(rx, ry, 1.35 + (i % 3) * 0.45, 0, TAU); ctx.fill();
  }
  ctx.restore(); ctx.restore();

  // core
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(0, 0, 135 + Math.sin(t * 1.3) * 9, C.cyan, 0.52);
  glow(0, 0, 64, C.white, 0.9);
  flare(0, 0, 230 + Math.sin(t * 0.9) * 16, 28, C.ice, 0.55);
  flare(0, 0, 140, 44, C.violet, 0.26);
  ctx.restore();
  const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, 36);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.34, css(C.ice, 0.98));
  grd.addColorStop(0.68, css(C.cyan, 0.55)); grd.addColorStop(1, css(C.cyan, 0));
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(0, 0, 36, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawTitleScene() {
  const sp = sparkPoint(), t = G.time;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(sp.x, sp.y, 310, C.violet, 0.2 + 0.035 * Math.sin(t * 0.5));
  glow(sp.x, sp.y, 190, C.cyan, 0.2);
  ctx.restore();
  drawSpark(sp.x, sp.y, t);
  // echo ripples, breathing every few seconds
  for (let k = 0; k < 2; k++) {
    const p = ((t + k * 2.4) % 4.9) / 1.9;
    if (p < 1) {
      const e = easeOut(p);
      ctx.strokeStyle = css(k ? C.violet : C.cyan, Math.pow(1 - p, 2) * 0.3);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 62 + e * 330, 0, TAU); ctx.stroke();
    }
  }
}

// ------------------------------------------------------------
//  World rendering
// ------------------------------------------------------------
function drawArena() {
  const a = G.arena, L = 18;
  const col = G.stageDef && G.stageDef.boss ? C.rose : C.ice;
  ctx.save(); ctx.strokeStyle = css(col, 0.2); ctx.lineWidth = 1; ctx.lineCap = 'round';
  const pts = [[a.x, a.y, 1, 1], [a.x + a.w, a.y, -1, 1], [a.x, a.y + a.h, 1, -1], [a.x + a.w, a.y + a.h, -1, -1]];
  for (const [x, y, sx, sy] of pts) {
    ctx.beginPath(); ctx.moveTo(x + sx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * L); ctx.stroke();
    ctx.fillStyle = css(col, 0.4); ctx.beginPath(); ctx.arc(x, y, 1.7, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawDawnGlow() {
  const W = G.W, H = G.H;
  ctx.save();
  const g = ctx.createRadialGradient(W * 0.74, H * 1.08, 0, W * 0.74, H * 1.08, H * 1.05);
  g.addColorStop(0, 'rgba(255,196,136,.42)'); g.addColorStop(0.32, 'rgba(255,128,146,.18)'); g.addColorStop(1, 'rgba(255,128,146,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawBoss(b) {
  const t = G.time;
  let fade = 1, growth = 1;
  if (b.dead) {
    fade = clamp(1 - G.winT / 1.15, 0, 1);
    growth = 1 + clamp(G.winT, 0, 1.4) * 0.35;
    if (fade <= 0.002) return;
  }
  const appear = easeOut(clamp(b.age / 0.85, 0, 1));
  const enr = b.enraged;
  const col = enr ? C.coral : C.rose;
  ctx.save(); ctx.translate(b.x, b.y); ctx.scale(appear * growth, appear * growth); ctx.globalAlpha *= fade;

  // aura
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(0, 0, b.r * 5.4, enr ? C.coral : C.rose, 0.21 + 0.05 * Math.sin(t * 1.6));
  glow(0, 0, b.r * 3.4, C.violet, 0.27);
  glow(0, 0, b.r * 2.0, C.pink, 0.36);
  ctx.restore();

  // crown
  ctx.save(); ctx.rotate(t * 0.1 + b.angle * 0.5);
  for (let i = 0; i < 18; i++) {
    const ang = i * TAU / 18;
    const len = b.r * (1.24 + 0.16 * Math.sin(t * 1.4 + i * 2.1));
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * b.r * 0.92, Math.sin(ang) * b.r * 0.92);
    ctx.lineTo(Math.cos(ang + 0.05) * len, Math.sin(ang + 0.05) * len);
    ctx.lineTo(Math.cos(ang + 0.16) * b.r * 0.97, Math.sin(ang + 0.16) * b.r * 0.97);
    ctx.closePath();
    ctx.fillStyle = enr ? 'rgba(62,15,26,.92)' : 'rgba(34,10,38,.92)';
    ctx.fill(); ctx.strokeStyle = css(col, 0.36); ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();

  // rings
  for (let i = 0; i < 3; i++) {
    const rr = b.r * (1.46 + i * 0.34) + Math.sin(t * 0.9 + i) * 4;
    ctx.save(); ctx.rotate((i % 2 ? -1 : 1) * t * (0.16 + i * 0.06) + b.angle);
    ctx.strokeStyle = css(i === 1 ? C.gold : col, 0.3 + 0.08 * i); ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.setLineDash(i === 1 ? [2, 10] : [22, 16]);
    ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // ring charge telegraph
  let charge = 0;
  if (!b.dead && b.age > 1.35) {
    if (b.ringT < 0.48) {
      charge = 1 - clamp(b.ringT / 0.48, 0, 1);
      ctx.strokeStyle = css(C.gold, 0.16 + 0.58 * charge); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, b.r * (1.36 + (1 - charge) * 0.5), 0, TAU); ctx.stroke();
    }
  }
  // body
  const grd = ctx.createRadialGradient(-b.r * 0.12, -b.r * 0.14, b.r * 0.04, 0, 0, b.r);
  grd.addColorStop(0, 'rgba(78,27,62,1)'); grd.addColorStop(0.55, 'rgba(29,10,31,1)'); grd.addColorStop(1, 'rgba(6,3,12,1)');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill();
  ctx.strokeStyle = css(col, 0.86); ctx.lineWidth = 2; ctx.stroke();
  // inner swirls
  ctx.save(); ctx.rotate(-t * 0.4);
  ctx.strokeStyle = css(col, 0.36); ctx.lineWidth = 1.2;
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(0, 0, b.r * 0.78, k * TAU / 4 + 0.2, k * TAU / 4 + 1.15); ctx.stroke(); }
  ctx.restore();

  // the eye
  let ex = 0, ey = -b.r * 0.1;
  if (G.player) { const dx = G.player.x - b.x, dy = G.player.y - b.y, dd = Math.hypot(dx, dy) || 1; ex = dx / dd * b.r * 0.2; ey = dy / dd * b.r * 0.2; }
  const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, b.r * 0.52);
  eg.addColorStop(0, 'rgba(255,248,226,1)'); eg.addColorStop(0.35, css(enr ? C.coral : C.gold, 0.98));
  eg.addColorStop(0.76, css(C.rose, 0.75)); eg.addColorStop(1, 'rgba(62,12,30,.08)');
  ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ex, ey, b.r * 0.52, 0, TAU); ctx.fill();
  const slitW = b.r * (0.085 + charge * 0.02 + (enr ? 0.028 : 0));
  const slitH = b.r * (0.35 - charge * 0.1);
  ctx.fillStyle = 'rgba(8,3,10,.96)'; ctx.beginPath(); ctx.ellipse(ex, ey, slitW, slitH, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = css(C.white, 0.9); ctx.beginPath(); ctx.arc(ex - b.r * 0.15, ey - b.r * 0.16, b.r * 0.045, 0, TAU); ctx.fill();

  // hurt / charge glints
  if (b.hurt > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, b.r * 2.3, C.white, clamp(b.hurt * 5, 0, 0.9)); ctx.restore(); }
  if (charge > 0.2) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ex, ey, b.r * 0.75, C.gold, charge * 0.38); ctx.restore(); }
  ctx.restore();
}

function drawShadow(e) {
  const r = e.r, t = G.time;
  ctx.save();
  // motion streak
  ctx.strokeStyle = css(C.red, 0.2); ctx.lineWidth = 1.5; ctx.beginPath();
  ctx.moveTo(e.x - e.vx * 0.055, e.y - e.vy * 0.055); ctx.lineTo(e.x, e.y); ctx.stroke();
  ctx.translate(e.x, e.y);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, r * 3.9, C.red, 0.32 + 0.08 * Math.sin(t * 4 + e.rot)); ctx.restore();
  ctx.rotate(e.rot);
  ctx.fillStyle = 'rgba(14,7,22,.94)'; ctx.strokeStyle = css(C.red, 0.82); ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, rr = i % 2 ? r * 0.7 : r * 1.48;
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.rotate(-e.rot * 2.2);
  ctx.fillStyle = css(C.rose, 0.92);
  ctx.beginPath(); ctx.moveTo(0, -r * 0.45); ctx.lineTo(r * 0.32, 0); ctx.lineTo(0, r * 0.45); ctx.lineTo(-r * 0.32, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = css(C.white, 0.85); ctx.beginPath(); ctx.arc(0, 0, 1.4, 0, TAU); ctx.fill();
  if (e.hitFlash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, r * 2.4, C.white, clamp(e.hitFlash * 5, 0, 0.9)); ctx.restore(); }
  ctx.restore();
}

function drawWisp(e) {
  ctx.save(); ctx.translate(e.x, e.y);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = Math.min(e.trail.length - 1, 9); i >= 0; i--) {
    const tr = e.trail[i], a = (1 - i / 10) * 0.34;
    glow(tr.x - e.x, tr.y - e.y, 13 - i * 0.9, C.violet, a);
  }
  glow(0, 0, 38, C.violet, 0.5); glow(0, 0, 19, C.pink, 0.55);
  ctx.restore();
  ctx.save(); ctx.rotate(e.spin); ctx.lineCap = 'round';
  for (let arm = 0; arm < 2; arm++) {
    ctx.beginPath();
    for (let j = 0; j < 24; j++) {
      const a = arm * Math.PI + j * 0.22, rad = 2 + j * 0.63;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad * 0.8;
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = css(arm ? C.violet : C.pink, 0.9); ctx.lineWidth = arm ? 1.6 : 2.0; ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = css(C.white, 0.95); ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill();
  if (e.hitFlash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 30, C.white, clamp(e.hitFlash * 5, 0, 0.9)); ctx.restore(); }
  ctx.restore();
}

function drawEye(e) {
  const r = e.r, t = G.time;
  const charge = e.tele > 0 ? clamp(1 - e.tele / 0.5, 0, 1) : 0;
  ctx.save(); ctx.translate(e.x, e.y);
  const p = G.player;
  if (charge > 0.05 && p) {
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    ctx.strokeStyle = css(C.coral, 0.07 + 0.26 * charge); ctx.lineWidth = 1; ctx.setLineDash([3, 8]); ctx.lineDashOffset = -t * 30;
    ctx.beginPath(); ctx.moveTo(dx / d * 24, dy / d * 24); ctx.lineTo(dx, dy); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 44 + charge * 18, C.rose, 0.38 + 0.3 * charge); ctx.restore();
  // rotating cage
  ctx.save(); ctx.rotate(e.rot);
  ctx.strokeStyle = css(C.pink, 0.85); ctx.lineWidth = 1.6;
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, r + 4 + charge * 3, k * TAU / 3 + 0.2, k * TAU / 3 + 0.2 + 1.25); ctx.stroke(); }
  ctx.strokeStyle = css(C.gold, 0.42); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r + 10, 0, TAU); ctx.stroke();
  ctx.restore();
  // body
  const grd = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
  grd.addColorStop(0, 'rgba(60,15,38,.97)'); grd.addColorStop(0.68, 'rgba(23,6,22,.97)'); grd.addColorStop(1, 'rgba(10,4,14,.98)');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = css(C.rose, 0.72); ctx.lineWidth = 1.2; ctx.stroke();
  // iris
  const dx = p ? p.x - e.x : 0, dy = p ? p.y - e.y : 40, d = Math.hypot(dx, dy) || 1;
  const ix = dx / d * r * 0.3, iy = dy / d * r * 0.3;
  const ig = ctx.createRadialGradient(ix, iy, 0, ix, iy, r * 0.56);
  ig.addColorStop(0, css(C.gold, 0.98)); ig.addColorStop(0.55, css(C.coral, 0.75)); ig.addColorStop(1, css(C.red, 0.12));
  ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(ix, iy, r * 0.54, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(10,4,12,.97)'; ctx.beginPath(); ctx.ellipse(ix, iy, r * (0.14 + charge * 0.035), r * (0.36 - charge * 0.08), 0, 0, TAU); ctx.fill();
  ctx.fillStyle = css(C.white, 0.86); ctx.beginPath(); ctx.arc(ix - r * 0.15, iy - r * 0.17, 1.7, 0, TAU); ctx.fill();
  if (e.hp <= 1) { ctx.strokeStyle = css(C.white, 0.38); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0.3, 2.1); ctx.stroke(); }
  if (e.hitFlash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, r * 2.4, C.white, clamp(e.hitFlash * 5, 0, 0.9)); ctx.restore(); }
  ctx.restore();
}

function drawMote(m) {
  const col = m.warm ? C.warm : C.gold;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(m.x, m.y, 17, C.gold, 0.78); glow(m.x, m.y, 8, col, 0.85);
  ctx.restore();
  ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.rot);
  ctx.fillStyle = css(col, 0.98);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 === 0 ? 5.6 : 1.5, a = i * Math.PI / 4;
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBullet(b) {
  const sp = Math.hypot(b.vx, b.vy) || 1, nx = b.vx / sp, ny = b.vy / sp;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let k = 1; k <= 3; k++) glow(b.x - nx * k * 7, b.y - ny * k * 7, b.r * (2.9 - k * 0.45), b.color, 0.24 - k * 0.045);
  glow(b.x, b.y, b.r * 3.2, b.color, 0.75);
  ctx.restore();
  ctx.fillStyle = css(C.white, 0.95); ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.48, 0, TAU); ctx.fill();
  ctx.strokeStyle = css(b.color, 0.92); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
}

function drawPlayer(p) {
  if (!p || p.dead) return;
  const blink = p.inv > 0 && p.dashT <= 0 ? (0.5 + 0.5 * Math.abs(Math.sin(G.time * 22))) : 1;
  ctx.save(); ctx.globalAlpha *= blink;
  // aura
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(p.x, p.y, 58 + Math.sin(G.time * 2.6) * 4, C.cyan, 0.48);
  glow(p.x, p.y, 30, C.ice, 0.78);
  flare(p.x, p.y, 74, 9, C.ice, 0.55); flare(p.x, p.y, 9, 55, C.ice, 0.35);
  ctx.restore();
  // orbital sparks
  for (let i = 0; i < 3; i++) {
    const a = G.time * 1.9 + i * TAU / 3, rad = 16 + Math.sin(G.time * 2.4 + i) * 2;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, 5, i === 0 ? C.gold : C.ice, 0.85); ctx.restore();
  }
  // core
  const grd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 15);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.38, css(C.ice, 1)); grd.addColorStop(0.76, css(C.cyan, 0.8)); grd.addColorStop(1, css(C.cyan, 0));
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, p.y, 6.4, 0, TAU); ctx.fill();
  // pulse cooldown ring
  const progress = clamp(1 - p.pulseCd / PULSE_CD, 0, 1);
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.strokeStyle = css(C.ice, 0.12); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, 23, 0, TAU); ctx.stroke();
  if (p.pulseCd > 0) {
    ctx.strokeStyle = css(C.cyan, 0.8); ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 23, -Math.PI / 2, -Math.PI / 2 + TAU * progress); ctx.stroke();
  } else {
    ctx.strokeStyle = css(C.cyan, 0.26 + 0.12 * Math.sin(G.time * 4.4)); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, 23 + Math.sin(G.time * 3) * 1.2, 0, TAU); ctx.stroke();
  }
  // protection shimmer
  if (p.inv > 0 && p.dashT <= 0) {
    ctx.strokeStyle = css(C.gold, 0.22 + 0.14 * Math.sin(G.time * 14)); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawGhosts() {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const g of G.ghosts) {
    const a = clamp(g.life / g.maxLife, 0, 1);
    glow(g.x, g.y, 26 + (1 - a) * 14, g.color, a * 0.42);
  }
  ctx.restore();
}

function drawReticle() {
  if (G.mode !== 'play' || G.pointer.type !== 'mouse' || !G.pointer.inside) return;
  const p = G.player; if (!p || p.dead) return;
  const x = G.pointer.x, y = G.pointer.y, t = G.time;
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.9);
  ctx.strokeStyle = css(C.ice, 0.72); ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 12, 0.2, 1.25); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 12, Math.PI + 0.2, Math.PI + 1.25); ctx.stroke();
  ctx.rotate(-t * 1.7);
  ctx.strokeStyle = css(C.cyan, 0.32); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = css(C.white, 0.82); ctx.beginPath(); ctx.arc(x, y, 1.8, 0, TAU); ctx.fill();
}

function drawEnemies() {
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.type === 'shadow') drawShadow(e);
    else if (e.type === 'wisp') drawWisp(e);
    else drawEye(e);
  }
}
function drawMotes() {
  for (const m of G.motes) if (!m.dead) drawMote(m);
}
function drawBullets() {
  for (const b of G.bullets) if (!b.dead) drawBullet(b);
}

function drawRings() {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const r of G.rings) {
    const t = clamp(1 - r.life / r.maxLife, 0, 1), e = easeOut(t);
    const rad = lerp(r.r0, r.maxR, e), a = Math.pow(1 - t, 1.35);
    ctx.strokeStyle = css(r.color, a * (r.alpha === undefined ? 1 : r.alpha));
    ctx.lineWidth = Math.max(0.4, (r.width || 2) * (0.35 + 0.65 * a));
    ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0.5, rad), 0, TAU); ctx.stroke();
    if (rad > 12) glow(r.x, r.y, rad * 0.3, r.color, a * 0.1);
  }
  ctx.restore();
}

function drawParticles() {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of G.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    const al = a * a * (p.alpha === undefined ? 1 : p.alpha);
    if (p.type === 'streak') {
      ctx.strokeStyle = css(p.color, al); ctx.lineWidth = Math.max(0.6, p.size * 0.42); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
    } else {
      glow(p.x, p.y, p.size * (0.55 + 0.45 * a), p.color, al);
    }
  }
  ctx.restore();
}

function drawFloaters() {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of G.floaters) {
    const a = clamp(f.life / f.maxLife, 0, 1);
    const al = Math.min(1, a * 2.4);
    ctx.font = `700 ${f.size || 16}px Manrope, "Segoe UI", sans-serif`;
    ctx.fillStyle = css(f.color || C.gold, al);
    ctx.shadowColor = css(f.color || C.gold, 0.75 * al); ctx.shadowBlur = 12;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

function render() {
  const W = G.W, H = G.H;
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (G.shake > 0.1) {
    const s = G.shake * (REDUCED ? 0.18 : 0.55);
    ctx.translate((Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s);
  }
  drawBackdrop();
  if (G.mode === 'title') {
    drawTitleScene();
  } else {
    const ending = G.mode === 'dead' || G.mode === 'won';
    if (G.mode === 'ending' || G.mode === 'won') drawDawnGlow();
    if (!ending) drawArena();
    if (G.boss && G.mode !== 'won' && G.mode !== 'dead') drawBoss(G.boss);
    if (!ending) {
      drawMotes();
      drawGhosts();
      drawEnemies();
      drawBullets();
      drawPlayer(G.player);
      drawReticle();
    }
  }
  drawRings();
  drawParticles();
  drawFloaters();
  ctx.restore();
}

// ------------------------------------------------------------
//  HUD helpers
// ------------------------------------------------------------
function setText(node, key, val) {
  if (hudCache[key] === val) return;
  hudCache[key] = val; node.textContent = val;
}
function setWidth(node, key, val) {
  if (hudCache[key] === val) return;
  hudCache[key] = val; node.style.width = val;
}
function setScaleX(node, key, val) {
  const s = val.toFixed(3);
  if (hudCache[key] === s) return;
  hudCache[key] = s; node.style.transform = `scaleX(${s})`;
}
function syncHearts(damaged) {
  const p = G.player; if (!p) return;
  el.hearts.forEach((h, i) => {
    const on = i < p.hp;
    h.classList.toggle('off', !on);
    if (damaged && i === p.hp) {
      h.classList.remove('pulse'); void h.offsetWidth; h.classList.add('pulse');
    }
  });
}
function getMult() { return 1 + Math.min(G.chain, 20) * 0.1; }

function syncHUD() {
  const p = G.player; if (!p || !G.stageDef) return;
  setText(el.scoreVal, 'score', fmtNum(G.score));
  const comboOn = G.chain >= 2;
  if (comboOn) setText(el.combo, 'combo', `СЕРИЯ ${G.chain} · ×${getMult().toFixed(1)}`);
  if (hudCache.comboOn !== comboOn) { hudCache.comboOn = comboOn; el.combo.classList.toggle('on', comboOn); }

  if (G.stageDef.boss) {
    const b = G.boss;
    const pct = b && !b.dead ? clamp(b.hp / b.maxHp, 0, 1) : 1;
    setWidth(el.progFill, 'bossFill', (pct * 100).toFixed(1) + '%');
    setText(el.progValue, 'bossVal', Math.ceil(pct * 100) + '%');
  } else {
    const goal = G.stageDef.goal, k = Math.min(G.stageKills, goal);
    const pct = G.stageState === 'clear' ? 1 : k / goal;
    setWidth(el.progFill, 'fill', (pct * 100).toFixed(1) + '%');
    setText(el.progValue, 'prog', pad2(k) + ' / ' + pad2(goal));
  }
  const res = Math.round(G.resonance);
  setText(el.resVal, 'resVal', res + '%');
  setWidth(el.resFill, 'resFill', res + '%');
  const near = res >= 72;
  if (hudCache.near !== near) { hudCache.near = near; el.resWrap.classList.toggle('near', near); }

  const pr = clamp(1 - p.pulseCd / PULSE_CD, 0, 1);
  const dr = clamp(1 - p.dashCd / DASH_CD, 0, 1);
  setScaleX(el.abPulseFill, 'pulseFill', pr);
  setScaleX(el.abDashFill, 'dashFill', dr);
  const prReady = pr >= 0.999, drReady = dr >= 0.999;
  if (hudCache.prReady !== prReady) { hudCache.prReady = prReady; el.abPulse.classList.toggle('ready', prReady); el.abPulse.classList.toggle('cooling', !prReady); }
  if (hudCache.drReady !== drReady) { hudCache.drReady = drReady; el.abDash.classList.toggle('ready', drReady); el.abDash.classList.toggle('cooling', !drReady); }
}

// ------------------------------------------------------------
//  Hint / banner / overlays
// ------------------------------------------------------------
function showHint(html, dur = 4) {
  el.hint.innerHTML = html;
  el.hint.classList.add('show');
  G.hintLeft = dur;
}
function hideHint() { el.hint.classList.remove('show'); G.hintLeft = 0; }
function showBanner(kicker, title, sub, dur = 1.2, superStyle = false) {
  el.bannerKicker.textContent = kicker; el.bannerTitle.textContent = title; el.bannerSub.textContent = sub;
  el.banner.classList.toggle('super', !!superStyle);
  el.banner.classList.remove('show'); void el.banner.offsetWidth; el.banner.classList.add('show');
  G.bannerT = dur;
}
function hideBanner() { el.banner.classList.remove('show'); G.bannerT = 0; }
function showActCard(def) {
  el.actKicker.textContent = def.kicker; el.actTitle.textContent = def.title; el.actSub.textContent = def.sub;
  el.actCard.classList.remove('show'); void el.actCard.offsetWidth; el.actCard.classList.add('show');
  G.actCardT = 2.1;
}
function hideActCard() { el.actCard.classList.remove('show'); G.actCardT = 0; }
function toast(text, dur = 1.8) {
  el.toast.textContent = text; el.toast.classList.add('show');
  clearTimeout(G.toastTimer);
  G.toastTimer = setTimeout(() => el.toast.classList.remove('show'), dur * 1000);
}
function showScreen(name) {
  el.screenTitle.classList.toggle('show', name === 'title');
  el.screenPause.classList.toggle('show', name === 'pause');
  el.screenEnd.classList.toggle('show', name === 'end');
}
function setMode(mode) {
  G.mode = mode;
  el.body.dataset.mode = mode;
}

// ------------------------------------------------------------
//  Particles & effects
// ------------------------------------------------------------
function addParticle(p) {
  G.particles.push(p);
  if (G.particles.length > MAX_PARTICLES) G.particles.splice(0, G.particles.length - MAX_PARTICLES + 40);
}
function burst(x, y, color, count = 14, power = 190, size = 4) {
  count = Math.round(count * (REDUCED ? 0.55 : 1));
  for (let i = 0; i < count; i++) {
    const a = rand(TAU), sp = rand(0.18, 1) * power;
    addParticle({
      x: x + Math.cos(a) * rand(0, 6), y: y + Math.sin(a) * rand(0, 6),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.28, 0.8), maxLife: 0.8,
      size: rand(1.4, 1) * size + rand(0, 2.2), color: Math.random() < 0.25 ? C.white : color, drag: rand(2.2, 4.2)
    });
  }
}
function emitTrail(p, dash) {
  const n = dash ? 2 : 1;
  for (let i = 0; i < n; i++) {
    addParticle({
      x: p.x + rand(-4, 4), y: p.y + rand(-4, 4), vx: -p.vx * rand(0.05, 0.16) + rand(-18, 18), vy: -p.vy * rand(0.05, 0.16) + rand(-18, 18),
      life: rand(0.24, 0.55), maxLife: 0.55, size: rand(3.5, 8.5), color: Math.random() < 0.34 ? C.ice : (Math.random() < 0.5 ? C.cyan : C.violet), drag: 2.4
    });
  }
  if (dash) addGhost(p.x, p.y);
}
function addGhost(x, y) {
  G.ghosts.push({ x, y, life: 0.32, maxLife: 0.32, color: C.cyan });
  if (G.ghosts.length > 24) G.ghosts.splice(0, G.ghosts.length - 24);
}
function ringFx(x, y, r0, maxR, life, color, width = 2, alpha = 1) {
  G.rings.push({ x, y, r0, maxR, life, maxLife: life, color, width, alpha });
  if (G.rings.length > 60) G.rings.splice(0, G.rings.length - 60);
}
function floatText(x, y, text, color = C.gold, size = 16, life = 1.0) {
  G.floaters.push({ x, y, vy: -44, life, maxLife: life, text, color, size });
}

// ------------------------------------------------------------
//  Spawning
// ------------------------------------------------------------
function edgePoint(pad = 14) {
  const a = G.arena, side = randInt(0, 3);
  if (side === 0) return { x: rand(a.x + pad, a.x + a.w - pad), y: a.y + pad };
  if (side === 1) return { x: a.x + a.w - pad, y: rand(a.y + pad, a.y + a.h - pad) };
  if (side === 2) return { x: rand(a.x + pad, a.x + a.w - pad), y: a.y + a.h - pad };
  return { x: a.x + pad, y: rand(a.y + pad, a.y + a.h - pad) };
}
function spawnEnemy(type) {
  const p = G.player, a = G.arena;
  let pos = edgePoint(16);
  for (let i = 0; i < 16; i++) {
    const q = edgePoint(16);
    if (Math.hypot(q.x - p.x, q.y - p.y) > 235) { pos = q; break; }
  }
  let e;
  if (type === 'shadow') {
    e = { type, x: pos.x, y: pos.y, r: 12.5, hp: 1, vx: 0, vy: 0, speed: rand(96, 138) * (1 + G.stage * 0.05), rot: rand(TAU), spin: rand(-2.6, 2.6), age: 0, stun: 0, hitFlash: 0, dead: false };
  } else if (type === 'wisp') {
    e = { type, x: pos.x, y: pos.y, r: 11, hp: 1, vx: 0, vy: 0, speed: rand(150, 188) * (1 + G.stage * 0.04), phase: rand(TAU), spin: rand(TAU), age: 0, stun: 0, hitFlash: 0, dead: false, trail: [] };
  } else {
    e = { type: 'eye', x: pos.x, y: pos.y, r: 16, hp: 2, vx: 0, vy: 0, fireT: rand(1.5, 2.2), rot: rand(TAU), dir: pick([-1, 1]), age: 0, stun: 0, hitFlash: 0, dead: false, tele: 0 };
  }
  G.enemies.push(e);
  const col = type === 'shadow' ? C.red : type === 'wisp' ? C.violet : C.pink;
  ringFx(e.x, e.y, 4, 32, 0.38, col, 1.5, 0.5);
  burst(e.x, e.y, col, 5, 80, 2.4);
  return e;
}
function spawnBoss() {
  const a = G.arena;
  const r = clamp(Math.min(a.w, a.h) * 0.105, 44, 74);
  G.boss = {
    x: a.cx, y: a.cy, r, hp: BOSS_HP, maxHp: BOSS_HP, age: 0, hurt: 0, dead: false,
    ringT: 2.1, aimT: 2.6, addT: 6.2, ringAngle: rand(TAU), angle: 0, enraged: false
  };
  ringFx(a.cx, a.cy, 30, r * 4.4, 0.9, C.violet, 3, 0.8);
  ringFx(a.cx, a.cy, 20, r * 2.6, 0.6, C.rose, 2, 0.8);
  burst(a.cx, a.cy, C.pink, 34, 300, 5);
  G.shake = Math.max(G.shake, 12);
  audio.bossRoar();
}
function spawnMote(x, y, n = 1) {
  for (let i = 0; i < n; i++) {
    const a = rand(TAU), sp = rand(35, 130);
    G.motes.push({
      x: x + rand(-5, 5), y: y + rand(-5, 5), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      r: 5, age: 0, delay: rand(0.24, 0.52), rot: rand(TAU), dead: false, warm: Math.random() < 0.35
    });
  }
  if (G.motes.length > 110) G.motes.splice(0, G.motes.length - 110);
}

// ------------------------------------------------------------
//  Combat & scoring
// ------------------------------------------------------------
function addScore(base, x, y, color = C.gold) {
  const pts = Math.round(base * getMult());
  G.score += pts;
  if (x !== undefined) floatText(x, y, '+' + pts, color, getMult() >= 2 ? 21 : 17, 1.05);
  return pts;
}
function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  const p = G.player;
  G.kills++; G.stageKills++;
  G.chain++; G.chainT = COMBO_WINDOW;
  G.maxChain = Math.max(G.maxChain, G.chain);
  const mult = getMult();
  G.maxMult = Math.max(G.maxMult, mult);
  const base = e.type === 'shadow' ? 10 : e.type === 'wisp' ? 15 : 25;
  const pts = addScore(base, e.x, e.y - 14, e.type === 'eye' ? C.pink : C.gold);
  const col = e.type === 'shadow' ? C.red : e.type === 'wisp' ? C.violet : C.pink;
  burst(e.x, e.y, col, e.type === 'eye' ? 28 : 16, e.type === 'eye' ? 250 : 205, e.type === 'eye' ? 5.5 : 4.2);
  burst(e.x, e.y, C.white, 7, 130, 2.8);
  ringFx(e.x, e.y, 6, e.type === 'eye' ? 62 : 44, 0.42, col, 2, 0.8);
  if (e.type === 'shadow') spawnMote(e.x, e.y, 1);
  else if (e.type === 'wisp') { spawnMote(e.x, e.y, 1); if (Math.random() < 0.45) spawnMote(e.x, e.y, 1); }
  else { spawnMote(e.x, e.y, 2); }
  audio.kill(e.type);
}
function damageEnemy(e, amount, sx, sy) {
  if (e.dead) return;
  e.hp -= amount; e.hitFlash = 0.18; e.stun = Math.max(e.stun, 0.32);
  if (e.hp <= 0) { killEnemy(e); return; }
  const dx = e.x - (sx === undefined ? G.player.x : sx), dy = e.y - (sy === undefined ? G.player.y : sy), d = Math.hypot(dx, dy) || 1;
  e.vx += dx / d * 150; e.vy += dy / d * 150;
  burst(e.x, e.y, C.pink, 7, 110, 3.2);
  ringFx(e.x, e.y, 4, 34, 0.3, C.pink, 1.5, 0.6);
  audio.eyeHit();
}
function damageBoss(n, sx, sy) {
  const b = G.boss; if (!b || b.dead || b.age < 0.8) return;
  const p = G.player;
  const px = sx === undefined ? p.x : sx, py = sy === undefined ? p.y : sy;
  b.hp = Math.max(0, b.hp - n); b.hurt = 0.16;
  const dx = px - b.x, dy = py - b.y, d = Math.hypot(dx, dy) || 1;
  const hx = b.x + dx / d * b.r * 0.82, hy = b.y + dy / d * b.r * 0.82;
  const big = n >= 4;
  burst(hx, hy, big ? C.gold : C.ice, big ? 34 : 9, big ? 280 : 130, big ? 5.5 : 3.4);
  burst(hx, hy, C.white, big ? 10 : 3, big ? 170 : 90, 2.6);
  ringFx(hx, hy, 5, big ? 96 : 40, 0.4, big ? C.gold : C.ice, 2, 0.8);
  G.shake = Math.max(G.shake, big ? 18 : 4.5);
  audio.bossHit();
  if (b.hp <= 0) { startVictory(); return; }
  if (!b.enraged && b.hp <= b.maxHp * 0.4) {
    b.enraged = true;
    G.shake = Math.max(G.shake, 20);
    audio.bossRoar();
    ringFx(b.x, b.y, b.r, Math.max(G.W, G.H) * 0.85, 0.9, C.coral, 4, 0.85);
    burst(b.x, b.y, C.coral, 46, 360, 5.5);
    showBanner('ТИШИНА ПРОСЫПАЕТСЯ', 'ЯРОСТЬ', 'сердце пустоты бьётся быстрее', 1.15, false);
  }
}

function collectMote(m) {
  G.score += 5;
  G.resonance = Math.min(100, G.resonance + MOTE_RES);
  if (G.chain > 0) G.chainT = Math.min(COMBO_WINDOW + 0.4, G.chainT + 0.12);
  burst(m.x, m.y, C.gold, 4, 70, 2.4);
  if (Math.random() < 0.33) floatText(m.x, m.y - 8, '+5', C.gold, 11, 0.7);
  audio.collect();
  if (G.resonance >= 100) G.superPending = true;
}

function triggerSupernova() {
  if (G.victory || G.mode !== 'play') return;
  const p = G.player; if (!p) return;
  G.resonance = 0; G.superPending = false;
  G.shake = Math.max(G.shake, 20); G.flash = Math.max(G.flash, 0.55);
  hideHint();
  audio.supernova();
  showBanner('РЕЗОНАНС', 'СВЕРХНОВАЯ', 'свет отвечает целиком', 1.25, true);
  ringFx(p.x, p.y, 20, Math.max(G.W, G.H) * 0.9, 0.95, C.gold, 6, 0.95);
  ringFx(p.x, p.y, 10, Math.max(G.W, G.H) * 0.7, 0.75, C.pink, 3, 0.7);
  ringFx(p.x, p.y, 30, Math.max(G.W, G.H) * 0.55, 0.6, C.ice, 2, 0.6);
  burst(p.x, p.y, C.gold, 46, 480, 6);
  burst(p.x, p.y, C.white, 22, 360, 4);
  // bullets dissolve
  let cleared = 0;
  for (const b of G.bullets) {
    if (b.dead) continue;
    b.dead = true; cleared++;
    burst(b.x, b.y, b.color, 4, 90, 2.6);
  }
  G.score += 100 + cleared * 2;
  // all darkness in the arena
  const list = G.enemies.slice();
  for (const e of list) {
    if (e.dead) continue;
    if (e.type === 'eye') { damageEnemy(e, 3, p.x, p.y); }
    else { killEnemy(e); }
  }
  if (G.boss && !G.boss.dead) {
    if (G.mode === 'play') { const b = G.boss; if (b && !b.dead && b.age >= 0.8) damageBoss(6, p.x, p.y); }
  }
}
function doPulse() {
  const p = G.player; if (!p || G.mode !== 'play' || G.victory) return;
  p.pulseCd = PULSE_CD; G.pulses++;
  const ox = p.x, oy = p.y;
  G.shake = Math.max(G.shake, 3.5);
  audio.pulse();
  ringFx(ox, oy, 14, PULSE_R, 0.42, C.cyan, 3.4, 0.95);
  ringFx(ox, oy, 22, PULSE_R + 28, 0.58, C.violet, 1.2, 0.45);
  for (let i = 0; i < 10; i++) {
    const a = rand(TAU), sp = rand(70, 210);
    addParticle({ x: ox + Math.cos(a) * 9, y: oy + Math.sin(a) * 9, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.22, 0.5), maxLife: 0.5, size: rand(2.5, 5.5), color: Math.random() < 0.5 ? C.ice : C.cyan, drag: 3.4 });
  }
  let hits = 0, bulletHits = 0;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - ox, e.y - oy) <= PULSE_R + e.r * 0.5) {
      hits++;
      if (e.type === 'eye') damageEnemy(e, 1, ox, oy); else killEnemy(e);
    }
  }
  for (const b of G.bullets) {
    if (b.dead) continue;
    if (Math.hypot(b.x - ox, b.y - oy) <= PULSE_R + 10) {
      b.dead = true; bulletHits++; G.score += 2;
      burst(b.x, b.y, b.color, 5, 100, 2.6);
    }
  }
  if (bulletHits > 0) {
    G.resonance = Math.min(100, G.resonance + bulletHits);
    if (G.resonance >= 100) G.superPending = true;
  }
  for (const m of G.motes) {
    if (!m.dead && Math.hypot(m.x - ox, m.y - oy) < PULSE_R + 64) m.delay = Math.min(m.delay, 0.02);
  }
  if (G.boss && !G.boss.dead) {
    const b = G.boss;
    if (Math.hypot(b.x - ox, b.y - oy) - b.r * 0.45 <= PULSE_R) damageBoss(1, ox, oy);
  }
  if (hits > 0) G.shake = Math.max(G.shake, 6 + Math.min(hits, 4));
}

function hurtPlayer(sx, sy, hitKind) {
  const p = G.player;
  if (!p || p.dead || G.mode !== 'play' || G.victory) return;
  if (p.inv > 0 || p.dashT > 0) return;
  G.lastHit = { kind: hitKind || 'unknown', runT: +G.runT.toFixed(2), stage: G.stage, stageTime: +G.stageTime.toFixed(2), x: Math.round(p.x), y: Math.round(p.y), pulseCd: +p.pulseCd.toFixed(2), dashCd: +p.dashCd.toFixed(2) };
  p.hp = Math.max(0, p.hp - 1);
  G.hits++; G.chain = 0; G.chainT = 0; G.hurt = 1; G.shake = Math.max(G.shake, 27);
  p.inv = 1.9;
  const dx = p.x - sx, dy = p.y - sy, d = Math.hypot(dx, dy) || 1;
  p.vx = dx / d * 520; p.vy = dy / d * 520;
  p.x += dx / d * 16; p.y += dy / d * 16;
  clampPlayer();
  burst(p.x, p.y, C.red, 26, 290, 5.2);
  burst(p.x, p.y, C.white, 9, 180, 3);
  ringFx(p.x, p.y, 10, 110, 0.45, C.red, 2.5, 0.8);
  // the spark flares when struck: nearby darkness is thrown back and shots dissolve
  for (const e of G.enemies) {
    if (e.dead) continue;
    const ex = e.x - p.x, ey = e.y - p.y, ed = Math.hypot(ex, ey) || 1;
    if (ed < 165) {
      e.stun = Math.max(e.stun, 0.7);
      e.vx = ex / ed * 430; e.vy = ey / ed * 430;
      e.x += ex / ed * 22; e.y += ey / ed * 22;
      if (e.type === 'eye') e.fireT = Math.max(e.fireT, 1.4);
      clampEnemy(e);
    }
  }
  for (const b of G.bullets) {
    if (!b.dead && Math.hypot(b.x - p.x, b.y - p.y) < 150) {
      b.dead = true; G.score += 2;
      burst(b.x, b.y, b.color, 4, 90, 2.4);
    }
  }
  ringFx(p.x, p.y, 24, 178, 0.55, C.gold, 2, 0.55);
  audio.hurt();
  syncHearts(true);
  if (p.hp <= 0) { die(); return; }
  if (G.hits === 1 && !G.hints.hit) {
    G.hints.hit = true;
    showHint(COARSE ? 'Быстрый свайп — рывок. На миг ты неуязвим и проходишь сквозь тьму.' : '<kbd>Shift</kbd> — рывок. На миг ты неуязвим и проходишь сквозь тьму.', 3.6);
  }
}

function clampPlayer() {
  const p = G.player, a = G.arena; if (!p) return;
  p.x = clamp(p.x, a.x + 14, a.x + a.w - 14);
  p.y = clamp(p.y, a.y + 14, a.y + a.h - 14);
}
function clampEnemy(e) {
  const a = G.arena, m = 4;
  e.x = clamp(e.x, a.x - 6 + m, a.x + a.w + 6 - m);
  e.y = clamp(e.y, a.y - 6 + m, a.y + a.h + 6 - m);
}

function tryDash(dirx, diry) {
  const p = G.player;
  if (!p || p.dead || G.mode !== 'play' || G.victory || p.dashT > 0 || p.dashCd > 0) return;
  let dx, dy;
  if (typeof dirx === 'number' && typeof diry === 'number') { dx = dirx; dy = diry; }
  else {
    const k = G.keys; let ix = 0, iy = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) iy -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) iy += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
    if (ix || iy) { dx = ix; dy = iy; }
    else if (G.inputMode === 'mouse') {
      dx = G.pointer.x - p.x; dy = G.pointer.y - p.y;
      if (Math.hypot(dx, dy) < 8) { dx = G.lastDir.x; dy = G.lastDir.y; }
    } else { dx = G.lastDir.x; dy = G.lastDir.y; }
  }
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  p.dashDir.x = dx; p.dashDir.y = dy; p.dashT = DASH_TIME; p.dashCd = DASH_CD;
  p.inv = Math.max(p.inv, DASH_TIME + 0.14);
  G.dashes++;
  G.shake = Math.max(G.shake, 5);
  audio.dash();
  for (let i = 0; i < 14; i++) {
    const a = Math.atan2(-dy, -dx) + rand(-0.7, 0.7), sp = rand(120, 360);
    addParticle({ x: p.x + rand(-5, 5), y: p.y + rand(-5, 5), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.25, 0.55), maxLife: 0.55, size: rand(3, 7), color: pick([C.cyan, C.ice, C.violet]), drag: 3.0 });
  }
  G.ghosts.push({ x: p.x, y: p.y, life: 0.36, maxLife: 0.36, color: C.ice });
  ringFx(p.x, p.y, 8, 52, 0.32, C.cyan, 2, 0.6);
  addGhost(p.x, p.y);
}

// ------------------------------------------------------------
//  Update: player / enemies / boss / bullets / motes
// ------------------------------------------------------------
function updatePlayer(dt) {
  const p = G.player; if (!p) return;
  p.inv = Math.max(0, p.inv - dt);
  p.pulseCd = Math.max(0, p.pulseCd - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (p.dashT > 0) {
    p.dashT = Math.max(0, p.dashT - dt);
    p.x += p.dashDir.x * DASH_SPEED * dt; p.y += p.dashDir.y * DASH_SPEED * dt;
    p.vx = p.dashDir.x * PLAYER_SPEED; p.vy = p.dashDir.y * PLAYER_SPEED;
    addGhost(p.x, p.y); emitTrail(p, true);
    clampPlayer();
    if (p.dashT <= 0) { p.vx *= 0.55; p.vy *= 0.55; }
    return;
  }
  const k = G.keys;
  let ix = 0, iy = 0;
  if (k.has('KeyW') || k.has('ArrowUp')) iy -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) iy += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
  const hasKeys = ix !== 0 || iy !== 0;
  if (hasKeys) {
    G.inputMode = 'keys';
    const l = Math.hypot(ix, iy); ix /= l; iy /= l;
    G.lastDir.x = ix; G.lastDir.y = iy;
  }
  let tvx = 0, tvy = 0;
  if (G.inputMode === 'keys') {
    if (hasKeys) { tvx = ix * PLAYER_SPEED; tvy = iy * PLAYER_SPEED; }
  } else {
    const dx = G.pointer.x - p.x, dy = G.pointer.y - p.y, d = Math.hypot(dx, dy);
    if (d > 2.5) {
      const sp = Math.min(PLAYER_SPEED, d * 7.5);
      tvx = dx / d * sp; tvy = dy / d * sp;
      if (d > 14) { G.lastDir.x = dx / d; G.lastDir.y = dy / d; }
    }
  }
  const resp = hasKeys ? 15 : 11;
  p.vx += (tvx - p.vx) * Math.min(1, dt * resp);
  p.vy += (tvy - p.vy) * Math.min(1, dt * resp);
  p.x += p.vx * dt; p.y += p.vy * dt;
  clampPlayer();
  if (Math.hypot(p.vx, p.vy) > 45) emitTrail(p, false);
}

function updatePulse(dt) {
  const p = G.player; if (!p) return;
  if (G.pulseBuffer > 0) G.pulseBuffer = Math.max(0, G.pulseBuffer - dt);
  const held = G.keys.has('Space') || G.keys.has('KeyE') || G.pointer.left;
  if (p.pulseCd <= 0 && (held || G.pulseBuffer > 0)) {
    G.pulseBuffer = 0;
    doPulse();
  }
}

function updateSpawner() {
  const def = G.stageDef; if (!def || def.boss) return;
  while (G.spawnIdx < G.queue.length) {
    const q = G.queue[G.spawnIdx];
    if (q.t > G.stageTime) break;
    if (G.enemies.length >= (def.maxAlive || 8)) break;
    if (q.type === 'eye') {
      let eyes = 0;
      for (const e of G.enemies) if (!e.dead && e.type === 'eye') eyes++;
      if (eyes >= 2) break;
    }
    spawnEnemy(q.type);
    G.spawnIdx++;
  }
}

function updateEnemies(dt) {
  const p = G.player; if (!p) return;
  for (const e of G.enemies) {
    if (e.dead) continue;
    e.age += dt; e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.stun > 0) {
      e.stun -= dt;
      e.x += e.vx * dt; e.y += e.vy * dt;
      const damp = Math.exp(-3.4 * dt); e.vx *= damp; e.vy *= damp;
      clampEnemy(e);
      continue;
    }
    if (e.type === 'shadow') {
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const wob = Math.sin(e.age * 2.5 + e.rot) * 0.32;
      const tx = dx / d + (-dy / d) * wob, ty = dy / d + (dx / d) * wob;
      e.vx += (tx * e.speed - e.vx) * Math.min(1, dt * 2.8);
      e.vy += (ty * e.speed - e.vy) * Math.min(1, dt * 2.8);
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.rot += e.spin * dt;
    } else if (e.type === 'wisp') {
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d, swing = Math.sin(e.age * 5.1 + e.phase);
      const tx = nx * e.speed - ny * swing * e.speed * 0.76, ty = ny * e.speed + nx * swing * e.speed * 0.76;
      e.vx += (tx - e.vx) * Math.min(1, dt * 3.3);
      e.vy += (ty - e.vy) * Math.min(1, dt * 3.3);
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.spin += dt * 5.4;
      e.trail.unshift({ x: e.x, y: e.y });
      if (e.trail.length > 9) e.trail.pop();
    } else if (e.type === 'eye') {
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      const radial = d < 245 ? -1 : d > 365 ? 0.85 : 0;
      const tx = nx * radial * 80 - ny * e.dir * 62, ty = ny * radial * 80 + nx * e.dir * 62;
      e.vx += (tx - e.vx) * Math.min(1, dt * 1.8);
      e.vy += (ty - e.vy) * Math.min(1, dt * 1.8);
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.rot += dt * 0.75;
      if (e.age > 0.6) {
        e.fireT -= dt;
        e.tele = clamp(e.fireT, 0, 0.5);
        if (e.fireT <= 0) { fireEye(e); e.fireT = rand(2.45, 3.05); }
      }
    }
    clampEnemy(e);
  }
}

function fireEye(e) {
  const p = G.player; if (!p) return;
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
  const sp = 205;
  G.bullets.push({ x: e.x + dx / d * 18, y: e.y + dy / d * 18, vx: dx / d * sp, vy: dy / d * sp, r: 6.5, color: C.coral, age: 0, dead: false });
  burst(e.x + dx / d * 18, e.y + dy / d * 18, C.coral, 6, 100, 2.6);
  audio.enemyShot();
}

function fireBossBullet(x, y, vx, vy, color) {
  G.bullets.push({ x, y, vx, vy, r: 6.5, color, age: 0, dead: false });
}

function updateBoss(dt) {
  const b = G.boss; if (!b) return;
  b.age += dt; b.hurt = Math.max(0, b.hurt - dt);
  if (b.dead) return;
  const p = G.player; if (!p) return;
  const a = G.arena;
  // glide slowly around the heart of the arena
  const speed = b.enraged ? 1.25 : 1;
  const tx = a.cx + Math.sin(b.age * 0.44 * speed) * a.w * 0.15;
  const ty = a.cy + Math.sin(b.age * 0.58 * speed + 1.2) * a.h * 0.09;
  const k = Math.min(1, dt * 1.1 * speed);
  b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
  b.angle += dt * (b.enraged ? 0.38 : 0.22);
  if (b.age < 1.35) return;
  const enr = b.enraged;
  b.ringT -= dt; b.aimT -= dt; b.addT -= dt;
  if (b.ringT <= 0) {
    const n = enr ? 18 : 14;
    const off = b.ringAngle; b.ringAngle += 0.41;
    const sp = enr ? 190 : 158;
    for (let i = 0; i < n; i++) {
      const ang = off + i * TAU / n;
      fireBossBullet(b.x + Math.cos(ang) * b.r * 1.02, b.y + Math.sin(ang) * b.r * 1.02, Math.cos(ang) * sp, Math.sin(ang) * sp, enr ? C.coral : C.rose);
    }
    b.ringT = enr ? 1.85 : 2.35;
    G.shake = Math.max(G.shake, 8);
    ringFx(b.x, b.y, b.r, b.r * 2.15, 0.42, C.rose, 2, 0.6);
    audio.bossShot();
  }
  if (b.aimT <= 0) {
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
    const base = Math.atan2(dy, dx), cnt = enr ? 5 : 3, spread = 0.17, sp = enr ? 258 : 226;
    for (let i = 0; i < cnt; i++) {
      const ang = base + (i - (cnt - 1) / 2) * spread;
      fireBossBullet(b.x + Math.cos(ang) * b.r * 0.95, b.y + Math.sin(ang) * b.r * 0.95, Math.cos(ang) * sp, Math.sin(ang) * sp, C.gold);
    }
    b.aimT = enr ? 1.25 : 1.75;
    G.shake = Math.max(G.shake, 3);
    audio.enemyShot();
  }
  if (b.addT <= 0) {
    let shadows = 0;
    for (const e of G.enemies) if (!e.dead && e.type === 'shadow') shadows++;
    const count = shadows < 3 ? (enr ? 2 : 1) : 0;
    for (let i = 0; i < count; i++) spawnEnemy('shadow');
    if (count) ringFx(b.x, b.y, b.r * 0.6, b.r * 2.4, 0.55, C.violet, 2, 0.5);
    b.addT = enr ? 3.7 : 5.2;
  }
}

function updateBullets(dt) {
  const p = G.player; if (!p) return;
  for (const b of G.bullets) {
    if (b.dead) continue;
    b.age += dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < -70 || b.x > G.W + 70 || b.y < -70 || b.y > G.H + 70) { b.dead = true; continue; }
    if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + PLAYER_R + 2) {
      b.dead = true;
      if (p.inv <= 0 && p.dashT <= 0 && G.mode === 'play' && !G.victory) hurtPlayer(b.x, b.y, 'bullet');
      if (G.mode !== 'play') return;
    }
  }
}

function updateMotes(dt) {
  const p = G.player; if (!p) return;
  for (const m of G.motes) {
    if (m.dead) continue;
    m.age += dt; m.rot += dt * 2.5;
    if (m.age < m.delay) {
      m.x += m.vx * dt; m.y += m.vy * dt;
      const damp = Math.exp(-3.0 * dt); m.vx *= damp; m.vy *= damp;
    } else {
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(600, 290 + m.age * 130);
      m.vx += (dx / d * sp - m.vx) * Math.min(1, dt * 6.5);
      m.vy += (dy / d * sp - m.vy) * Math.min(1, dt * 6.5);
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (d < 27) { m.dead = true; collectMote(m); }
    }
    if (m.age > 16) m.dead = true;
  }
}

function resolveCollisions() {
  const p = G.player; if (!p || p.dead) return;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < e.r + PLAYER_R + 2) {
      if (p.inv <= 0 && p.dashT <= 0 && !G.victory) hurtPlayer(e.x, e.y, e.type);
      if (!e.dead) {
        const nx = (e.x - p.x) / (d || 1), ny = (e.y - p.y) / (d || 1);
        e.stun = Math.max(e.stun, 0.55);
        e.vx = nx * 380; e.vy = ny * 380;
        e.x += nx * 18; e.y += ny * 18;
        if (e.type === 'eye') e.fireT = Math.max(e.fireT, 1.1);
      }
      if (G.mode !== 'play') return;
    }
  }
  const b = G.boss;
  if (b && !b.dead && b.age > 0.8) {
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < b.r + PLAYER_R - 4 && !G.victory) {
      if (p.inv <= 0 && p.dashT <= 0) hurtPlayer(b.x, b.y, 'boss');
      if (G.mode !== 'play') return;
      const nx = (p.x - b.x) / (d || 1), ny = (p.y - b.y) / (d || 1);
      p.x = b.x + nx * (b.r + PLAYER_R + 18); p.y = b.y + ny * (b.r + PLAYER_R + 18);
      clampPlayer();
    }
  }
}

function updateFx(dt) {
  G.shake *= Math.exp(-dt * 7.2); if (G.shake < 0.12) G.shake = 0;
  if (G.hurt > 0) G.hurt = Math.max(0, G.hurt - dt * 2.2);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.8);
  el.hurt.style.opacity = (G.hurt * 0.9).toFixed(3);
  el.flash.style.opacity = (G.flash * 0.8).toFixed(3);

  for (let i = G.particles.length - 1; i >= 0; i--) {
    const q = G.particles[i];
    q.life -= dt;
    if (q.life <= 0) { G.particles.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt;
    const damp = Math.exp(-(q.drag === undefined ? 2.4 : q.drag) * dt);
    q.vx *= damp; q.vy *= damp;
  }
  for (let i = G.rings.length - 1; i >= 0; i--) {
    G.rings[i].life -= dt;
    if (G.rings[i].life <= 0) G.rings.splice(i, 1);
  }
  for (let i = G.floaters.length - 1; i >= 0; i--) {
    const f = G.floaters[i];
    f.life -= dt;
    if (f.life <= 0) { G.floaters.splice(i, 1); continue; }
    f.y += f.vy * dt; f.vy *= Math.exp(-1.2 * dt);
  }
  for (let i = G.ghosts.length - 1; i >= 0; i--) {
    G.ghosts[i].life -= dt;
    if (G.ghosts[i].life <= 0) G.ghosts.splice(i, 1);
  }
}

function handleHints() {
  const f = G.hints;
  if (G.stage === 0 && G.stageIntro <= 0 && G.stageState === 'active') {
    if (!f.start && G.stageTime > 0.35) { f.start = true; showHint(COARSE ? 'Веди пальцем — искра следует за ним<span class="sep">·</span>коснись экрана — эхо' : '<kbd>WASD</kbd> или <kbd>мышь</kbd> — веди искру<span class="sep">·</span><kbd>ЛКМ</kbd> — эхо', 4.4); }
    if (!f.pulse && G.stageTime > 5.2 && G.kills === 0) { f.pulse = true; showHint(COARSE ? 'Тени рядом? Коснись экрана — эхо рассеет их.' : 'Тени рядом? <kbd>ЛКМ</kbd> или <kbd>Пробел</kbd> — эхо рассеет их.', 4.2); }
    if (!f.collect && G.kills >= 1) { f.collect = true; showHint('Золотые искры копят <em>резонанс</em>. Когда шкала полна — сверхновая.', 4.4); }
    if (!f.dash && G.stageTime > 10.5) { f.dash = true; showHint(COARSE ? 'Быстрый свайп — рывок сквозь тьму. На миг ты неуязвим.' : '<kbd>Shift</kbd> — рывок сквозь тьму. На миг ты неуязвим.', 4.0); }
  }
  if (G.stage === 1 && G.stageIntro <= 0 && G.stageTime > 1.1 && !f.eyes) { f.eyes = true; showHint(COARSE ? 'Глаза стреляют. <em>Эхо</em> гасит снаряды — или свайпни мимо.' : 'Глаза стреляют. <em>Эхо</em> гасит снаряды — или скользни мимо рывком.', 4.6); }
  if (G.stage === 2 && G.stageIntro <= 0 && G.stageTime > 2.4 && !f.boss) { f.boss = true; showHint('Подойди ближе и бей <em>эхом</em>. Рывок — твоя пауза.', 4.8); }
}

// ------------------------------------------------------------
//  Flow: stages, win, death, pause, title
// ------------------------------------------------------------
function beginAct(index) {
  if (G.mode !== 'play') return;
  if (index >= STAGES.length) return;
  const def = STAGES[index];
  G.stage = index; G.stageDef = def;
  G.stageKills = 0; G.stageTime = 0; G.stageIntro = def.intro || 1.85; G.stageState = 'active'; G.stageClearT = 0;
  G.spawnIdx = 0;
  G.queue = def.queue ? def.queue.map((q, i) => ({ t: def.spawnStart + i * def.spawnStep, type: q.type })) : [];
  G.enemies = []; G.bullets = [];
  if (def.boss) G.boss = null;
  hideBanner(); hideHint(); hideActCard();
  el.hudActNum.textContent = def.num; el.hudActName.textContent = def.name;
  el.hudCenter.classList.toggle('boss', !!def.boss);
  el.progLabel.textContent = def.boss ? 'СЕРДЦЕ ПУСТОТЫ' : 'ТЕНИ РАССЕЯНЫ';
  hudCache.fill = null; hudCache.bossFill = null; hudCache.prog = null; hudCache.bossVal = null;
  showActCard(def);
  const p = G.player;
  if (p) {
    if (index > 0) { p.inv = Math.max(p.inv, 0.8); }
  }
  audio.setMode(index === 0 ? 'act1' : index === 1 ? 'act2' : 'boss');
  if (index > 0) { G.shake = Math.max(G.shake, 6); burst(G.arena.cx, G.arena.cy, index === 2 ? C.rose : C.cyan, 30, 260, 4); }
}

function stageClear() {
  if (G.stageState !== 'active') return;
  G.stageState = 'clear'; G.stageClearT = 1.25;
  const p = G.player;
  const bonus = 150 * (G.stage + 1);
  G.score += bonus;
  const titles = [['АКТ ПРОЙДЕН', 'ЭХО УСЛЫШАНО'], ['АКТ ПРОЙДЕН', 'ТЬМА ОТСТУПАЕТ']];
  const t = titles[G.stage] || titles[0];
  showBanner(t[0], t[1], '+' + bonus + ' · свет возвращается', 1.2, false);
  hideHint();
  if (p) {
    ringFx(p.x, p.y, 20, 260, 0.9, C.gold, 3.5, 0.8);
    burst(p.x, p.y, C.gold, 34, 300, 5);
    floatText(p.x, p.y - 46, '+' + bonus, C.gold, 26, 1.3);
    if (p.hp < 3) {
      p.hp++; syncHearts(false);
      const h = el.hearts[p.hp - 1]; if (h) { h.classList.remove('pulse'); void h.offsetWidth; h.classList.add('pulse'); }
      floatText(p.x, p.y + 42, '+1 свет', C.ice, 15, 1.2);
      audio.heal();
    }
  }
  audio.stageClear();
  G.shake = Math.max(G.shake, 8);
  G.bullets = [];
  G.chainT = Math.max(G.chainT, 2.0);
}

function die() {
  if (G.mode !== 'play') return;
  const p = G.player; if (!p) return;
  p.dead = true; p.hp = 0; G.deathT = 0;
  hideHint(); hideActCard(); hideBanner();
  setMode('dying');
  audio.setMode('dead'); audio.death();
  G.shake = 32; G.flash = 0.32;
  burst(p.x, p.y, C.cyan, 54, 430, 6.5);
  burst(p.x, p.y, C.white, 34, 320, 4);
  burst(p.x, p.y, C.gold, 20, 240, 4);
  ringFx(p.x, p.y, 12, 300, 0.9, C.cyan, 4, 0.8);
  ringFx(p.x, p.y, 20, 180, 0.6, C.violet, 2, 0.6);
  G.chain = 0;
}

function startVictory() {
  if (G.victory || G.mode !== 'play') return;
  const b = G.boss; if (!b) return;
  G.victory = true; G.winT = 0; b.dead = true;
  const p = G.player;
  if (p) { p.inv = 999; p.dashT = 0; p.vx = 0; p.vy = 0; }
  G.enemies = []; G.bullets = []; G.motes = [];
  G.chain = 0; G.chainT = 0;
  G.shake = 38; G.flash = 1;
  hideHint(); hideActCard(); hideBanner();
  setMode('ending');
  audio.setMode('victory'); audio.victory();
  ringFx(b.x, b.y, 20, Math.max(G.W, G.H) * 1.05, 1.2, C.gold, 7, 0.95);
  ringFx(b.x, b.y, 12, Math.max(G.W, G.H) * 0.8, 0.95, C.pink, 4, 0.8);
  ringFx(b.x, b.y, 24, Math.max(G.W, G.H) * 0.6, 0.75, C.ice, 2.5, 0.7);
  burst(b.x, b.y, C.gold, 70, 520, 7);
  burst(b.x, b.y, C.white, 40, 430, 5);
  burst(b.x, b.y, C.pink, 40, 380, 5.5);
  burst(b.x, b.y, C.violet, 36, 320, 5);
}

function populateEnd(victory) {
  el.screenEnd.classList.toggle('death', !victory);
  if (victory) {
    el.endKicker.textContent = 'РАССВЕТ · ФИНАЛ';
    el.endTitle.textContent = 'Ты дошёл.';
    el.endLede.textContent = 'Тишина отступила. Впервые за всё время здесь — свет.';
    el.endHint.innerHTML = `Эхо звучало <b>${G.pulses}</b> ${plural(G.pulses, ['раз', 'раза', 'раз'])} · рывок — <b>${G.dashes}</b> ${plural(G.dashes, ['раз', 'раза', 'раз'])}. Тишина больше не единственная.`;
    el.btnAgain.querySelector('span').textContent = 'Пройти ещё раз';
    el.btnDownload.style.display = '';
  } else {
    el.endKicker.textContent = 'ЭХО · ПОПЫТКА';
    el.endTitle.textContent = 'Почти.';
    el.endLede.textContent = 'Искра погасла — но эхо не исчезло. Оно просто ждёт следующего касания.';
    let tip;
    if (G.stage === 2 && G.boss) tip = '<b>Тишина уже близко.</b> Подойди к ней и бей эхом — внутри кольца ты успеешь погасить снаряды.';
    else if (G.hits >= 2) tip = '<b>Совет:</b> рывок на <kbd>Shift</kbd> делает тебя неуязвимым на миг — им можно пройти сквозь тень и пулю.';
    else if (G.pulses < 3) tip = '<b>Совет:</b> держи <kbd>ЛКМ</kbd> — эхо само бьёт в такт и рассеивает всё вокруг искры.';
    else if (G.maxMult < 1.5) tip = '<b>Совет:</b> рассекай тени подряд — серия растёт, и каждая следующая искра стоит дороже.';
    else tip = '<b>Совет:</b> собирай золотые искры. Когда резонанс заполнится, сверхновая сметёт всё вокруг.';
    el.endHint.innerHTML = tip;
    el.btnAgain.querySelector('span').textContent = 'Зажечь снова';
    el.btnDownload.style.display = 'none';
  }
  el.statScore.textContent = fmtNum(G.score);
  el.statTime.textContent = fmtTime(G.runT);
  el.statCombo.textContent = '×' + G.maxMult.toFixed(1);
  el.statKills.textContent = String(G.kills);
}

function loadBest() {
  try {
    const raw = localStorage.getItem('iskra-best');
    if (raw) { const b = JSON.parse(raw); if (b && typeof b.score === 'number') G.best = b; }
  } catch (e) { /* private mode / file origins */ }
}
function recordRun(victory) {
  const prev = G.best;
  const cand = { score: G.score, time: +G.runT.toFixed(2), maxMult: +G.maxMult.toFixed(2), kills: G.kills };
  let changed = false, newBest = false;
  if (!prev) {
    if (victory || G.score > 0) { G.best = { ...cand, victories: victory ? 1 : 0 }; changed = true; newBest = true; }
  } else if (cand.score > prev.score) {
    G.best = { ...cand, victories: (prev.victories || 0) + (victory ? 1 : 0) }; changed = true; newBest = true;
  } else if (victory) {
    prev.victories = (prev.victories || 0) + 1; changed = true;
  }
  G.newBest = newBest;
  if (changed) { try { localStorage.setItem('iskra-best', JSON.stringify(G.best)); } catch (e) { /* noop */ } }
}
function syncTitleRecord() {
  const b = G.best;
  if (!b) { el.titleRecord.hidden = true; return; }
  el.titleRecord.hidden = false;
  el.recScore.textContent = fmtNum(b.score);
  el.recTime.textContent = fmtTime(b.time);
  el.recWins.textContent = b.victories ? 'рассветов: ' + b.victories : '';
}
function finalizeDate() {
  const d = new Date();
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  el.letterDate.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
}

function showDeathScreen() {
  if (G.mode !== 'dying') return;
  hideActCard(); hideBanner(); hideHint();
  recordRun(false);
  populateEnd(false);
  setMode('dead');
  showScreen('end');
  audio.setMode('dead');
}
function showWinScreen() {
  if (G.mode !== 'ending') return;
  hideActCard(); hideBanner(); hideHint();
  recordRun(true);
  populateEnd(true);
  setMode('won');
  showScreen('end');
  audio.setMode('victory');
}

function startRun() {
  if (G.mode === 'play' || G.mode === 'dying' || G.mode === 'ending') return;
  audio.ensure();
  showScreen(null);
  hideHint(); hideActCard(); hideBanner();
  el.screenEnd.classList.remove('death');
  setMode('play');
  G.time = G.time || 0;
  G.runT = 0; G.score = 0; G.chain = 0; G.chainT = 0; G.maxChain = 0; G.maxMult = 1; G.resonance = 0;
  G.kills = 0; G.pulses = 0; G.dashes = 0; G.hits = 0; G.deathT = 0; G.winT = 0; G.victory = false; G.newBest = false;
  G.shake = 0; G.hurt = 0; G.flash = 0; G.superPending = false; G.pulseBuffer = 0;
  G.enemies = []; G.bullets = []; G.motes = []; G.particles = []; G.rings = []; G.floaters = []; G.ghosts = [];
  G.boss = null; G.queue = []; G.spawnIdx = 0; G.stage = 0; G.stageKills = 0; G.stageTime = 0; G.stageIntro = 0; G.stageState = 'idle'; G.stageClearT = 0;
  G.hints = {}; G.keys.clear(); G.pointer.left = false; G.pointer.inside = false; G.touch.active = false;
  G.lastHit = null;
  G.inputMode = 'keys'; G.lastDir = { x: 1, y: 0 };
  G.hurt = 0; G.flash = 0;
  el.hurt.style.opacity = '0'; el.flash.style.opacity = '0';
  hudCache = {};
  audio.setMode('act1');
  audio.startSfx();
  const p = {
    x: G.arena.cx, y: G.arena.cy, vx: 0, vy: 0, r: PLAYER_R, hp: 3, maxHp: 3,
    inv: 0, pulseCd: 0, dashCd: 0, dashT: 0, dashDir: { x: 1, y: 0 }, dead: false
  };
  G.player = p;
  syncHearts(false);
  el.abPulse.classList.remove('ready'); el.abPulse.classList.add('cooling');
  el.abDash.classList.remove('ready'); el.abDash.classList.add('cooling');
  beginAct(0);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

function togglePause(force) {
  if (G.mode === 'play' && force !== false) {
    setMode('paused'); showScreen('pause');
    G.keys.clear(); G.pointer.left = false; G.touch.active = false; G.pulseBuffer = 0;
    audio.setMode('paused');
  } else if (G.mode === 'paused' && force !== true) {
    showScreen(null); setMode('play');
    audio.setMode(G.stage === 0 ? 'act1' : G.stage === 1 ? 'act2' : 'boss');
    G.lastResume = performance.now();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
}

function toTitle() {
  showScreen('title');
  setMode('title');
  syncTitleRecord();
  hideHint(); hideActCard(); hideBanner(); G.hintLeft = 0;
  G.player = null; G.enemies = []; G.bullets = []; G.motes = []; G.particles = []; G.rings = []; G.floaters = []; G.ghosts = []; G.boss = null;
  G.keys.clear(); G.pointer.left = false; G.touch.active = false; G.pulseBuffer = 0;
  G.hurt = 0; G.flash = 0; G.shake = 0; G.victory = false; G.hints = {};
  el.hurt.style.opacity = '0'; el.flash.style.opacity = '0';
  el.screenEnd.classList.remove('death');
  audio.setMode('title');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

// ------------------------------------------------------------
//  Main update
// ------------------------------------------------------------
function updateWorld(dt) {
  if (G.mode === 'dying') {
    G.deathT += dt;
    updateFx(dt * 0.42);
    if (G.deathT > 1.15) showDeathScreen();
    return;
  }
  if (G.mode === 'ending') {
    G.winT += dt;
    // afterglow: warm embers lift off the dissolving heart
    if (G.winT < 2.0 && G.boss && !REDUCED) {
      for (let i = 0; i < 2; i++) {
        const a = rand(TAU), r = rand(8, 95), sp = rand(35, 200);
        addParticle({
          x: G.boss.x + Math.cos(a) * r, y: G.boss.y + Math.sin(a) * r * 0.9,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(25, 95),
          life: rand(0.6, 1.6), maxLife: 1.6, size: rand(2.2, 6.4),
          color: pick([C.gold, C.warm, C.ice, C.pink, C.amber]), drag: 1.15
        });
      }
    }
    updateFx(dt * 0.8);
    if (G.winT > 2.45) showWinScreen();
    return;
  }
  if (G.mode !== 'play') return;
  const p = G.player; if (!p) return;
  G.runT += dt;

  if (G.actCardT > 0) { G.actCardT -= dt; if (G.actCardT <= 0) el.actCard.classList.remove('show'); }
  if (G.bannerT > 0) { G.bannerT -= dt; if (G.bannerT <= 0) el.banner.classList.remove('show'); }
  if (G.hintLeft > 0) { G.hintLeft -= dt; if (G.hintLeft <= 0) hideHint(); }
  if (G.stageIntro > 0) { G.stageIntro -= dt; if (G.stageIntro < 0) G.stageIntro = 0; }
  if (G.stageState === 'clear') {
    G.stageClearT -= dt;
    if (G.stageClearT <= 0) beginAct(G.stage + 1);
  }

  updatePlayer(dt);
  updatePulse(dt);
  if (G.mode !== 'play') return;

  const active = G.stageState === 'active' && G.stageIntro <= 0;
  if (active) {
    G.stageTime += dt;
    if (G.stageDef.boss) { if (!G.boss) spawnBoss(); }
    else updateSpawner();
    if (G.chain > 0) { G.chainT -= dt; if (G.chainT <= 0) { G.chain = 0; G.chainT = 0; } }
  }

  updateEnemies(dt);
  if (G.mode !== 'play') return;
  if (G.boss && !G.boss.dead) updateBoss(dt);
  if (G.mode !== 'play') return;
  updateBullets(dt);
  if (G.mode !== 'play') return;
  updateMotes(dt);
  if (G.mode !== 'play') return;
  resolveCollisions();
  if (G.mode !== 'play') return;

  G.enemies = G.enemies.filter(e => !e.dead);
  G.bullets = G.bullets.filter(b => !b.dead);
  G.motes = G.motes.filter(m => !m.dead);

  if (G.resonance >= 100 && G.stageState === 'active' && G.stageIntro <= 0 && G.actCardT <= 0.08) {
    triggerSupernova();
    if (G.mode !== 'play') return;
  }

  if (active && !G.stageDef.boss && G.spawnIdx >= G.queue.length && G.enemies.length === 0) {
    stageClear();
  }

  handleHints();
  updateFx(dt);
  syncHUD();
}

function update(dt) {
  G.time += dt;
  if (G.mode === 'play' || G.mode === 'dying' || G.mode === 'ending') updateWorld(dt);
  else if (G.mode !== 'paused') updateFx(dt);
}

let lastTs = performance.now();
function frame(ts) {
  const raw = (ts - lastTs) / 1000; lastTs = ts;
  const dt = clamp(raw, 0, 0.05);
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------
//  Input
// ------------------------------------------------------------
function onKeyDown(e) {
  const code = e.code;
  if (code === 'KeyM') {
    if (!e.repeat) toggleSound();
    return;
  }
  const moveCodes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
  const block = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  if (block.includes(code)) e.preventDefault();
  if (e.repeat) return;

  if (G.mode === 'title') {
    if (code === 'Enter' || code === 'Space') { e.preventDefault(); startRun(); }
    return;
  }
  if (G.mode === 'play') {
    if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); togglePause(); return; }
    if (code === 'ShiftLeft' || code === 'ShiftRight') { e.preventDefault(); tryDash(); return; }
    if (code === 'Space' || code === 'KeyE') { G.pulseBuffer = 0.18; }
    G.keys.add(code);
    if (moveCodes.includes(code)) { G.inputMode = 'keys'; }
    return;
  }
  if (G.mode === 'paused') {
    if (code === 'Escape' || code === 'KeyP' || code === 'Enter') { e.preventDefault(); togglePause(); }
    return;
  }
  if (G.mode === 'dead' || G.mode === 'won') {
    if (code === 'Enter' || code === 'KeyR') { e.preventDefault(); startRun(); }
    else if (code === 'Escape') { e.preventDefault(); toTitle(); }
    return;
  }
}
function onKeyUp(e) {
  G.keys.delete(e.code);
}
function onPointerMove(e) {
  const pt = e.pointerType || 'mouse';
  if (pt === 'touch') {
    G.pointer.type = 'touch'; G.pointer.inside = true;
    if (G.touch.active && e.pointerId === G.touch.id) {
      G.touch.x = e.clientX; G.touch.y = e.clientY;
      if (Math.hypot(e.clientX - G.touch.x0, e.clientY - G.touch.y0) > 14) G.touch.moved = true;
      G.pointer.x = e.clientX; G.pointer.y = e.clientY;
      if (G.mode === 'play') G.inputMode = 'mouse';
    }
    return;
  }
  if (e.target && e.target.closest && e.target.closest('button')) return;
  G.pointer.x = e.clientX; G.pointer.y = e.clientY; G.pointer.inside = true; G.pointer.type = 'mouse';
  if (G.mode === 'play') G.inputMode = 'mouse';
}
function onPointerDown(e) {
  audio.ensure();
  const pt = e.pointerType || 'mouse';
  const onButton = e.target && e.target.closest && e.target.closest('button');
  if (G.mode === 'title') {
    if (onButton) return;
    if (pt === 'mouse' && e.button === 0) titleTouch(e.clientX, e.clientY);
    return;
  }
  if (G.mode !== 'play') return;
  if (onButton) return;
  e.preventDefault();
  if (pt === 'touch') {
    G.touch.active = true; G.touch.id = e.pointerId; G.touch.x0 = e.clientX; G.touch.y0 = e.clientY; G.touch.x = e.clientX; G.touch.y = e.clientY; G.touch.t0 = performance.now(); G.touch.moved = false;
    G.pointer.x = e.clientX; G.pointer.y = e.clientY; G.pointer.inside = true; G.pointer.type = 'touch'; G.inputMode = 'mouse';
    return;
  }
  G.pointer.x = e.clientX; G.pointer.y = e.clientY; G.pointer.inside = true; G.pointer.type = 'mouse'; G.inputMode = 'mouse';
  if (e.button === 0) { G.pointer.left = true; G.pulseBuffer = 0.18; }
  else if (e.button === 2) { tryDash(); }
}
function onPointerUp(e) {
  const pt = e.pointerType || 'mouse';
  if (pt === 'touch' && G.touch.active && e.pointerId === G.touch.id) {
    G.touch.active = false;
    if (G.mode === 'play') {
      const tm = performance.now() - G.touch.t0;
      const d = Math.hypot(e.clientX - G.touch.x0, e.clientY - G.touch.y0);
      if (!G.touch.moved && tm < 420) { G.pulseBuffer = 0.18; }
      else if (d > 48 && tm < 320) { tryDash((e.clientX - G.touch.x0) / d, (e.clientY - G.touch.y0) / d); }
    }
    return;
  }
  if (e.button === 0 || e.pointerType === 'mouse' && e.buttons === 0) { G.pointer.left = false; }
}
function onPointerCancel() { G.touch.active = false; G.pointer.left = false; }

function titleTouch(x, y) {
  const sp = sparkPoint();
  ringFx(sp.x, sp.y, 30, 280, 0.8, C.cyan, 2.5, 0.65);
  ringFx(sp.x, sp.y, 16, 170, 0.6, C.violet, 2, 0.5);
  burst(sp.x, sp.y, C.cyan, 16, 190, 3.5);
  burst(sp.x, sp.y, C.gold, 6, 130, 2.6);
  audio.setMode('title');
  audio.spark();
}

function toggleSound() {
  audio.ensure();
  audio.setMuted(!audio.muted);
  syncSoundBtn();
  toast(audio.muted ? 'Звук выключен' : 'Звук включён', 1.4);
  if (!audio.muted) audio.ui();
}
function syncSoundBtn() {
  el.soundBtn.classList.toggle('muted', audio.muted);
  el.soundBtn.setAttribute('aria-label', audio.muted ? 'Включить звук' : 'Выключить звук');
  el.soundBtn.title = audio.muted ? 'Включить звук (M)' : 'Выключить звук (M)';
}
function applyCoarseCopy() {
  if (!COARSE) return;
  const how = $$('.how-item');
  const tips = [['палец', 'веди искру'], ['касание', 'отпусти эхо'], ['свайп', 'скользни сквозь тьму']];
  how.forEach((item, i) => {
    if (i < tips.length) {
      const k = item.querySelector('kbd'), s = item.querySelector('span');
      if (k) k.textContent = tips[i][0];
      if (s) s.textContent = tips[i][1];
    } else item.style.display = 'none';
  });
  const cards = $$('.help-card');
  const helps = [
    ['палец', 'Движение', 'Веди пальцем — искра следует за ним.'],
    ['касание', 'Эхо', 'Коснись экрана — эхо рассеет всё рядом, погасит снаряды и достанет Тишину.'],
    ['свайп', 'Рывок', 'Быстрый свайп — бросок сквозь тьму. В этот миг ты неуязвим.'],
    ['искры', 'Резонанс', 'Собирай золотые искры. Когда шкала заполнится, мир накроет сверхновая.']
  ];
  cards.forEach((c, i) => {
    if (!helps[i]) return;
    const k = c.querySelector('kbd'), b = c.querySelector('b'), p = c.querySelector('p');
    if (k) k.textContent = helps[i][0];
    if (b) b.textContent = helps[i][1];
    if (p) p.textContent = helps[i][2];
  });
}

// ------------------------------------------------------------
//  Postcard (victory keepsake)
// ------------------------------------------------------------
async function savePostcard() {
  if (!G.victory) return;
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const W = 1600, H = 1000;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    // background
    const bg = x.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#060815'); bg.addColorStop(0.52, '#121236'); bg.addColorStop(1, '#34172f');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    // warm sunrise
    let g = x.createRadialGradient(W * 0.78, H * 1.12, 0, W * 0.78, H * 1.12, H * 1.05);
    g.addColorStop(0, 'rgba(255,186,120,.75)'); g.addColorStop(0.35, 'rgba(255,110,150,.32)'); g.addColorStop(1, 'rgba(255,110,150,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    let g2 = x.createRadialGradient(W * 0.25, H * 0.1, 0, W * 0.25, H * 0.1, H * 0.95);
    g2.addColorStop(0, 'rgba(86,72,220,.35)'); g2.addColorStop(1, 'rgba(86,72,220,0)');
    x.fillStyle = g2; x.fillRect(0, 0, W, H);
    // stars
    let seed = 4242;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 240; i++) {
      const sx = rnd() * W, sy = rnd() * H, sr = 0.5 + rnd() * 1.9;
      x.fillStyle = `rgba(${rnd() < 0.3 ? '198,250,255' : '255,255,255'},${0.12 + rnd() * 0.55})`;
      x.beginPath(); x.arc(sx, sy, sr, 0, TAU); x.fill();
    }
    // decorative sunrise rings on the right
    x.save(); x.translate(W * 0.79, H * 0.54);
    for (let i = 0; i < 7; i++) {
      const rr = 110 + i * 48;
      x.strokeStyle = i === 2 ? 'rgba(255,211,122,.5)' : `rgba(255,190,170,${0.26 - i * 0.024})`;
      x.lineWidth = i === 2 ? 2 : 1.2;
      if (i === 4 || i === 6) x.setLineDash([3, 12]); else x.setLineDash([]);
      x.beginPath(); x.arc(0, 0, rr, 0, TAU); x.stroke();
    }
    x.setLineDash([]);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.399, rr = 70 + (i % 6) * 52;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr * 0.72;
      x.fillStyle = i % 5 === 0 ? 'rgba(255,211,122,.9)' : 'rgba(198,250,255,.8)';
      x.beginPath(); x.arc(px, py, 1.5 + (i % 3), 0, TAU); x.fill();
    }
    const sun = x.createRadialGradient(0, 0, 0, 0, 0, 96);
    sun.addColorStop(0, 'rgba(255,255,255,1)'); sun.addColorStop(0.35, 'rgba(255,235,205,.95)'); sun.addColorStop(0.72, 'rgba(255,180,130,.5)'); sun.addColorStop(1, 'rgba(255,180,130,0)');
    x.fillStyle = sun; x.beginPath(); x.arc(0, 0, 96, 0, TAU); x.fill();
    x.restore();
    // header
    x.fillStyle = 'rgba(255,255,255,.86)';
    x.font = '600 22px Unbounded, "Segoe UI", sans-serif';
    x.fillText('ИСКРА', 105, 102);
    x.fillStyle = 'rgba(232,236,255,.42)';
    x.font = '700 13px Manrope, "Segoe UI", sans-serif';
    x.fillText('ОПЫТ 001  ·  ПЕРВОЕ ЗНАКОМСТВО', 234, 101);
    x.textAlign = 'right';
    x.fillText('РАССВЕТ', W - 105, 101);
    x.textAlign = 'left';
    // headline
    x.fillStyle = 'rgba(255,211,122,.95)';
    x.font = '700 15px Manrope, "Segoe UI", sans-serif';
    x.fillText('Л И Ч Н Ы Й   С Л Е Д   ·   Ф И Н А Л', 108, 292);
    const titleGrad = x.createLinearGradient(100, 300, 1010, 500);
    titleGrad.addColorStop(0, '#ffffff'); titleGrad.addColorStop(0.48, '#fff0d8'); titleGrad.addColorStop(0.78, '#ffc0da'); titleGrad.addColorStop(1, '#c8ceff');
    x.fillStyle = titleGrad;
    x.font = '600 142px Unbounded, "Segoe UI", sans-serif';
    x.fillText('Ты дошёл.', 100, 462);
    // quote
    x.fillStyle = 'rgba(244,245,255,.86)';
    x.font = '500 32px Manrope, "Segoe UI", sans-serif';
    x.fillText('Правил никто не знал. Но каждое касание —', 108, 562);
    x.fillText('и тьма расступалась.', 108, 610);
    x.fillStyle = 'rgba(198,250,255,.85)';
    x.font = '500 24px Manrope, "Segoe UI", sans-serif';
    x.fillText('Ты — мой первый пилот. И это уже не изменить.', 108, 674);
    // stats
    const stats = [
      ['СЧЁТ', fmtNum(G.score)],
      ['ВРЕМЯ', fmtTime(G.runT)],
      ['ЛУЧШАЯ СЕРИЯ', '×' + G.maxMult.toFixed(1)],
      ['ТЕНЕЙ РАССЕЯНО', String(G.kills)]
    ];
    const startX = 108, colW = 248, baseY = 838;
    x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(108, 752); x.lineTo(1092, 752); x.stroke();
    for (let i = 0; i < stats.length; i++) {
      const sx = startX + i * colW;
      x.fillStyle = 'rgba(231,234,255,.48)';
      x.font = '700 12px Manrope, "Segoe UI", sans-serif';
      x.fillText(stats[i][0], sx, baseY - 48);
      x.fillStyle = '#ffffff';
      x.font = '500 32px Unbounded, "Segoe UI", sans-serif';
      x.fillText(stats[i][1], sx, baseY);
    }
    // footer
    x.fillStyle = 'rgba(231,234,255,.38)';
    x.font = '600 13px Manrope, "Segoe UI", sans-serif';
    x.fillText('ИСКРА  ·  ИСТОРИЯ ОДНОГО КАСАНИЯ', 108, H - 56);
    x.textAlign = 'right';
    x.fillText('— ИСКРА', W - 105, H - 56);
    x.textAlign = 'left';
    // download
    cv.toBlob(blob => {
      if (!blob) { toast('Не получилось сохранить открытку', 2.2); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'iskra-rassvet.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Открытка сохранена ✓', 2.0);
    }, 'image/png');
  } catch (err) {
    console.warn('postcard failed', err);
    toast('Не получилось сохранить открытку', 2.2);
  }
}

// ------------------------------------------------------------
//  Wire up
// ------------------------------------------------------------
el.btnStart.addEventListener('click', () => { audio.ui(); startRun(); });
el.btnResume.addEventListener('click', () => { audio.ui(); togglePause(); });
el.btnRestart.addEventListener('click', () => { audio.ui(); startRun(); });
el.btnHome.addEventListener('click', () => { audio.ui(); toTitle(); });
el.btnAgain.addEventListener('click', () => { audio.ui(); startRun(); });
el.btnTitle2.addEventListener('click', () => { audio.ui(); toTitle(); });
el.btnDownload.addEventListener('click', () => { audio.ui(); savePostcard(); });
el.soundBtn.addEventListener('click', e => { e.stopPropagation(); toggleSound(); });
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerCancel);
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('resize', () => { resize(); });
window.addEventListener('blur', () => { G.keys.clear(); G.pointer.left = false; G.touch.active = false; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.mode === 'play') togglePause(true);
});

syncSoundBtn();
finalizeDate();
applyCoarseCopy();
loadBest();
syncTitleRecord();
resize();
showScreen('title');
el.screenTitle.classList.add('show');

// A tiny public keyhole for the curious (and for automated tests)
window.ISKRA = {
  get state() { return G.mode; },
  snapshot() {
    return {
      mode: G.mode, stage: G.stage, stageState: G.stageState, stageTime: +G.stageTime.toFixed(2), stageIntro: +G.stageIntro.toFixed(2),
      stageKills: G.stageKills, spawnIdx: G.spawnIdx, enemies: G.enemies.length, bullets: G.bullets.length, motes: G.motes.length,
      score: G.score, chain: G.chain, maxMult: +G.maxMult.toFixed(2), resonance: Math.round(G.resonance), kills: G.kills,
      pulses: G.pulses, dashes: G.dashes, hits: G.hits, runT: +G.runT.toFixed(1), winT: +G.winT.toFixed(2),
      lastHit: G.lastHit || null,
      hp: G.player ? G.player.hp : null,
      player: G.player ? { x: +G.player.x.toFixed(1), y: +G.player.y.toFixed(1), inv: +G.player.inv.toFixed(2), dashT: +G.player.dashT.toFixed(2), pulseCd: +G.player.pulseCd.toFixed(2), dashCd: +G.player.dashCd.toFixed(2) } : null,
      boss: G.boss ? { hp: G.boss.hp, max: G.boss.maxHp, dead: G.boss.dead, age: +G.boss.age.toFixed(2), enraged: G.boss.enraged, x: +G.boss.x.toFixed(1), y: +G.boss.y.toFixed(1) } : null,
      particles: G.particles.length, rings: G.rings.length, arena: { x: G.arena.x, y: G.arena.y, w: G.arena.w, h: G.arena.h }
    };
  },
  start: startRun, title: toTitle, pause: togglePause, savePostcard,
  audioInfo: () => ({ state: audio.ctx ? audio.ctx.state : 'none', mode: audio.mode, muted: audio.muted, step: audio.step }),
  _g: G, _debug: { beginAct, stageClear, startVictory, damageBoss, doPulse, hurtPlayer, triggerSupernova, spawnEnemy, spawnBoss, showWinScreen, showDeathScreen, tryDash }
};

requestAnimationFrame(frame);
})();
