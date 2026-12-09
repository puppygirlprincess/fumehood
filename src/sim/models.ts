import { containerDef } from './equipment';
import { RL } from './physics';
import { applyCommand, headspaceL, spawn, T_AMB, type World, type WObj } from './world';

// Ready-built setups: a whole rig (vessels, machines, tubing and reagents) placed in one drop.

export interface ModelDef {
  id: string;
  name: string;
  sub: string;
  description: string;
  build: (w: World, x: number, y: number) => void;
}

function link(w: World, a: [WObj, string], b: [WObj, string]): WObj {
  const t = spawn(w, 'tubing', 0, 0);
  t.tube![0].link = { id: a[0].id, port: a[1] };
  t.tube![1].link = { id: b[0].id, port: b[1] };
  return t;
}
/** Sets a sealed vessel's headspace to room air at one atmosphere (adding liquid or solid would otherwise compress it). */
function relax(v: WObj, gas?: Record<string, number>) {
  const def = containerDef(v.type);
  if (!def) return;
  const n = headspaceL(v, def) / (RL * T_AMB);
  v.contents!.gas = gas ? Object.fromEntries(Object.entries(gas).map(([k, f]) => [k, f * n])) : { N2: 0.79 * n, O2: 0.21 * n };
}
const add = (w: World, v: WObj, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });

/** Nitric acid from ammonia and air (the Ostwald process), with suck-back traps. x, y is the left end of the bench line. */
function ostwald(w: World, x0: number, y: number) {
  const gap = 215;
  const X = (i: number) => x0 + (i - 3.5) * gap; // centred on the drop point

  // 1 premix in a balloon: about 10 % ammonia in air at barely above atmospheric pressure, so it feeds gently
  const premix = spawn(w, 'balloon', X(0), y - 150);
  const mol = (mL: number) => mL / 1000 / (RL * T_AMB);
  premix.store = { NH3: mol(250), O2: mol(475), N2: mol(1775) };

  // 2 catalytic reactor with a platinum bed, heating to about 1100 K
  const reactor = spawn(w, 'tubereactor', X(1), y + 50, { on: true, setpoint: 1100 });
  add(w, reactor, 'Pt', 3);
  relax(reactor, { N2: 1 }); // purged: the hot tube holds only nitrogen until the feed arrives

  // 3 cooled flask in an ice bath
  const flaskY = y + 50;
  const bath = spawn(w, 'icebath', X(2), flaskY - 78);
  void bath;
  const flask = spawn(w, 'rbf250', X(2), flaskY, { seal: 'bung2' });

  // 4 suck-back trap (empty), then the absorption column
  const trap1 = spawn(w, 'washbottle', X(3), y + 50);
  const column = spawn(w, 'absorber', X(4), y + 50);

  // water supply and acid collection
  const tap = spawn(w, 'tap', X(4) - 105, y + 100, { level: 0 });
  const beaker = spawn(w, 'beaker600', X(5), y + 50);

  // 5 second suck-back trap, scrubber with sodium hydroxide, balloon
  const trap2 = spawn(w, 'washbottle', X(6), y + 50);
  const scrub = spawn(w, 'washbottle', X(7), y + 50);
  add(w, scrub, 'naoh_1m', 100);
  relax(scrub);

  // tubing, in flow order
  const feed = link(w, [premix, 'in'], [reactor, 'in']);
  feed.pinched = true; // opened by the user once the reactor is hot
  link(w, [reactor, 'out'], [flask, 'in']);
  link(w, [flask, 'out'], [trap1, 'out']);
  link(w, [trap1, 'in'], [column, 'in']);
  link(w, [tap, 'out'], [column, 'lin']);
  const drain = spawn(w, 'tubing', 0, 0);
  drain.tube![0].link = { id: column.id, port: 'drain' };
  drain.tube![1].x = beaker.x;
  drain.tube![1].y = beaker.y - 40;
  link(w, [column, 'out'], [trap2, 'out']);
  link(w, [trap2, 'in'], [scrub, 'in']);
  // open vent: a tube with a loose end hanging in the air, so cleaned gas leaves into the hood and the train never builds pressure
  const vent = spawn(w, 'tubing', 0, 0);
  vent.tube![0].link = { id: scrub.id, port: 'out' };
  vent.tube![1].x = scrub.x + 140;
  vent.tube![1].y = scrub.y - 330;
}



