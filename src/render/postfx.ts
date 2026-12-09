import { chamberBox, containerDef, EQUIP } from '../sim/equipment';
import { toWorld } from '../sim/geometry';
import type { Snapshot } from '../sim/snapshot';
import { T_AMB } from '../sim/world';

export type VisionMode = 'normal' | 'thermal';

export interface PointLight {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  radius: number;
  intensity: number;
}

export interface CameraLike {
  x: number;
  y: number;
  zoom: number;
}

export interface PostFXOptions {
  vision: VisionMode;
  lightsOff: boolean;
  time: number;
}

const IRONBOW: [number, [number, number, number]][] = [
  [0.0, [12, 8, 38]],
  [0.2, [72, 14, 128]],
  [0.42, [178, 32, 130]],
  [0.65, [242, 108, 28]],
  [0.85, [255, 222, 56]],
  [1.0, [255, 255, 245]],
];

const MAX_LIGHTS = 32;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Maps temperature (K) to the 6-stop Ironbow FLIR false-colour palette. */
export function ironbowColor(T: number, tMin = 200, tMax = 1100): [number, number, number] {
  const t = clamp01((T - tMin) / Math.max(1, tMax - tMin));
  for (let i = 1; i < IRONBOW.length; i++) {
    if (t <= IRONBOW[i][0]) {
      const [t0, c0] = IRONBOW[i - 1];
      const [t1, c1] = IRONBOW[i];
      const f = (t - t0) / (t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return [255, 255, 245];
}

function parseColor01(color: string): [number, number, number] {
  const c = color.trim().toLowerCase();
  if (c.startsWith('#')) {
    const h = c.slice(1);
    if (h.length === 3) {
      return [parseInt(h[0] + h[0], 16) / 255, parseInt(h[1] + h[1], 16) / 255, parseInt(h[2] + h[2], 16) / 255];
    }
    if (h.length >= 6) {
      return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
    }
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s.trim()));
    return [clamp01((p[0] ?? 255) / 255), clamp01((p[1] ?? 180) / 255), clamp01((p[2] ?? 100) / 255)];
  }
  const named: Record<string, [number, number, number]> = {
    orange: [1, 0.55, 0.15],
    yellow: [1, 0.88, 0.25],
    green: [0.22, 0.95, 0.45],
    violet: [0.76, 0.45, 1.0],
    lilac: [0.78, 0.58, 1.0],
    red: [1, 0.22, 0.18],
    crimson: [0.95, 0.14, 0.24],
    blue: [0.35, 0.68, 1.0],
    white: [1, 0.98, 0.94],
  };
  return named[c] ?? [1.0, 0.72, 0.35];
}

/** Collects active dynamic point lights from burners, flame tests, incandescent glow, arcs, room fires, and flashes. */
export function collectLights(
  snap: Snapshot,
  flashes: { x: number; y: number; t0: number; size: number; color: string }[],
  time: number,
): PointLight[] {
  const out: PointLight[] = [];
  for (const o of snap.objects) {
    const def = EQUIP.get(o.type);
    if (!def) continue;

    if (def.kind === 'burner' && o.on && (o.level ?? 0) > 0) {
      const lv = o.level ?? 0;
      const L = 40 + 90 * lv;
      const flick = 0.9 + 0.1 * Math.sin(time * 28 + o.id * 3.1);
      out.push({
        x: o.x,
        y: o.y - def.h - L * 0.45,
        r: 0.35,
        g: 0.68,
        b: 1.0,
        radius: (130 + 130 * lv) * flick,
        intensity: (0.7 + 0.65 * lv) * flick,
      });
    }

    if (def.kind === 'container') {
      const cd = containerDef(o.type);
      const midY = cd ? o.y - 26 : o.y - 20;
      if (o.flames?.length) {
        for (let i = 0; i < o.flames.length; i++) {
          const [r, g, b] = parseColor01(o.flames[i]);
          const flick = 0.88 + 0.12 * Math.sin(time * 22 + o.id + i * 2.1);
          out.push({ x: o.x, y: midY - 18, r, g, b, radius: 190 * flick, intensity: 1.1 * flick });
        }
      }
      if (o.glow) {
        out.push({
          x: o.x,
          y: midY,
          r: o.glow[0] / 255,
          g: o.glow[1] / 255,
          b: o.glow[2] / 255,
          radius: 170 + 70 * o.glow[3],
          intensity: 0.5 + 0.9 * o.glow[3],
        });
      }
    }

    if (def.kind === 'block' && (o.burning || o.T > 780)) {
      const f = o.burning ? 1 : clamp01((o.T - 780) / 1000);
      out.push({
        x: o.x,
        y: o.y - (o.bh ?? 20) / 2,
        r: 1.0,
        g: 0.52 + 0.3 * f,
        b: 0.18 + 0.25 * f,
        radius: 160 + 80 * f,
        intensity: 0.75 + 0.55 * f,
      });
    }

    const thot = Math.max(o.plateT ?? 0, o.T);
    if ((def.kind === 'furnace' || def.kind === 'hotplate' || def.kind === 'induction' || def.kind === 'arcmelter') && o.on && thot > 620) {
      const f = clamp01((thot - 620) / 1200);
      out.push({
        x: o.x,
        y: o.y - def.h * 0.5,
        r: 1.0,
        g: 0.35 + 0.45 * f,
        b: 0.08 + 0.22 * f,
        radius: 140 + 90 * f,
        intensity: 0.45 + 0.7 * f,
      });
    }

    if (o.arcing || o.arc) {
      const flick = 0.8 + 0.2 * Math.sin(time * 47 + o.id);
      if (o.arc) {
        out.push({
          x: (o.arc[0] + o.arc[2]) * 0.5,
          y: (o.arc[1] + o.arc[3]) * 0.5,
          r: 0.62,
          g: 0.9,
          b: 1.0,
          radius: 260 * flick,
          intensity: 1.35 * flick,
        });
      } else {
        const dy = def.kind === 'container' ? 25 : def.h * 0.6;
        out.push({ x: o.x, y: o.y - dy, r: 0.62, g: 0.9, b: 1.0, radius: 220 * flick, intensity: 1.2 * flick });
      }
    }

    if (o.rad && o.rad.act > 1e5) {
      const dh = def.kind === 'source' ? def.h / 2 : 20;
      out.push({
        x: o.x,
        y: o.y - dh,
        r: 0.28,
        g: 0.68,
        b: 1.0,
        radius: 90,
        intensity: 0.28,
      });
    }
  }

  for (const f of flashes) {
    const age = time - f.t0;
    if (age < 0 || age > 0.7) continue;
    const [r, g, b] = parseColor01(f.color);
    const fade = 1 - age / 0.7;
    out.push({ x: f.x, y: f.y, r, g, b, radius: f.size * (0.7 + age * 1.4), intensity: 1.6 * fade });
  }

  // Cluster gas-grid flames into coarse 8x8 blocks so large room fires light the scene cleanly.
  const g = snap.grid;
  const block = 8;
  for (let bj = 0; bj < g.ny; bj += block) {
    for (let bi = 0; bi < g.nx; bi += block) {
      let sum = 0;
      let sx = 0;
      let sy = 0;
      const jEnd = Math.min(g.ny, bj + block);
      const iEnd = Math.min(g.nx, bi + block);
      for (let j = bj; j < jEnd; j++) {
        for (let i = bi; i < iEnd; i++) {
          const v = g.fire[j * g.nx + i];
          if (v <= 0) continue;
          const fv = v / 255;
          sum += fv;
          sx += (g.x0 + (i + 0.5) * g.cell) * fv;
          sy += (g.y0 + (j + 0.5) * g.cell) * fv;
        }
      }
      if (sum > 0.05) {
        const str = Math.min(1.4, Math.sqrt(sum) * 0.55);
        out.push({ x: sx / sum, y: sy / sum, r: 1.0, g: 0.56, b: 0.16, radius: 180 + str * 140, intensity: str });
      }
    }
  }

  out.sort((a, b) => b.intensity * b.radius - a.intensity * a.radius);
  return out.slice(0, MAX_LIGHTS);
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const BRIGHT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform float uThreshold;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = max(0.0, luma - uThreshold) / max(1e-4, 1.0 - uThreshold);
  fragColor = vec4(c * pow(knee, 1.35), 1.0);
}`;

const BLUR_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uStep;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uStep * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUv - uStep * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUv + uStep * 3.2307).rgb * 0.070270;
  sum += texture(uTex, vUv - uStep * 3.2307).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}`;

const COMP_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uThermalTex;
uniform vec2 uRes;
uniform float uDark;
uniform int uThermal;
uniform int uLightCount;
uniform vec4 uLightPos[32];
uniform vec3 uLightCol[32];
in vec2 vUv;
out vec4 fragColor;

vec3 ironbow(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.047, 0.031, 0.149);
  vec3 c1 = vec3(0.282, 0.055, 0.502);
  vec3 c2 = vec3(0.698, 0.125, 0.510);
  vec3 c3 = vec3(0.949, 0.424, 0.110);
  vec3 c4 = vec3(1.000, 0.871, 0.220);
  vec3 c5 = vec3(1.000, 1.000, 0.961);
  if (x < 0.20) return mix(c0, c1, x / 0.20);
  if (x < 0.42) return mix(c1, c2, (x - 0.20) / 0.22);
  if (x < 0.65) return mix(c2, c3, (x - 0.42) / 0.23);
  if (x < 0.85) return mix(c3, c4, (x - 0.65) / 0.20);
  return mix(c4, c5, (x - 0.85) / 0.15);
}

