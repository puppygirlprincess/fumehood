import { SUB } from '../chem/registry';
import { CHAMBER_MIN_T, CHAMBER_SIZE, EQUIP } from '../sim/equipment';
import { CHAMBER_MAX_T, FILL_GASES } from '../sim/chamber';
import { PERI_MAX_ML_S } from '../sim/tubing';
import type { Detail, ObjView } from '../sim/snapshot';
import type { Command } from '../sim/world';
import { esc } from './sidebar';

export class Inspector {
  el = document.getElementById('inspector')!;
  private builtFor: number | null = null;
  private dyn: HTMLElement | null = null;
  private spark: HTMLCanvasElement | null = null;
  private hist: { t: number; T: number; P: number; hr?: number; spo2?: number }[] = [];
  private lastRender = 0;

  constructor(private send: (c: Command) => void, private onClose: () => void) {}

  update(obj: ObjView | null, detail: Detail | null, simTime: number) {
    if (!obj) {
      this.el.hidden = true;
      this.builtFor = null;
      return;
    }
    this.el.hidden = false;
    if (this.builtFor !== obj.id) {
      this.build(obj);
      this.hist = [];
    }
    this.hist.push({ t: simTime, T: obj.T, P: obj.P ?? 1, hr: obj.body?.hr, spo2: obj.body?.spo2 });
    while (this.hist.length && simTime - this.hist[0].t > 120) this.hist.shift();
    const now = performance.now();
    if (now - this.lastRender < 180) return;
    this.lastRender = now;
    this.syncControls(obj);
    if (this.dyn) this.dyn.innerHTML = detail && detail.id === obj.id ? this.detailHtml(detail) : '';
    this.drawSpark();
  }

