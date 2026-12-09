import { EQUIP } from '../sim/equipment';
import type { Snapshot } from '../sim/snapshot';

// Procedural sound effects and continuous physics-driven WebAudio foley (no assets).
let ctx: AudioContext | null = null;
let enabled = true;

interface FoleyRig {
  master: GainNode;
  fizzGain: GainNode;
  boilGain: GainNode;
  burnerGain: GainNode;
  pumpGain: GainNode;
  pumpOsc: OscillatorNode;
  pumpFilter: BiquadFilterNode;
  arcGain: GainNode;
}
let foley: FoleyRig | null = null;

export interface AudioTelemetry {
  fizz: number;
  boil: number;
  burner: number;
  pump: number;
  pumpPitch: number;
  arc: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Computes normalized continuous foley channel levels from the current world snapshot. */
export function audioTelemetry(snap: Snapshot): AudioTelemetry {
  if (snap.paused) return { fizz: 0, boil: 0, burner: 0, pump: 0, pumpPitch: 0, arc: 0 };

  let totalBubbles = 0;
  let totalFizz = 0;
  let boilingCount = 0;
  let totalVapour = 0;
  let maxBurner = 0;
  let hasFlames = false;
  let activePumps = 0;
  let minPressure = 1;
  let anyArcing = false;

  for (const o of snap.objects) {
    const def = EQUIP.get(o.type);
    if (!def) continue;
    totalBubbles += Math.max(0, o.bubbles ?? 0);
    totalFizz += Math.max(0, o.fizz ?? 0);
    if (o.boiling) boilingCount++;
    totalVapour += Math.max(0, o.vapour ?? 0);
    if (def.kind === 'burner' && o.on && (o.level ?? 0) > 0) maxBurner = Math.max(maxBurner, o.level ?? 0);
    if (o.flames?.length || o.burning) hasFlames = true;
    if ((def.kind === 'pump' || def.kind === 'peristaltic') && o.on) activePumps++;
    if (o.P !== undefined) minPressure = Math.min(minPressure, o.P);
    if (o.chP !== undefined) minPressure = Math.min(minPressure, o.chP);
    if (o.arcing || o.arc) anyArcing = true;
  }

  let fireCells = 0;
  for (let i = 0; i < snap.grid.fire.length; i++) if (snap.grid.fire[i] > 10) fireCells++;

  return {
    fizz: clamp01(Math.sqrt(totalBubbles * 4 + totalFizz * 2)),
    boil: clamp01(boilingCount * 0.45 + Math.sqrt(totalVapour * 15) * 0.55),
    burner: clamp01(maxBurner * 0.8 + (fireCells > 0 ? Math.min(1, fireCells / 30) * 0.6 : 0) + (hasFlames ? 0.35 : 0)),
    pump: clamp01(activePumps * 0.65),
    pumpPitch: clamp01(1 - minPressure),
    arc: anyArcing ? 1 : 0,
  };
}

export function setSound(on: boolean) {
  enabled = on;
  if (!on && foley && ctx) {
    const t = ctx.currentTime;
    foley.master.gain.setTargetAtTime(0, t, 0.05);
  }
}

export function soundOn() {
  return enabled;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state !== 'running') {
    void ctx.resume().catch(() => {});
    return null;
  }
  return ctx;
}

function ensureFoley(a: AudioContext): FoleyRig {
  if (foley) return foley;
  const master = a.createGain();
  master.gain.value = 0.3;
  master.connect(a.destination);

  // Looping 2s pink-ish noise buffer shared by fizz, boil, and burner channels.
  const len = Math.floor(a.sampleRate * 2);
  const loopBuf = a.createBuffer(1, len, a.sampleRate);
  const d = loopBuf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    lp = lp * 0.82 + w * 0.18;
    d[i] = w * 0.5 + lp * 0.5;
  }
  const src = a.createBufferSource();
  src.buffer = loopBuf;
  src.loop = true;

  const fizzFilter = a.createBiquadFilter();
  fizzFilter.type = 'bandpass';
  fizzFilter.frequency.value = 5400;
  fizzFilter.Q.value = 2.4;
  const fizzGain = a.createGain();
  fizzGain.gain.value = 0;
  src.connect(fizzFilter);
  fizzFilter.connect(fizzGain);
  fizzGain.connect(master);

  const boilFilter = a.createBiquadFilter();
  boilFilter.type = 'lowpass';
  boilFilter.frequency.value = 340;
  boilFilter.Q.value = 2.0;
  const boilGain = a.createGain();
  boilGain.gain.value = 0;
  src.connect(boilFilter);
  boilFilter.connect(boilGain);
  boilGain.connect(master);

  const burnerFilter = a.createBiquadFilter();
  burnerFilter.type = 'bandpass';
  burnerFilter.frequency.value = 560;
  burnerFilter.Q.value = 0.9;
  const burnerGain = a.createGain();
  burnerGain.gain.value = 0;
  src.connect(burnerFilter);
  burnerFilter.connect(burnerGain);
  burnerGain.connect(master);

  const pumpOsc = a.createOscillator();
  pumpOsc.type = 'triangle';
  pumpOsc.frequency.value = 54;
  const pumpFilter = a.createBiquadFilter();
  pumpFilter.type = 'lowpass';
  pumpFilter.frequency.value = 180;
  const pumpGain = a.createGain();
  pumpGain.gain.value = 0;
  pumpOsc.connect(pumpFilter);
  pumpFilter.connect(pumpGain);
  pumpGain.connect(master);

  const arcOsc = a.createOscillator();
  arcOsc.type = 'sawtooth';
  arcOsc.frequency.value = 120;
  const arcFilter = a.createBiquadFilter();
  arcFilter.type = 'bandpass';
  arcFilter.frequency.value = 1400;
  arcFilter.Q.value = 1.6;
  const arcGain = a.createGain();
  arcGain.gain.value = 0;
  arcOsc.connect(arcFilter);
  arcFilter.connect(arcGain);
  arcGain.connect(master);

  src.start();
  pumpOsc.start();
  arcOsc.start();

  foley = { master, fizzGain, boilGain, burnerGain, pumpGain, pumpOsc, pumpFilter, arcGain };
  return foley;
}

