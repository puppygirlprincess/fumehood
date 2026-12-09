import { Renderer } from './render/renderer';
import { containerDef, EQUIP } from './sim/equipment';
import type { ObjView, Snapshot } from './sim/snapshot';
import type { Command, SimEvent } from './sim/world';
import type { ToWorker } from './sim/worker';
import { play, setSound, soundOn, updateAudio } from './ui/audio';
import { Inspector } from './ui/inspector';
import { esc, setupSidebar, type DragItem } from './ui/sidebar';
import { toWorld, type Pt } from './sim/geometry';

const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
const post = (m: ToWorker) => worker.postMessage(m);
worker.onerror = (e) => console.error('worker error', e.message, e.filename, e.lineno);
const send = (cmd: Command) => post({ type: 'cmd', cmd });

const canvas = document.getElementById('view') as HTMLCanvasElement;
const fxCanvas = document.getElementById('fx') as HTMLCanvasElement | null;
const renderer = new Renderer(canvas, fxCanvas ?? undefined);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

let snap: Snapshot | null = null;
let selected: number | null = null;
let hover: number | null = null;
const seenEvents = new Set<number>();
let firstSnap = true;

const inspector = new Inspector(send, () => select(null));

function select(id: number | null) {
  selected = id;
  post({ type: 'select', id });
  if (id === null) inspector.update(null, null, 0);
}

worker.onmessage = (e: MessageEvent<{ type: 'snapshot'; snap: Snapshot }>) => {
  if (e.data.type !== 'snapshot') return;
  snap = e.data.snap;
  post({ type: 'ack' });
  handleEvents(snap.events, snap.time);
  updateAudio(snap);
  updateFlirHud();
  for (const o of snap.objects) if (o.newCounts) for (let i = 0; i < Math.min(o.newCounts, 4); i++) setTimeout(() => play('click'), i * 18);
  updateTopbar();
  if (selected !== null) {
    const o = snap.objects.find((q) => q.id === selected) ?? null;
    if (!o) select(null);
    else inspector.update(applyLocalDrag(o), snap.detail, snap.time);
  }
};

// ───────── Render loop ─────────
let lastFrame = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (snap) {
    const view: Snapshot = drag ? { ...snap, objects: snap.objects.map(applyLocalDrag) } : snap;
    renderer.draw(view, selected, hover, dt);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ───────── Dragging objects on the canvas ─────────
interface Drag {
  id: number;
  dx: number;
  dy: number;
  x: number;
  y: number;
  angle: number;
  moved: boolean;
  startX: number;
  startY: number;
  /** Dragging one end of a tube. */
  end?: 0 | 1;
  ox?: number;
  oy?: number;
}
let drag: Drag | null = null;
let pan: { sx: number; sy: number; cx: number; cy: number; moved: boolean } | null = null;

/** Show the dragged object where the pointer is, without waiting for the worker. */
function applyLocalDrag(o: ObjView): ObjView {
  if (!drag || !snap) return o;
  if (o.id !== drag.id) return o;
  if (o.ends) {
    const e = [...o.ends] as [number, number, number, number];
    if (drag.end !== undefined) {
      e[drag.end * 2] = drag.x;
      e[drag.end * 2 + 1] = drag.y;
    } else {
      const dx = drag.x - (drag.ox ?? o.x);
      const dy = drag.y - (drag.oy ?? o.y);
      for (const k of [0, 1] as const) if (!o.linked?.[k]) {
        e[k * 2] += dx;
        e[k * 2 + 1] += dy;
      }
    }
    return { ...o, ends: e };
  }
  return { ...o, x: drag.x, y: drag.y, angle: drag.angle };
}

canvas.addEventListener('pointerdown', (e) => {
  if (!snap) return;
  closePopover();
  const p = renderer.screenToWorld(e.clientX, e.clientY);
  const hit = renderer.hitTest(snap, p);
  canvas.setPointerCapture(e.pointerId);
  const end = hit?.ends ? renderer.tubeEndAt(hit, p) : null;
  if (hit && e.button === 0 && hit.ends && end !== null) {
    const ex = hit.ends[end * 2];
    const ey = hit.ends[end * 2 + 1];
    drag = { id: hit.id, dx: p[0] - ex, dy: p[1] - ey, x: ex, y: ey, angle: 0, moved: false, startX: e.clientX, startY: e.clientY, end };
    renderer.showPorts = true;
    canvas.style.cursor = 'grabbing';
  } else if (hit && e.button === 0) {
    drag = { ox: hit.x, oy: hit.y, id: hit.id, dx: p[0] - hit.x, dy: p[1] - hit.y, x: hit.x, y: hit.y, angle: hit.angle, moved: false, startX: e.clientX, startY: e.clientY };
    send({ type: 'grab', id: hit.id });
    canvas.style.cursor = 'grabbing';
  } else {
    pan = { sx: e.clientX, sy: e.clientY, cx: renderer.cam.x, cy: renderer.cam.y, moved: false };
    canvas.style.cursor = 'move';
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!snap) return;
  const p = renderer.screenToWorld(e.clientX, e.clientY);
  if (drag) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) drag.moved = true;
    drag.x = p[0] - drag.dx;
    drag.y = p[1] - drag.dy;
    if (drag.end !== undefined) send({ type: 'tubeEnd', id: drag.id, end: drag.end, x: drag.x, y: drag.y });
    else send({ type: 'move', id: drag.id, x: drag.x, y: drag.y, angle: drag.angle });
    return;
  }
  if (pan) {
    if (Math.hypot(e.clientX - pan.sx, e.clientY - pan.sy) > 3) pan.moved = true;
    renderer.cam.x = pan.cx - (e.clientX - pan.sx) / renderer.cam.zoom;
    renderer.cam.y = pan.cy - (e.clientY - pan.sy) / renderer.cam.zoom;
    return;
  }
  const hit = renderer.hitTest(snap, p);
  hover = hit?.id ?? null;
  canvas.style.cursor = hit ? 'grab' : 'default';
  updateFlirHud();
});