void main() {
  vec3 scene = texture(uScene, vUv).rgb;
  vec3 bloom = texture(uBloom, vUv).rgb;
  if (uThermal == 1) {
    float temp = texture(uThermalTex, vUv).r;
    vec3 ir = ironbow(temp);
    vec2 px = 1.0 / uRes;
    float cx = dot(texture(uScene, vUv + vec2(px.x, 0.0)).rgb - texture(uScene, vUv - vec2(px.x, 0.0)).rgb, vec3(0.333));
    float cy = dot(texture(uScene, vUv + vec2(0.0, px.y)).rgb - texture(uScene, vUv - vec2(0.0, px.y)).rgb, vec3(0.333));
    float edge = clamp(length(vec2(cx, cy)) * 1.8, 0.0, 0.55);
    ir = mix(ir, vec3(0.86, 0.94, 1.0), edge * 0.48) + bloom * 0.22;
    fragColor = vec4(clamp(ir, 0.0, 1.0), 1.0);
    return;
  }

  vec2 pxCoord = vUv * uRes;
  vec3 lightSum = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= uLightCount) break;
    vec2 d = pxCoord - uLightPos[i].xy;
    float rad = max(1.0, uLightPos[i].z);
    float q = length(d) / rad;
    if (q < 1.0) {
      float falloff = pow(1.0 - q * q, 1.8) * uLightPos[i].w;
      lightSum += uLightCol[i] * falloff;
    }
  }

  float amb = mix(1.0, 0.16, uDark);
  float lightBoost = mix(0.28, 1.35, uDark);
  float haloBoost = mix(0.07, 0.22, uDark);
  float bloomW = mix(0.55, 1.15, uDark);
  vec3 col = scene * (vec3(amb) + lightSum * lightBoost) + lightSum * haloBoost + bloom * bloomW;
  float mx = max(col.r, max(col.g, col.b));
  col = col / (1.0 + 0.16 * mx);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function linkProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram | null {
  const v = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const f = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!v || !f) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