/** Updates continuous procedural WebAudio foley channels from the latest simulation snapshot. */
export function updateAudio(snap: Snapshot): void {
  const a = ac();
  if (!a) return;
  const rig = ensureFoley(a);
  const t = a.currentTime;
  const tel = audioTelemetry(snap);

  rig.master.gain.setTargetAtTime(enabled ? 0.3 : 0, t, 0.06);
  rig.fizzGain.gain.setTargetAtTime(tel.fizz * 0.16, t, 0.08);
  rig.boilGain.gain.setTargetAtTime(tel.boil * 0.24, t, 0.08);
  rig.burnerGain.gain.setTargetAtTime(tel.burner * 0.18, t, 0.08);
  rig.pumpGain.gain.setTargetAtTime(tel.pump * 0.14, t, 0.08);
  rig.pumpOsc.frequency.setTargetAtTime(52 + tel.pumpPitch * 36, t, 0.08);
  rig.pumpFilter.frequency.setTargetAtTime(160 + tel.pumpPitch * 220, t, 0.08);
  rig.arcGain.gain.setTargetAtTime(tel.arc * 0.18, t, 0.05);
}

function noise(a: AudioContext, dur: number): AudioBufferSourceNode {
  const buf = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * dur)), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  const s = a.createBufferSource();
  s.buffer = buf;
  return s;
}

const SOUND_KINDS = new Set(['click', 'explosion', 'detonation', 'steam', 'whoomp', 'pop', 'stopper', 'crack', 'implosion', 'melt', 'spatter', 'bump', 'violent']);

export function play(kind: string) {
  if (!SOUND_KINDS.has(kind)) return;
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const g = a.createGain();
  g.connect(a.destination);
  const f = a.createBiquadFilter();
  f.connect(g);
  if (kind === 'click') {
    const n = noise(a, 0.012);
    f.type = 'highpass';
    f.frequency.setValueAtTime(1800, t);
    g.gain.setValueAtTime(0.25, t);
    n.connect(f);
    n.start(t);
  } else if (kind === 'explosion' || kind === 'detonation' || kind === 'steam' || kind === 'whoomp') {
    const boom = kind === 'explosion' || kind === 'detonation';
    const n = noise(a, kind === 'detonation' ? 1.8 : boom ? 1.2 : 0.7);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(kind === 'detonation' ? 2500 : boom ? 900 : 1400, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.8);
    g.gain.setValueAtTime(kind === 'detonation' ? 1 : boom ? 0.9 : 0.45, t);
    n.connect(f);
    n.start(t);
  } else if (kind === 'pop' || kind === 'stopper') {
    const o = a.createOscillator();
    o.frequency.setValueAtTime(kind === 'pop' ? 900 : 420, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.12);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.2);
  } else if (kind === 'crack' || kind === 'implosion' || kind === 'melt') {
    const n = noise(a, 0.15);
    f.type = 'highpass';
    f.frequency.value = 2500;
    g.gain.value = 0.4;
    n.connect(f);
    n.start(t);
  } else if (kind === 'spatter' || kind === 'bump' || kind === 'violent') {
    const n = noise(a, 0.35);
    f.type = 'bandpass';
    f.frequency.value = 3000;
    g.gain.value = 0.25;
    n.connect(f);
    n.start(t);
  }
}