canvas.addEventListener('pointerup', (e) => {
  if (drag) {
    const d = drag;
    drag = null;
    renderer.showPorts = false;
    if (d.end !== undefined) {
      if (d.moved) {
        send({ type: 'tubeEnd', id: d.id, end: d.end, x: d.x, y: d.y });
        send({ type: 'dropEnd', id: d.id, end: d.end });
      } else select(d.id);
    } else {
      send({ type: 'move', id: d.id, x: d.x, y: d.y, angle: d.angle });
      send({ type: 'drop', id: d.id });
      if (!d.moved) select(d.id);
    }
  } else if (pan) {
    if (!pan.moved) select(null);
    pan = null;
  }
  canvas.style.cursor = 'default';
  canvas.releasePointerCapture(e.pointerId);
});

canvas.addEventListener('dblclick', () => {
  if (!snap || hover === null) return;
  const o = snap.objects.find((q) => q.id === hover);
  if (o) send({ type: 'move', id: o.id, x: o.x, y: o.y, angle: 0 });
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (drag && drag.end !== undefined) return;
    if (drag) {
      drag.angle += Math.sign(e.deltaY) * 0.09;
      send({ type: 'move', id: drag.id, x: drag.x, y: drag.y, angle: drag.angle });
      return;
    }
    const before = renderer.screenToWorld(e.clientX, e.clientY);
    const z = renderer.cam.zoom * Math.exp(-e.deltaY * 0.0015);
    renderer.cam.zoom = Math.max(0.3, Math.min(5, z));
    const after = renderer.screenToWorld(e.clientX, e.clientY);
    renderer.cam.x += before[0] - after[0];
    renderer.cam.y += before[1] - after[1];
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') {
    if (e.key === 'Escape') (e.target as HTMLElement).blur();
    return;
  }
  const target = drag?.id ?? selected;
  const o = target !== null && snap ? snap.objects.find((q) => q.id === target) : undefined;
  if (e.key === ' ') {
    e.preventDefault();
    togglePause();
  } else if ((e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') && o) {
    const d = e.key.toLowerCase() === 'q' ? -0.12 : 0.12;
    if (drag) {
      drag.angle += d;
      send({ type: 'move', id: drag.id, x: drag.x, y: drag.y, angle: drag.angle });
    } else send({ type: 'move', id: o.id, x: o.x, y: o.y, angle: o.angle + d });
  } else if ((e.key === 'r' || e.key === 'R') && o) {
    send({ type: 'move', id: o.id, x: o.x, y: o.y, angle: 0 });
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null) {
    send({ type: 'remove', id: selected });
    select(null);
  } else if (e.key === 'Escape') {
    closePopover();
    closePanels();
    select(null);
  } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
    setSpeed([1, 10, 100, 1000][Number(e.key) - 1]);
  } else if (e.key === 'd' || e.key === 'D') {
    toggleLights();
  } else if (e.key === 't' || e.key === 'T') {
    setVision(renderer.vision === 'thermal' ? 'normal' : 'thermal');
  } else if (e.key === 'x' || e.key === 'X') {
    toggleRadiation();
  }
});