function createTex(gl: WebGL2RenderingContext, w: number, h: number): WebGLTexture | null {
  const t = gl.createTexture();
  if (!t) return null;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, Math.max(1, w), Math.max(1, h), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  return t;
}

function createFbo(gl: WebGL2RenderingContext, tex: WebGLTexture | null): WebGLFramebuffer | null {
  if (!tex) return null;
  const fb = gl.createFramebuffer();
  if (!fb) return null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return fb;
}

/** WebGL2 lighting/bloom/darkroom/FLIR post-processor with automatic Canvas2D fallback. */
export class PostFX {
  readonly ready: boolean;
  private gl: WebGL2RenderingContext | null = null;
  private c2d: CanvasRenderingContext2D | null = null;
  private thermalCanvas: HTMLCanvasElement;
  private W = 0;
  private H = 0;
  private vao: WebGLVertexArrayObject | null = null;
  private sceneTex: WebGLTexture | null = null;
  private thermalTex: WebGLTexture | null = null;
  private texA: WebGLTexture | null = null;
  private texB: WebGLTexture | null = null;
  private fboA: WebGLFramebuffer | null = null;
  private fboB: WebGLFramebuffer | null = null;
  private brightProg: WebGLProgram | null = null;
  private blurProg: WebGLProgram | null = null;
  private compProg: WebGLProgram | null = null;
  private lightPosBuf = new Float32Array(MAX_LIGHTS * 4);
  private lightColBuf = new Float32Array(MAX_LIGHTS * 3);