  private build(o: ObjView) {
    this.builtFor = o.id;
    const def = EQUIP.get(o.type)!;
    const el = this.el;
    el.innerHTML = '';
    const h = document.createElement('h3');
    h.innerHTML = `<span>${esc(o.name)}</span>`;
    const close = document.createElement('button');
    close.className = 'close';
    close.textContent = '×';
    close.onclick = () => this.onClose();
    h.appendChild(close);
    el.appendChild(h);
    const d = document.createElement('div');
    d.className = 'desc';
    d.textContent = def.description;
    el.appendChild(d);
    const ctr = document.createElement('div');
    ctr.className = 'controls';
    el.appendChild(ctr);
    const btn = (label: string, fn: () => void, title = '') => {
      const b = document.createElement('button');
      b.textContent = label;
      b.title = title;
      b.onclick = fn;
      ctr.appendChild(b);
      return b;
    };
    const slider = (label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string) => {
      const l = document.createElement('label');
      const span = document.createElement('span');
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(get());
      const out = document.createElement('span');
      out.style.minWidth = '56px';
      out.style.textAlign = 'right';
      out.textContent = fmt(get());
      span.textContent = label;
      inp.oninput = () => {
        set(parseFloat(inp.value));
        out.textContent = fmt(parseFloat(inp.value));
      };
      inp.dataset.sync = label;
      l.append(span, inp, out);
      ctr.appendChild(l);
    };
    const set = (key: string, value: unknown) => this.send({ type: 'set', id: o.id, key, value });
    if (def.kind === 'container') {
      btn('Upright', () => { const c = this.current ?? o; this.send({ type: 'move', id: c.id, x: c.x, y: c.y, angle: 0 }); }, 'R');
      if (def.necked) {
        const sel = document.createElement('select');
        for (const [v, l] of [['open', 'Open neck'], ['stopper', 'Rubber stopper (pops ~1.6 atm)'], ['clamp', 'Locked pressure cap (never pops)'], ['cap', 'Screw cap (vents ~1.3 atm)'], ['bung2', 'Two-hole bung (gas in/out)'], ['gascap', 'Pressure cap with gas ports (never pops)']]) {
          const op = document.createElement('option');
          op.value = v;
          op.textContent = l;
          sel.appendChild(op);
        }
        sel.value = o.seal ?? 'open';
        sel.dataset.sync = 'seal';
        sel.onchange = () => set('seal', sel.value);
        ctr.appendChild(sel);
      }
      if (def.heater) {
        const hd = def.heater;
        const chill = hd.minT !== undefined;
        const hb = btn(o.on ? (chill ? 'Shelf off' : 'Heater off') : (chill ? 'Shelf on' : 'Heater on'), () => set('on', !o.on), chill ? 'The shelf is chilled or warmed to the set temperature' : 'The oven element warms the chamber towards the set temperature');
        hb.dataset.sync = 'on';
        if (def.rota) btn('Empty receiver', () => set('emptyRecv', true), 'Pour out the solvent collected in the receiving flask');
        if (hd.trap) btn('Sublime now', () => set('sublimeNow', true), 'Skip the wait: sublime all the remaining ice into the cold trap at once, leaving the dry solute behind (the shelf must be below 0 °C)');
        slider('Set', chill ? hd.minT! - 273.15 : 30, hd.maxT - 273.15, 5, () => (o.setpoint ?? hd.def ?? 323.15) - 273.15, (v) => set('setpoint', v + 273.15), (v) => `${v.toFixed(0)} °C`);
      }
      if (o.filter) {
        if (o.filter.paper) {
          const gs = document.createElement('select');
          for (const [v, l] of [['coarse', 'Coarse paper (fast)'], ['medium', 'Medium paper'], ['fine', 'Fine paper (slow)']]) {
            const op = document.createElement('option');
            op.value = v;
            op.textContent = l;
            gs.appendChild(op);
          }
          gs.value = o.filter.grade;
          gs.dataset.sync = 'grade';
          gs.title = 'Finer paper holds back finer solids but drips more slowly and clogs sooner';
          gs.onchange = () => set('grade', gs.value);
          ctr.appendChild(gs);
          btn('New filter paper', () => set('torn', false), 'Replace a destroyed paper. Does not remove the residue: use Empty for that');
        }
        if (o.filter.canSuction) {
          const sc = btn('Suction', () => set('suction', !o.filter?.suction), 'Water-aspirator suction under the funnel: much faster flow (simplified)');
          sc.dataset.sync = 'suction';
        }
        if (o.attach !== undefined) btn('Detach', () => this.send({ type: 'detach', id: o.id }));
      } else {
        const chips = btn(o.chips ? 'Chips ✓' : 'Boiling chips', () => set('chips', !o.chips));
        chips.dataset.sync = 'chips';
      }
      btn('Mix powders', () => this.send({ type: 'mix', id: o.id }), 'Stir or grind the loose solid powders together. Powders poured in one after another lie in layers and only react where the layers touch; shaking the vessel mixes them too.');
      btn('Empty', () => this.send({ type: 'empty', id: o.id }));
      btn('Delete', () => {
        this.send({ type: 'remove', id: o.id });
        this.onClose();
      });
    } else if (def.kind === 'psu') {
      const b = btn(o.on ? 'Output off' : 'Output on', () => set('on', !o.on));
      b.dataset.sync = 'on';
      const field = (label: string, key: 'volts' | 'ilim', min: number, max: number, step: number, unit: string) => {
        const l = document.createElement('label');
        const span = document.createElement('span');
        span.textContent = label;
        const rng = document.createElement('input');
        rng.type = 'range';
        rng.min = String(min);
        rng.max = String(max);
        rng.step = String(step);
        const num = document.createElement('input');
        num.type = 'number';
        num.min = String(min);
        num.max = String(max);
        num.step = String(step);
        num.style.width = '64px';
        const cur = o[key] ?? min;
        rng.value = String(cur);
        num.value = String(Number(cur.toFixed(3)));
        const apply = (v: number) => {
          const x = Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
          set(key, x);
          return x;
        };
        rng.oninput = () => {
          num.value = String(Number(apply(parseFloat(rng.value)).toFixed(3)));
        };
        num.onchange = () => {
          rng.value = String(apply(parseFloat(num.value)));
          num.value = String(Number(parseFloat(rng.value).toFixed(3)));
        };
        const u = document.createElement('span');
        u.textContent = unit;
        l.append(span, rng, num, u);
        ctr.appendChild(l);
      };
      const rawb = btn(o.raw ? 'Raw source ✓ (no limit!)' : 'Raw source (no current limit)', () => set('raw', !o.raw), 'Removes the current limit: the supply behaves as an ideal voltage source behind 2 Ω, with a 5 kA breaker. Loads can see enormous power.');
      rawb.dataset.sync = 'raw';
      const hvb = btn(o.hv ? 'Extreme HV ✓ (to 1 MV)' : 'Extreme high voltage', () => { set('hv', !o.hv); if (o.hv) set('volts', Math.min(o.volts ?? 0, 30)); }, 'Unlocks 0–1,000,000 V. Air breaks down at roughly 2 kV per millimetre. Keep the dummy away from live leads.');
      hvb.dataset.sync = 'hv';
      {
        // voltage: a log slider in the high-voltage range (so 10 V and 100 kV are both easy to hit), a linear one below 30 V, plus presets
        const l = document.createElement('label');
        const span = document.createElement('span');
        span.textContent = 'Voltage';
        const rng = document.createElement('input');
        rng.type = 'range';
        const num = document.createElement('input');
        num.type = 'number';
        num.min = '0';
        num.max = o.hv ? '1000000' : '30';
        num.step = o.hv ? '1' : '0.01';
        num.style.width = '84px';
        const cur = o.volts ?? 0;
        if (o.hv) {
          rng.min = '0';
          rng.max = '6';
          rng.step = '0.01';
          rng.value = String(Math.log10(Math.max(1, cur)));
        } else {
          rng.min = '0';
          rng.max = '30';
          rng.step = '0.01';
          rng.value = String(cur);
        }
        num.value = String(Number(cur.toPrecision(4)));
        const apply = (v: number) => {
          const x = Math.min(o.hv ? 1000000 : 30, Math.max(0, Number.isFinite(v) ? v : 0));
          set('volts', x);
          num.value = String(Number(x.toPrecision(4)));
          rng.value = String(o.hv ? Math.log10(Math.max(1, x)) : x);
        };
        rng.oninput = () => apply(o.hv ? Number((Math.pow(10, parseFloat(rng.value))).toPrecision(3)) : parseFloat(rng.value));
        num.onchange = () => apply(parseFloat(num.value));
        const u = document.createElement('span');
        u.textContent = 'V';
        l.append(span, rng, num, u);
        ctr.appendChild(l);
        const presets: [number, string][] = o.hv
          ? [[100, '100 V'], [1000, '1 kV'], [5000, '5 kV'], [10000, '10 kV'], [50000, '50 kV'], [100000, '100 kV'], [500000, '500 kV'], [1000000, '1 MV']]
          : [[1.5, '1.5 V'], [3, '3 V'], [5, '5 V'], [9, '9 V'], [12, '12 V'], [24, '24 V']];
        for (const [v, label] of presets) btn(label, () => apply(v), 'Set the voltage');
      }
      field('Current limit', 'ilim', 0.01, 10, 0.01, 'A');
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'lead') {
      if (o.clipOptions) {
        const cs = document.createElement('select');
        const auto = document.createElement('option');
        auto.value = 'auto';
        auto.textContent = 'Tip: clip to a solid automatically';
        cs.appendChild(auto);
        const bare = document.createElement('option');
        bare.value = 'bare';
        bare.textContent = 'Tip: bare copper clip';
        cs.appendChild(bare);
        for (const t of o.clipOptions) {
          const op = document.createElement('option');
          op.value = t.sub;
          op.textContent = 'Clip to ' + t.name;
          cs.appendChild(op);
        }
        cs.value = o.clip === undefined ? 'auto' : o.clip === '' ? 'bare' : o.clip;
        cs.title = 'What the lead tip grips inside the vessel: any conductive solid in it (a metal pile, a graphite rod) becomes the electrode';
        cs.onchange = () => set('clipSolid', cs.value === 'auto' ? undefined : cs.value === 'bare' ? '' : cs.value);
        ctr.appendChild(cs);
      }
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'block') {
      {
        const l = document.createElement('label');
        const span = document.createElement('span');
        span.textContent = 'Mass';
        const num = document.createElement('input');
        num.type = 'number';
        num.min = '0.001';
        num.max = '2000';
        num.step = 'any';
        num.style.width = '84px';
        num.value = String(Number((o.grams ?? 1).toFixed(3)));
        num.dataset.sync = 'mass';
        num.onchange = () => {
          const g = parseFloat(num.value);
          if (g > 0) set('mass', g);
        };
        const u = document.createElement('span');
        u.textContent = 'g';
        l.append(span, num, u);
        ctr.appendChild(l);
      }
      btn('Cool to room temperature', () => set('T', 295.15));
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'solid') {
      btn('New specimen', () => { set('T', 295); set('blown', false); set('charred', false); });
      btn('Rotate ↶', () => { const c = this.current ?? o; this.send({ type: 'set', id: c.id, key: 'angle', value: c.angle - Math.PI / 12 }); });
      btn('Rotate ↷', () => { const c = this.current ?? o; this.send({ type: 'set', id: c.id, key: 'angle', value: c.angle + Math.PI / 12 }); });
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'electrode') {
      const ms = document.createElement('select');
      for (const m of ['graphite', 'platinum', 'copper', 'zinc', 'iron', 'silver', 'lead', 'nickel']) {
        const op = document.createElement('option');
        op.value = m;
        op.textContent = m[0].toUpperCase() + m.slice(1);
        ms.appendChild(op);
      }
      ms.value = o.mat ?? 'graphite';
      ms.dataset.sync = 'mat';
      ms.onchange = () => {
        set('mat', ms.value);
        set('dep', {});
        set('eroded', {});
      };
      ctr.appendChild(ms);
      const ps = document.createElement('select');
      for (const [v, l] of [['+', '+ anode (to supply +)'], ['-', '− cathode (to supply −)']]) {
        const op = document.createElement('option');
        op.value = v;
        op.textContent = l;
        ps.appendChild(op);
      }
      ps.value = o.pole ?? '+';
      ps.dataset.sync = 'pole';
      ps.onchange = () => set('pole', ps.value);
      ctr.appendChild(ps);
      const wb = btn(o.wired ? 'Wired ✓' : 'Wire to other electrode', () => set('wired', !o.wired), 'Connect two electrodes of different metals through a meter, with no supply: they make a cell');
      wb.dataset.sync = 'wired';
      btn('Clean electrode', () => { set('dep', {}); set('eroded', {}); });
      if (o.attach !== undefined) btn('Detach', () => this.send({ type: 'detach', id: o.id }));
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'analyzer') {
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'geiger') {
      btn('Reset count', () => set('counts', 0));
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'source') {
      if (o.type === 'bagen') btn('Elute Ba-137m', () => set('elute', true), 'Wash a fresh Ba-137m sample off the generator. The sample appears next to it and decays with a 2.55 min half-life');
      else {
        const ns = document.createElement('select');
        for (const [v, l] of [['cs137', 'Caesium-137'], ['co60', 'Cobalt-60'], ['am241', 'Americium-241'], ['sr90', 'Strontium-90'], ['ba137m', 'Barium-137m'], ['ambe', 'Americium–beryllium (neutrons)']]) {
          const op = document.createElement('option');
          op.value = v;
          op.textContent = l;
          ns.appendChild(op);
        }
        ns.value = o.nuclide ?? 'cs137';
        ns.dataset.sync = 'nuclide';
        ns.onchange = () => {
          set('nuclide', ns.value);
          set('act', undefined);
        };
        ctr.appendChild(ns);
        const ageBy = (years: number, half: number) => () => set('act', (o.act ?? 0) * Math.pow(0.5, years / half));
        const halfYears: Record<string, number> = { cs137: 30.17, co60: 5.2714, am241: 432.6, sr90: 28.8 };
        const hy = halfYears[o.nuclide ?? 'cs137'];
        if (hy) btn('Age 10 years', ageBy(10, hy), 'Skip ahead ten years of decay');
        slider('Activity', 3, 16, 0.1, () => Math.log10(Math.max(1, o.act ?? 37000)), (v) => set('act', Math.pow(10, v)), (v) => { const A = Math.pow(10, v); return A >= 1e12 ? `${(A / 1e12).toFixed(1)} TBq` : A >= 1e9 ? `${(A / 1e9).toFixed(1)} GBq` : A >= 1e6 ? `${(A / 1e6).toFixed(1)} MBq` : `${(A / 1e3).toFixed(1)} kBq`; });
      }
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'shield') {
      btn('Rotate ↶', () => { const c = this.current ?? o; this.send({ type: 'set', id: c.id, key: 'angle', value: c.angle - Math.PI / 12 }); });
      btn('Rotate ↷', () => { const c = this.current ?? o; this.send({ type: 'set', id: c.id, key: 'angle', value: c.angle + Math.PI / 12 }); });
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'chamber') {
      const b = btn(o.on ? 'Controller off' : 'Controller on', () => set('on', !o.on), 'Switch the climate control on: it heats or chills, pumps down or tops up, and purges to the chosen gas');
      b.dataset.sync = 'on';
      const sb = btn('Seal on', () => set('sealed', o.sealed === false), 'Door seal: on holds gas and pressure tight, off lets the chamber leak to the room. Gas in (left) and gas out (right) tubing ports are optional.');
      sb.dataset.sync = 'sealed';
      slider('Set', CHAMBER_MIN_T - 273.15, CHAMBER_MAX_T - 273.15, 5, () => (o.setpoint ?? 295.15) - 273.15, (v) => set('setpoint', v + 273.15), (v) => `${v.toFixed(0)} °C`);
      // pressure on a log scale: 0.001 atm (rough vacuum) to 10 atm
      slider('Pressure', -3, 1, 0.05, () => Math.log10(o.setP ?? 1), (v) => set('setP', Math.pow(10, v)), (v) => { const P = Math.pow(10, v); return P < 0.1 ? `${(P * 1013.25).toFixed(P < 0.01 ? 1 : 0)} mbar` : `${P.toFixed(2)} atm`; });
      const gs = document.createElement('select');
      for (const g of FILL_GASES) {
        const op = document.createElement('option');
        op.value = g.id;
        op.textContent = `Atmosphere: ${g.name}`;
        gs.appendChild(op);
      }
      gs.value = o.fillGas ?? 'air';
      gs.dataset.sync = 'fillGas';
      gs.title = 'The gas the controller fills and purges the chamber with';
      gs.onchange = () => set('fillGas', gs.value);
      ctr.appendChild(gs);
      slider('Width', CHAMBER_SIZE.minW, CHAMBER_SIZE.maxW, 20, () => o.cw ?? 520, (v) => set('cw', v), (v) => `${(v / 10).toFixed(0)} cm`);
      slider('Height', CHAMBER_SIZE.minH, CHAMBER_SIZE.maxH, 20, () => o.ch ?? 360, (v) => set('ch', v), (v) => `${(v / 10).toFixed(0)} cm`);
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'furnace') {
      const b = btn(o.on ? 'Heater off' : 'Heater on', () => set('on', !o.on));
      b.dataset.sync = 'on';
      slider('Set', 100, 1600, 10, () => (o.setpoint ?? 1273) - 273.15, (v) => set('setpoint', v + 273.15), (v) => `${v.toFixed(0)} °C`);
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'induction') {
      const b = btn(o.on ? 'Field off' : 'Field on', () => set('on', !o.on));
      b.dataset.sync = 'on';
      slider('Power', 0.05, 1, 0.05, () => o.level ?? 0.5, (v) => set('level', v), (v) => `${(v * 15).toFixed(1)} kW max`);
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'arcmelter') {
      const b = btn(o.on ? 'Arc off' : 'Strike arc', () => set('on', !o.on));
      b.dataset.sync = 'on';
      slider('Current', 10, 500, 5, () => o.ilim ?? 100, (v) => set('ilim', v), (v) => `${v.toFixed(0)} A`);
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'burner') {
      const b = btn(o.on ? 'Turn off' : 'Light', () => set('on', !o.on));
      b.dataset.sync = 'on';
      slider('Flame', 0.1, 1, 0.05, () => o.level ?? 0.7, (v) => set('level', v), (v) => `${Math.round(v * 100)} %`);
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'hotplate' || def.kind === 'mantle') {
      const b = btn(o.on ? 'Heater off' : 'Heater on', () => set('on', !o.on));
      b.dataset.sync = 'on';
      if (def.kind === 'hotplate') {
        const s = btn(o.stir ? 'Stir off' : 'Stir on', () => set('stir', !o.stir));
        s.dataset.sync = 'stir';
      }
      slider('Set', 25, def.kind === 'mantle' ? 450 : 400, 5, () => (o.setpoint ?? 373) - 273.15, (v) => set('setpoint', v + 273.15), (v) => `${v.toFixed(0)} °C`);
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'bath') {
      if (o.type === 'waterbath') slider('Water', 30, 99, 1, () => (o.setpoint ?? 353) - 273.15, (v) => set('setpoint', v + 273.15), (v) => `${v.toFixed(0)} °C`);
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'condenser') {
      const b = btn(o.on ? 'Coolant off' : 'Coolant on', () => set('on', !o.on), 'Built-in water supply, used while no hoses are attached to the jacket');
      b.dataset.sync = 'on';
      btn('Reset distillate', () => set('distilled', 0), 'Zero the collected-volume counter, e.g. when you swap the receiver for the next fraction');
      btn('Tilt ↶', () => { const c = this.current ?? o; this.send({ type: 'set', id: c.id, key: 'angle', value: c.angle - 0.1 }); });
      btn('Tilt ↷', () => { const c = this.current ?? o; this.send({ type: 'set', id: c.id, key: 'angle', value: c.angle + 0.1 }); });
      if (o.attach !== undefined) btn('Detach', () => this.send({ type: 'detach', id: o.id }));
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'cylinder') {
      slider('Valve', 0, 1, 0.02, () => o.level ?? 0, (v) => set('level', v), (v) => (v > 0 ? `${(v * 50).toFixed(0)} mL/s` : 'shut'));
      slider('Regulator', 1.05, 5, 0.05, () => o.reg ?? 2, (v) => set('reg', v), (v) => (o.bypass ? 'bypassed' : `${v.toFixed(2)} atm`));
      const bp = btn(o.bypass ? 'Fit regulator again' : 'Bypass regulator (full 150 atm)', () => set('bypass', !(this.current ?? o).bypass), 'Takes the regulator out of the line: the outlet is at full cylinder pressure. Use the valve to throttle, and only connect vessels rated for it.');
      bp.dataset.sync = 'bypass';
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'tap') {
      slider('Tap', 0, 1, 0.02, () => o.level ?? 0, (v) => set('level', v), (v) => (v > 0 ? `${((v * 20 * 60) / 1000).toFixed(2)} L/min` : 'off'));
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'pump') {
      const b = btn(o.on ? 'Pump off' : 'Pump on', () => set('on', !o.on));
      b.dataset.sync = 'on';
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'peristaltic') {
      const b = btn(o.on ? 'Pump off' : 'Pump on', () => set('on', !o.on));
      b.dataset.sync = 'on';
      slider('Rate', 0, 1, 0.02, () => o.level ?? 0, (v) => set('level', v), (v) => (v > 0 ? `${(v * PERI_MAX_ML_S * 60).toFixed(0)} mL/min` : 'stopped'));
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'syringe') {
      btn('Push plunger in', () => set('expel', true), 'Drives the gas out through the nozzle (into the tubing if connected)');
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'tubing') {
      const pc = btn(o.pinched ? 'Unclamp' : 'Pinch clamp', () => set('pinched', !o.pinched), 'A pinch clamp squeezes the tube shut: nothing passes');
      pc.dataset.sync = 'pinched';
      btn('Prime', () => set('primed', true), 'Fill the tube with liquid (as if sucking on it) so it can siphon. One end must be under a liquid.');
      btn('Disconnect', () => {
        const c = this.current ?? o;
        if (!c.ends) return;
        this.send({ type: 'tubeEnd', id: c.id, end: 0, x: c.ends[0], y: c.ends[1] });
        this.send({ type: 'tubeEnd', id: c.id, end: 1, x: c.ends[2], y: c.ends[3] });
      });
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'injector') {
      const sy = (action: 'draw' | 'expel' | 'inject', extra: { amount?: number; route?: 'im' | 'iv' } = {}) => this.send({ type: 'syringe', id: o.id, action, ...extra });
      btn('Draw 0.5 mL', () => sy('draw', { amount: 0.5 }), 'Pull the plunger back 0.5 mL');
      btn('Draw 2 mL', () => sy('draw', { amount: 2 }));
      btn('Fill', () => sy('draw', { amount: 10 }), 'Pull the plunger back to the 10 mL mark');
      btn('Push out', () => sy('expel'), 'Empty the syringe at the needle tip');
      const im = btn('Inject IM', () => sy('inject', { route: 'im' }), 'Into a muscle: put the needle tip on the dummy first');
      im.dataset.sync = 'inj:im';
      const iv = btn('Inject IV', () => sy('inject', { route: 'iv' }), 'Into a vein: put the needle tip on an arm or hand of the dummy first');
      iv.dataset.sync = 'inj:iv';
      btn('Tilt ↶', () => { const c = this.current ?? o; this.send({ type: 'move', id: c.id, x: c.x, y: c.y, angle: c.angle - 0.2 }); });
      btn('Tilt ↷', () => { const c = this.current ?? o; this.send({ type: 'move', id: c.id, x: c.x, y: c.y, angle: c.angle + 0.2 }); });
      btn('Delete', () => this.removeSelf(o));
    } else if (def.kind === 'dummy') {
      const toggle = (key: 'xray' | 'goggles' | 'coat' | 'oxygen' | 'cpr', label: string, title: string) => {
        const b = btn(label, () => set(key, !(this.current?.body ?? o.body)?.[key]), title);
        b.dataset.sync = `toggle:${key}`;
      };
      toggle('xray', 'X-ray view', 'See the airway, lungs, heart, blood, skin and eyes, coloured by their state');
      toggle('goggles', 'Splash goggles', 'Protect the eyes from splashes (not from gas)');
      toggle('coat', 'Lab coat & gloves', 'Keep most of a splash off the body and hands');
      toggle('oxygen', 'Oxygen mask', 'First aid: high-flow oxygen speeds up recovery from CO and low oxygen');
      toggle('cpr', 'CPR', 'Chest compressions: keeps a little blood flowing to the brain while the heart is stopped (it rarely restarts the heart on its own)');
      btn('AED shock', () => set('aed', true), 'Defibrillator: only useful for a stopped heart, after CPR, once the cause has been dealt with');
      btn('Rinse (shower / eyewash)', () => set('rinse', true), 'First aid: rinse skin and eyes with running water (15 minutes in real life)');
      btn('Reset', () => set('resetBody', true), 'Start again with a healthy dummy');
      btn('Delete', () => this.removeSelf(o));
    } else {
      if (o.attach !== undefined) btn('Detach', () => this.send({ type: 'detach', id: o.id }));
      btn('Delete', () => this.removeSelf(o));
    }
    if (def.kind === 'dummy') {
      const sp = document.createElement('canvas');
      sp.className = 'spark';
      const h5 = document.createElement('h5');
      h5.innerHTML = '<span style="color:#ff7a7a">Heart rate</span> · <span style="color:#7ad3ff">SpO₂</span> · last 2 min';
      el.append(h5, sp);
      this.spark = sp;
    } else if (def.kind === 'container') {
      const sp = document.createElement('canvas');
      sp.className = 'spark';
      const h5 = document.createElement('h5');
      h5.textContent = 'Temperature · last 2 min';
      el.append(h5, sp);
      this.spark = sp;
    } else this.spark = null;
    this.dyn = document.createElement('div');
    el.appendChild(this.dyn);
    this.current = o;
  }