// ───────── Dragging from the sidebar ─────────
const ghost = document.getElementById('ghost')!;
setupSidebar((item, e) => {
  ghost.textContent = item.kind === 'preset' ? item.preset.name : item.kind === 'equip' ? item.def.name : item.name;
  ghost.hidden = false;
  ghost.style.left = `${e.clientX}px`;
  ghost.style.top = `${e.clientY}px`;
  const move = (ev: PointerEvent) => {
    ghost.style.left = `${ev.clientX}px`;
    ghost.style.top = `${ev.clientY}px`;
    if (snap) {
      const p = renderer.screenToWorld(ev.clientX, ev.clientY);
      hover = vesselAt(p)?.id ?? null;
    }
  };
  const up = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    ghost.hidden = true;
    const r = canvas.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
    dropItem(item, ev.clientX, ev.clientY);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
});

/** Container under a world point, allowing a margin above its opening. */
function vesselAt(p: Pt): ObjView | null {
  if (!snap) return null;
  let best: ObjView | null = null;
  let bestD = 60;
  for (const o of snap.objects) {
    const def = containerDef(o.type);
    if (!def) continue;
    const hit = renderer.hitTest({ ...snap, objects: [o] }, p);
    if (hit) return o;
    const [a, b] = toWorld([def.interior[0], def.interior[def.interior.length - 1]], o.x, o.y, o.angle);
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = Math.hypot(m[0] - p[0], m[1] - p[1]);
    if (d < bestD && p[1] < m[1] + 10) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

function dropItem(item: DragItem, sx: number, sy: number) {
  const p = renderer.screenToWorld(sx, sy);
  const v = vesselAt(p);
  if (item.kind === 'preset') {
    if (!v && item.preset.kind === 'liquid' && snap) {
      // a liquid dropped on a solid block wets it
      const blk = snap.objects.find((o) => EQUIP.get(o.type)?.kind === 'block' && renderer.hitTest({ ...snap!, objects: [o] }, p));
      if (blk) {
        openAmountPopover(item, blk, sx, sy);
        return;
      }
    }
    if (v) openAmountPopover(item, v, sx, sy);
    else send({ type: 'reagent', preset: item.preset.id, amount: item.preset.defaultAmount, target: null, x: p[0], y: p[1] });
    return;
  }
  if (item.kind === 'consumable') {
    if (!v) return flashHint('Drop it onto a vessel.');
    if (item.id === 'chips') send({ type: 'set', id: v.id, key: 'chips', value: true });
    else {
      const def = containerDef(v.type)!;
      if (!def.necked) return flashHint(`${def.name} has no neck to seal.`);
      send({ type: 'set', id: v.id, key: 'seal', value: item.id });
    }
    return;
  }
  if (item.kind === 'model') {
    send({ type: 'build', model: item.id, x: p[0], y: p[1] });
    return;
  }
  send({ type: 'spawn', what: item.def.id, x: p[0], y: p[1] });
}

// ───────── Amount popover ─────────
const pop = document.getElementById('popover')!;
function openAmountPopover(item: Extract<DragItem, { kind: 'preset' }>, v: ObjView, sx: number, sy: number) {
  const p = item.preset;
  const r = document.getElementById('stage')!.getBoundingClientRect();
  pop.hidden = false;
  pop.style.left = `${Math.min(r.width - 260, sx - r.left + 12)}px`;
  pop.style.top = `${Math.min(r.height - 120, sy - r.top + 12)}px`;
  const unit = p.kind === 'gas' ? 'mL gas' : p.unit;
  pop.innerHTML = `<div class="t">${esc(p.name)}</div><div class="muted">into ${esc(v.name)}</div>
    <div class="row"><input id="amt" type="number" min="0" step="any" value="${p.defaultAmount}" /> <span>${unit}</span></div>
    <div class="row"><button id="amt-add" class="on">Add</button><button id="amt-cancel">Cancel</button></div>`;
  const inp = pop.querySelector('#amt') as HTMLInputElement;
  inp.focus();
  inp.select();
  const add = () => {
    const amount = parseFloat(inp.value);
    if (amount > 0) send({ type: 'reagent', preset: p.id, amount, target: v.id, x: 0, y: 0 });
    closePopover();
  };
  (pop.querySelector('#amt-add') as HTMLButtonElement).onclick = add;
  (pop.querySelector('#amt-cancel') as HTMLButtonElement).onclick = closePopover;
  inp.onkeydown = (e) => {
    if (e.key === 'Enter') add();
    if (e.key === 'Escape') closePopover();
  };
}
function closePopover() {
  pop.hidden = true;
}

let hintTimer = 0;
function flashHint(text: string) {
  const chip = document.getElementById('chip')!;
  chip.textContent = text;
  chip.hidden = false;
  chip.onclick = null;
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => (chip.hidden = true), 2500);
}

// ───────── Top bar ─────────
let paused = false;
let speed = 1;
const btnPlay = document.getElementById('btn-play')!;
function togglePause() {
  paused = !paused;
  post({ type: 'pause', value: paused });
  btnPlay.textContent = paused ? '▶' : '⏸';
}
btnPlay.onclick = togglePause;
function setSpeed(s: number) {
  speed = s;
  post({ type: 'speed', value: s });
  for (const b of document.querySelectorAll<HTMLButtonElement>('#speeds button')) b.classList.toggle('on', Number(b.dataset.speed) === s);
}
for (const b of document.querySelectorAll<HTMLButtonElement>('#speeds button')) b.onclick = () => setSpeed(Number(b.dataset.speed));

// Vision, Darkroom & Radiation Overlays
const flirHud = document.getElementById('flir-hud')!;
const flirReadout = document.getElementById('flir-readout')!;
const btnLights = document.getElementById('btn-lights')!;
const btnRad = document.getElementById('btn-rad')!;

function setVision(v: 'normal' | 'thermal') {
  renderer.vision = v;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#vision button')) b.classList.toggle('on', b.dataset.vision === v);
  flirHud.hidden = v !== 'thermal';
  updateFlirHud();
}
function toggleLights() {
  renderer.lightsOff = !renderer.lightsOff;
  btnLights.classList.toggle('on', renderer.lightsOff);
}
function toggleRadiation() {
  renderer.showRadiation = !renderer.showRadiation;
  btnRad.classList.toggle('on', renderer.showRadiation);
}
function updateFlirHud() {
  if (renderer.vision !== 'thermal' || !snap) return;
  const obj = hover !== null ? snap.objects.find((o) => o.id === hover) : undefined;
  const T = obj ? Math.max(obj.T, obj.plateT ?? obj.T) : 295.15;
  flirReadout.textContent = `${(T - 273.15).toFixed(1)} °C`;
}

for (const b of document.querySelectorAll<HTMLButtonElement>('#vision button')) {
  b.onclick = () => setVision((b.dataset.vision as 'normal' | 'thermal') ?? 'normal');
}
btnLights.onclick = toggleLights;
btnRad.onclick = toggleRadiation;

function updateTopbar() {
  if (!snap) return;
  const t = Math.floor(snap.time);
  document.getElementById('clock')!.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  const sa = document.getElementById('speed-actual')!;
  if (!snap.paused && speed > 1 && snap.speed < speed * 0.7) {
    sa.textContent = `running at ${snap.speed.toFixed(0)}×`;
    sa.hidden = false;
  } else sa.hidden = true;
  if (snap.paused !== paused && snap.history.index === null) {
    paused = snap.paused;
    btnPlay.textContent = paused ? '▶' : '⏸';
  }
  if (firstSnap) {
    firstSnap = false;
    for (const e of snap.events) seenEvents.add(e.id);
  }
}

document.getElementById('btn-clear')!.onclick = () => {
  if (confirm('Remove everything from the workspace?')) {
    send({ type: 'clear' });
    select(null);
  }
};
const btnSound = document.getElementById('btn-sound')!;
btnSound.onclick = () => {
  setSound(!soundOn());
  btnSound.textContent = soundOn() ? '🔊' : '🔈';
};
const help = document.getElementById('help')!;
document.getElementById('btn-help')!.onclick = () => (help.hidden = !help.hidden);
document.getElementById('help-close')!.onclick = () => {
  help.hidden = true;
  try {
    localStorage.setItem('fumehood.help', '1');
  } catch {
    /* storage unavailable */
  }
};
try {
  if (!localStorage.getItem('fumehood.help')) help.hidden = false;
} catch {
  help.hidden = false;
}

// Rewind
const rbar = document.getElementById('rewind-bar')!;
const rslider = document.getElementById('rewind-slider') as HTMLInputElement;
const rlabel = document.getElementById('rewind-label')!;
document.getElementById('btn-rewind')!.onclick = () => {
  if (!snap || !snap.history.count) return flashHint('Nothing to rewind yet.');
  rbar.hidden = false;
  rslider.max = String(snap.history.count - 1);
  rslider.value = String(snap.history.count - 1);
  rlabel.textContent = 'now';
  post({ type: 'rewind', index: snap.history.count - 1 });
};
rslider.oninput = () => {
  const i = Number(rslider.value);
  const back = ((Number(rslider.max) - i) * 0.5).toFixed(1);
  rlabel.textContent = i === Number(rslider.max) ? 'now' : `−${back} s`;
  post({ type: 'rewind', index: i });
};
document.getElementById('rewind-resume')!.onclick = () => {
  rbar.hidden = true;
  post({ type: 'resume' });
  paused = false;
  btnPlay.textContent = '⏸';
};
document.getElementById('rewind-cancel')!.onclick = () => {
  rslider.value = rslider.max;
  post({ type: 'rewind', index: Number(rslider.max) });
  rbar.hidden = true;
  post({ type: 'resume' });
  paused = false;
  btnPlay.textContent = '⏸';
};

// ───────── Events: optional "What happened?" ─────────
const chip = document.getElementById('chip')!;
const explain = document.getElementById('explain')!;
const eventsPanel = document.getElementById('events-panel')!;
const allEvents: SimEvent[] = [];
let chipTimer = 0;

function handleEvents(events: SimEvent[], now: number) {
  for (const e of events) {
    if (seenEvents.has(e.id)) continue;
    seenEvents.add(e.id);
    allEvents.push(e);
    if (allEvents.length > 100) allEvents.shift();
    if (now - e.t < 3) play(e.kind);
    if (e.major && now - e.t < 3) {
      chip.innerHTML = `${esc(e.title)} · <u>What happened?</u>`;
      chip.hidden = false;
      chip.onclick = () => showExplain(e);
      clearTimeout(chipTimer);
      chipTimer = window.setTimeout(() => (chip.hidden = true), 6000);
    }
  }
}
function showExplain(e: SimEvent) {
  chip.hidden = true;
  eventsPanel.hidden = true;
  explain.hidden = false;
  explain.innerHTML = `<h4>${esc(e.title)}</h4><p>${esc(e.text)}</p><button id="explain-close">Close</button>`;
  (explain.querySelector('#explain-close') as HTMLButtonElement).onclick = () => (explain.hidden = true);
}
function closePanels() {
  explain.hidden = true;
  eventsPanel.hidden = true;
  help.hidden = true;
}
document.getElementById('btn-events')!.onclick = () => {
  if (!eventsPanel.hidden) return void (eventsPanel.hidden = true);
  explain.hidden = true;
  eventsPanel.hidden = false;
  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  eventsPanel.innerHTML =
    `<h4>Events</h4>` +
    (allEvents.length
      ? [...allEvents].reverse().map((e) => `<div class="ev"><span class="t">${fmt(e.t)}</span><b>${esc(e.title)}</b><p>${esc(e.text)}</p></div>`).join('')
      : '<p class="muted">Nothing notable yet. Explosions, fires, spatter and the like show up here with an explanation.</p>') +
    `<button id="events-close" style="margin-top:8px">Close</button>`;
  (eventsPanel.querySelector('#events-close') as HTMLButtonElement).onclick = () => (eventsPanel.hidden = true);
};

void EQUIP;

// Debug/test hook: lets automated tests drive the sim and read the latest snapshot.
(window as unknown as { __fh: unknown }).__fh = {
  send,
  setSpeed,
  get snap() {
    return snap;
  },
  renderer,
};