  constructor(private fxCanvas: HTMLCanvasElement) {
    this.thermalCanvas = document.createElement('canvas');
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = fxCanvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false });
    } catch {
      gl = null;
    }
    if (gl) {
      this.brightProg = linkProgram(gl, VERT_SRC, BRIGHT_FRAG);
      this.blurProg = linkProgram(gl, VERT_SRC, BLUR_FRAG);
      this.compProg = linkProgram(gl, VERT_SRC, COMP_FRAG);
      if (this.brightProg && this.blurProg && this.compProg) {
        this.gl = gl;
        this.initQuad(gl);
        this.sceneTex = createTex(gl, 16, 16);
        this.thermalTex = createTex(gl, 16, 16);
        this.ready = true;
        return;
      }
    }
    this.ready = false;
    this.c2d = fxCanvas.getContext('2d');
  }

  private initQuad(gl: WebGL2RenderingContext) {
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const prog of [this.brightProg, this.blurProg, this.compProg]) {
      if (!prog) continue;
      const loc = gl.getAttribLocation(prog, 'aPos');
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      }
    }
    gl.bindVertexArray(null);
    this.vao = vao;
  }

  resize(W: number, H: number): void {
    const nw = Math.max(1, Math.round(W));
    const nh = Math.max(1, Math.round(H));
    if (this.W === nw && this.H === nh && this.fxCanvas.width === nw && this.fxCanvas.height === nh) return;
    this.W = nw;
    this.H = nh;
    this.fxCanvas.width = nw;
    this.fxCanvas.height = nh;
    this.thermalCanvas.width = Math.max(1, Math.floor(nw / 2));
    this.thermalCanvas.height = Math.max(1, Math.floor(nh / 2));
    const gl = this.gl;
    if (!gl) return;
    if (this.texA) gl.deleteTexture(this.texA);
    if (this.texB) gl.deleteTexture(this.texB);
    if (this.fboA) gl.deleteFramebuffer(this.fboA);
    if (this.fboB) gl.deleteFramebuffer(this.fboB);
    const hw = Math.max(1, Math.floor(nw / 2));
    const hh = Math.max(1, Math.floor(nh / 2));
    this.texA = createTex(gl, hw, hh);
    this.texB = createTex(gl, hw, hh);
    this.fboA = createFbo(gl, this.texA);
    this.fboB = createFbo(gl, this.texB);
  }

  private paintThermalField(snap: Snapshot, cam: CameraLike, dpr: number): void {
    const tw = this.thermalCanvas.width;
    const th = this.thermalCanvas.height;
    const tc = this.thermalCanvas.getContext('2d');
    if (!tc) return;
    const bgNorm = Math.round(clamp01((T_AMB - 200) / 900) * 255);
    tc.setTransform(1, 0, 0, 1, 0, 0);
    tc.fillStyle = `rgb(${bgNorm},${bgNorm},${bgNorm})`;
    tc.fillRect(0, 0, tw, th);

    const z = cam.zoom * dpr * 0.5;
    tc.setTransform(z, 0, 0, z, tw / 2 - cam.x * z, th / 2 - cam.y * z);

    const fillNorm = (T: number) => {
      const n = Math.round(clamp01((T - 200) / 900) * 255);
      return `rgb(${n},${n},${n})`;
    };

    for (const o of snap.objects) {
      const def = EQUIP.get(o.type);
      if (!def) continue;
      if (def.kind === 'chamber') {
        const b = chamberBox(o, def);
        tc.fillStyle = fillNorm(o.plateT ?? o.T);
        tc.fillRect(b.x0, b.top, b.x1 - b.x0, o.y - b.top);
      } else if (def.kind === 'container') {
        const cd = containerDef(o.type)!;
        const poly = toWorld(cd.interior, o.x, o.y, o.angle);
        tc.fillStyle = fillNorm(o.T);
        tc.beginPath();
        poly.forEach((p, i) => (i ? tc.lineTo(p[0], p[1]) : tc.moveTo(p[0], p[1])));
        tc.closePath();
        tc.fill();
      } else if (def.kind === 'block') {
        tc.fillStyle = fillNorm(o.T);
        tc.fillRect(o.x - (o.bw ?? 30) / 2, o.y - (o.bh ?? 20), o.bw ?? 30, o.bh ?? 20);
      } else if (def.kind === 'dummy') {
        tc.fillStyle = fillNorm(310);
        tc.fillRect(o.x - 45, o.y - 480, 90, 480);
      } else {
        const devT = o.on ? Math.max(o.plateT ?? o.T, def.kind === 'burner' ? 1400 : o.T) : o.T;
        tc.fillStyle = fillNorm(devT);
        tc.fillRect(o.x - def.w / 2, o.y - def.h, def.w, def.h);
        if (def.kind === 'burner' && o.on && (o.level ?? 0) > 0) {
          const L = 40 + 90 * (o.level ?? 0);
          const g = tc.createRadialGradient(o.x, o.y - def.h - L * 0.4, 2, o.x, o.y - def.h - L * 0.4, L * 0.9);
          g.addColorStop(0, 'rgba(255,255,255,0.95)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          tc.fillStyle = g;
          tc.fillRect(o.x - L, o.y - def.h - L * 1.4, L * 2, L * 1.6);
        }
      }

      // Soft buoyant thermal plume rising above hot vessels and devices.
      const plumeT = Math.max(o.T, o.plateT ?? 0);
      if (plumeT > 325 || (def.kind === 'burner' && o.on)) {
        const effT = def.kind === 'burner' && o.on ? 1050 : plumeT;
        const pNorm = Math.round(clamp01((effT - 200) / 900) * 255);
        const hPlume = Math.min(220, 60 + (effT - 325) * 0.25);
        const wPlume = def.kind === 'container' ? 50 : Math.max(40, def.w * 0.65);
        const gr = tc.createRadialGradient(o.x, o.y - 70, 4, o.x, o.y - 70 - hPlume * 0.4, hPlume);
        gr.addColorStop(0, `rgba(${pNorm},${pNorm},${pNorm},0.35)`);
        gr.addColorStop(1, `rgba(${pNorm},${pNorm},${pNorm},0)`);
        tc.fillStyle = gr;
        tc.fillRect(o.x - wPlume, o.y - 70 - hPlume, wPlume * 2, hPlume * 1.2);
      }
    }

    // Room gas fires create hot regions on the gas grid.
    const gd = snap.grid;
    for (let k = 0; k < gd.fire.length; k++) {
      if (gd.fire[k] <= 0) continue;
      const i = k % gd.nx;
      const j = (k / gd.nx) | 0;
      const a = (gd.fire[k] / 255) * 0.85;
      tc.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      tc.fillRect(gd.x0 + i * gd.cell - 8, gd.y0 + j * gd.cell - 8, gd.cell + 16, gd.cell + 16);
    }
  }

  render(sceneCanvas: HTMLCanvasElement, snap: Snapshot, cam: CameraLike, dpr: number, lights: PointLight[], opts: PostFXOptions): void {
    const W = sceneCanvas.width;
    const H = sceneCanvas.height;
    if (W <= 0 || H <= 0) return;
    this.resize(W, H);

    if (!this.gl || !this.ready) {
      this.renderCanvas2D(sceneCanvas, snap, cam, dpr, lights, opts);
      return;
    }

    const gl = this.gl;
    const hw = Math.max(1, Math.floor(W / 2));
    const hh = Math.max(1, Math.floor(H / 2));
    const z = cam.zoom * dpr;

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sceneCanvas);

    if (opts.vision === 'thermal') {
      this.paintThermalField(snap, cam, dpr);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.thermalTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.thermalCanvas);
    }

    gl.bindVertexArray(this.vao);

    // 1. Bright-pass into fboA
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA);
    gl.viewport(0, 0, hw, hh);
    gl.useProgram(this.brightProg);
    gl.uniform1i(gl.getUniformLocation(this.brightProg!, 'uScene'), 0);
    gl.uniform1f(gl.getUniformLocation(this.brightProg!, 'uThreshold'), opts.lightsOff ? 0.45 : 0.65);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 2. Horizontal blur fboA -> fboB
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboB);
    gl.useProgram(this.blurProg);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.uniform1i(gl.getUniformLocation(this.blurProg!, 'uTex'), 1);
    gl.uniform2f(gl.getUniformLocation(this.blurProg!, 'uStep'), 1 / hw, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 3. Vertical blur fboB -> fboA
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA);
    gl.bindTexture(gl.TEXTURE_2D, this.texB);
    gl.uniform2f(gl.getUniformLocation(this.blurProg!, 'uStep'), 0, 1 / hh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 4. Composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.compProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    if (opts.vision === 'thermal') {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.thermalTex);
    }

    const nLights = Math.min(MAX_LIGHTS, lights.length);
    for (let i = 0; i < nLights; i++) {
      const l = lights[i];
      const sx = (l.x - cam.x) * z + W / 2;
      const sy = H - ((l.y - cam.y) * z + H / 2);
      this.lightPosBuf[i * 4] = sx;
      this.lightPosBuf[i * 4 + 1] = sy;
      this.lightPosBuf[i * 4 + 2] = l.radius * z;
      this.lightPosBuf[i * 4 + 3] = l.intensity;
      this.lightColBuf[i * 3] = l.r;
      this.lightColBuf[i * 3 + 1] = l.g;
      this.lightColBuf[i * 3 + 2] = l.b;
    }

    gl.uniform1i(gl.getUniformLocation(this.compProg!, 'uScene'), 0);
    gl.uniform1i(gl.getUniformLocation(this.compProg!, 'uBloom'), 1);
    gl.uniform1i(gl.getUniformLocation(this.compProg!, 'uThermalTex'), 2);
    gl.uniform2f(gl.getUniformLocation(this.compProg!, 'uRes'), W, H);
    gl.uniform1f(gl.getUniformLocation(this.compProg!, 'uDark'), opts.lightsOff ? 1 : 0);
    gl.uniform1i(gl.getUniformLocation(this.compProg!, 'uThermal'), opts.vision === 'thermal' ? 1 : 0);
    gl.uniform1i(gl.getUniformLocation(this.compProg!, 'uLightCount'), nLights);
    gl.uniform4fv(gl.getUniformLocation(this.compProg!, 'uLightPos'), this.lightPosBuf);
    gl.uniform3fv(gl.getUniformLocation(this.compProg!, 'uLightCol'), this.lightColBuf);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  private renderCanvas2D(sceneCanvas: HTMLCanvasElement, snap: Snapshot, cam: CameraLike, dpr: number, lights: PointLight[], opts: PostFXOptions): void {
    const ctx = this.c2d;
    if (!ctx) return;
    const W = sceneCanvas.width;
    const H = sceneCanvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(sceneCanvas, 0, 0);

    if (opts.vision === 'thermal') {
      this.paintThermalField(snap, cam, dpr);
      const tc = this.thermalCanvas.getContext('2d');
      if (tc) {
        const img = tc.getImageData(0, 0, this.thermalCanvas.width, this.thermalCanvas.height);
        for (let i = 0; i < img.data.length; i += 4) {
          const T = 200 + (img.data[i] / 255) * 900;
          const [r, g, b] = ironbowColor(T);
          img.data[i] = r;
          img.data[i + 1] = g;
          img.data[i + 2] = b;
          img.data[i + 3] = 215;
        }
        tc.putImageData(img, 0, 0);
        ctx.drawImage(this.thermalCanvas, 0, 0, W, H);
      }
      return;
    }

    if (opts.lightsOff) {
      ctx.fillStyle = 'rgba(4, 6, 10, 0.82)';
      ctx.fillRect(0, 0, W, H);
    }
    const z = cam.zoom * dpr;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const sx = (l.x - cam.x) * z + W / 2;
      const sy = (l.y - cam.y) * z + H / 2;
      const r = Math.max(4, l.radius * z);
      const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      const a = Math.min(0.95, l.intensity * (opts.lightsOff ? 0.72 : 0.25));
      gr.addColorStop(0, `rgba(${Math.round(l.r * 255)},${Math.round(l.g * 255)},${Math.round(l.b * 255)},${a})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    ctx.restore();
  }
}