/** Four armed demonstrations side by side: thermite, potassium on water, iodide-catalysed peroxide, and a hydrogen balloon over a flame. */
function showcase(w: World, x0: number, y: number) {
  const X = (i: number) => x0 + (i - 3.5) * 230;
  const loose = (t: WObj, e: 0 | 1, x: number, yy: number) => { t.tube![e].x = x; t.tube![e].y = yy; };
  /** A peristaltic pump that moves liquid from a source vessel to a spot over a target vessel; starts switched off. */
  const feeder = (px: number, src: WObj, srcDepth: number, dst: WObj, dstDepth: number, level: number) => {
    const p = spawn(w, 'peristaltic', px, y + 45, { on: false, level });
    const a = spawn(w, 'tubing', 0, 0);
    a.tube![0].link = { id: p.id, port: 'in' };
    loose(a, 1, src.x, src.y - srcDepth);
    const b = spawn(w, 'tubing', 0, 0);
    b.tube![0].link = { id: p.id, port: 'out' };
    loose(b, 1, dst.x, dst.y - dstDepth);
    return p;
  };

  // 1 thermite: a burner under a crucible of iron oxide, aluminium and a magnesium fuse; light the burner and it goes off by itself
  const burner = spawn(w, 'burner', X(0), y + 120, { on: false, level: 1 });
  void burner;
  const crucible = spawn(w, 'crucible', X(0), y - 45);
  add(w, crucible, 'fe2o3', 8);
  add(w, crucible, 'Al', 2.7);
  add(w, crucible, 'Mg', 0.3);

  // 2 potassium on water: a dry dish holding a piece of potassium; the pump adds water from a reservoir when you switch it on
  const dish = spawn(w, 'beaker600', X(1), y + 50);
  add(w, dish, 'K', 1);
  const res1 = spawn(w, 'beaker250', X(1) - 110, y + 50);
  add(w, res1, 'water', 150);
  feeder(X(1) - 55, res1, 15, dish, 80, 0.5);

  // 3 elephant toothpaste: peroxide and detergent in a cylinder; the pump adds potassium iodide solution
  const cyl = spawn(w, 'cylinder100', X(2) + 40, y + 50);
  add(w, cyl, 'h2o2_30', 40);
  add(w, cyl, 'detergent', 5);
  const res2 = spawn(w, 'beaker100', X(2) + 150, y + 50);
  add(w, res2, 'water', 40);
  add(w, res2, 'ki', 3);
  feeder(X(2) + 95, res2, 6, cyl, 110, 0.5);

  // 4 hydrogen balloon: zinc and acid make hydrogen in a sealed flask; release the pinch clamp to inflate a balloon above a burner, then light the burner
  const gen = spawn(w, 'rbf250', X(3) + 200, y + 50, { seal: 'gascap' });
  add(w, gen, 'Zn', 1);
  add(w, gen, 'hcl_6m', 30);
  relax(gen);
  const burner2 = spawn(w, 'burner', X(4) + 90, y + 120, { on: false, level: 0.8 });
  void burner2;
  const balloon = spawn(w, 'balloon', X(4) + 90, y - 60);
  const hose = link(w, [gen, 'out'], [balloon, 'in']);
  hose.pinched = true;
}

