/// <reference lib="webworker" />
import { buildSnapshot } from './snapshot';
import { applyCommand, cloneWorld, createWorld, spawn, stepWorld, type Command, type World } from './world';

export type ToWorker =
  | { type: 'cmd'; cmd: Command }
  | { type: 'speed'; value: number }
  | { type: 'pause'; value: boolean }
  | { type: 'select'; id: number | null }
  | { type: 'rewind'; index: number }
  | { type: 'resume' }
  | { type: 'ack' };

let world: World = createWorld();
let speed = 1;
let paused = false;
let selected: number | null = null;
const history: World[] = [];
let rewindIndex: number | null = null;
let lastSnap = 0;
let lastHist = 0;
let awaitingAck = false;
let effectiveSpeed = 1;

function starterScene(w: World) {
  const plate = spawn(w, 'hotplate', -260, 120);
  void plate;
  const beaker = spawn(w, 'beaker250', -260, 70);
  applyCommand(w, { type: 'reagent', preset: 'water', amount: 150, target: beaker.id, x: 0, y: 0 });
  applyCommand(w, { type: 'drop', id: beaker.id });
  spawn(w, 'burner', 60, 120, { on: false, level: 0.7 });
  const tube = spawn(w, 'testtube', 60, -60);
  void tube;
  applyCommand(w, { type: 'reagent', preset: 'hcl_1m', amount: 250, target: null, x: 300, y: 40 });
  applyCommand(w, { type: 'reagent', preset: 'Zn', amount: 50, target: null, x: 420, y: 60 });
  spawn(w, 'erlenmeyer250', 560, 120);
}
starterScene(world);

const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.type) {
    case 'cmd':
      if (rewindIndex !== null) resumeFromRewind();
      applyCommand(world, m.cmd);
      break;
    case 'speed':
      speed = m.value;
      break;
    case 'pause':
      paused = m.value;
      break;
    case 'select':
      selected = m.id;
      break;
    case 'rewind':
      if (!history.length) break;
      rewindIndex = Math.max(0, Math.min(history.length - 1, m.index));
      world = cloneWorld(history[rewindIndex]);
      paused = true;
      break;
    case 'resume':
      resumeFromRewind();
      paused = false;
      break;
    case 'ack':
      awaitingAck = false;
      break;
  }
};

function resumeFromRewind() {
  if (rewindIndex === null) return;
  history.splice(rewindIndex + 1);
  rewindIndex = null;
}

let last = performance.now();
function tick() {
  const now = performance.now();
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused && rewindIndex === null) {
    const h = speed <= 1 ? 1 / 60 : speed <= 10 ? 1 / 30 : 1 / 10;
    let simDt = real * speed;
    const start = performance.now();
    let done = 0;
    while (simDt > 1e-9) {
      const step = Math.min(h, simDt);
      stepWorld(world, step);
      simDt -= step;
      done += step;
      if (performance.now() - start > 11) break; // stay responsive; the sim runs slower than asked
    }
    effectiveSpeed = effectiveSpeed * 0.9 + (real > 0 ? done / real : speed) * 0.1;
    if (now - lastHist > 500) {
      history.push(cloneWorld(world));
      if (history.length > 120) history.shift();
      lastHist = now;
    }
  }
  if (!awaitingAck && now - lastSnap > 15) {
    const snap = buildSnapshot(world, selected, paused ? 0 : effectiveSpeed, paused, { count: history.length, index: rewindIndex });
    awaitingAck = true;
    lastSnap = now;
    post({ type: 'snapshot', snap }, [snap.grid.img.buffer, snap.grid.fire.buffer]);
  }
  setTimeout(tick, 8);
}
tick();
