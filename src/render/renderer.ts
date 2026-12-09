import { SUB } from '../chem/registry';
import { chamberBox, containerDef, EQUIP, type ContainerDef, type DeviceDef } from '../sim/equipment';
import { bounds, levelForArea, pointInPoly, toWorld, type Pt } from '../sim/geometry';
import type { ObjView, Snapshot } from '../sim/snapshot';
import { ARM_L, ARM_R, EYE_R, EYES, HAND_R, HANDS, HEAD, HEAD_R, NECK, regionAt, TORSO } from '../sim/body';
import { balloonRadius } from '../sim/tubing';
import { createLiquidSurface, stepLiquidSurface, surfaceOffsetAt, SURF_N, type LiquidSurface } from './liquids';
import { collectLights, PostFX, type VisionMode } from './postfx';
import { drawRadiationOverlay } from './radiation_overlay';

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  vid: number;
}

interface Flash {
  x: number;
  y: number;
  t0: number;
  size: number;
  color: string;
}

const GLASS = 'rgba(196, 226, 244, 0.78)';
const GLASS_FILL = 'rgba(190, 220, 240, 0.06)';

const rgba = (c: [number, number, number, number] | number[], aMul = 1) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, c[3] * aMul)).toFixed(3)})`;

export class Renderer {
  ctx: CanvasRenderingContext2D;
  cam: Camera = { x: 140, y: -20, zoom: 1.1 };
  dpr = 1;
  /** Highlight connection ports (while a tube end is being dragged). */
  showPorts = false;
  vision: VisionMode = 'normal';
  lightsOff = false;
  showRadiation = false;
  private bubbles: Bubble[] = [];
  private flashes: Flash[] = [];
  private surfaces = new Map<number, LiquidSurface>();
  private gasCanvas: HTMLCanvasElement;
  private fireCanvas: HTMLCanvasElement;
  private postfx: PostFX | null = null;
  private seenEvents = new Set<number>();
  private liquidTop = new Map<number, { y: number; minX: number; maxX: number; bottom: number }>();
  private time = 0;
  private lastDt = 1 / 60;

  constructor(public canvas: HTMLCanvasElement, fxCanvas?: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.gasCanvas = document.createElement('canvas');
    this.fireCanvas = document.createElement('canvas');
    if (fxCanvas) this.postfx = new PostFX(fxCanvas);
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.postfx?.resize(this.canvas.width, this.canvas.height);
  }

  screenToWorld(sx: number, sy: number): Pt {
    const r = this.canvas.getBoundingClientRect();
    const x = (sx - r.left - r.width / 2) / this.cam.zoom + this.cam.x;
    const y = (sy - r.top - r.height / 2) / this.cam.zoom + this.cam.y;
    return [x, y];
  }
  worldToScreen(x: number, y: number): Pt {
    const r = this.canvas.getBoundingClientRect();
    return [(x - this.cam.x) * this.cam.zoom + r.width / 2 + r.left, (y - this.cam.y) * this.cam.zoom + r.height / 2 + r.top];
  }

  /** Which end of a tube is under a world point (null: none). */
  tubeEndAt(o: ObjView, p: Pt): 0 | 1 | null {
    if (!o.ends) return null;
    const [ax, ay, bx, by] = o.ends;
    const da = Math.hypot(p[0] - ax, p[1] - ay);
    const db = Math.hypot(p[0] - bx, p[1] - by);
    if (Math.min(da, db) > 11 / Math.min(1, this.cam.zoom)) return null;
    return da <= db ? 0 : 1;
  }

  /** Topmost object under a world point. */
  hitTest(snap: Snapshot, p: Pt): ObjView | null {
    const order = [...snap.objects].sort((a, b) => layerOf(b) - layerOf(a));
    for (const o of order) if (hitObject(o, p)) return o;
    return null;
  }

  draw(snap: Snapshot, selected: number | null, hover: number | null, dt: number) {
    this.time += dt;
    this.lastDt = dt;
    const { ctx } = this;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0e1318';
    ctx.fillRect(0, 0, W, H);
    const z = this.cam.zoom * this.dpr;
    ctx.setTransform(z, 0, 0, z, W / 2 - this.cam.x * z, H / 2 - this.cam.y * z);
    this.drawGrid(W, H, z);

    const objs = [...snap.objects].sort((a, b) => layerOf(a) - layerOf(b));
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'hood') this.drawHood(o, def);
    }
    for (const o of objs) if (o.body) this.drawDummy(o, o.id === selected || o.id === hover);
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'bath') this.drawBath(o, def, false);
    }
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'burner') this.drawBurner(o, def);
      else if (def.kind === 'hotplate') this.drawHotplate(o, def);
      else if (def.kind === 'plate') this.drawPlate(o, def);
      else if (def.kind === 'furnace') this.drawFurnace(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'chamber') this.drawChamber(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'induction') this.drawInduction(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'arcmelter') this.drawArcMelter(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'mantle') this.drawMantle(o, def);
      else if (def.kind === 'pump' || def.kind === 'peristaltic') this.drawPump(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'sink') this.drawSink(o, def, o.id === selected || o.id === hover);
    }
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'container') this.drawContainer(o, def, o.id === selected, o.id === hover);
    }
    this.drawBubbles(snap, dt);
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'condenser' || def.kind === 'column') this.drawTube(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'cylinder') this.drawCylinder(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'tap') this.drawTap(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'syringe') this.drawSyringe(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'balloon') this.drawBalloon(o, o.id === selected || o.id === hover);
    }
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'bath') this.drawBath(o, def, true);
    }
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'probe') this.drawProbe(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'injector') this.drawInjector(o, o.id === selected || o.id === hover);
      else if (def.kind === 'psu') this.drawPsu(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'solid') this.drawSolid(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'block') this.drawBlock(o, o.id === selected || o.id === hover);
      else if (def.kind === 'electrode') this.drawElectrode(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'analyzer') this.drawAnalyzer(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'geiger') this.drawGeiger(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'source') this.drawSource(o, def, o.id === selected || o.id === hover);
      else if (def.kind === 'shield') this.drawShield(o, def, o.id === selected || o.id === hover);
    }
    for (const o of objs) if (o.ends) (EQUIP.get(o.type)!.kind === 'lead' ? this.drawLead(o, o.id === selected || o.id === hover) : this.drawTubing(o, o.id === selected || o.id === hover));
    if (this.showPorts) this.drawPorts(snap);
    this.drawParticles(snap);
    this.drawGas(snap);
    this.drawFire(snap);
    for (const o of objs) {
      const def = EQUIP.get(o.type)!;
      if (def.kind === 'container' && o.flames?.length) this.drawVesselFlames(o, def);
    }
    this.drawEvents(snap);
    if (this.showRadiation) drawRadiationOverlay(ctx, snap, this.time, W, H, this.dpr);
    for (const o of objs) this.drawLabel(o, o.id === selected, o.id === hover);

    const alive = new Set(snap.objects.map((o) => o.id));
    for (const id of this.surfaces.keys()) if (!alive.has(id)) this.surfaces.delete(id);

    if (this.postfx) {
      const lights = collectLights(snap, this.flashes, this.time);
      this.postfx.render(this.canvas, snap, this.cam, this.dpr, lights, {
        vision: this.vision,
        lightsOff: this.lightsOff,
        time: this.time,
      });
    }
  }

  private drawGrid(W: number, H: number, z: number) {
    const { ctx } = this;
    const tl = [this.cam.x - W / 2 / z, this.cam.y - H / 2 / z];
    const br = [this.cam.x + W / 2 / z, this.cam.y + H / 2 / z];
    const step = 50;
    ctx.lineWidth = 1 / z;
    ctx.strokeStyle = 'rgba(120,150,180,0.06)';
    ctx.beginPath();
    for (let x = Math.floor(tl[0] / step) * step; x < br[0]; x += step) {
      ctx.moveTo(x, tl[1]);
      ctx.lineTo(x, br[1]);
    }
    for (let y = Math.floor(tl[1] / step) * step; y < br[1]; y += step) {
      ctx.moveTo(tl[0], y);
      ctx.lineTo(br[0], y);
    }
    ctx.stroke();
  }

  /** The filter plate in a funnel: a paper cone (holed when destroyed) or a sintered-glass disc. */
  private drawFilterPlate(o: ObjView, def: ContainerDef) {
    const { ctx } = this;
    const f = o.filter!;
    const p = def.interior;
    const inward = (pt: [number, number], dx: number): [number, number] => [pt[0] + dx, pt[1]];
    const L = toWorld([inward(p[1], 2.5), inward(p[2], 1.2)], o.x, o.y, o.angle);
    const R = toWorld([inward(p[6], -2.5), inward(p[5], -1.2)], o.x, o.y, o.angle);
    ctx.save();
    ctx.lineCap = 'round';
    if (f.paper) {
      ctx.strokeStyle = f.torn ? 'rgba(200,190,170,0.75)' : '#f1eee4';
      ctx.lineWidth = 2.4;
      ctx.setLineDash(f.torn ? [5, 4] : []);
      for (const [a, b] of [L, R]) {
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      // paper edge standing a little above the shoulder
      ctx.setLineDash([]);
      ctx.lineWidth = 1.6;
      for (const [a, up] of [[L[0], -1], [R[0], 1]] as const) {
        const e = toWorld([[p[1][0] + (up < 0 ? 2.5 : -2.5), p[1][1] - 9]], o.x, o.y, o.angle)[0];
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(e[0], e[1]);
        ctx.stroke();
      }
    } else {
      // sintered plate: a speckled disc where the cone meets the stem
      const a = toWorld([[p[2][0] - 1, p[2][1] - 3]], o.x, o.y, o.angle)[0];
      const b = toWorld([[p[5][0] + 1, p[5][1] - 3]], o.x, o.y, o.angle)[0];
      ctx.strokeStyle = 'rgba(235,240,245,0.85)';
      ctx.setLineDash([1.4, 1.2]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawContainer(o: ObjView, def: ContainerDef, sel: boolean, hov: boolean) {
    const { ctx } = this;
    const poly = toWorld(def.interior, o.x, o.y, o.angle);
    const bb = bounds(poly);
    const perML = def.area / def.brim;
    // oven body: an insulated casing around the chamber, with a glowing element strip when the heater is on
    if (def.rota) {
      // a water bath under the turning flask and a receiving flask hanging off the cold finger
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(o.angle);
      const hot = o.on ? Math.min(1, (o.pw ?? 0) / 300) : 0;
      ctx.fillStyle = o.on ? `rgba(${90 + Math.round(120 * hot)},${150 - Math.round(40 * hot)},200,0.55)` : 'rgba(120,160,200,0.35)';
      ctx.strokeStyle = '#4b535b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -40, 92, 40, 0, 0, Math.PI);
      ctx.lineTo(-92, -40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // condenser coil and receiver on the right
      ctx.strokeStyle = '#9fb4c4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, -140);
      ctx.lineTo(70, -170);
      ctx.lineTo(70, -90);
      ctx.stroke();
      ctx.strokeStyle = '#6b7b88';
      ctx.lineWidth = 1.5;
      ctx.fillStyle = 'rgba(200,225,240,0.35)';
      ctx.beginPath();
      ctx.arc(70, -70, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const g = o.recvG ?? 0;
      if (g > 0) {
        ctx.fillStyle = 'rgba(150,200,235,0.7)';
        const f = Math.min(1, g / 120);
        ctx.beginPath();
        ctx.arc(70, -70, 18, Math.PI * (0.5 - f * 0.5), Math.PI * (0.5 + f * 0.5));
        ctx.fill();
      }
      ctx.restore();
    } else if (def.heater) {
      ctx.save();
      ctx.fillStyle = '#8b939c';
      ctx.strokeStyle = '#4b535b';
      ctx.lineWidth = 2;
      const pad = 16;
      ctx.beginPath();
      ctx.rect(bb.minX - pad, bb.minY + (bb.maxY - bb.minY) * 0.12, bb.maxX - bb.minX + 2 * pad, bb.maxY - bb.minY * 0 - (bb.minY + (bb.maxY - bb.minY) * 0.12) + pad);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = o.on ? `rgba(255,${120 + Math.round(60 * Math.min(1, (o.pw ?? 0) / 300))},40,0.9)` : '#5c636a';
      ctx.fillRect(bb.minX - pad + 6, bb.maxY + pad - 8, bb.maxX - bb.minX + 2 * pad - 12, 4);
      ctx.restore();
    }
    // bench caustics beneath coloured transparent glassware
    if (!def.opaque && o.layers?.length) {
      let best: { rgba: number[]; sat: number } | null = null;
      for (const L of o.layers) {
        if (L.kind === 'molten' || L.rgba[3] < 0.25) continue;
        const mx = Math.max(L.rgba[0], L.rgba[1], L.rgba[2]);
        const mn = Math.min(L.rgba[0], L.rgba[1], L.rgba[2]);
        const sat = (mx - mn) * L.rgba[3];
        if (sat > 16 && (!best || sat > best.sat)) best = { rgba: L.rgba, sat };
      }
      if (best) {
        const cx = (bb.minX + bb.maxX) * 0.5;
        const rw = Math.max(12, (bb.maxX - bb.minX) * 0.62);
        const rh = 6;
        const cg = ctx.createRadialGradient(cx, bb.maxY + 2, 1, cx, bb.maxY + 2, rw);
        const a = Math.min(0.45, 0.14 + (best.sat / 255) * 0.45);
        cg.addColorStop(0, `rgba(${best.rgba[0] | 0},${best.rgba[1] | 0},${best.rgba[2] | 0},${a.toFixed(3)})`);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.translate(cx, bb.maxY + 2);
        ctx.scale(1, rh / rw);
        ctx.translate(-cx, -(bb.maxY + 2));
        ctx.fillStyle = cg;
        ctx.fillRect(cx - rw, bb.maxY + 2 - rw, rw * 2, rw * 2);
        ctx.restore();
      }
    }
    // body
    ctx.save();
    pathPoly(ctx, poly, true);
    ctx.fillStyle = def.opaque ? '#59616a' : GLASS_FILL;
    ctx.fill();
    ctx.clip();
    let liquidTopY = bb.maxY;
    let surfacePts: Pt[] | null = null;
    if (!def.opaque) {
      const solids = o.solids ?? [];
      const settled = solids.filter((s) => !s.floats).reduce((a, s) => a + s.vol * (1 - s.susp), 0);
      const layers = o.layers ?? [];
      const liquidVol = layers.reduce((a, l) => a + l.vol, 0);
      const ySettled = levelForArea(poly, Math.min(def.brim, settled) * perML);
      let cum = settled * 0.45;
      let prevY = bb.maxY + 2;
      let surf = this.surfaces.get(o.id);
      if (!surf && layers.length) {
        surf = createLiquidSurface(o.x, o.y, o.angle);
        this.surfaces.set(o.id, surf);
      }
      // liquid layers, densest at the bottom
      for (let li = 0; li < layers.length; li++) {
        const L = layers[li];
        cum += L.vol;
        const y = levelForArea(poly, Math.min(def.brim * 1.05, cum) * perML);
        const isTop = li === layers.length - 1;
        ctx.fillStyle = rgba(L.rgba);
        if (isTop && surf) {
          const wSpan = bb.maxX - bb.minX + 4;
          const depth = Math.max(2, bb.maxY - y);
          stepLiquidSurface(surf, {
            x: o.x,
            y: o.y,
            angle: o.angle,
            width: Math.max(8, bb.maxX - bb.minX),
            depth,
            stirring: !!o.stirring,
            boiling: !!o.boiling,
            bubbles: o.bubbles ?? 0,
            dt: this.lastDt,
          });
          const pts: Pt[] = [];
          const convex = L.density > 10;
          ctx.beginPath();
          for (let i = 0; i < SURF_N; i++) {
            const u = (i / (SURF_N - 1)) * 2 - 1;
            const px = bb.minX - 2 + (i / (SURF_N - 1)) * wSpan;
            const py = y + surfaceOffsetAt(surf, u, depth, convex);
            pts.push([px, py]);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.lineTo(bb.maxX + 2, prevY);
          ctx.lineTo(bb.minX - 2, prevY);
          ctx.closePath();
          ctx.fill();
          surfacePts = pts;
          if (L.kind === 'molten') {
            ctx.strokeStyle = 'rgba(255,255,255,0.16)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            pts.forEach((p, idx) => (idx ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
            ctx.stroke();
          } else if (o.stirring && depth > 10) {
            // faint spinning vortex swirls inside the liquid
            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.lineWidth = 0.8;
            const cx = (bb.minX + bb.maxX) * 0.5;
            for (let k = 0; k < 3; k++) {
              const sy = y + depth * (0.24 + k * 0.2);
              const rx = Math.max(4, (bb.maxX - bb.minX) * (0.3 - k * 0.06));
              const ph = this.time * 8 + k * 1.4;
              ctx.beginPath();
              ctx.ellipse(cx, sy, rx, 2.2, 0, ph, ph + Math.PI * 1.15);
              ctx.stroke();
            }
          }
        } else {
          ctx.fillRect(bb.minX - 2, y, bb.maxX - bb.minX + 4, prevY - y);
          if (L.kind === 'molten') {
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.fillRect(bb.minX - 2, y, bb.maxX - bb.minX + 4, 1.2);
          }
        }
        prevY = y;
      }
      liquidTopY = layers.length ? prevY : ySettled;
      // suspended solids: cloudiness through the liquid
      if (liquidVol > 0.05) {
        for (const s of solids) {
          if (s.floats || s.susp < 0.02) continue;
          const dens = Math.min(0.9, ((s.vol * s.susp) / liquidVol) * 25);
          if (dens < 0.01) continue;
          ctx.fillStyle = withAlpha(s.color, dens);
          ctx.fillRect(bb.minX - 2, liquidTopY, bb.maxX - bb.minX + 4, bb.maxY - liquidTopY + 2);
          // speckle
          ctx.fillStyle = withAlpha(s.color, Math.min(0.9, dens + 0.2));
          const n = Math.min(60, Math.round(dens * 80));
          for (let i = 0; i < n; i++) {
            const x = bb.minX + hash(o.id * 131 + i * 7.3) * (bb.maxX - bb.minX);
            const y = liquidTopY + hash(o.id * 17 + i * 3.1 + Math.floor(this.time * 2) * 0.01) * (bb.maxY - liquidTopY);
            ctx.fillRect(x, y, 0.9, 0.9);
          }
        }
      }
      // settled solids
      if (settled > 0.001) {
        let prev = bb.maxY + 2;
        let acc = 0;
        // mixed powders: the layers blend towards their average colour and show specks of each other
        const mixF = o.mix === undefined ? 1 : o.mix;
        const settledSolids = solids.filter((s) => !s.floats && s.vol * (1 - s.susp) >= 1e-4);
        const avg = averageColor(settledSolids.map((s) => [s.color, s.vol * (1 - s.susp)] as [string, number]));
        for (const s of settledSolids) {
          const v = s.vol * (1 - s.susp);
          acc += v;
          const y = levelForArea(poly, Math.min(def.brim, acc) * perML);
          ctx.fillStyle = mixF < 1 && settledSolids.length > 1 ? blendColor(s.color, avg, mixF) : s.color;
          ctx.fillRect(bb.minX - 2, y, bb.maxX - bb.minX + 4, prev - y);
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          const n = Math.min(80, Math.round((prev - y) * (bb.maxX - bb.minX) * 0.08));
          for (let i = 0; i < n; i++) {
            const x = bb.minX + hash(o.id * 13 + i * 1.7 + s.vol) * (bb.maxX - bb.minX);
            const yy = y + hash(o.id * 29 + i * 2.9) * (prev - y);
            ctx.fillRect(x, yy, s.fine ? 0.6 : 1.4, s.fine ? 0.6 : 1.4);
          }
          if (mixF > 0.15 && settledSolids.length > 1) {
            const nm = Math.min(120, Math.round((prev - y) * (bb.maxX - bb.minX) * 0.12 * mixF));
            for (let i = 0; i < nm; i++) {
              const other = settledSolids[(i + 1 + Math.floor(hash(o.id * 5 + i) * (settledSolids.length - 1))) % settledSolids.length];
              ctx.fillStyle = other.color;
              ctx.fillRect(bb.minX + hash(o.id * 41 + i * 2.3) * (bb.maxX - bb.minX), y + hash(o.id * 53 + i * 1.9) * (prev - y), 1.3, 1.3);
            }
          }
          prev = y;
        }
      }
      // floating solids (ice, wax) as chunks on the surface
      for (const s of solids) {
        if (!s.floats) continue;
        const n = Math.max(1, Math.min(8, Math.round(s.vol / 1.5)));
        const span = bb.maxX - bb.minX;
        for (let i = 0; i < n; i++) {
          const size = Math.min(14, 3 + Math.cbrt(s.vol / n) * 4);
          const x = bb.minX + span * (0.15 + 0.7 * hash(o.id + i * 3.7));
          ctx.fillStyle = s.color;
          ctx.strokeStyle = 'rgba(255,255,255,0.5)';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.rect(x - size / 2, liquidTopY - size * 0.3, size, size * 0.9);
          ctx.fill();
          ctx.stroke();
        }
      }
      // foam on top of the liquid
      if (o.foam && o.foam > 0.2 && layers.length) {
        const fy = levelForArea(poly, Math.min(def.brim * 1.05, cum + o.foam) * perML);
        ctx.fillStyle = 'rgba(246,244,238,0.92)';
        ctx.fillRect(bb.minX - 2, fy, bb.maxX - bb.minX + 4, liquidTopY - fy + 1);
        ctx.strokeStyle = 'rgba(200,200,195,0.6)';
        ctx.lineWidth = 0.5;
        const n = Math.min(120, Math.round((liquidTopY - fy) * (bb.maxX - bb.minX) * 0.05));
        for (let i = 0; i < n; i++) {
          ctx.beginPath();
          ctx.arc(bb.minX + hash(o.id + i * 1.3) * (bb.maxX - bb.minX), fy + hash(o.id * 7 + i * 2.1) * (liquidTopY - fy), 0.8 + hash(i) * 1.6, 0, Math.PI * 2);
          ctx.stroke();
        }
        liquidTopY = fy;
      }
      // headspace gas colour
      if (o.gasTint) {
        ctx.fillStyle = rgba(o.gasTint);
        ctx.fillRect(bb.minX - 2, bb.minY - 2, bb.maxX - bb.minX + 4, liquidTopY - bb.minY + 2);
      }
      // surface line / curved meniscus
      if (layers.length) {
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        if (surfacePts && !(o.foam && o.foam > 0.2)) {
          surfacePts.forEach((p, idx) => (idx ? ctx.lineTo(p[0], p[1] + 0.35) : ctx.moveTo(p[0], p[1] + 0.35)));
        } else {
          ctx.moveTo(bb.minX - 2, liquidTopY + 0.4);
          ctx.lineTo(bb.maxX + 2, liquidTopY + 0.4);
        }
        ctx.stroke();
      }
      if (o.stirring) {
        ctx.fillStyle = 'rgba(240,240,240,0.9)';
        const by = bb.maxY - 3;
        const cx = (bb.minX + bb.maxX) / 2;
        const ang = this.time * 14;
        ctx.save();
        ctx.translate(cx, by);
        ctx.scale(Math.cos(ang), 1);
        ctx.fillRect(-9, -1.6, 18, 3.2);
        ctx.restore();
      }
    }
    // packed absorption column: rings of packing above the sump
    if (def.absorber) {
      ctx.strokeStyle = 'rgba(190,205,215,0.75)';
      ctx.lineWidth = 1;
      const y1 = Math.min(liquidTopY - 3, bb.maxY - 20);
      for (let y = bb.minY + 36; y < y1; y += 7) {
        for (let x = bb.minX + 5 + ((Math.round(y / 7) % 2) * 3.5); x < bb.maxX - 4; x += 7) {
          ctx.beginPath();
          ctx.arc(x, y, 2.3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
    this.liquidTop.set(o.id, { y: liquidTopY, minX: bb.minX, maxX: bb.maxX, bottom: bb.maxY });
    // glass walls
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    pathPoly(ctx, poly, false);
    if (o.glow) {
      ctx.shadowColor = rgba(o.glow);
      ctx.shadowBlur = 18;
    }
    ctx.strokeStyle = def.material === 'porcelain' ? '#efece4' : def.material === 'steel' ? '#9aa3ab' : GLASS;
    ctx.lineWidth = def.wall * 1.4;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (o.glow) {
      ctx.strokeStyle = rgba(o.glow);
      ctx.lineWidth = def.wall * 1.4;
      ctx.stroke();
    }
    if (o.T < 268) {
      ctx.strokeStyle = `rgba(245,250,255,${Math.min(0.8, (268 - o.T) / 60)})`;
      ctx.lineWidth = def.wall * 2.2;
      ctx.setLineDash([1.2, 1.6]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (o.T < 285 && !def.opaque) {
      // cool condensation droplets on chilled glassware
      const fog = Math.min(0.55, (285 - o.T) / 28);
      ctx.fillStyle = `rgba(220,238,252,${fog.toFixed(3)})`;
      const nDrops = 16;
      for (let i = 0; i < nDrops; i++) {
        const dx = bb.minX + 4 + hash(o.id * 19 + i * 3.7) * Math.max(4, bb.maxX - bb.minX - 8);
        const dy = bb.minY + (bb.maxY - bb.minY) * (0.35 + 0.6 * hash(o.id * 31 + i * 2.9));
        if (!pointInPoly([dx, dy], poly)) continue;
        ctx.beginPath();
        ctx.arc(dx, dy, 0.7 + hash(i * 5.3) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (def.material === 'borosilicate' || def.material === 'soda-lime') {
      // optical specular highlights along left and subtle right interior curves
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 0.9;
      const hl = toWorld([[def.interior[1][0] + 4, def.interior[1][1] - 4], [def.interior[1][0] + 4, def.interior[0][1] + 8]], o.x, o.y, o.angle);
      ctx.beginPath();
      ctx.moveTo(hl[0][0], hl[0][1]);
      ctx.lineTo(hl[1][0], hl[1][1]);
      ctx.stroke();
      const rightRim = def.interior[def.interior.length - 2];
      const topRim = def.interior[def.interior.length - 1];
      if (rightRim && topRim) {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        const hr = toWorld([[rightRim[0] - 4, rightRim[1] - 6], [topRim[0] - 4, topRim[1] + 10]], o.x, o.y, o.angle);
        ctx.beginPath();
        ctx.moveTo(hr[0][0], hr[0][1]);
        ctx.lineTo(hr[1][0], hr[1][1]);
        ctx.stroke();
      }
    }
    if (def.filter && o.filter) this.drawFilterPlate(o, def);
    // graduations
    if (def.graduations && !def.opaque) {
      ctx.strokeStyle = 'rgba(230,240,248,0.45)';
      ctx.fillStyle = 'rgba(230,240,248,0.55)';
      ctx.lineWidth = 0.6;
      ctx.font = '5px system-ui';
      const local = def.interior;
      const right = Math.max(...local.map((p) => p[0]));
      for (const g of def.graduations) {
        const yl = levelForArea(local, g * perML);
        const xr = widthAt(local, yl);
        const pts = toWorld([[xr - 7, yl], [xr - 1.5, yl]], o.x, o.y, o.angle);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.stroke();
        void right;
      }
    }
    // cracks
    if (o.cracked) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 0.7;
      const c = toWorld([[-6, -18], [-1, -26], [-4, -31], [3, -40], [0, -46]], o.x, o.y, o.angle);
      ctx.beginPath();
      c.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
    }
    // seal
    if (o.seal && o.seal !== 'open') {
      const a = def.interior[0];
      const b = def.interior[def.interior.length - 1];
      const w = b[0] - a[0];
      const pts =
        o.seal === 'cap'
          ? [[a[0] - 3, a[1] + 2], [b[0] + 3, b[1] + 2], [b[0] + 3, b[1] - 12], [a[0] - 3, a[1] - 12]]
          : [[a[0] + 1, a[1] + 8], [b[0] - 1, b[1] + 8], [b[0] + 2, b[1] - 10], [a[0] - 2, a[1] - 10]];
      const wp = toWorld(pts as Pt[], o.x, o.y, o.angle);
      ctx.fillStyle = o.seal === 'cap' ? '#24272b' : o.seal === 'clamp' ? '#3c6fb0' : o.seal === 'gascap' ? '#5a6a7c' : '#7a4b33';
      pathPoly(ctx, wp, true);
      ctx.fill();
      if ((o.seal === 'bung2' || o.seal === 'gascap') && o.ports) {
        ctx.strokeStyle = GLASS;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (const pt of o.ports) {
          if (pt.ix === undefined || pt.iy === undefined) continue;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.ix, pt.iy);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
        ctx.fillStyle = 'rgba(10,14,18,0.6)';
        for (const pt of o.ports) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (o.seal === 'clamp' || o.seal === 'gascap') {
        ctx.strokeStyle = '#b9c7d6';
        ctx.lineWidth = 1.4;
        const cl = toWorld([[a[0] - 5, a[1] - 4], [b[0] + 5, b[1] - 4]], o.x, o.y, o.angle);
        ctx.beginPath();
        ctx.moveTo(cl[0][0], cl[0][1]);
        ctx.lineTo(cl[1][0], cl[1][1]);
        ctx.stroke();
      }
      void w;
    }
    if (o.chips) {
      ctx.fillStyle = 'rgba(240,240,240,0.9)';
      const ch = toWorld([[-6, -2], [0, -2.5], [6, -1.8]], o.x, o.y, o.angle);
      for (const p of ch) ctx.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4);
    }
    if (sel || hov) {
      ctx.strokeStyle = sel ? 'rgba(120,200,255,0.9)' : 'rgba(120,200,255,0.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(bb.minX - 8, bb.minY - 8, bb.maxX - bb.minX + 16, bb.maxY - bb.minY + 16);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawBubbles(snap: Snapshot, dt: number) {
    const { ctx } = this;
    for (const o of snap.objects) {
      const lt = this.liquidTop.get(o.id);
      if (!lt || !o.layers?.length) continue;
      const rate = (o.bubbles ?? 0) * 4000 + (o.boiling ? 25 + (o.vapour ?? 0) * 3000 : 0);
      let n = Math.min(40, rate * dt);
      while (n > 0) {
        if (n < 1 && Math.random() > n) break;
        n -= 1;
        const x = lt.minX + Math.random() * (lt.maxX - lt.minX);
        const y = lt.y + Math.random() * (lt.bottom - lt.y);
        const def = containerDef(o.type)!;
        const poly = toWorld(def.interior, o.x, o.y, o.angle);
        if (!pointInPoly([x, y], poly) || y < lt.y + 1) continue;
        this.bubbles.push({ x, y, r: o.boiling ? 1 + Math.random() * 2.6 : 0.5 + Math.random() * 1.2, vy: -20 - Math.random() * 30, vid: o.id });
      }
    }
    for (const o of snap.objects) {
      if (!o.sparge || !this.liquidTop.has(o.id)) continue;
      let n = Math.min(60, Math.sqrt(o.sparge.rate) * 700) * dt;
      while (n > 0) {
        if (n < 1 && Math.random() > n) break;
        n -= 1;
        this.bubbles.push({ x: o.sparge.x + (Math.random() - 0.5) * 3, y: o.sparge.y - Math.random() * 2, r: 0.8 + Math.random() * 1.8, vy: -30 - Math.random() * 30, vid: o.id });
      }
    }
    const keep: Bubble[] = [];
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 0.5;
    for (const b of this.bubbles) {
      b.vy -= 180 * dt;
      b.y += b.vy * dt;
      b.x += (Math.random() - 0.5) * 6 * dt * 10;
      const lt = this.liquidTop.get(b.vid);
      if (!lt || b.y < lt.y) continue;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      keep.push(b);
    }
    this.bubbles = keep.slice(-1500);
  }

  private drawBurner(o: ObjView, def: DeviceDef) {
    const { ctx } = this;
    const base = o.y;
    ctx.fillStyle = '#4a5058';
    ctx.fillRect(o.x - 26, base - 10, 52, 10);
    ctx.fillStyle = '#7d858e';
    ctx.fillRect(o.x - 7, base - def.h, 14, def.h - 10);
    ctx.fillStyle = '#9aa2ab';
    ctx.fillRect(o.x - 9, base - 40, 18, 8);
    if (o.on && (o.level ?? 0) > 0) {
      const L = 40 + 90 * (o.level ?? 0);
      const top = base - def.h;
      const flick = 1 + Math.sin(this.time * 31) * 0.04 + Math.sin(this.time * 17) * 0.03;
      const grd = ctx.createLinearGradient(0, top, 0, top - L * flick);
      grd.addColorStop(0, 'rgba(80,120,255,0.75)');
      grd.addColorStop(0.5, 'rgba(120,90,255,0.35)');
      grd.addColorStop(1, 'rgba(140,90,255,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(o.x - 8, top);
      ctx.quadraticCurveTo(o.x - 13, top - L * 0.45, o.x, top - L * flick);
      ctx.quadraticCurveTo(o.x + 13, top - L * 0.45, o.x + 8, top);
      ctx.fill();
      ctx.fillStyle = 'rgba(110,190,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(o.x - 5, top);
      ctx.quadraticCurveTo(o.x - 5, top - L * 0.3, o.x, top - L * 0.36);
      ctx.quadraticCurveTo(o.x + 5, top - L * 0.3, o.x + 5, top);
      ctx.fill();
    }
  }

  private drawPlate(o: ObjView, def: DeviceDef) {
    const { ctx } = this;
    const x0 = o.x - def.w / 2;
    const top = o.y - def.h;
    // a shallow dish: flat rim, slightly raised, with a foot
    ctx.fillStyle = '#f1efe8';
    ctx.beginPath();
    ctx.moveTo(x0, top + 2);
    ctx.lineTo(x0 + def.w, top + 2);
    ctx.lineTo(x0 + def.w - 14, o.y - 2);
    ctx.lineTo(x0 + 14, o.y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b9b5a8';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#e1ddd0';
    ctx.fillRect(x0 + 8, top, def.w - 16, 3);
    ctx.fillStyle = '#cfcabb';
    ctx.fillRect(o.x - 28, o.y - 2, 56, 2);
  }

  private drawHotplate(o: ObjView, def: DeviceDef) {
    const { ctx } = this;
    const x0 = o.x - def.w / 2;
    const top = o.y - def.h;
    ctx.fillStyle = '#d9dde2';
    roundRect(ctx, x0, top + 8, def.w, def.h - 8, 5);
    ctx.fill();
    const t = Math.max(0, Math.min(1, ((o.plateT ?? 295) - 330) / 380));
    ctx.fillStyle = `rgb(${110 + 145 * t},${116 - 60 * t},${124 - 90 * t})`;
    ctx.fillRect(x0 + 6, top, def.w - 12, 9);
    if (t > 0.05) {
      ctx.shadowColor = `rgba(255,80,30,${t * 0.8})`;
      ctx.shadowBlur = 14;
      ctx.fillRect(x0 + 6, top, def.w - 12, 2);
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#20252b';
    roundRect(ctx, x0 + 14, top + 18, 64, 20, 3);
    ctx.fill();
    ctx.fillStyle = o.on ? '#ff6b4a' : '#5d6670';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText(`${((o.plateT ?? 295) - 273.15).toFixed(0)}°`, x0 + 18, top + 32);
    ctx.fillStyle = '#8b96a2';
    ctx.font = '7px ui-monospace, monospace';
    ctx.fillText(`set ${((o.setpoint ?? 373) - 273.15).toFixed(0)}`, x0 + 50, top + 32);
    for (const [i, on] of [[0, o.on], [1, o.stir]] as const) {
      ctx.beginPath();
      ctx.arc(x0 + 108 + i * 24, top + 28, 7, 0, Math.PI * 2);
      ctx.fillStyle = on ? (i ? '#4fb3ff' : '#ff6b4a') : '#9aa3ad';
      ctx.fill();
    }
  }

  private drawMantle(o: ObjView, def: DeviceDef) {
    const { ctx } = this;
    const top = o.y - def.h;
    ctx.fillStyle = '#c8ccd1';
    roundRect(ctx, o.x - def.w / 2, top + 12, def.w, def.h - 12, 6);
    ctx.fill();
    const t = Math.max(0, Math.min(1, ((o.plateT ?? 295) - 330) / 380));
    ctx.fillStyle = `rgb(${120 + 135 * t},${110 - 50 * t},${100 - 70 * t})`;
    ctx.beginPath();
    ctx.ellipse(o.x, top + 12, def.w / 2 - 8, 14, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = o.on ? '#ff6b4a' : '#5d6670';
    ctx.font = '600 9px ui-monospace, monospace';
    ctx.fillText(`${((o.plateT ?? 295) - 273.15).toFixed(0)}°`, o.x - 12, o.y - 8);
  }

  private drawBath(o: ObjView, def: DeviceDef, front: boolean) {
    const { ctx } = this;
    const x0 = o.x - def.w / 2;
    const top = o.y - def.h;
    const surf = top + 20;
    if (!front) {
      ctx.fillStyle = 'rgba(60,70,82,0.5)';
      ctx.fillRect(x0, top, def.w, def.h);
      return;
    }
    const col = def.bathColor ?? '#cfe8f7';
    ctx.fillStyle = withAlpha(col, o.type === 'waterbath' ? 0.35 : 0.42);
    ctx.fillRect(x0 + 3, surf, def.w - 6, def.h - 23);
    if (o.type === 'icebath' || o.type === 'saltbath') {
      ctx.fillStyle = 'rgba(245,250,255,0.75)';
      for (let i = 0; i < 9; i++) {
        const x = x0 + 12 + hash(o.id + i) * (def.w - 30);
        const y = surf + 4 + hash(o.id * 3 + i) * (def.h - 40);
        ctx.fillRect(x, y, 13, 11);
      }
    }
    if (o.type === 'drybath' || o.type === 'ln2bath') {
      for (let i = 0; i < 6; i++) {
        const x = x0 + hash(o.id + i * 5) * def.w;
        const y = surf - 6 - Math.sin(this.time * 1.3 + i) * 5;
        const g = ctx.createRadialGradient(x, y, 1, x, y, 26);
        g.addColorStop(0, 'rgba(240,246,250,0.35)');
        g.addColorStop(1, 'rgba(240,246,250,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 26, y - 26, 52, 52);
      }
    }
    ctx.strokeStyle = 'rgba(200,215,230,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(x0, o.y);
    ctx.lineTo(x0 + def.w, o.y);
    ctx.lineTo(x0 + def.w, top);
    ctx.stroke();
  }

  private drawHood(o: ObjView, def: DeviceDef) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(80,140,200,0.05)';
    ctx.fillRect(o.x - def.w / 2, o.y - def.h, def.w, def.h);
    ctx.strokeStyle = 'rgba(120,180,230,0.35)';
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(o.x - def.w / 2, o.y - def.h, def.w, def.h);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(160,200,235,0.6)';
    ctx.font = '11px system-ui';
    ctx.fillText('FUME HOOD · extraction on', o.x - def.w / 2 + 10, o.y - def.h + 18);
    ctx.restore();
  }

  private drawTube(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    const L = def.length ?? def.w;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    if (def.kind === 'condenser') {
      const fill = o.plumbed ? o.jacketFill ?? 0 : o.on ? 1 : 0;
      if (fill > 0.01) {
        // jacket water: blue when cold, warming towards amber as it heats up
        const t = Math.max(0, Math.min(1, ((o.jacketT ?? 288) - 288) / 60));
        const r = Math.round(90 + 140 * t);
        const g = Math.round(160 + 20 * t);
        const b = Math.round(230 - 140 * t);
        ctx.fillStyle = `rgba(${r},${g},${b},${0.08 + 0.18 * fill})`;
        ctx.fillRect(20, -11 + 22 * (1 - fill), L - 40, 22 * fill);
      } else {
        ctx.fillStyle = 'rgba(200,220,240,0.05)';
        ctx.fillRect(20, -11, L - 40, 22);
      }
      ctx.strokeStyle = GLASS;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(20, -11, L - 40, 22);
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(L, -4);
      ctx.moveTo(0, 4);
      ctx.lineTo(L, 4);
      ctx.stroke();
      // jacket nipples (hose barbs): water in low, out high
      ctx.strokeStyle = GLASS;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(L - 34, 11);
      ctx.lineTo(L - 34, 24);
      ctx.moveTo(34, -11);
      ctx.lineTo(34, -24);
      ctx.stroke();
      if ((o.coolFlow ?? 0) > 0.05) {
        // moving water in the jacket
        ctx.save();
        ctx.beginPath();
        ctx.rect(20, -11, L - 40, 22);
        ctx.clip();
        ctx.strokeStyle = 'rgba(200,230,255,0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 9]);
        ctx.lineDashOffset = this.time * Math.min(80, 10 + (o.coolFlow ?? 0) * 4);
        for (const yy of [-8, 8]) {
          ctx.beginPath();
          ctx.moveTo(L - 20, yy);
          ctx.lineTo(20, yy);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (o.adapter) {
        // vacuum adapter: a short take-off with a side arm for the tubing
        ctx.strokeStyle = GLASS;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(L, -5);
        ctx.lineTo(L + 8, -5);
        ctx.moveTo(L, 5);
        ctx.lineTo(L + 4, 5);
        ctx.lineTo(L + 4, 12);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = GLASS;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(L, -9);
      ctx.moveTo(0, 9);
      ctx.lineTo(L, 9);
      ctx.stroke();
      ctx.lineWidth = 1;
      for (let x = 22; x < L - 10; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, -9);
        ctx.lineTo(x + 6, -3);
        ctx.moveTo(x + 10, 9);
        ctx.lineTo(x + 16, 3);
        ctx.stroke();
      }
    }
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-6, -16, L + 12, 32);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawCylinder(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    const colors: Record<string, string> = { O2: '#e9eef2', N2: '#2c3136', H2: '#c23b32', CO2: '#7a8088', He: '#8b5a2b', Ar: '#2c7a4b', CH4: '#d4772c', NH3: '#e6c229', Cl2: '#d7d04a', hcl: '#d0d6dc' };
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    ctx.fillStyle = colors[o.gasSub ?? ''] ?? '#9aa1a8';
    roundRect(ctx, -def.w / 2, -def.h + 14, def.w, def.h - 14, 14);
    ctx.fill();
    ctx.fillStyle = '#8d949b';
    ctx.fillRect(-6, -def.h, 12, 16);
    ctx.fillRect(-3, -def.h - 8, 6, 9);
    ctx.fillStyle = '#20252b';
    ctx.font = '600 10px system-ui';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(0, -def.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(SUB.get(o.gasSub ?? '')?.formula ?? '', 0, 4);
    ctx.restore();
    // puffs only from an open nozzle: with tubing on the outlet the gas goes down the tube instead
    if ((o.level ?? 0) > 0 && !o.ports?.some((p) => p.used)) {
      ctx.fillStyle = 'rgba(220,235,250,0.35)';
      for (let i = 0; i < 4; i++) {
        const t = (this.time * 3 + i / 4) % 1;
        ctx.beginPath();
        ctx.arc((Math.random() - 0.5) * 3, -def.h - 10 - t * 20, 1 + t * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-def.w / 2 - 6, -def.h - 14, def.w + 12, def.h + 20);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawTubing(o: ObjView, hl: boolean) {
    const { ctx } = this;
    const [ax, ay, bx, by] = o.ends!;
    const path = tubeCurve(ax, ay, bx, by);
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.bezierCurveTo(path[0], path[1], path[2], path[3], bx, by);
    };
    ctx.save();
    ctx.lineCap = 'round';
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.45)';
      ctx.lineWidth = 9;
      trace();
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(176,104,62,0.92)';
    ctx.lineWidth = 5;
    trace();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,196,150,0.35)';
    ctx.lineWidth = 1.4;
    trace();
    ctx.stroke();
    if (o.primed) {
      // liquid in the tube
      ctx.strokeStyle = o.water ? 'rgba(120,185,240,0.85)' : 'rgba(150,200,230,0.75)';
      ctx.lineWidth = 2.6;
      trace();
      ctx.stroke();
    }
    const lq = o.liq ?? 0;
    if (Math.abs(lq) > 0.01 && !o.pinched) {
      ctx.setLineDash([4, 8]);
      ctx.lineDashOffset = -Math.sign(lq) * this.time * Math.min(140, 20 + Math.abs(lq) * 6);
      ctx.strokeStyle = 'rgba(225,240,255,0.7)';
      ctx.lineWidth = 1.4;
      trace();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const f = o.flow ?? 0;
    if (Math.abs(f) > 1e-5) {
      ctx.setLineDash([2, 10]);
      ctx.lineDashOffset = -Math.sign(f) * this.time * Math.min(160, 25 + Math.sqrt(Math.abs(f)) * 1500);
      ctx.strokeStyle = 'rgba(235,245,255,0.55)';
      ctx.lineWidth = 1.8;
      trace();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (o.pinched) {
      // pinch clamp at the middle of the tube (cubic Bézier at t = 0.5)
      const mx = 0.125 * ax + 0.375 * path[0] + 0.375 * path[2] + 0.125 * bx;
      const my = 0.125 * ay + 0.375 * path[1] + 0.375 * path[3] + 0.125 * by;
      ctx.save();
      ctx.translate(mx, my);
      ctx.fillStyle = '#c9ced4';
      ctx.strokeStyle = '#4d555d';
      ctx.lineWidth = 1;
      ctx.fillRect(-7, -6, 14, 4);
      ctx.strokeRect(-7, -6, 14, 4);
      ctx.fillRect(-7, 2, 14, 4);
      ctx.strokeRect(-7, 2, 14, 4);
      ctx.fillStyle = '#7d858d';
      ctx.fillRect(4, -6, 3, 12);
      ctx.restore();
    }
    const ends: [number, number, boolean][] = [[ax, ay, o.linked![0]], [bx, by, o.linked![1]]];
    for (const [x, y, linked] of ends) {
      ctx.beginPath();
      ctx.arc(x, y, linked ? 3.6 : 3.2, 0, Math.PI * 2);
      if (linked) {
        ctx.fillStyle = '#5a3220';
        ctx.fill();
      } else {
        ctx.fillStyle = '#1a1208';
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,150,100,0.95)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawTap(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    ctx.fillStyle = '#5b636b';
    roundRect(ctx, -26, -12, 52, 12, 3);
    ctx.fill();
    ctx.strokeStyle = '#c3cad1';
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-11, -12);
    ctx.lineTo(-11, -196);
    ctx.arc(8, -196, 19, Math.PI, 0);
    ctx.lineTo(27, -172);
    ctx.stroke();
    ctx.strokeStyle = '#e4e9ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-13, -20);
    ctx.lineTo(-13, -190);
    ctx.stroke();
    // hose barb
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(24, -172, 6, 10);
    // the lever turns with the valve
    const a = -Math.PI / 2 + (o.level ?? 0) * (Math.PI / 2);
    ctx.save();
    ctx.translate(-11, -120);
    ctx.rotate(a);
    ctx.fillStyle = '#3a7bd5';
    roundRect(ctx, -3, -34, 6, 34, 3);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2a2f35';
    ctx.beginPath();
    ctx.arc(-11, -120, 6, 0, Math.PI * 2);
    ctx.fill();
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-def.w / 2, -def.h, def.w, def.h + 4);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawSink(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    const w = def.w;
    const h = def.h;
    ctx.fillStyle = '#4c555e';
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h);
    ctx.lineTo(w / 2, -h);
    ctx.lineTo(w / 2 - 10, 0);
    ctx.lineTo(-w / 2 + 10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b3137';
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 6, -h + 6);
    ctx.lineTo(w / 2 - 6, -h + 6);
    ctx.lineTo(w / 2 - 14, -6);
    ctx.lineTo(-w / 2 + 14, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#15191d';
    ctx.beginPath();
    ctx.ellipse(0, -8, 10, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // drain nipple for the hose
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(w / 2 - 6, -39, 16, 6);
    ctx.strokeStyle = '#8a939c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h);
    ctx.lineTo(w / 2, -h);
    ctx.stroke();
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-w / 2 - 4, -h - 4, w + 18, h + 8);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawPorts(snap: Snapshot) {
    const { ctx } = this;
    ctx.save();
    for (const o of snap.objects) {
      for (const p of o.ports ?? []) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.strokeStyle = p.used ? 'rgba(160,170,180,0.5)' : 'rgba(120,240,170,0.95)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash(p.used ? [2, 2] : []);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawPump(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    const w = def.w;
    const h = def.h;
    ctx.fillStyle = '#2f4e6e';
    roundRect(ctx, -w / 2, -h + 8, w * 0.62, h - 8, 6);
    ctx.fill();
    ctx.fillStyle = '#4a5560';
    roundRect(ctx, -w / 2 + w * 0.6, -h + 14, w * 0.4, h - 18, 5);
    ctx.fill();
    ctx.fillStyle = '#1c2228';
    ctx.fillRect(-w / 2 + 4, -6, w - 8, 6);
    // fins
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let x = -w / 2 + 10; x < -w / 2 + w * 0.58; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, -h + 16);
      ctx.lineTo(x, -14);
      ctx.stroke();
    }
    const peri = def.kind === 'peristaltic';
    // inlet nipple (right for vacuum, both left inlet & right outlet for peristaltic)
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(w / 2 - 22, -h - 10, 8, 26);
    if (peri) {
      ctx.fillRect(-w / 2 + 14, -h - 10, 8, 26);
      ctx.strokeStyle = '#9aa1a8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w / 2 - 20, -h / 2 + 4, 11, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // vacuum exhaust
      ctx.fillStyle = '#6b747d';
      ctx.fillRect(-w / 2 - 6, -24, 8, 8);
    }
    ctx.fillStyle = o.on ? '#5be38a' : '#3a3f44';
    ctx.beginPath();
    ctx.arc(w / 2 - 14, -h + 26, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d7dee5';
    ctx.font = '600 8px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(peri ? 'PERISTALTIC' : 'VACUUM', -w / 2 + 8, -h + 20);
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-w / 2 - 8, -h - 14, w + 16, h + 18);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawSyringe(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    const x0 = -def.w / 2;
    const len = def.w - 40;
    const cy = -def.h / 2;
    const frac = Math.min(1, (o.gasVol ?? 0) / 100);
    // gas
    if (frac > 0) {
      ctx.fillStyle = 'rgba(200,225,245,0.18)';
      ctx.fillRect(x0 + 4, cy - 10, len * frac, 20);
    }
    // barrel
    ctx.fillStyle = GLASS_FILL;
    ctx.fillRect(x0, cy - 11, len, 22);
    ctx.strokeStyle = GLASS;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x0, cy - 11, len, 22);
    ctx.beginPath();
    ctx.moveTo(x0, cy - 3);
    ctx.lineTo(x0 - 6, cy - 2);
    ctx.lineTo(x0 - 6, cy + 2);
    ctx.lineTo(x0, cy + 3);
    ctx.stroke();
    ctx.fillStyle = 'rgba(200,215,230,0.7)';
    ctx.font = '6px system-ui';
    ctx.textAlign = 'center';
    for (let i = 1; i <= 10; i++) {
      const x = x0 + 4 + (len - 8) * (i / 10);
      ctx.fillRect(x - 0.3, cy - 11, 0.6, i % 5 === 0 ? 7 : 4);
      if (i % 2 === 0) ctx.fillText(String(i * 10), x, cy - 13);
    }
    // plunger
    const px = x0 + 4 + (len - 8) * frac;
    ctx.fillStyle = '#d9dee3';
    ctx.fillRect(px, cy - 9.5, 4, 19);
    ctx.fillStyle = 'rgba(220,228,236,0.85)';
    ctx.fillRect(px + 4, cy - 2, len + 24 - (px - x0), 4);
    ctx.fillRect(x0 + len + 28 - 2, cy - 9, 4, 18);
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x0 - 12, cy - 22, def.w + 20, 38);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawBalloon(o: ObjView, hl: boolean) {
    const { ctx } = this;
    const V = (o.gasVol ?? 0) / 1000;
    const r = balloonRadius(V);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    const col = o.color ?? '#e0505a';
    ctx.fillStyle = col;
    ctx.beginPath();
    if (V < 0.02) {
      // limp
      ctx.ellipse(0, -14, 5, 12, 0, 0, Math.PI * 2);
    } else ctx.ellipse(0, -10 - r, r * 0.92, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3, -6);
    ctx.lineTo(3, -6);
    ctx.lineTo(2, 2);
    ctx.lineTo(-2, 2);
    ctx.closePath();
    ctx.fill();
    if (V >= 0.02) {
      const g = ctx.createRadialGradient(-r * 0.35, -10 - r * 1.35, 1, -r * 0.35, -10 - r * 1.35, r * 0.6);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, -10 - r, r * 0.92, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      const rr = V < 0.02 ? 14 : r + 4;
      ctx.strokeRect(-rr, -14 - rr * 2, rr * 2, rr * 2 + 18);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawDummy(o: ObjView, hl: boolean) {
    const b = o.body;
    if (!b) return;
    const { ctx } = this;
    const t = this.time;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    // breathing and heartbeat, from the simulated rates
    const breath = 0.5 + 0.5 * Math.sin((t * b.rr * Math.PI * 2) / 60);
    const beat = Math.pow(Math.max(0, Math.sin((t * b.hr * Math.PI * 2) / 60)), 8);
    const slump = b.consc < 0.4 ? 0.28 : b.consc < 0.75 ? 0.1 : 0;
    const chest = 1 + 0.012 * breath;
    const plastic = '#9aa5b0';
    const coat = '#e7ebee';
    const glove = '#7fb0dc';
    const line = 'rgba(30,38,46,0.6)';
    const poly = (p: Pt[]) => pathPoly(ctx, p, true);
    const circle = (c: Pt, r: number) => {
      ctx.beginPath();
      ctx.arc(c[0], c[1], r, 0, Math.PI * 2);
    };
    const tilted = (fn: () => void) => {
      ctx.save();
      ctx.translate(0, -372);
      ctx.rotate(slump);
      ctx.translate(0, 372);
      fn();
      ctx.restore();
    };
    if (b.xray) {
      // ── X-ray: dark silhouette, organs coloured by their state ──
      ctx.fillStyle = 'rgba(8,22,36,0.88)';
      ctx.strokeStyle = statusColor(b.organs.skin);
      ctx.lineWidth = 2;
      for (const part of [ARM_L, ARM_R]) {
        poly(part);
        ctx.fill();
        ctx.stroke();
      }
      ctx.save();
      ctx.scale(chest, 1);
      poly(TORSO);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      poly(NECK);
      ctx.fill();
      for (const h of HANDS) {
        circle(h, HAND_R);
        ctx.fill();
        ctx.stroke();
      }
      tilted(() => {
        circle(HEAD, HEAD_R);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(200,225,240,0.25)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(HEAD[0], HEAD[1] - 4, HEAD_R - 9, Math.PI * 0.85, Math.PI * 2.15);
        ctx.stroke();
        ctx.fillStyle = statusColor(b.organs.eyes);
        for (const e of EYES) {
          circle(e, EYE_R - 2);
          ctx.fill();
        }
        // nose and mouth into the windpipe
        ctx.strokeStyle = statusColor(b.organs.airway);
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -432);
        ctx.lineTo(0, -404);
        ctx.stroke();
      });
      ctx.strokeStyle = statusColor(b.organs.airway);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -404);
      ctx.lineTo(0, -300);
      ctx.lineTo(-30, -270);
      ctx.moveTo(0, -300);
      ctx.lineTo(30, -270);
      ctx.stroke();
      ctx.lineCap = 'butt';
      // spine and ribs
      ctx.strokeStyle = 'rgba(200,225,240,0.22)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, -370);
      ctx.lineTo(0, -10);
      ctx.stroke();
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(0, -320 + i * 30, 112 - i * 4, 22, 0, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }
      // lungs swell with each breath
      const lc = statusColor(b.organs.lungs);
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * 58, -230);
        ctx.scale(1 + 0.06 * breath, 1 + 0.05 * breath);
        ctx.fillStyle = withAlpha(lc, 0.38);
        ctx.strokeStyle = lc;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 46, 92, s * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // blood: CO makes it cherry red, low oxygen dark and bluish
      const blood = b.cohb > 0.15 ? '#ff5c7a' : b.spo2 < 88 ? '#7d4f9e' : '#c8424c';
      ctx.strokeStyle = blood;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(14, -232);
      ctx.bezierCurveTo(30, -300, -20, -310, -12, -250);
      ctx.lineTo(-12, -20);
      ctx.moveTo(-12, -60);
      ctx.lineTo(-70, -10);
      ctx.moveTo(-12, -60);
      ctx.lineTo(50, -10);
      ctx.moveTo(-4, -300);
      ctx.lineTo(-24, -380);
      ctx.moveTo(4, -300);
      ctx.lineTo(24, -380);
      ctx.moveTo(-20, -290);
      ctx.lineTo(-140, -330);
      ctx.lineTo(-165, -110);
      ctx.moveTo(20, -290);
      ctx.lineTo(140, -330);
      ctx.lineTo(165, -110);
      ctx.stroke();
      ctx.strokeStyle = statusColor(b.organs.blood);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      // heart (on the dummy's left, the viewer's right), beating at the simulated rate
      ctx.save();
      ctx.translate(22, -225);
      ctx.scale(1 + 0.12 * beat, 1 + 0.12 * beat);
      ctx.fillStyle = withAlpha(blood, 0.85);
      ctx.strokeStyle = statusColor(b.organs.heart);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 30);
      ctx.bezierCurveTo(-42, 4, -32, -34, 0, -16);
      ctx.bezierCurveTo(32, -34, 42, 4, 0, 30);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (hl) {
        ctx.font = '600 13px system-ui';
        ctx.textAlign = 'left';
        const lab = (txt: string, x: number, y: number, lvl: number) => {
          ctx.fillStyle = statusColor(lvl);
          ctx.fillText(txt, x, y);
        };
        lab('eyes', 64, -470, b.organs.eyes);
        lab('airway', 14, -350, b.organs.airway);
        lab('lungs', 108, -260, b.organs.lungs);
        lab('heart', 58, -195, b.organs.heart);
        lab('blood', 60, -30, b.organs.blood);
        lab('skin', 120, -6, b.organs.skin);
      }
    } else {
      // ── Normal view: a plastic manikin with whatever protective equipment it wears ──
      const tint = b.surface > 0.12 ? `rgba(225,70,50,${Math.min(0.6, b.surface * 0.65).toFixed(2)})` : '';
      const exposed = () => {
        ctx.fillStyle = plastic;
        ctx.fill();
        if (tint) {
          ctx.fillStyle = tint;
          ctx.fill();
        }
      };
      ctx.strokeStyle = line;
      ctx.lineWidth = 2;
      for (const part of [ARM_L, ARM_R]) {
        poly(part);
        if (b.coat) {
          ctx.fillStyle = coat;
          ctx.fill();
        } else exposed();
        ctx.stroke();
      }
      ctx.save();
      ctx.scale(chest, 1);
      poly(TORSO);
      if (b.coat) {
        ctx.fillStyle = coat;
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#b9c1c8';
        ctx.beginPath();
        ctx.moveTo(-40, -372);
        ctx.lineTo(0, -260);
        ctx.lineTo(40, -372);
        ctx.moveTo(0, -260);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.fillStyle = '#9aa3ab';
        for (let y = -230; y < -20; y += 55) {
          circle([6, y], 4);
          ctx.fill();
        }
      } else {
        exposed();
        ctx.stroke();
      }
      ctx.restore();
      poly(NECK);
      exposed();
      for (const h of HANDS) {
        circle(h, HAND_R);
        if (b.coat) {
          ctx.fillStyle = glove;
          ctx.fill();
        } else exposed();
        ctx.strokeStyle = line;
        ctx.stroke();
      }
      tilted(() => {
        circle(HEAD, HEAD_R);
        exposed();
        ctx.strokeStyle = line;
        ctx.stroke();
        for (const e of EYES) {
          // reddened when injured, shut when unresponsive
          ctx.fillStyle = b.organs.eyes > 0.12 ? `rgba(230,80,70,${(0.4 + b.organs.eyes * 0.6).toFixed(2)})` : '#f1f4f6';
          ctx.beginPath();
          ctx.ellipse(e[0], e[1], EYE_R, b.consc < 0.4 ? 1.5 : 6, 0, 0, Math.PI * 2);
          ctx.fill();
          if (b.consc >= 0.4) {
            ctx.fillStyle = '#2a3138';
            circle(e, 3);
            ctx.fill();
          }
        }
        ctx.strokeStyle = 'rgba(30,38,46,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-14, -415);
        ctx.quadraticCurveTo(0, b.worst >= 2 ? -421 : -409, 14, -415);
        ctx.stroke();
        if (b.goggles) {
          ctx.fillStyle = 'rgba(170,220,250,0.35)';
          ctx.strokeStyle = '#3d6b8c';
          ctx.lineWidth = 3;
          roundRect(ctx, -46, -472, 92, 32, 12);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-46, -456);
          ctx.lineTo(-60, -452);
          ctx.moveTo(46, -456);
          ctx.lineTo(60, -452);
          ctx.stroke();
        }
        if (b.oxygen) {
          ctx.fillStyle = 'rgba(140,230,170,0.45)';
          ctx.strokeStyle = '#3e9a63';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, -422, 22, 18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (b.wetEyes) {
          ctx.fillStyle = 'rgba(200,235,255,0.7)';
          for (const e of EYES) {
            circle([e[0] + 6, e[1] + 10], 3);
            ctx.fill();
          }
        }
      });
      if (b.oxygen) {
        ctx.strokeStyle = '#3e9a63';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -404);
        ctx.quadraticCurveTo(60, -330, 40, -200);
        ctx.stroke();
      }
      if (b.wetSkin) {
        ctx.fillStyle = 'rgba(200,235,255,0.55)';
        for (let i = 0; i < 7; i++) {
          circle([-90 + hash(o.id + i) * 180, -340 + hash(o.id * 7 + i) * 300], 3 + hash(i) * 3);
          ctx.fill();
        }
      }
      if (b.cold > 0.12) {
        ctx.fillStyle = `rgba(220,240,255,${Math.min(0.5, b.cold * 0.6).toFixed(2)})`;
        for (const h of HANDS) {
          circle(h, HAND_R - 4);
          ctx.fill();
        }
      }
    }
    if (b.mark) {
      // where the last injection went: a puncture with a bruise that darkens with tissue damage
      ctx.fillStyle = b.site > 0.12 ? statusColor(b.site) : 'rgba(150,60,70,0.7)';
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(b.mark[0], b.mark[1], 6 + 10 * b.site, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#7a1e28';
      ctx.beginPath();
      ctx.arc(b.mark[0], b.mark[1], 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.rinsing) {
      // safety shower / eyewash running
      ctx.strokeStyle = 'rgba(140,200,255,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const x = -150 + i * 23;
        const ph = (t * 900 + i * 97) % 160;
        ctx.beginPath();
        ctx.moveTo(x, -540 + ph);
        ctx.lineTo(x, -500 + ph);
        ctx.stroke();
      }
    }
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-192, -516, 384, 520);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  /** Liquid syringe: needle tip at the origin, barrel pointing up; liquid sits at the needle end. */
  private drawPsu(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.fillStyle = '#2d3640';
    roundRect(ctx, -def.w / 2, -def.h, def.w, def.h, 5);
    ctx.fill();
    ctx.strokeStyle = hl ? '#8fd3ff' : '#4a5663';
    ctx.lineWidth = hl ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#0b1a14';
    roundRect(ctx, -def.w / 2 + 8, -def.h + 8, def.w - 16, 28, 3);
    ctx.fill();
    ctx.font = '600 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = o.on ? '#6dff9c' : '#35523f';
    const shownV = o.on ? (o.outV ?? 0) : (o.volts ?? 0);
    ctx.fillText(shownV >= 1000 ? `${(shownV / 1000).toFixed(2)} kV` : `${shownV.toFixed(2)} V`, -def.w / 2 + 14, -def.h + 20);
    ctx.fillStyle = o.on ? (o.cc ? '#ffb454' : '#6dff9c') : '#35523f';
    ctx.fillText(`${(o.on ? (o.outA ?? 0) : (o.ilim ?? 0)).toFixed(3)} A${o.on && o.cc ? ' CC' : ''}${o.raw ? ' RAW' : ''}`, -def.w / 2 + 14, -def.h + 33);
    ctx.fillStyle = o.on ? '#4cd964' : '#555';
    ctx.beginPath();
    ctx.arc(def.w / 2 - 18, -14, 4, 0, Math.PI * 2);
    ctx.fill();
    const terminals: [number, string, string][] = [[-def.w / 2 + 24, '#d33', '+'], [-def.w / 2 + 52, '#222', '−']];
    for (const [x, c, s] of terminals) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, -14, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cfd6dd';
      ctx.font = '10px sans-serif';
      ctx.fillText(s, x - 3, -2);
    }
    ctx.restore();
    if (o.arc) this.drawArc(o.arc);
    // leads to the electrodes it is feeding
    for (const wr of o.wires ?? []) {
      const sx = o.x + (wr.pole === '+' ? -def.w / 2 + 24 : -def.w / 2 + 52);
      ctx.strokeStyle = wr.pole === '+' ? '#d33' : '#333';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, o.y - 14);
      ctx.bezierCurveTo(sx, o.y + 40, wr.x, wr.y - 60, wr.x, wr.y);
      ctx.stroke();
    }
  }

  /** Colour of a hot body: nothing below ~700 K, then dull red through orange to white. */
  private glowColor(T: number, alpha: number): string | null {
    const t = Math.max(0, Math.min(1, (T - 700) / 1100));
    if (t <= 0) return null;
    return `rgba(255,${Math.round(70 + 170 * t)},${Math.round(20 + 200 * t * t)},${alpha * (0.25 + 0.75 * t)})`;
  }

  /** All three heaters are drawn see-through: a cut-away, so what sits inside stays visible. */
  private drawChamber(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    const b = chamberBox(o, def);
    const T = o.plateT ?? 295;
    const P = o.chP ?? 1;
    ctx.save();
    // body
    ctx.fillStyle = 'rgba(70,80,92,0.55)';
    roundRect(ctx, b.x0, b.top, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = hl ? '#8fd3ff' : 'rgba(190,200,210,0.6)';
    ctx.lineWidth = hl ? 2.5 : 1.5;
    ctx.stroke();
    // window onto the chamber: tinted by the gas in it, darker as the air thins out
    const iw = b.ix1 - b.ix0;
    const ih = b.floor - b.itop;
    ctx.fillStyle = 'rgba(16,22,28,0.92)';
    ctx.fillRect(b.ix0, b.itop, iw, ih);
    const dens = Math.max(0.05, Math.min(1, Math.sqrt(P)));
    const tint = o.gasTint;
    ctx.fillStyle = tint ? rgba(tint, 0.6 + 0.4 * dens) : `rgba(150,190,215,${(0.07 * dens).toFixed(3)})`;
    ctx.fillRect(b.ix0, b.itop, iw, ih);
    // temperature wash: warm glow when hot, cold blue when chilled
    if (T > 330) {
      ctx.fillStyle = `rgba(255,${Math.max(60, 190 - (T - 330) * 0.5) | 0},60,${Math.min(0.3, (T - 330) / 900).toFixed(3)})`;
      ctx.fillRect(b.ix0, b.itop, iw, ih);
    } else if (T < 280) {
      ctx.fillStyle = `rgba(120,190,255,${Math.min(0.25, (280 - T) / 200).toFixed(3)})`;
      ctx.fillRect(b.ix0, b.itop, iw, ih);
    }
    ctx.strokeStyle = 'rgba(190,205,220,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.ix0, b.itop, iw, ih);
    // shelf
    ctx.fillStyle = 'rgba(120,130,140,0.9)';
    ctx.fillRect(b.ix0, b.floor, iw, 5);
    // glass reflection
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.moveTo(b.ix0, b.itop);
    ctx.lineTo(b.ix0 + iw * 0.35, b.itop);
    ctx.lineTo(b.ix0 + iw * 0.1, b.floor);
    ctx.lineTo(b.ix0, b.floor);
    ctx.fill();
    // control strip on the plinth
    const px = b.x0 + 10;
    const py = o.y - 28;
    ctx.fillStyle = 'rgba(15,20,25,0.75)';
    const stripW = Math.min(300, b.w - 40);
    roundRect(ctx, px, py, stripW, 22, 3);
    ctx.fill();
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = o.on ? '#7fe0a0' : '#7d8792';
    const ps = P < 0.1 ? `${(P * 1013.25).toFixed(P < 0.01 ? 1 : 0)} mbar` : `${P.toFixed(2)} atm`;
    const gas = (o.atm ?? []).slice(0, 3).map(([f, x]) => `${f} ${(x * 100).toFixed(x > 0.995 ? 0 : 1)}%`).join(' ');
    ctx.fillText(`${(T - 273.15).toFixed(0)}°C  ${ps}  ${gas}`, px + 6, py + 14, Math.max(40, stripW - 12));
    ctx.fillStyle = o.on ? '#4ad07a' : '#7d8792';
    ctx.beginPath();
    ctx.arc(b.x1 - 16, o.y - 17, 4, 0, Math.PI * 2);
    ctx.fill();
    // door seal: a gasket line round the window (green sealed, amber leaking) and the gas in / out nipples
    const sealed = o.sealed !== false;
    ctx.strokeStyle = sealed ? 'rgba(90,200,130,0.7)' : 'rgba(240,170,60,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash(sealed ? [] : [6, 5]);
    ctx.strokeRect(b.ix0 - 1, b.itop - 1, iw + 2, ih + 2);
    ctx.setLineDash([]);
    for (const [nx, dir] of [[b.x0, -1], [b.x1, 1]] as const) {
      const ny = b.itop + 36;
      ctx.fillStyle = '#8a96a3';
      ctx.fillRect(Math.min(nx, nx + dir * 8), ny - 3, 8, 6);
    }
    ctx.restore();
  }

  private drawFurnace(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    const x0 = o.x - def.w / 2;
    const top = o.y - def.h;
    ctx.save();
    ctx.fillStyle = 'rgba(150,160,170,0.10)';
    roundRect(ctx, x0, top, def.w, def.h, 8);
    ctx.fill();
    ctx.strokeStyle = hl ? '#8fd3ff' : 'rgba(190,200,210,0.55)';
    ctx.lineWidth = hl ? 2.5 : 1.5;
    ctx.stroke();
    // the chamber
    const cx = x0 + 22;
    const cy = top + 18;
    const cw = def.w - 44;
    const ch = def.h - 40;
    const g = this.glowColor(o.plateT ?? 295, 0.5);
    ctx.fillStyle = g ?? 'rgba(20,24,30,0.25)';
    roundRect(ctx, cx, cy, cw, ch, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,125,135,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // heating elements: zig-zag wire along the back wall and floor
    const el = this.glowColor(Math.max(o.plateT ?? 295, o.on ? 800 : 0), 1) ?? 'rgba(160,160,170,0.5)';
    ctx.strokeStyle = el;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const x = cx + 8 + ((cw - 16) * i) / 14;
      ctx.lineTo(x, i % 2 ? cy + 10 : cy + 22);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const x = cx + 8 + ((cw - 16) * i) / 14;
      ctx.lineTo(x, i % 2 ? cy + ch - 10 : cy + ch - 22);
    }
    ctx.stroke();
    if (g) {
      ctx.shadowColor = g;
      ctx.shadowBlur = 24;
      ctx.strokeRect(cx, cy, cw, ch);
      ctx.shadowBlur = 0;
    }
    // readout
    ctx.fillStyle = 'rgba(15,20,25,0.7)';
    roundRect(ctx, x0 + 8, o.y - 20, 90, 15, 3);
    ctx.fill();
    ctx.fillStyle = o.on ? '#ff8a4a' : '#7d8792';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${((o.plateT ?? 295) - 273.15).toFixed(0)}° / ${((o.setpoint ?? 0) - 273.15).toFixed(0)}°`, x0 + 12, o.y - 9);
    ctx.fillStyle = o.on ? '#ff6b4a' : '#7d8792';
    ctx.beginPath();
    ctx.arc(x0 + def.w - 14, o.y - 12, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawInduction(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    const x0 = o.x - def.w / 2;
    const top = o.y - def.h;
    const on = !!o.on;
    const pw = Math.min(1, (o.pw ?? 0) / 8000);
    ctx.save();
    // coil: a stack of see-through turns around the working space
    const turns = 7;
    for (let i = 0; i < turns; i++) {
      const y = top + 14 + ((def.h - 36) * i) / (turns - 1);
      ctx.strokeStyle = on ? `rgba(90,210,230,${0.45 + 0.4 * pw})` : 'rgba(185,120,70,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(o.x, y, def.w / 2 - 6, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (on) {
      ctx.strokeStyle = `rgba(120,220,240,${0.15 + 0.3 * pw})`;
      ctx.lineWidth = 1;
      for (const f of [-0.45, -0.15, 0.15, 0.45]) {
        ctx.beginPath();
        ctx.moveTo(o.x + f * def.w, o.y - 8);
        ctx.bezierCurveTo(o.x + f * def.w * 1.6, top - 18, o.x + f * def.w * 1.6, top - 18, o.x + f * def.w, top + 6);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(70,78,88,0.45)';
    roundRect(ctx, x0 - 6, o.y - 14, def.w + 12, 14, 4);
    ctx.fill();
    ctx.strokeStyle = hl ? '#8fd3ff' : 'rgba(150,160,170,0.6)';
    ctx.lineWidth = hl ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = on ? '#6de8ff' : '#7d8792';
    ctx.font = '600 9px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(on ? `${((o.pw ?? 0) / 1000).toFixed(1)} kW` : 'off', x0 + 2, o.y - 4);
    ctx.restore();
  }

  private drawArcMelter(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    const x0 = o.x - def.w / 2;
    const top = o.y - def.h;
    const hearth = o.y - def.h * 0.38;
    ctx.save();
    // hood: a see-through dome
    ctx.strokeStyle = hl ? '#8fd3ff' : 'rgba(170,185,200,0.5)';
    ctx.fillStyle = 'rgba(150,170,190,0.08)';
    ctx.lineWidth = hl ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 6, hearth);
    ctx.lineTo(x0 + 6, top + 50);
    ctx.quadraticCurveTo(x0 + 6, top, o.x, top);
    ctx.quadraticCurveTo(x0 + def.w - 6, top, x0 + def.w - 6, top + 50);
    ctx.lineTo(x0 + def.w - 6, hearth);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // water-cooled copper hearth
    ctx.fillStyle = 'rgba(199,123,74,0.55)';
    roundRect(ctx, x0, hearth, def.w, o.y - hearth, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,190,255,0.5)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x0 + 12, o.y - 10);
    ctx.lineTo(x0 + def.w - 12, o.y - 10);
    ctx.stroke();
    ctx.setLineDash([]);
    // tungsten electrode coming down from the top
    ctx.strokeStyle = '#d9dde2';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(o.x, top - 6);
    ctx.lineTo(o.x, hearth - 44);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(o.x, hearth - 44);
    ctx.lineTo(o.x, hearth - 36);
    ctx.stroke();
    if (o.arcing) {
      this.drawArc([o.x, hearth - 36, o.x + 2, hearth - 6]);
      const grd = ctx.createRadialGradient(o.x, hearth - 20, 2, o.x, hearth - 20, 70);
      grd.addColorStop(0, 'rgba(220,230,255,0.45)');
      grd.addColorStop(1, 'rgba(220,230,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(o.x - 70, hearth - 90, 140, 140);
    }
    ctx.fillStyle = o.on ? '#9fd0ff' : '#7d8792';
    ctx.font = '600 9px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(o.on ? `${(o.ilim ?? 0).toFixed(0)} A` : 'off', x0 + 8, o.y - 14);
    ctx.restore();
  }

  private drawArc(a: [number, number, number, number]) {
    const { ctx } = this;
    const n = 14;
    ctx.save();
    for (const [w, c] of [[8, 'rgba(150,170,255,0.25)'], [3, 'rgba(200,215,255,0.8)'], [1.2, '#ffffff']] as [number, string][]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      const t0 = performance.now();
      for (let i = 1; i < n; i++) {
        const f = i / n;
        const j = (Math.sin(t0 * 0.09 + i * 7.3) + Math.sin(t0 * 0.13 + i * 3.1)) * 5;
        ctx.lineTo(a[0] + (a[2] - a[0]) * f + j * 0.8, a[1] + (a[3] - a[1]) * f + j);
      }
      ctx.lineTo(a[2], a[3]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLead(o: ObjView, hl: boolean) {
    const { ctx } = this;
    if (!o.ends) return;
    const [ax, ay, bx, by] = o.ends;
    ctx.save();
    ctx.strokeStyle = o.pole === '+' ? '#d33' : o.pole === '-' ? '#2b2b2b' : '#8a8f96';
    ctx.lineWidth = hl ? 4 : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) + 28, bx, by);
    ctx.stroke();
    for (const [x, y, on] of [[ax, ay, o.linked?.[0]], [bx, by, o.linked?.[1]]] as [number, number, boolean | undefined][]) {
      ctx.fillStyle = on ? '#ffd24a' : '#b8bcc2';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A free-standing lump of a solid: shaded block, a puddle when molten, glowing when hot. */
  private drawBlock(o: ObjView, hl: boolean) {
    const { ctx } = this;
    const w = o.bw ?? 30;
    const h = o.bh ?? 20;
    const liq = o.liqFrac ?? 0;
    const molten = liq > 0.5;
    const ww = molten ? w * 1.3 : w;
    const hh = molten ? Math.max(3, h * 0.5) : h;
    const base = o.blockColor ?? '#aab';
    const glow = this.glowColor(o.T, 0.9);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 1, ww / 2 + 3, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = 8 + Math.min(18, (o.T - 700) / 60);
    }
    ctx.fillStyle = base;
    if (molten) {
      ctx.beginPath();
      ctx.moveTo(-ww / 2, 0);
      ctx.quadraticCurveTo(-ww / 2, -hh, -ww / 4, -hh);
      ctx.quadraticCurveTo(0, -hh * 1.25, ww / 4, -hh);
      ctx.quadraticCurveTo(ww / 2, -hh, ww / 2, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      roundRect(ctx, -ww / 2, -hh, ww, hh, Math.min(4, hh / 3));
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    if (!molten) {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      roundRect(ctx, -ww / 2, -hh, ww, Math.max(1.5, hh * 0.28), Math.min(4, hh / 3));
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(-ww / 2 + 1, -Math.max(1.5, hh * 0.22), ww - 2, Math.max(1.5, hh * 0.22));
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.ellipse(-ww / 6, -hh * 0.75, ww / 6, hh / 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (glow) {
      ctx.fillStyle = glow;
      if (molten) {
        ctx.beginPath();
        ctx.ellipse(0, -hh / 2, ww / 2, hh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        roundRect(ctx, -ww / 2, -hh, ww, hh, Math.min(4, hh / 3));
        ctx.fill();
      }
    }
    ctx.strokeStyle = hl ? '#8fd3ff' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = hl ? 2 : 1;
    if (!molten) {
      roundRect(ctx, -ww / 2, -hh, ww, hh, Math.min(4, hh / 3));
      ctx.stroke();
    }
    if (ww > 26 && hh > 12 && o.blockFormula) {
      ctx.fillStyle = 'rgba(20,20,25,0.75)';
      ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(o.blockFormula, 0, -hh / 2 + 3.5);
    }
    if ((o.activity ?? 0) > 1e3) {
      const a = Math.min(1, 0.35 + Math.log10(o.activity!) / 20);
      const g = ctx.createRadialGradient(0, -hh / 2, 1, 0, -hh / 2, Math.max(ww, hh) * 0.9);
      g.addColorStop(0, `rgba(140,255,120,${0.35 * a})`);
      g.addColorStop(1, 'rgba(140,255,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-ww, -hh * 2.2, ww * 2, hh * 3);
      ctx.fillStyle = `rgba(60,200,60,${a})`;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('☢', 0, -hh - 4);
    }
    if ((o.wet ?? 0) > 0.02) {
      ctx.fillStyle = 'rgba(140,195,240,0.55)';
      roundRect(ctx, -ww / 2 + 1, -hh - 2, ww - 2, 3.5, 1.7);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,230,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(-ww / 5, -hh - 2.5, 2.5, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if ((o.fizz ?? 0) > 0) {
      const t = performance.now() / 300;
      ctx.fillStyle = 'rgba(235,245,255,0.8)';
      for (let i = 0; i < 5; i++) {
        const ph = (t + i * 0.37) % 1;
        ctx.beginPath();
        ctx.arc(((i * 7919) % 100) / 100 * ww - ww / 2, -hh - 4 - ph * 16, 1.6 * (1 - ph * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (o.burning) {
      const g = ctx.createRadialGradient(0, -hh - 6, 1, 0, -hh - 6, 34);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.4, 'rgba(255,255,230,0.5)');
      g.addColorStop(1, 'rgba(255,255,200,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -hh - 6, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSolid(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    const T = o.solidT ?? 295;
    const glow = Math.max(0, Math.min(1, (T - 650) / 700));
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    const base: Record<string, string> = { fusewire: '#c77b4a', curod: '#c77b4a', carbonrod: '#2f3237', saltblock: '#e8e8ee', glassrod: 'rgba(191,226,234,0.6)', woodblock: '#a67c52' };
    ctx.fillStyle = o.blown ? '#555' : base[o.type] ?? '#888';
    const h = Math.max(def.h, 2);
    ctx.fillRect(-def.w / 2, -h, def.w, h);
    if (o.charred) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-def.w / 2, -h / 2);
      ctx.lineTo(def.w / 2, -h / 2);
      ctx.stroke();
    }
    if (glow > 0 && !o.blown) {
      ctx.fillStyle = `rgba(255,${Math.round(180 - glow * 100)},60,${0.25 + glow * 0.6})`;
      ctx.fillRect(-def.w / 2 - 2, -h - 2, def.w + 4, h + 4);
    }
    ctx.strokeStyle = hl ? '#8fd3ff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = hl ? 2 : 1;
    ctx.strokeRect(-def.w / 2, -h, def.w, h);
    for (const x of [-def.w / 2, def.w / 2]) {
      ctx.fillStyle = '#b8bcc2';
      ctx.beginPath();
      ctx.arc(x, -h / 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawElectrode(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    ctx.fillStyle = o.matColor ?? '#555';
    ctx.fillRect(-6, -def.h + 40, 12, def.h - 40);
    ctx.fillStyle = '#222';
    ctx.fillRect(-4, -def.h, 8, 42);
    ctx.fillStyle = o.pole === '-' ? '#222' : '#d33';
    ctx.beginPath();
    ctx.arc(0, -def.h + 6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(o.pole === '-' ? '−' : '+', 0, -def.h + 9);
    if (hl) {
      ctx.strokeStyle = '#8fd3ff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-7, -def.h, 14, def.h);
    }
    if ((o.amps ?? 0) > 0.002) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      const n = Math.min(8, 2 + Math.round((o.amps ?? 0) * 5));
      for (let i = 0; i < n; i++) {
        const t = (performance.now() / 700 + i * 0.37) % 1;
        ctx.beginPath();
        ctx.arc(((i * 5) % 11) - 5, -4 - t * 50, 1.2 + (i % 3) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawAnalyzer(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    ctx.fillStyle = def.analyzer === 'nmr' ? '#3d5a7a' : '#5b4a6e';
    roundRect(ctx, -def.w / 2, -def.h, def.w, def.h, 6);
    ctx.fill();
    ctx.strokeStyle = hl ? '#8fd3ff' : '#222';
    ctx.lineWidth = hl ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#0c1410';
    roundRect(ctx, -def.w / 2 + 6, -def.h + 8, def.w - 12, 58, 3);
    ctx.fill();
    ctx.fillStyle = '#7dff8a';
    ctx.font = '600 8px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(def.analyzer === 'nmr' ? '1H NMR' : 'MS', -def.w / 2 + 9, -def.h + 18, def.w - 18);
    const lines = o.an?.lines ?? [];
    if (!lines.length) ctx.fillText('no sample', -def.w / 2 + 9, -def.h + 32, def.w - 18);
    lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, -def.w / 2 + 9, -def.h + 30 + i * 10, def.w - 18));
    ctx.fillStyle = '#ccc';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(def.analyzer === 'nmr' ? 'NMR' : 'Mass spec', 0, -def.h + 84);
    ctx.restore();
  }

  private drawGeiger(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    ctx.fillStyle = '#d8b21f';
    roundRect(ctx, -def.w / 2, -def.h, def.w, def.h - 14, 6);
    ctx.fill();
    ctx.strokeStyle = hl ? '#8fd3ff' : '#6b5a10';
    ctx.lineWidth = hl ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.fillRect(-def.w / 2 + 4, -14, def.w - 8, 14);
    ctx.fillStyle = '#9ab';
    ctx.fillRect(-def.w / 2 + 8, -12, def.w - 16, 10);
    ctx.fillStyle = '#101a10';
    roundRect(ctx, -def.w / 2 + 6, -def.h + 8, def.w - 12, 26, 3);
    ctx.fill();
    ctx.fillStyle = '#7dff8a';
    ctx.font = '600 11px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round((o.cps ?? 0) * 60)}`, 0, -def.h + 21);
    ctx.font = '8px sans-serif';
    ctx.fillText('CPM', 0, -def.h + 31);
    ctx.fillStyle = '#222';
    ctx.font = '9px ui-monospace, monospace';
    ctx.fillText(`${(o.usv ?? 0).toFixed(2)} µSv/h`, 0, -def.h + 50);
    ctx.restore();
  }

  private drawSource(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    ctx.fillStyle = o.type === 'bagen' ? '#4a5560' : '#b8bcc2';
    roundRect(ctx, -def.w / 2, -def.h, def.w, def.h, 3);
    ctx.fill();
    ctx.strokeStyle = hl ? '#8fd3ff' : '#555';
    ctx.lineWidth = hl ? 2 : 1;
    ctx.stroke();
    // radiation trefoil, as a simple three-bladed mark
    const cy = -def.h / 2;
    const r = Math.min(def.h, 22) * 0.38;
    ctx.fillStyle = '#f2c500';
    ctx.beginPath();
    ctx.arc(0, cy, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.arc(0, cy, r * 1.3, a - 0.5, a + 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, cy, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawShield(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    const h = Math.max(def.h, 3);
    ctx.fillStyle = o.type === 'leadbrick' ? '#5e6672' : o.type === 'waxblock' ? '#e8e2c8' : o.type === 'alplate' ? '#c4cbd3' : '#f1ead6';
    ctx.fillRect(-def.w / 2, -h, def.w, h);
    ctx.strokeStyle = hl ? '#8fd3ff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = hl ? 2 : 1;
    ctx.strokeRect(-def.w / 2, -h, def.w, h);
    ctx.restore();
  }

  private drawInjector(o: ObjView, hl: boolean) {
    const s = o.injector;
    if (!s) return;
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    const needle = 34;
    const len = 100; // 10 mL scale
    const w = 12;
    const b0 = -needle;
    // needle and hub
    ctx.strokeStyle = '#c9d2da';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, b0 + 4);
    ctx.stroke();
    ctx.fillStyle = '#6aa9d8';
    ctx.fillRect(-3.5, b0 - 2, 7, 6);
    // contents
    const liqH = (Math.min(10, s.liq) / 10) * len;
    const gasH = (Math.min(10 - Math.min(10, s.liq), s.gas) / 10) * len;
    ctx.fillStyle = s.color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-w / 2 + 1.5, b0 - 4 - liqH, w - 3, liqH);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(220,235,250,0.12)';
    ctx.fillRect(-w / 2 + 1.5, b0 - 4 - liqH - gasH, w - 3, gasH);
    // plunger and rod
    const py = b0 - 4 - liqH - gasH;
    ctx.fillStyle = '#2b3138';
    ctx.fillRect(-w / 2 + 1.5, py - 4, w - 3, 4);
    ctx.fillStyle = '#d9dee3';
    ctx.fillRect(-1.5, b0 - len - 22, 3, py - (b0 - len - 22));
    ctx.fillRect(-9, b0 - len - 25, 18, 3);
    // barrel
    ctx.strokeStyle = GLASS;
    ctx.lineWidth = 1.4;
    roundRect(ctx, -w / 2, b0 - len - 6, w, len + 6, 2);
    ctx.stroke();
    ctx.fillRect(-w / 2 - 5, b0 - len - 6, w + 10, 2);
    ctx.strokeStyle = 'rgba(196,226,244,0.5)';
    ctx.lineWidth = 0.6;
    for (let i = 1; i < 10; i++) {
      const y = b0 - 4 - (i / 10) * len;
      ctx.beginPath();
      ctx.moveTo(w / 2 - (i % 5 ? 3 : 5), y);
      ctx.lineTo(w / 2, y);
      ctx.stroke();
    }
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-12, -160, 24, 164);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawProbe(o: ObjView, def: DeviceDef, hl: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.angle);
    if (def.probe === 'thermometer') {
      ctx.fillStyle = 'rgba(230,240,250,0.35)';
      roundRect(ctx, -3, -def.h, 6, def.h, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(230,240,250,0.8)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      const t = Math.max(0, Math.min(1, ((o.T ?? 295) - 253) / 393));
      ctx.fillStyle = '#d33';
      ctx.beginPath();
      ctx.arc(0, -4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (def.probe === 'ph') {
      ctx.fillStyle = '#2b3138';
      roundRect(ctx, -5, -def.h, 10, def.h - 20, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(220,235,250,0.5)';
      roundRect(ctx, -4, -22, 8, 22, 4);
      ctx.fill();
    } else {
      ctx.fillStyle = '#2b3138';
      ctx.beginPath();
      ctx.arc(0, -def.h + 18, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e6e9ed';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#7d858e';
      ctx.fillRect(-3, -def.h + 34, 6, def.h - 34);
    }
    if (hl) {
      ctx.strokeStyle = 'rgba(120,200,255,0.7)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-def.w / 2 - 6, -def.h - 6, def.w + 12, def.h + 12);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawParticles(snap: Snapshot) {
    const { ctx } = this;
    for (const p of snap.particles) {
      if (p.kind === 'drop') {
        // a short streak along the velocity reads as a continuous stream when pouring
        const k = 0.018;
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = p.size * 1.3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * k, p.y - p.vy * k);
        ctx.stroke();
      } else if (p.kind === 'grain') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'foam') {
        ctx.fillStyle = 'rgba(246,244,238,0.9)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.arc(p.x + p.size * 0.7, p.y + p.size * 0.3, p.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life / 5);
        ctx.fillStyle = withAlpha(p.color, 0.55);
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(-p.size / 2, 0);
        ctx.lineTo(p.size / 3, -p.size / 3);
        ctx.lineTo(p.size / 2, p.size / 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'stopper') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = '#7a4b33';
        ctx.fillRect(-9, -6, 18, 12);
        ctx.restore();
      }
    }
  }

  private drawGas(snap: Snapshot) {
    const { ctx } = this;
    const g = snap.grid;
    if (this.gasCanvas.width !== g.nx) {
      this.gasCanvas.width = g.nx;
      this.gasCanvas.height = g.ny;
    }
    const gc = this.gasCanvas.getContext('2d')!;
    gc.putImageData(new ImageData(new Uint8ClampedArray(g.img), g.nx, g.ny), 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.gasCanvas, g.x0, g.y0, g.nx * g.cell, g.ny * g.cell);
    ctx.restore();
  }

  private drawFire(snap: Snapshot) {
    const { ctx } = this;
    const g = snap.grid;
    let any = false;
    for (let k = 0; k < g.fire.length; k++) if (g.fire[k] > 0) {
      any = true;
      break;
    }
    if (!any) return;
    if (this.fireCanvas.width !== g.nx) {
      this.fireCanvas.width = g.nx;
      this.fireCanvas.height = g.ny;
    }
    const fc = this.fireCanvas.getContext('2d')!;
    const img = fc.createImageData(g.nx, g.ny);
    for (let k = 0; k < g.fire.length; k++) {
      const f = g.fire[k] / 255;
      if (f <= 0) continue;
      const flick = 0.75 + 0.25 * Math.sin(this.time * 23 + k * 1.7);
      img.data[k * 4] = 255;
      img.data[k * 4 + 1] = 120 + 110 * f;
      img.data[k * 4 + 2] = 30 + 60 * f * f;
      img.data[k * 4 + 3] = Math.min(255, 255 * f * flick);
    }
    fc.putImageData(img, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fireCanvas, g.x0, g.y0, g.nx * g.cell, g.ny * g.cell);
    ctx.drawImage(this.fireCanvas, g.x0, g.y0 - g.cell * 0.6, g.nx * g.cell, g.ny * g.cell);
    ctx.restore();
  }

  private drawVesselFlames(o: ObjView, def: ContainerDef) {
    const lt = this.liquidTop.get(o.id);
    if (!lt) return;
    const { ctx } = this;
    const cx = (lt.minX + lt.maxX) / 2;
    for (const col of o.flames ?? []) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const fl = 1 + 0.2 * Math.sin(this.time * 20 + i * 2);
        const r = Math.min(30, (lt.maxX - lt.minX) * 0.4) * fl;
        const x = cx + (i - 1) * r * 0.5;
        const y = lt.y - r * 0.6;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, withAlpha(col, 0.9));
        g.addColorStop(1, withAlpha(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ctx.restore();
    }
    void def;
  }

  private drawEvents(snap: Snapshot) {
    const { ctx } = this;
    for (const e of snap.events) {
      if (this.seenEvents.has(e.id)) continue;
      this.seenEvents.add(e.id);
      if (snap.time - e.t > 2) continue;
      const det = e.kind === 'detonation';
      const big = det || e.kind === 'explosion' || e.kind === 'whoomp' || e.kind === 'steam';
      const color = det ? '#fff4d6' : e.kind === 'implosion' ? '#cfe7f5' : e.kind === 'pop' ? '#ffd27a' : '#ffb347';
      if (big || e.kind === 'pop' || e.kind === 'implosion' || e.kind === 'stopper') this.flashes.push({ x: e.x, y: e.y, t0: this.time, size: det ? 420 : big ? 160 : 60, color });
    }
    const keep: Flash[] = [];
    for (const f of this.flashes) {
      const age = this.time - f.t0;
      if (age > 0.7) continue;
      const r = f.size * (0.4 + age * 1.6);
      const g = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, r);
      g.addColorStop(0, withAlpha(f.color, 0.8 * (1 - age / 0.7)));
      g.addColorStop(1, withAlpha(f.color, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
      ctx.restore();
      keep.push(f);
    }
    this.flashes = keep;
  }

  private drawLabel(o: ObjView, sel: boolean, hov: boolean) {
    const { ctx } = this;
    const def = EQUIP.get(o.type)!;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '9px system-ui';
    if (def.kind === 'container') {
      const poly = toWorld(def.interior, o.x, o.y, o.angle);
      const bb = bounds(poly);
      ctx.fillStyle = 'rgba(200,215,230,0.65)';
      if (o.attach === undefined) ctx.fillText(shorten(o.name), (bb.minX + bb.maxX) / 2, bb.maxY + 16);
      if (o.contains) {
        ctx.font = '8px system-ui';
        ctx.fillStyle = 'rgba(160,215,200,0.8)';
        ctx.fillText(shorten(o.contains), (bb.minX + bb.maxX) / 2, bb.maxY + (o.attach === undefined ? 27 : 16));
        ctx.font = '9px system-ui';
        ctx.fillStyle = 'rgba(200,215,230,0.65)';
      }
      if (sel || hov || o.T > 320 || o.T < 270) {
        const txt = `${(o.T - 273.15).toFixed(0)} °C${o.P && Math.abs(o.P - 1) > 0.05 ? ` · ${o.P.toFixed(2)} atm` : ''}`;
        badge(ctx, txt, (bb.minX + bb.maxX) / 2, bb.minY - 12, o.T > 373 ? '#ff8a5c' : o.T < 273 ? '#8fd3ff' : '#cfd8e2');
      }
    } else if (def.kind === 'probe' && o.reading) {
      const top = toWorld([[0, -def.h - 10]], o.x, o.y, o.angle)[0];
      badge(ctx, o.reading, top[0], top[1], '#9ff0c8');
    } else if (def.kind === 'syringe') {
      const top = toWorld([[0, -def.h - 14]], o.x, o.y, o.angle)[0];
      badge(ctx, `${(o.gasVol ?? 0).toFixed(1)} mL`, top[0], top[1], '#9ff0c8');
    } else if (def.kind === 'balloon' && (sel || hov)) {
      badge(ctx, `${((o.gasVol ?? 0) / 1000).toFixed(2)} L`, o.x, o.y + 16, '#cfd8e2');
    } else if (def.kind === 'tubing') {
      // no label
    } else if (def.kind === 'injector' && o.injector) {
      const top = toWorld([[0, -def.h - 14]], o.x, o.y, o.angle)[0];
      const held = o.injector.liq + o.injector.gas;
      if (held > 0.005 || sel || hov) badge(ctx, `${held.toFixed(held < 1 ? 2 : 1)} mL`, top[0], top[1], '#9ff0c8');
    } else if (def.kind === 'dummy' && o.body && (sel || hov || o.body.worst > 0)) {
      const b = o.body;
      const top = toWorld([[0, -530]], o.x, o.y, o.angle)[0];
      if (b.arrest) badge(ctx, b.cpr ? 'CARDIAC ARREST · CPR in progress' : 'CARDIAC ARREST · no pulse', top[0], top[1], '#ff4d4d');
      else badge(ctx, `♥ ${b.hr.toFixed(0)}  BP ${b.sys.toFixed(0)}/${b.dia.toFixed(0)}  RR ${b.rr.toFixed(0)}  SpO₂ ${b.spo2.toFixed(0)} %`, top[0], top[1], ['#9ff0c8', '#e8d44d', '#f09a3a', '#ff6b6b'][b.worst]);
    } else if ((def.kind === 'condenser' || def.kind === 'column') && o.vaporT && o.vaporT > 300) {
      badge(ctx, `vapour ${(o.vaporT - 273.15).toFixed(1)} °C`, o.x, o.y - 22, '#ffd27a');
    } else if (sel || hov) {
      ctx.fillStyle = 'rgba(200,215,230,0.7)';
      ctx.fillText(o.name, o.x, o.y + 14);
    }
    ctx.restore();
  }
}

function shorten(s: string) {
  return s.length > 28 ? s.slice(0, 27) + '…' : s;
}

function badge(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.font = '600 9px ui-monospace, monospace';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = 'rgba(10,14,18,0.82)';
  roundRect(ctx, x - w / 2, y - 9, w, 14, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y + 1.5);
}

function layerOf(o: ObjView): number {
  const k = EQUIP.get(o.type)!.kind;
  return { hood: 0, chamber: 1, bath: 1, burner: 2, hotplate: 2, mantle: 2, pump: 2, peristaltic: 2, container: 3, condenser: 4, column: 4, cylinder: 4, syringe: 4, balloon: 4, probe: 5, tubing: 6, tap: 4, sink: 2, plate: 2, dummy: 1, injector: 5, psu: 2, furnace: 2, induction: 2, arcmelter: 2, solid: 3, block: 3, lead: 6, electrode: 5, geiger: 4, analyzer: 4, source: 4, shield: 4 }[k] ?? 3;
}

function hitObject(o: ObjView, p: Pt): boolean {
  const def = EQUIP.get(o.type)!;
  if (def.kind === 'container') {
    const poly = toWorld(def.interior, o.x, o.y, o.angle);
    if (pointInPoly(p, poly)) return true;
    const bb = bounds(poly);
    return p[0] > bb.minX - 5 && p[0] < bb.maxX + 5 && p[1] > bb.minY - 8 && p[1] < bb.maxY + 5 && nearPoly(p, poly, 7);
  }
  if (def.kind === 'block') {
    const w = (o.bw ?? 30) * ((o.liqFrac ?? 0) > 0.5 ? 1.3 : 1);
    return Math.abs(p[0] - o.x) < w / 2 + 3 && p[1] < o.y + 3 && p[1] > o.y - (o.bh ?? 20) - 3;
  }
  if (def.kind === 'condenser' || def.kind === 'column') {
    const L = def.length ?? def.w;
    const [a, b] = toWorld([[0, 0], [L, 0]], o.x, o.y, o.angle);
    return distSeg(p, a, b) < 14;
  }
  if (def.kind === 'electrode') {
    const [a, b] = toWorld([[0, 0], [0, -def.h]], o.x, o.y, o.angle);
    return distSeg(p, a, b) < 12;
  }
  if (def.kind === 'probe' || def.kind === 'cylinder' || def.kind === 'injector') {
    const [a, b] = toWorld([[0, 0], [0, -def.h]], o.x, o.y, o.angle);
    return distSeg(p, a, b) < Math.max(8, def.w / 2 + 4);
  }
  if ((def.kind === 'tubing' || def.kind === 'lead') && o.ends) {
    const [ax, ay, bx, by] = o.ends;
    if (Math.hypot(p[0] - ax, p[1] - ay) < 9 || Math.hypot(p[0] - bx, p[1] - by) < 9) return true;
    const c = tubeCurve(ax, ay, bx, by);
    let prev: Pt = [ax, ay];
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      const u = 1 - t;
      const q: Pt = [
        u * u * u * ax + 3 * u * u * t * c[0] + 3 * u * t * t * c[2] + t * t * t * bx,
        u * u * u * ay + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * by,
      ];
      if (distSeg(p, prev, q) < 5) return true;
      prev = q;
    }
    return false;
  }
  if (def.kind === 'balloon') {
    const r = balloonRadius((o.gasVol ?? 0) / 1000);
    const c = toWorld([[0, -10 - r]], o.x, o.y, o.angle)[0];
    return Math.hypot(p[0] - c[0], p[1] - c[1]) < r + 4 || Math.hypot(p[0] - o.x, p[1] - o.y) < 8;
  }
  if (def.kind === 'syringe') {
    const l = toWorld([[0, 0]], o.x, o.y, o.angle)[0];
    void l;
    const [a, b] = toWorld([[-def.w / 2 - 6, -def.h / 2], [def.w / 2, -def.h / 2]], o.x, o.y, o.angle);
    return distSeg(p, a, b) < 14;
  }
  if (def.kind === 'dummy') return regionAt(o, p[0], p[1]) !== null;
  if (def.kind === 'chamber') {
    // only the frame and plinth: the inside belongs to the vessels standing in it
    const b = chamberBox(o, def);
    const outer = p[0] > b.x0 && p[0] < b.x1 && p[1] > b.top && p[1] < o.y;
    return outer && !(p[0] > b.ix0 && p[0] < b.ix1 && p[1] > b.itop && p[1] < b.floor);
  }
  if (def.kind === 'hood') {
    return p[0] > o.x - def.w / 2 && p[0] < o.x + def.w / 2 && p[1] > o.y - def.h && p[1] < o.y - def.h + 26;
  }
  return p[0] > o.x - def.w / 2 && p[0] < o.x + def.w / 2 && p[1] > o.y - def.h && p[1] < o.y;
}

/** Control points of a hanging tube between two ends. */
function tubeCurve(ax: number, ay: number, bx: number, by: number): [number, number, number, number] {
  const d = Math.hypot(bx - ax, by - ay);
  const sag = Math.min(150, 12 + d * 0.3);
  return [ax + (bx - ax) * 0.15, ay + sag, bx - (bx - ax) * 0.15, by + sag];
}

function nearPoly(p: Pt, poly: Pt[], d: number) {
  for (let i = 0; i < poly.length - 1; i++) if (distSeg(p, poly[i], poly[i + 1]) < d) return true;
  return false;
}

function distSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function pathPoly(ctx: CanvasRenderingContext2D, p: Pt[], close: boolean) {
  ctx.beginPath();
  p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  if (close) ctx.closePath();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexRgb(color: string): [number, number, number] {
  if (color.startsWith('#')) return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
  const m = color.match(/rgba?(([^)]+))/);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    return [p[0], p[1], p[2]];
  }
  return [160, 160, 160];
}
function averageColor(parts: [string, number][]): string {
  let r = 0, g = 0, b = 0, t = 0;
  for (const [c, w] of parts) {
    const [cr, cg, cb] = hexRgb(c);
    r += cr * w; g += cg * w; b += cb * w; t += w;
  }
  return t > 0 ? `rgb(${Math.round(r / t)},${Math.round(g / t)},${Math.round(b / t)})` : '#999999';
}
function blendColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexRgb(a);
  const [br, bg, bb] = hexRgb(b);
  return `rgb(${Math.round(ar + (br - ar) * t)},${Math.round(ag + (bg - ag) * t)},${Math.round(ab + (bb - ab) * t)})`;
}
function withAlpha(color: string, a: number): string {
  if (color.startsWith('#')) {
    const h = color.slice(1);
    return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a.toFixed(3)})`;
  }
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const [r, g, b] = m[1].split(',').map((s) => parseFloat(s));
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  }
  return color;
}

/** Organ status colour: healthy green, mild yellow, serious orange, severe red. */
function statusColor(x: number): string {
  return x < 0.12 ? '#5fd38a' : x < 0.4 ? '#e8d44d' : x < 0.7 ? '#f09a3a' : '#ff5a5a';
}

function hash(n: number) {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function widthAt(poly: Pt[], y: number): number {
  let best = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) {
      const x = a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
      best = Math.max(best, x);
    }
  }
  return best;
}
