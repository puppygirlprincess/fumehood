import { CATEGORIES, PRESETS, type Preset } from '../chem/presets';
import { SUB } from '../chem/registry';
import { MODELS } from '../sim/models';
import { EQUIPMENT, type EquipDef } from '../sim/equipment';

export type DragItem =
  | { kind: 'preset'; preset: Preset }
  | { kind: 'equip'; def: EquipDef }
  | { kind: 'consumable'; id: ConsumableId; name: string }
  | { kind: 'model'; id: string; name: string };

type ConsumableId = 'stopper' | 'clamp' | 'cap' | 'chips' | 'bung2' | 'gascap';
type Tab = 'chem' | 'glass' | 'equip' | 'gas' | 'instr' | 'safety' | 'models';

const BUNG = { id: 'bung2' as const, name: 'Two-hole bung', sub: 'Seals a neck with a gas inlet (dip tube) and outlet', icon: '⊔' };
const GASCAP = { id: 'gascap' as const, name: 'Pressure cap with gas ports', sub: 'Locked cap with valved inlet (dip tube) and outlet for tubing; never pops', icon: '⊓' };
const CONSUMABLES: { id: ConsumableId; name: string; sub: string; icon: string }[] = [
  { id: 'stopper', name: 'Rubber stopper', sub: 'Seals a flask neck; pops out near 1.6 atm', icon: '▮' },
  { id: 'clamp', name: 'Clamped seal', sub: 'Holds until the glass itself fails', icon: '⊓' },
  { id: 'cap', name: 'Screw cap', sub: 'Bottles; vents above ~1.3 atm', icon: '▬' },
  { id: 'chips', name: 'Boiling chips', sub: 'Prevent superheating and bumping', icon: '∴' },
];

const STATE_ICON: Record<string, string> = { solid: '◆', liquid: '💧', gas: '○' };