/** Pump-fed synthesis of acetanilide from nitrobenzene: iron reduction, basification, acetylation, then a Büchner filter for the product. */
function acetanilide(w: World, x0: number, y: number) {
  const loose = (t: WObj, e: 0 | 1, x: number, yy: number) => { t.tube![e].x = x; t.tube![e].y = yy; };
  const rest = (v: WObj) => applyCommand(w, { type: 'drop', id: v.id });
  /** Pump from the bottom of a source vessel to a spot inside a target vessel; starts switched off. */
  const feeder = (px: number, src: WObj, dst: WObj, dstDepth: number, level: number) => {
    const p = spawn(w, 'peristaltic', px, y + 45, { on: false, level });
    const a = spawn(w, 'tubing', 0, 0);
    a.tube![0].link = { id: p.id, port: 'in' };
    loose(a, 1, src.x, src.y - 2);
    const b = spawn(w, 'tubing', 0, 0);
    b.tube![0].link = { id: p.id, port: 'out' };
    loose(b, 1, dst.x, dst.y - dstDepth);
    return p;
  };

  // step 1 (reduction): iron in a beaker on a stirred hot plate at about 65 °C; nitrobenzene is pumped in from a reservoir, then hydrochloric acid
  const plate = spawn(w, 'hotplate', x0 - 240, y + 25, { on: false, setpoint: 340, stir: true });
  const red = spawn(w, 'beaker600', plate.x, plate.y - 45);
  add(w, red, 'Fe', 8);
  rest(red);
  const nb = spawn(w, 'testtube', x0 - 520, y + 50);
  add(w, nb, 'nitrobenzene', 4);
  feeder(x0 - 400, nb, red, 90, 0.3);
  const hcl = spawn(w, 'beaker100', x0 - 40, y + 50);
  add(w, hcl, 'hcl_6m', 30);
  feeder(x0 + 70, hcl, red, 90, 0.4);

  // step 2 (basify): sodium hydroxide frees the aniline as an oil
  const naoh = spawn(w, 'beaker600', x0 + 250, y + 50);
  add(w, naoh, 'naoh_1m', 250);
  feeder(x0 + 400, naoh, red, 90, 0.8);

  // step 3 (acetylate): acetic anhydride gives acetanilide
  const ac = spawn(w, 'testtube', x0 + 620, y + 50);
  add(w, ac, 'acetic_anhydride', 6);
  feeder(x0 + 730, ac, red, 90, 0.3);

  // product: Büchner funnel on a filter flask, suction on, and a wash beaker with a pump
  const filt = spawn(w, 'erlenmeyer250', x0 + 950, y + 50);
  const buch = spawn(w, 'buchner', filt.x, filt.y - 150, { suction: true });
  rest(buch);
  const wash = spawn(w, 'beaker250', x0 + 1130, y + 50);
  add(w, wash, 'water', 80);
  add(w, wash, 'ice', 20);
  feeder(x0 + 1240, wash, buch, 40, 0.3);
}

export const MODELS: ModelDef[] = [
  {
    id: 'ostwald',
    name: 'Nitric acid plant (Ostwald process)',
    sub: 'Ammonia + air over platinum → nitric acid, with suck-back traps',
    description:
      'A complete line, left to right: premix balloon (ammonia, oxygen, nitrogen) → catalytic reactor with a platinum bed (heating to 1100 K) → ice-cooled flask → empty suck-back trap → packed absorption column → second trap → sodium hydroxide scrubber → open vent tube (the train must have an open end, or pressure builds and pushes liquid backwards). Acid drains into the beaker. Two things start closed: the feed tube is pinched shut and the water tap is off. Wait until the reactor reaches about 1100 K (about 7 minutes of simulated time; use the 10x speed button), select the first tube and release its pinch clamp, and once gas is flowing set the tap to about 0.02 in the inspector. Where the acid ends up: most of it condenses as strong nitric acid (about 65 %) in the ice-cooled flask, so click that flask and read its contents; whatever nitrogen dioxide gets past it dissolves in the column and drains as weak acid (pH about 3) into the beaker. A bigger tap setting only dilutes the acid. The whole run takes about 30 minutes of simulated time. Opening the water before the gas flows can push water back up the gas inlet, and the traps are there to catch that.',
    build: ostwald,
  },
  {
    id: 'showcase',
    name: 'Reactivity showcase (4 stations)',
    sub: 'Thermite, potassium on water, elephant toothpaste, hydrogen balloon',
    description:
      'Four armed demonstrations in a row, each started by one action. Thermite (left): select the burner and switch it on; the crucible of iron oxide, aluminium and magnesium heats up and ignites by itself within a minute or two, reaching about 2500 °C. Potassium: switch on the pump beside the potassium beaker and water floods in; the metal ignites its own hydrogen. Elephant toothpaste: switch on the second pump and potassium iodide solution is added to 30 % peroxide with detergent; oxygen is released violently and the liquid boils. Hydrogen balloon: select the flask tube and release its pinch clamp, wait for the balloon to inflate (a few minutes; use the speed buttons), then switch on the burner under it. Keep the fume hood over everything and stand back.',
    build: showcase,
  },
  {
    id: 'synthesis',
    name: 'Multi-step synthesis (nitrobenzene → acetanilide)',
    sub: 'Pump-fed iron reduction, basification, acetylation, filtration',
    description:
      'A telescoped four-step synthesis, left to right: stirred hotplate holding iron powder in a 600 mL beaker (67 °C), fed by four peristaltic pumps (nitrobenzene, 6 M HCl, 1 M NaOH, and acetic anhydride), followed by a Büchner funnel with suction on and a cold-water wash pump. Switch on the hotplate, pump in nitrobenzene and HCl to reduce it to anilinium, wait for the reduction to finish, pump in NaOH to free aniline, then pump in acetic anhydride to crystallise acetanilide before filtering.',
    build: acetanilide,
  },
];

export const MODEL_BY_ID = new Map(MODELS.map((m) => [m.id, m]));
