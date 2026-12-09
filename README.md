# Fume Hood

A 2D experimental chemistry sandbox for the browser. Drag chemicals, glassware and equipment from the sidebar onto a
floating workspace; mix, heat, cool, pour, distil, and occasionally blow things up. Outcomes come from simulated
thermodynamics and kinetics, not scripted animations, and the simulation never ends itself.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine reference tests + robustness fuzzing
npm run build      # static site in dist/ (no backend)
```

## How to play

- Drag anything from the sidebar. Drop a chemical **onto a vessel** to add it (an amount popover appears), or onto
  empty space to get a stock bottle.
- Drag to move. While dragging, **scroll** or press **Q/E** to tilt (and pour). **R** or double-click sets it upright.
- Drag empty space to pan, scroll to zoom. Click a vessel to inspect temperature, pressure, pH, composition, headspace
  gas and every running process with its equation, rate and ΔH.
- Put vessels on a hot plate or heating mantle, over a Bunsen burner, or into a bath. Drop a condenser on a flask neck
  to distil; put a receiver under its outlet. Seals (stopper, clamp, cap) and boiling chips are in *Equipment*.
- **Gas** tab: put a **two-hole bung** on a flask (long dip tube = gas in, under the liquid; short tube = gas out), then
  drag **tubing** ends onto ports, which light up green while you drag: cylinder regulator outlet, bung tubes, vacuum pump,
  gas syringe, balloon, condenser outlet. A loose end blows into, or sucks from, whatever it lies in; under a liquid
  it bubbles. Open the cylinder valve and set the regulator in the inspector.
- Select a tube for its **pinch clamp** (shuts it: clamp a tube on the bung outlet to build pressure) and **Prime**
  (fills it with liquid, as if sucking on it). A primed tube carries liquid: it **siphons** downhill until air gets into
  the submerged end, and gas pressure can push liquid up a dip tube.
- **Distillation, properly:** *Equipment* has a **water tap** and a **bench sink**. Hose the tap to the condenser's lower
  jacket nipple and the upper nipple to the sink. With no hoses the condenser uses a built-in supply (its Coolant
  button). Drop a **thermometer** at the condenser inlet (the still head) to read the vapour temperature, watch the
  distillate counter in the condenser's inspector, and swap receivers (**Reset distillate**) to collect fractions.
  For vacuum distillation: condenser outlet → trap flask with a two-hole bung (in an ice bath) → vacuum pump.
- **Safety** tab: drop the **exposure dummy** behind your bench and select it. It breathes the room air at its face,
  takes splashes on its skin and eyes, and burns in flames next to it. The inspector shows heart rate, blood pressure,
  breathing rate, SpO₂, core temperature, blood pH and COHb, what it is breathing (against workplace limits and IDLH
  levels), and each effect with a plain-language explanation and first aid. Toggle the **X-ray view** (airway, lungs,
  heart, blood, skin and eyes coloured green → yellow → orange → red), **splash goggles**, **lab coat & gloves**, an
  **oxygen mask**, and **Rinse** (safety shower / eyewash).
- Pause, 1×/10×/100×, **Rewind** (last minute), **Events** (optional explanations), **Clear**.

## What is simulated

| Area | Model |
| --- | --- |
| Heat | Every change is costed from standard enthalpies of formation (Hess's law): dissolution, neutralisation, reactions, phase changes. Conduction to plates/baths/flames, convection and radiation to the room. |
| Acid–base | Proton-balance pH solver over 17 acid–base systems (carbonate, phosphate, ammonia, sulfate, acetate, indicators …), metal-ion hydrolysis, temperature-dependent Kw and Ka (van ’t Hoff). |
| Solubility | Ksp / solubility-curve equilibria for 89 substances, supersaturation and seeding, surface-limited dissolution, precipitation, crystallisation on cooling. Complex ions ([Cu(NH₃)₄]²⁺, [Ag(NH₃)₂]⁺, FeSCN²⁺, aluminate, I₃⁻ …). |
| Kinetics | 102 Arrhenius rules: metals with acid/water (electrochemical series), displacement, peroxide decomposition (catalysed), permanganate/iodine/thiosulfate redox, bleach + acid → Cl₂, esterification, sugar dehydration, thermal decompositions, solid combustion, thermite. |
| Vapour–liquid | Antoine/Clausius–Clapeyron vapour pressures, Raoult's law with van Laar activity coefficients (ethanol–water azeotrope), immiscible layers (steam distillation), Henry's law gases with ionic activity for HCl, superheating and bumping, freezing-point depression. |
| Gas | Headspace pressure per vessel; stoppers pop (~1.6 atm), clamped glass bursts at its rating, flat-bottomed flasks implode under vacuum. Room air is a grid with diffusion, buoyancy (ether creeps, hydrogen rises), extraction hoods, flammability limits, autoignition and spreading flash fires. |
| Gas lines | Tubing flow follows the pressure difference (conductance-limited, valve-limited, pump speed), never overshooting equalisation. Regulator up to 5 atm, rotary pump to ~0.01 atm, free-plunger gas syringe, elastic balloon (bursts past ~5 L, floats if its gas is lighter than air, pops in a flame). Gas cannot leave through a submerged opening, so liquid is pushed back instead (suck-back; ammonia fountain). Boiling under reduced pressure for bung-sealed flasks and vacuum distillation through the condenser outlet. |
| Plumbing | Liquid in tubing flows with the pressure at both openings plus the weight of the column between them (siphons, fountains, suck-back); an empty tube must first lift liquid over the rim. Tap water (15 °C, up to 1.2 L/min) runs through hoses into condenser jackets, sinks or vessels. A condenser removes about 6 W per kelvin between vapour and jacket water: too little flow, standing water, water fed in at the top or too much heat let vapour through. |
| Exposure dummy | A lab-safety teaching manikin (`src/sim/body.ts`). **Inhalation**: the gas grid is averaged over the breathing zone in front of its face; each gas is sorted into a band (below its workplace limit, above it, above IDLH, far above IDLH: rounded OSHA/NIOSH values) and routed by mechanism: water-soluble irritants hurt the upper airway (HCl, NH₃, SO₂), poorly soluble ones reach the lungs with delayed injury (NO₂, partly Cl₂), CO binds haemoglobin (the oximeter reads falsely normal), CO₂ drives breathing and acidifies blood, inert gases only displace oxygen (no breathlessness), solvent vapours act as narcotics, and every other toxic substance follows one generic "systemic poison" path. **Contact**: drops and grains landing on it are characterised by pH, hazard classes and temperature (acid/alkali, irritant, toxic, scald, cryogenic); alkalis are worse in the eyes. **Heat**: fire cells and burner flames touching it. Each band drives an injury towards a fixed mild / serious / severe level; vitals follow gradually and recover when the exposure ends. Events explain each stage with first aid. |
| Injection | A 10 mL **syringe with needle** (Glass and Safety tabs) draws liquid under a surface or gas from a headspace or the room, and squirts it into a vessel. Held to the exposure dummy it injects **intramuscularly** (absorbed over minutes) or **intravenously** (an arm or the back of a hand; immediate), standing for a needlestick accident. What happens depends on what the liquid *is*: strong acids make a hard crust (coagulative necrosis) and strong alkalis dissolve deeper (liquefactive necrosis); a weak acid like vinegar is buffered and heals; methanol shows nothing at first, then metabolic acidosis (deep fast breathing) and lasting vision damage; ethanol and other solvents only intoxicate; hydrogen peroxide and injected gas make bubbles in the blood (air embolism); hypochlorite and permanganate destroy red blood cells; dissolved metal salts, oxalate and chlorinated solvents damage kidneys and liver after a delay. A concentrated potassium salt solution (e.g. 2 M KCl) into a vein causes hyperkalaemia: slowing pulse, then failed conduction and cardiac arrest within seconds; dilute potassium does nothing, and from a muscle it is slow and mild. Local damage follows how corrosive the liquid is, whole-body effects follow how much went in (coarse bands, no dose table). |
| Lasting damage and cardiac arrest | Mild injuries heal completely, serious ones leave a lasting residue, severe ones do not heal (tissue, eyes, vision, lungs, kidneys); gas bubbles are absorbed and clear. If the vital signs stay critical (SpO₂ very low, blood pH very low, blood pressure collapsed) for long enough the heart stops, whatever the cause: no pulse, pressure or breathing, unresponsive. A severe whole-body injury (acidosis, lung injury, organ damage, poisoning, gas bubbles) that stays unresolved also drives **decompensation**: breathing, pulse and pressure keep getting worse over minutes until the vitals go critical (oxygen slows it). **CPR** keeps a little oxygen flowing; an **AED shock** restarts the heart only after CPR, when the cause has been dealt with (out of the nitrogen, oxygen on) and never on a working heart. |
| Filtration | Three funnels in the Glass tab: a **filter funnel with paper**, a **Büchner funnel** (fast, with a suction switch) and a **sintered-glass funnel** (`src/sim/filter.ts`). A funnel is an ordinary vessel, so you pour a suspension into it (or react in it) and drop it over a flask: its stem seats in the neck and follows the flask. Dissolved matter and liquid layers drip through; granules and lumps stay as the **residue**, and washing the residue with fresh solvent carries the soluble impurities into the filtrate. The wet residue and the paper hold a little liquid back. Flow depends on the head of liquid, the paper grade (coarse is fast but lets fine powder through, fine is slow and clogs), how much powder has built up on the paper (clogging), and the liquid's temperature (warm runs faster, cold slower). Fine suspended solids are held back mostly by fine paper and a sintered plate; the rest ends up as a cloudy filtrate to filter again. Concentrated acid or oxidiser destroys a paper (the solid then runs straight through): use sintered glass. |
| Naming | Every vessel is labelled with what it holds, worked out from the amounts inside (`src/sim/naming.ts`): `0.99 M sodium chloride solution`, `hydrochloric acid`, `ethanol–water mixture`, `Silver chloride precipitate in sodium nitrate solution`. It pairs the dissolved ions into salts, recognises acids and alkalis from the pH, and updates as things react. Shown under the vessel and at the top of its inspector. |
| Electricity | A DC power supply with freely set voltage (0–30 V) and current limit (0.01–10 A), and electrodes (graphite, platinum, copper, zinc, iron, silver, lead, nickel) that hang in any vessel (`src/sim/electrochem.ts`). Current follows from the solution conductivity (ionic conductivities, Kohlrausch correction), electrode area and spacing; the voltage needed comes from standard potentials, Nernst, and overpotentials. Faraday's law turns charge into plated metal, dissolved anodes, H₂, O₂, Cl₂, I₂ and pH change; Joule heating warms the liquid. Two different metals wired together make a cell. |
| Radioactivity | Sealed Cs-137, Co-60, Am-241, Sr-90 sources and a Ba-137m generator you can elute (`src/sim/radiation.ts`): exponential decay, a Geiger counter with Poisson clicks, counts per minute and dose rate, inverse-square distance, paper/aluminium/lead shielding by actual path length, natural K-40 in potassium compounds, and accumulated dose on the exposure dummy. |
| High voltage and circuits | An optional extreme-high-voltage range (to 1 MV), test leads that clip to the supply terminals and go into a liquid, onto the ends of a solid (copper, graphite, salt, glass, wood, fuse wire), onto the exposure dummy, or into the air (`src/sim/circuit.ts`). Solids follow Ohm's law with temperature-dependent resistance and I²R heating; fuse wire melts, insulators flash over and char, wood ignites. Air arcs above about 2 kV/mm, ignites flammable gas and makes NO₂. Current through the dummy gives shock and cardiac arrest near 100 mA. |
| High-temperature heating | The four ways labs melt metals (`src/sim/heaters.ts`), all drawn see-through: a muffle furnace (resistive elements, to 1600 °C, vessels warm by radiation), an induction heater (heats metal and graphite from within; barely warms glass or water; molten metal stirs itself), an oxy-acetylene torch (3300 K, 4× a Bunsen's power) and an arc melter (10–500 A arc to a metal charge on a water-cooled hearth; needs something conductive to strike). Alumina and graphite crucibles survive them; borosilicate and porcelain do not. |
| Periodic table | All 118 elements (`src/chem/elements.ts`), from beryllium to oganesson, are stock substances, grouped in the sidebar (alkali metals, lanthanides, actinides …). Radioactive ones are in a Radioactive group. Rubidium, caesium, strontium, barium and radium react with water and acid like the other active metals; mercury is a liquid. |
| Solid blocks | A solid dropped on the bench is a free-standing block, not a jar (`src/sim/blocks.ts`). It has a real temperature: it warms and cools in the room, rests on and takes heat from a hot plate, flame, furnace, induction coil or arc, melts at its melting point absorbing the latent heat (and is then called molten or partly molten), and boils away at its boiling point. Magnesium burns once it is hot enough. Drag a block over a vessel to put it in; set its mass in the inspector. |
| Radioactive elements | Technetium, promethium, polonium to oganesson, and the weakly radioactive rubidium, indium, lanthanum, samarium and lutetium carry real nuclides (`src/sim/radioelements.ts`). They decay: each atom becomes lead or bismuth, alpha particles become helium, and the decay heat warms the block (polonium glows; plutonium runs warm). Bulk solids only let a thin skin of their alpha and beta particles out, so a uranium lump is mostly a gamma and hard-beta source, while radon gas is not shielded by itself. Californium-252 emits neutrons, which activate cobalt, gold, indium, iridium and others in blocks and vessels near it. |
| Element chemistry | Every element has a fate (`src/chem/elementchem.ts`): it burns in air to its oxide at its ignition temperature, the metals follow the reactivity series with acid, water and each other (rare earths, actinides, manganese, cobalt, chromium, indium, thallium, caesium …), basic oxides react with water and acid, and nine metals burn in chlorine, bromine and iodine (`src/chem/halogens.ts`). Hydrates lose their water when heated and some hydroxides, nitrates and carbonates decompose (`src/chem/hydrates.ts`). Noble gases, the noble metals and the shortest-lived artificial elements have no rule on purpose. Not covered: organic reactions beyond combustion, esterification and a few others, and most non-metal pairs. |
| Classic and unstable reactions | About 50 textbook reactions (`src/chem/classics.ts`): metals with sulfur, sulfides and hydrogen sulfide (precipitating copper, lead, cadmium, silver), hydrides, carbides, nitrides and peroxides with water, hydrogen and chlorine, chlorine in alkali, halogen displacement, oxidising acids on silver, lead, copper and gold (aqua regia), oxide reductions, more thermites, magnesium in CO₂, and the unstable ones: white phosphorus, ozone, chlorate, the ammonium dichromate volcano. Left out on purpose: azides, nitrogen trichloride, organic peroxides, nitro compounds, phosgene and anything else whose point is to make explosives, shock-sensitive compounds or poison gas. |
| Element-by-element chemistry | Generated from a table (`src/chem/periodic.ts`): for every element from lithium to bismuth, plus thorium and uranium, the fluorides, chlorides, bromides and iodides in its common oxidation states, its sulfides, and the hydrides, nitrides and carbides it forms (about 800 substances in all), and the roughly 2,000 reactions between them: direct combination with each halogen, sulfur, hydrogen, nitrogen and carbon; hydrolysis of the volatile halides, hydrides, nitrides and carbides; metals reducing the halides of other metals (the Kroll and sodium processes); and metals reducing oxides wherever it is exothermic (the thermite family). Heats of formation for the generated compounds are **estimated** from electronegativity (about 20–30 % accurate) and say so; rate constants come from how electropositive the metal is. |
| Organic chemistry | About 150 organic compounds (`src/chem/organic.ts`) in the homologous series a course covers (alkanes to decane, alkenes, dienes, alkynes, alcohols, glycols, phenols, aldehydes, ketones, carboxylic acids, esters, ethers, haloalkanes, amines, amides, aromatics, sugars, citric, tartaric and lactic acids, glycine and alanine, polymers), with real boiling points, melting points and gas-phase heats of formation (some estimated, and marked). About 160 reactions by functional group: permanganate oxidation of alcohols and aldehydes, esterification and saponification, bromine, hydrogen and HX adding to alkenes, the Baeyer, Tollens, Fehling and Benedict, iodoform and Lucas tests, SN1 and SN2 substitution, dehydration, sodium with alcohols, alkane halogenation and cracking, polymerisation, soap-making, soda-lime decarboxylation, fermentation, sugar and starch hydrolysis, acyl chlorides, phenol and benzene bromination, Diels–Alder. Carboxylic acids, amines, phenol and the amino acids have real acid–base equilibria, so their pH and buffering come out right. Left out on purpose: nitration, organic peroxides, acetylides, lachrymators and anything aimed at controlled drugs or explosives (ordinary over-the-counter chemistry such as paracetamol from 4-aminophenol is included). |
| Neutron activation | An Am-Be neutron source makes elements in your chemicals radioactive (Na-24, Cl-38, Ag-108/110, Cu-64, Mn-56, Al-28, I-128, K-42) by thermal capture; the induced activity decays by its own half-life and shows on the Geiger counter. Paraffin shields neutrons, lead does not; gamma, beta and alpha sources activate nothing. Induced activity stays with the vessel (emptying clears it). |
| Physical | Liquid levels stay level when tilted, pouring from the lower lip, drops that land in whatever is below, spatter from local boiling, thermal shock cracking, glass softening, shards. |

The engine (`src/sim`, `src/chem`) is headless and deterministic; the UI talks to it through a Web Worker.

## Data

`src/chem/substances.ts` (158 substances), `src/chem/aqueous-data.ts` (72 dissolved species, systems, complexes),
`src/chem/reactions.ts` (rules) and `src/chem/presets.ts` (166 sidebar reagents including 43 lab solutions).
Thermochemical values follow the NBS/NIST tables and standard handbook data, **entered by hand and not yet
cross-checked against the primary sources**. Entries are marked tier A (core, checked against reference behaviour in
the tests) or tier B (approximate); the inspector shows when a vessel contains tier-B data.

## Known simplifications

- One temperature per vessel (glass and contents together); hot spots are approximated for alkali metals, burning
  solids and mixing.
- Ideal solutions except where noted (HCl volatility, van Laar pairs with water); ions do not change activity in Ksp.
- Combustion is complete (CO₂ + H₂O); no soot chemistry. Organic chemistry is limited to a few named reactions.
- The exposure dummy is a qualitative teaching model: coarse bands and stages, a compressed time scale (effects
  appear and heal in seconds to minutes), no individual variation. Cardiac arrest is a generic end-state of sustained
  critical vital signs, not a per-substance lethality table. It is not a dose calculator and says
  nothing reliable about what an exposure would do to a real person. Toxic substances without a named mechanism share
  one generic effect. Splashes from spattering, bumping or bursting vessels hit it wherever it stands; poured liquid
  only when it falls onto it from outside, so you can still pour between vessels held in front of it.
- Room air stores only what is not ordinary air. Nitrogen counts only as the surplus beyond air's 79 : 21 ratio
  (from a cylinder or a vented nitrogen-filled vessel), so heated air leaving a flask does not lower the oxygen.
  Carbon monoxide is not produced by any reaction yet (combustion is complete) and is not a stock gas, so in the app
  nothing exposes the dummy to CO; the CO path is exercised by the tests with a CO cylinder.
- Filtration is gravity flow through one plate with a fixed grade and a simple clogging law. There is no real vacuum flask: the Büchner's suction switch only multiplies the flow. Vapour is not drawn through the cake, so the residue does not dry on the funnel, and a hot solution does not recrystallise in the stem unless the contents themselves cool and precipitate.
- Electrolysis uses the first + and first − electrode per vessel, bulk concentrations for activities, 100 % current efficiency, and local pH assumptions at the electrodes. Radiation is point sources on straight lines in the 2D scene, without scatter, and dose counts gamma only.

## Layout

```
src/chem      data: substances, aqueous species, reactions, presets, registry/validation
src/sim       engine: contents bookkeeping, pH solver, chemistry step, phase physics, world, gas grid, tubing,
              exposure dummy (body.ts), worker
src/render    Canvas 2D renderer
src/ui        sidebar, inspector, audio
tests         reference values and fuzzing (vitest)
```