export function setupSidebar(onDragStart: (item: DragItem, e: PointerEvent) => void) {
  const tabsEl = document.getElementById('tabs')!;
  const itemsEl = document.getElementById('items')!;
  const searchEl = document.getElementById('search') as HTMLInputElement;
  const filtersEl = document.getElementById('filters')!;
  const tip = document.getElementById('tooltip')!;
  let tab: Tab = 'chem';
  let stateFilter: 'all' | 'solid' | 'liquid' | 'gas' = 'all';

  const tabs: [Tab, string][] = [['chem', 'Chemicals'], ['glass', 'Glass'], ['equip', 'Equipment'], ['gas', 'Gas'], ['instr', 'Probes'], ['safety', 'Safety'], ['models', 'Setups']];
  for (const [id, label] of tabs) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      tab = id;
      render();
    };
    b.dataset.tab = id;
    tabsEl.appendChild(b);
  }
  for (const f of ['all', 'solid', 'liquid', 'gas'] as const) {
    const b = document.createElement('button');
    b.textContent = { all: 'All', solid: 'Solids', liquid: 'Liquids', gas: 'Gases' }[f];
    b.dataset.f = f;
    b.onclick = () => {
      stateFilter = f;
      render();
    };
    filtersEl.appendChild(b);
  }
  searchEl.oninput = () => render();

  function row(icon: string, iconStyle: string, name: string, sub: string, item: DragItem, tipHtml: () => string) {
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<div class="icon" style="${iconStyle}">${icon}</div><div><div class="name"></div><div class="sub"></div></div>`;
    (el.querySelector('.name') as HTMLElement).textContent = name;
    (el.querySelector('.sub') as HTMLElement).textContent = sub;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tip.hidden = true;
      onDragStart(item, e);
    });
    el.addEventListener('pointerenter', () => {
      tip.innerHTML = tipHtml();
      tip.hidden = false;
      const r = el.getBoundingClientRect();
      tip.style.left = `${r.right + 10}px`;
      tip.style.top = `${Math.min(window.innerHeight - 260, r.top)}px`;
    });
    el.addEventListener('pointerleave', () => (tip.hidden = true));
    itemsEl.appendChild(el);
  }

  function group(label: string) {
    const g = document.createElement('div');
    g.className = 'group';
    g.textContent = label;
    itemsEl.appendChild(g);
  }

  function render() {
    for (const b of tabsEl.querySelectorAll('button')) b.classList.toggle('on', (b as HTMLElement).dataset.tab === tab);
    filtersEl.style.display = tab === 'chem' ? 'flex' : 'none';
    (document.getElementById('search-wrap') as HTMLElement).style.display = tab === 'chem' ? 'block' : 'none';
    for (const b of filtersEl.querySelectorAll('button')) b.classList.toggle('on', (b as HTMLElement).dataset.f === stateFilter);
    itemsEl.innerHTML = '';
    if (tab === 'chem') {
      const q = searchEl.value.trim().toLowerCase();
      const list = PRESETS.filter((p) => {
        if (stateFilter !== 'all' && p.kind !== stateFilter) return false;
        if (!q) return true;
        const s = SUB.get(p.substance);
        return p.name.toLowerCase().includes(q) || (s?.formula.toLowerCase().includes(q) ?? false) || p.category.toLowerCase().includes(q);
      });
      for (const cat of CATEGORIES) {
        const inCat = list.filter((p) => p.category === cat).sort((a, b) => a.name.localeCompare(b.name));
        if (!inCat.length) continue;
        group(`${cat} · ${inCat.length}`);
        for (const p of inCat) {
          const s = SUB.get(p.substance)!;
          const color = p.tint ?? (p.kind === 'liquid' ? '#9cc9ea' : '#ddd');
          const sub = p.kind === 'gas' ? `${s.formula} · gas` : p.parts.length > 1 ? 'solution' : s.formula;
          row(STATE_ICON[p.kind], `color:${color}`, p.name, sub, { kind: 'preset', preset: p }, () => substanceCard(p));
        }
      }
      if (!list.length) itemsEl.innerHTML = '<div class="group">Nothing matches.</div>';
      return;
    }
    if (tab === 'models') {
      group('Ready-built setups: drop onto an empty bench');
      for (const m of MODELS) row('⚙', '', m.name, m.sub, { kind: 'model', id: m.id, name: m.name }, () => `<div class="tt-title">${esc(m.name)}</div><div style="margin-top:4px">${esc(m.description)}</div>`);
      return;
    }
    const kinds: Record<Tab, string[]> = {
      models: [],
      chem: [],
      glass: ['container', 'injector'],
      equip: ['chamber', 'furnace', 'induction', 'arcmelter', 'psu', 'lead', 'solid', 'electrode', 'burner', 'hotplate', 'plate', 'mantle', 'bath', 'condenser', 'column', 'tap', 'sink', 'hood'],
      gas: ['tubing', 'pump', 'peristaltic', 'syringe', 'balloon'],
      instr: ['probe', 'analyzer', 'geiger', 'source', 'shield'],
      safety: ['dummy', 'injector'],
    };
    const defs = EQUIPMENT.filter((d) => kinds[tab].includes(d.kind));
    for (const d of defs) {
      const icon = d.kind === 'tubing' ? '〰' : d.kind === 'pump' ? '⛭' : d.kind === 'syringe' ? '⊸' : d.kind === 'balloon' ? '🎈' : d.kind === 'container' ? '⚗' : d.kind === 'burner' ? '🔥' : d.kind === 'bath' ? '❄' : d.kind === 'probe' ? '🌡' : d.kind === 'furnace' ? '♨' : d.kind === 'chamber' ? '▣' : d.kind === 'induction' ? '◎' : d.kind === 'arcmelter' ? '✺' : d.kind === 'psu' ? '⚡' : d.kind === 'lead' ? '〰' : d.kind === 'solid' ? '▰' : d.kind === 'electrode' ? '▮' : d.kind === 'geiger' ? '☢' : d.kind === 'analyzer' ? '∿' : d.kind === 'source' ? '☢' : d.kind === 'shield' ? '▬' : d.kind === 'hood' ? '⬚' : d.kind === 'tap' ? '🚰' : d.kind === 'sink' ? '⌴' : d.kind === 'dummy' ? '☺' : d.kind === 'injector' ? '💉' : d.kind === 'peristaltic' ? '⟳' : '▭';
      const sub = d.kind === 'container' ? `${d.capacity} mL · ${d.material}` : d.description.split('.')[0];
      row(icon, '', d.name, sub, { kind: 'equip', def: d }, () => `<div class="tt-title">${esc(d.name)}</div><div style="margin-top:4px">${esc(d.description)}</div>`);
    }
    if (tab === 'gas') {
      row(GASCAP.icon, '', GASCAP.name, GASCAP.sub, { kind: 'consumable', id: GASCAP.id, name: GASCAP.name }, () => `<div class="tt-title">${GASCAP.name}</div><div>Drop onto a flask, bottle or pressure vessel. A locked cap that holds pressure until the vessel itself fails, with a valved inlet (the long dip tube reaches under the liquid) and an outlet. Connect tubing from a gas cylinder to the inlet to pressurise; unconnected ports stay shut.</div>`);
      row(BUNG.icon, '', BUNG.name, BUNG.sub, { kind: 'consumable', id: BUNG.id, name: BUNG.name }, () => `<div class="tt-title">${BUNG.name}</div><div>Drop onto a flask, bottle or test tube. The long tube reaches under the liquid (gas in, bubbles through); the short one takes gas off the headspace. Connect tubing to either; a tube left unconnected stays open.</div>`);
      group('Gas cylinders');
      for (const p of PRESETS.filter((q) => q.kind === 'gas').sort((a, b) => a.name.localeCompare(b.name))) {
        const s = SUB.get(p.substance)!;
        row('◍', '', `${p.name}`, `${s.formula} · drop on empty space for a cylinder`, { kind: 'preset', preset: p }, () => substanceCard(p));
      }
      group('How to connect');
      const help = document.createElement('div');
      help.style.cssText = 'padding:4px 14px 14px;font-size:11px;line-height:1.45;color:#8d9aa6';
      help.textContent = 'Drag a tube end onto a green port: the cylinder outlet, the bung tubes, the pump inlet, the syringe nozzle, a balloon neck, a condenser outlet or water jacket, a tap or a sink. A loose end blows into (or sucks from) whatever it lies in. Open the cylinder valve in the inspector. Select a tube for its pinch clamp (shuts it) and Prime (fills it with liquid so it siphons). Cooling water: tap → lower jacket nipple, upper nipple → sink. Vacuum distillation: condenser outlet → trap flask (two-hole bung, in an ice bath) → pump.';
      itemsEl.appendChild(help);
    }
    if (tab === 'safety') {
      group('How it works');
      const help = document.createElement('div');
      help.style.cssText = 'padding:4px 14px 14px;font-size:11px;line-height:1.45;color:#8d9aa6';
      help.textContent = 'Drop the dummy behind your bench. It breathes the air at its face, so gas from an open vessel or cylinder reaches it; splashes from spattering, bumping or bursting glassware hit it, and liquid poured onto it lands on its skin. Flames next to it burn. Select it for vital signs, what it is breathing (against workplace limits and IDLH levels), the X-ray view, goggles and lab coat, and first aid (rinse, oxygen). Effects come in coarse stages (mild, serious, severe) on a compressed time scale: a teaching model of lab hazards, not a prediction for a real person.';
      itemsEl.appendChild(help);
    }
    if (tab === 'equip') {
      group('Seals and extras');
      for (const c of CONSUMABLES) row(c.icon, '', c.name, c.sub, { kind: 'consumable', id: c.id, name: c.name }, () => `<div class="tt-title">${c.name}</div><div>${c.sub}. Drop onto a vessel.</div>`);
    }
  }
  render();
}

function substanceCard(p: Preset): string {
  const s = SUB.get(p.substance)!;
  const T = (k?: number) => (k ? `${(k - 273.15).toFixed(1)} °C` : '—');
  const rows: [string, string][] = [
    ['State (25 °C)', { s: 'solid', l: 'liquid', g: 'gas' }[s.state]],
    ['Molar mass', `${s.mm.toFixed(2)} g/mol`],
  ];
  if (s.density) rows.push(['Density', `${s.density} g/mL`]);
  if (s.mp) rows.push(['Melting point', T(s.mp)]);
  if (s.bp) rows.push([s.mp && s.mp < s.bp ? 'Boiling point' : 'Sublimes', T(s.bp)]);
  rows.push(['ΔHf°', `${s.dHf.toFixed(1)} kJ/mol`]);
  if (s.flammable && s.flammable.lfl > 0) rows.push(['Flammable', `${(s.flammable.lfl * 100).toFixed(1)}–${(s.flammable.ufl * 100).toFixed(0)} % in air`]);
  const hz = s.hazards.map((h) => `<span class="hz">${h}</span>`).join('');
  return `<div class="tt-title">${esc(p.name)}</div><div class="tt-f">${esc(s.formula)}</div>
    ${p.description ? `<div style="margin-top:4px">${esc(p.description)}</div>` : ''}
    <div class="tt-grid">${rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')}</div>
    ${s.notes ? `<div style="color:#b7c4cf">${esc(s.notes)}</div>` : ''}
    <div>${hz}</div><div class="muted" style="margin-top:4px">Data tier ${s.tier}. Drag onto a vessel, or onto empty space for a bottle.</div>`;
}

export function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