  private current: ObjView | null = null;

  private removeSelf(o: ObjView) {
    this.send({ type: 'remove', id: o.id });
    this.onClose();
  }

  private syncControls(o: ObjView) {
    this.current = o;
    for (const el of this.el.querySelectorAll<HTMLElement>('[data-sync]')) {
      const k = el.dataset.sync!;
      if (k === 'on' && el instanceof HTMLButtonElement) {
        const def = EQUIP.get(o.type)!;
        el.textContent =
          def.kind === 'burner' ? (o.on ? 'Turn off' : 'Light')
            : def.kind === 'pump' || def.kind === 'peristaltic' ? (o.on ? 'Pump off' : 'Pump on')
              : def.kind === 'condenser' ? (o.on ? 'Coolant off' : 'Coolant on')
                : def.kind === 'chamber' ? (o.on ? 'Controller off' : 'Controller on')
                  : def.kind === 'psu' ? (o.on ? 'Output off' : 'Output on')
                    : def.kind === 'induction' ? (o.on ? 'Field off' : 'Field on')
                      : def.kind === 'arcmelter' ? (o.on ? 'Arc off' : 'Strike arc')
                        : def.kind === 'container' && def.heater?.minT !== undefined ? (o.on ? 'Shelf off' : 'Shelf on')
                          : o.on ? 'Heater off' : 'Heater on';
        el.classList.toggle('on', !!o.on);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'on', value: !o.on });
      } else if (k === 'raw' && el instanceof HTMLButtonElement) {
        el.textContent = o.raw ? 'Raw source ✓ (no limit!)' : 'Raw source (no current limit)';
        el.classList.toggle('on', !!o.raw);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'raw', value: !o.raw });
      } else if (k === 'hv' && el instanceof HTMLButtonElement) {
        el.textContent = o.hv ? 'Extreme HV ✓ (to 1 MV)' : 'Extreme high voltage';
        el.classList.toggle('on', !!o.hv);
        el.onclick = () => {
          const next = !o.hv;
          this.send({ type: 'set', id: o.id, key: 'hv', value: next });
          if (!next) this.send({ type: 'set', id: o.id, key: 'volts', value: Math.min(o.volts ?? 0, 30) });
          this.build({ ...o, hv: next, volts: next ? o.volts : Math.min(o.volts ?? 0, 30) });
        };
      } else if (k === 'wired' && el instanceof HTMLButtonElement) {
        el.textContent = o.wired ? 'Wired ✓' : 'Wire to other electrode';
        el.classList.toggle('on', !!o.wired);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'wired', value: !o.wired });
      } else if (k === 'sealed' && el instanceof HTMLButtonElement) {
        const s = o.sealed !== false;
        el.textContent = s ? 'Seal on' : 'Seal off (leaking)';
        el.classList.toggle('on', s);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'sealed', value: !s });
      } else if (k === 'stir' && el instanceof HTMLButtonElement) {
        el.textContent = o.stir ? 'Stir off' : 'Stir on';
        el.classList.toggle('on', !!o.stir);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'stir', value: !o.stir });
      } else if (k === 'pinched' && el instanceof HTMLButtonElement) {
        el.textContent = o.pinched ? 'Unclamp' : 'Pinch clamp';
        el.classList.toggle('on', !!o.pinched);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'pinched', value: !o.pinched });
      } else if (k === 'bypass' && el instanceof HTMLButtonElement) {
        el.textContent = o.bypass ? 'Fit regulator again' : 'Bypass regulator (full 150 atm)';
        el.classList.toggle('on', !!o.bypass);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'bypass', value: !o.bypass });
      } else if (k === 'chips' && el instanceof HTMLButtonElement) {
        el.textContent = o.chips ? 'Chips ✓' : 'Boiling chips';
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'chips', value: !o.chips });
      } else if (k.startsWith('inj:') && el instanceof HTMLButtonElement) {
        el.disabled = !(k === 'inj:iv' ? o.injector?.canIV : o.injector?.onDummy);
      } else if (k.startsWith('toggle:') && el instanceof HTMLButtonElement) {
        const key = k.slice(7) as 'xray' | 'goggles' | 'coat' | 'oxygen' | 'cpr';
        const on = !!o.body?.[key];
        el.classList.toggle('on', on);
        el.onclick = () => this.send({ type: 'set', id: o.id, key, value: !on });
      } else if (k === 'suction' && el instanceof HTMLButtonElement) {
        el.classList.toggle('on', !!o.filter?.suction);
        el.onclick = () => this.send({ type: 'set', id: o.id, key: 'suction', value: !o.filter?.suction });
      } else if (k === 'grade' && el instanceof HTMLSelectElement && document.activeElement !== el) {
        el.value = o.filter?.grade ?? 'medium';
      } else if (k === 'seal' && el instanceof HTMLSelectElement && document.activeElement !== el) {
        el.value = o.seal ?? 'open';
      } else if (k === 'fillGas' && el instanceof HTMLSelectElement && document.activeElement !== el) {
        el.value = o.fillGas ?? 'air';
      }
    }
  }

  private detailHtml(d: Detail): string {
    let h = '';
    if (d.contains) h += `<div class="contains">${esc(d.contains)}</div>`;
    if (d.readouts.length) h += `<div class="readouts">${d.readouts.map(([k, v]) => `<div class="readout"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>`;
    if (d.exposure) {
      h += `<h5>Breathing in</h5>`;
      if (d.exposure.length) {
        h += `<table class="comp">`;
        for (const e of d.exposure.slice(0, 8)) h += `<tr><td>${esc(e.name)}</td><td class="num">${esc(e.value)}</td><td class="muted">${esc(e.band)}</td></tr>`;
        h += `</table>`;
      } else h += `<p class="muted">Clean room air.</p>`;
    }
    if (d.processes.length) {
      h += `<h5>${d.exposure ? 'Effects and first aid' : 'What is happening'}</h5>`;
      for (const p of d.processes) {
        h += `<div class="proc"><div>${esc(p.name)}</div><div class="eq">${esc(p.equation)}</div><div class="meta">${esc(p.rate)}${p.heat ? ` · ${esc(p.heat)}` : ''}</div>${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}</div>`;
      }
    }
    for (const ph of d.phases) {
      h += `<h5>${esc(ph.title)}</h5><table class="comp">`;
      for (const r of ph.rows.slice(0, 24)) {
        h += `<tr><td>${esc(r.name)} <span class="f">${esc(r.formula)}</span></td><td class="num">${esc(r.amount)}</td><td class="num muted">${r.conc ? esc(r.conc) : ''}</td></tr>`;
      }
      h += `</table>`;
    }
    if (d.headspace.length) {
      h += `<h5>Headspace gas</h5><table class="comp">`;
      for (const g of d.headspace.slice(0, 8)) h += `<tr><td>${esc(g.name)}</td><td class="num">${g.pct.toFixed(1)} %</td><td class="num muted">${g.p.toFixed(3)} atm</td></tr>`;
      h += `</table>`;
    }
    if (d.material) h += `<p class="muted" style="margin-top:10px">Made of ${esc(d.material)}.</p>`;
    for (const n of d.notes) h += `<p class="muted">${esc(n)}</p>`;
    return h;
  }

  private drawSpark() {
    const c = this.spark;
    if (!c || this.hist.length < 2) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth;
    const hh = c.clientHeight;
    c.width = w * dpr;
    c.height = hh * dpr;
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    if (this.hist[0].hr !== undefined) return this.drawVitals(g, w, hh);
    const Ts = this.hist.map((p) => p.T - 273.15);
    let lo = Math.min(...Ts);
    let hi = Math.max(...Ts);
    if (hi - lo < 5) {
      const m = (hi + lo) / 2;
      lo = m - 2.5;
      hi = m + 2.5;
    }
    const t0 = this.hist[0].t;
    const t1 = this.hist[this.hist.length - 1].t;
    g.strokeStyle = '#ff9a5c';
    g.lineWidth = 1.5;
    g.beginPath();
    this.hist.forEach((p, i) => {
      const x = ((p.t - t0) / Math.max(1e-6, t1 - t0)) * (w - 8) + 4;
      const y = hh - 6 - ((p.T - 273.15 - lo) / (hi - lo)) * (hh - 18);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.stroke();
    g.fillStyle = '#8796a5';
    g.font = '10px ui-monospace, monospace';
    g.fillText(`${hi.toFixed(0)} °C`, 4, 11);
    g.fillText(`${lo.toFixed(0)} °C`, 4, hh - 2);
    g.fillText(`${Ts[Ts.length - 1].toFixed(1)} °C now`, w - 86, 11);
    void SUB;
  }

  /** Heart rate (40–180 /min) and SpO₂ (50–100 %) of an exposure dummy on fixed scales. */
  private drawVitals(g: CanvasRenderingContext2D, w: number, hh: number) {
    const t0 = this.hist[0].t;
    const t1 = this.hist[this.hist.length - 1].t;
    const line = (key: 'hr' | 'spo2', lo: number, hi: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.beginPath();
      this.hist.forEach((p, i) => {
        const x = ((p.t - t0) / Math.max(1e-6, t1 - t0)) * (w - 8) + 4;
        const y = hh - 6 - ((Math.min(hi, Math.max(lo, p[key] ?? lo)) - lo) / (hi - lo)) * (hh - 18);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
    };
    line('spo2', 50, 100, '#7ad3ff');
    line('hr', 40, 180, '#ff7a7a');
    const last = this.hist[this.hist.length - 1];
    g.fillStyle = '#8796a5';
    g.font = '10px ui-monospace, monospace';
    g.fillText(`HR ${(last.hr ?? 0).toFixed(0)}`, 4, 11);
    g.fillText(`SpO₂ ${(last.spo2 ?? 0).toFixed(0)} %`, w - 76, 11);
  }
}
