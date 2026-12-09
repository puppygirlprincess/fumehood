# Fume Hood — Interactive 2D Chemistry Sandbox & Virtual Lab

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![WebGL2](https://img.shields.io/badge/Rendering-WebGL2_%2B_Canvas2D-orange)](#visuals-vision-modes--audio)
[![Tests](https://img.shields.io/badge/Vitest-415_passing-2ea44f)](./tests)
[![Zero Dependencies](https://img.shields.io/badge/runtime_dependencies-0-blue)](./package.json)
[![License](https://img.shields.io/github/license/puppygirlprincess/fumehood)](./LICENSE)

**Fume Hood** is a free, open-source **2D browser chemistry simulator** and **virtual chemistry lab** powered by real thermodynamics, chemical kinetics, aqueous equilibrium, and WebGL2 physics rendering—running 100% client-side in **TypeScript** with zero runtime dependencies.

Drag chemicals, glassware, heaters, vacuum pumps, electrodes, and radioactive sources onto the bench. Mix, titrate, distil, electrolyse, precipitate, or push glassware past its thermal and pressure limits. Every outcome emerges from Hess's law, Arrhenius kinetics, proton-balance pH solving, and vapour–liquid equilibria rather than scripted animations.

![Fume Hood 2D chemistry simulator workspace](docs-screenshot.png)

---

## Table of Contents

- [Highlights](#highlights)
- [Quick Start](#quick-start)
- [Controls & Hotkeys](#controls--hotkeys)
- [Visuals, Vision Modes & Audio](#visuals-vision-modes--audio)
- [How to Play](#how-to-play)
- [Simulated Physics & Chemistry Engine](#simulated-physics--chemistry-engine)
- [Data & Known Simplifications](#data--known-simplifications)
- [Project Layout](#project-layout)

---

## Highlights

- **Real Thermodynamics & Kinetics** — Reaction heats computed from standard enthalpies of formation (Hess's law), Arrhenius rate laws, temperature-dependent `Kw`/`Ka` (van 't Hoff), and `Ksp` precipitation/crystallisation.
- **Full Proton-Balance Aqueous & Organic Chemistry** — 17+ acid–base systems, metal-ion hydrolysis, complexation (`[Cu(NH₃)₄]²⁺`, `FeSCN²⁺`, `I₃⁻`, aluminates), Beer–Lambert solution colours, and organic synthesis routes.
- **Gas Lines, Vacuum Distillation & Fluid Plumbing** — Two-hole bungs, gas cylinders with regulators, rotary vacuum pumps (`~0.01 atm`), freeze dryers, rotary evaporators, packed absorption columns, chromatography columns, siphons, and suck-back.
- **WebGL2 HDR Bloom, Darkroom & FLIR Thermal Camera** — Dynamic 2D point lighting from flames, arcs, and incandescent crucibles; false-colour Ironbow thermal imaging with live temperature readout.
- **Live Radiation & Shielding Physics** — Alpha, beta, gamma, and neutron sources with inverse-square attenuation, Geiger counter Poisson clicks, neutron activation, and real-time ray-shielding shadows.
- **Headless Deterministic Worker + Time Rewind** — Simulation runs in a Web Worker with 1×–1000× speed control and timeline rewind.

---

## Quick Start

```bash
git clone https://github.com/puppygirlprincess/fumehood.git
cd fumehood
npm install
npm run dev        # Start local dev server at http://localhost:5173
```

Other scripts:

```bash
npm test           # Run all 53 Vitest suites (415 tests: chemistry, physics, fuzzing, rendering)
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run build      # Build static production bundle into dist/ (no backend required)
```

---

## Controls & Hotkeys

| Input | Action |
| --- | --- |
| **Drag from sidebar** | Spawn equipment or add chemicals (drop onto a vessel for amount popover, or onto empty bench for a stock bottle) |
| **Drag object / empty space** | Move apparatus / pan camera |
| **Scroll** (while dragging / hovering empty space) | Tilt & pour vessel / zoom camera |
| `Q` / `E` | Tilt selected or dragged vessel |
| `R` or **Double-click** | Set vessel upright |
| `Space` | Pause / resume simulation |
| `1` / `2` / `3` / `4` | Set simulation speed (`1×`, `10×`, `100×`, `1000×`) |
| `D` | Toggle **Darkroom / Lights-Off** mode |
| `T` | Toggle **FLIR Thermal Camera** mode |
| `X` | Toggle **Radiation Rays & Shielding** overlay |
| `Delete` / `Backspace` | Remove selected object |
| `Esc` | Close open popovers/panels and deselect |

---

## Visuals, Vision Modes & Audio

- **WebGL2 Lighting & HDR Bloom (`src/render/postfx.ts`)**: Two-pass Gaussian bloom and up to 32 real-time 2D point lights driven by Bunsen burners, flame-test colours (copper green, sodium yellow, potassium lilac, etc.), incandescent vessels (`> 780 K`), electric arcs, room fires, and explosion flashes (with automatic Canvas2D fallback).
- **Darkroom Mode (`D`)**: Dims ambient room lighting so chemiluminescence, blackbody glow, burner cones, and arc discharges illuminate neighbouring glassware.
- **FLIR Thermal Camera (`T`)**: Maps vessels, heaters, flames, convective plumes, and the exposure dummy onto a 6-stop Ironbow infrared palette (`-70 °C` to `830 °C`) with edge enhancement and a live hovered-target temperature HUD.
- **Sloshing Liquids, Meniscus & Stirrer Vortex (`src/render/liquids.ts`)**: 1D shallow-water surface physics responds to vessel acceleration and boiling, forms a parabolic funnel when magnetically stirred, and distinguishes concave aqueous menisci from convex high-density mercury menisci—plus bench caustics, condensation droplets, and frost.
- **Radiation-Ray Overlay (`X`, `src/render/radiation_overlay.ts`)**: Visualises α, β, γ, and n⁰ rays attenuating in real time through paper (stops α), aluminium (stops β), lead (attenuates γ), and paraffin wax (moderates neutrons).
- **Continuous Procedural WebAudio Foley (`src/ui/audio.ts`)**: Live-modulated effervescent fizz, boiling rumble, burner roar, pressure-dependent vacuum pump pitch, electrical arc hum, and impact/explosion transients.

---

## How to Play

- **Mix & Inspect**: Drop reagents onto flasks or beakers and click any vessel to inspect temperature, pressure, pH, molar/mass composition, headspace gases, NMR/EI-MS readouts, and active reactions with equations, rates, and ΔH.
- **Heat & Cool**: Place vessels on a hot plate or heating mantle, over a Bunsen burner or oxy-acetylene torch, inside an ice/dry-ice bath, or inside a muffle furnace, induction heater, or arc melter.
- **Distillation**: Snap a condenser onto a round-bottom flask neck and place a receiver below its outlet. Hose the **water tap** to the lower jacket nipple and the upper nipple to the **bench sink** (or use built-in coolant). Drop a thermometer at the still head to monitor vapour temperature.
- **Gas Lines & Vacuum**: Fit a **two-hole bung** onto a flask and drag **tubing** onto the green-highlighted ports (cylinders, bungs, vacuum pump, gas syringe, balloon, condenser outlet). Use **pinch clamps** to build pressure and **Prime** to start siphons.
- **Safety & Exposure Dummy**: Place the exposure dummy behind the bench to monitor simulated inhalation (OSHA/NIOSH/IDLH bands), chemical splashes, thermal burns, injections, ECG/vitals, X-ray organ view, PPE (goggles, lab coat, oxygen mask), and CPR/AED rescue.

---

## Simulated Physics & Chemistry Engine

The simulation core (`src/sim/`, `src/chem/`) is deterministic, headless, and runs inside a Web Worker.

<details>
<summary><strong>Click to expand full physics &amp; chemistry subsystem breakdown</strong></summary>

| Area | Model |
| --- | --- |
| **Heat** | Every change is costed from standard enthalpies of formation (Hess's law): dissolution, neutralisation, reactions, phase changes. Conduction to plates/baths/flames, convection and radiation to the room. |
| **Acid–base** | Proton-balance pH solver over 17 acid–base systems (carbonate, phosphate, ammonia, sulfate, acetate, indicators …), metal-ion hydrolysis, temperature-dependent Kw and Ka (van ’t Hoff). |
| **Solubility** | Ksp / solubility-curve equilibria, supersaturation and seeding, surface-limited dissolution, precipitation, crystallisation on cooling, and complex ions (`[Cu(NH₃)₄]²⁺`, `[Ag(NH₃)₂]⁺`, `FeSCN²⁺`, aluminate, `I₃⁻`, …). |
| **Kinetics** | Indexed Arrhenius rules covering metals with acid/water (electrochemical series), displacement, peroxide decomposition, permanganate/iodine/thiosulfate redox, bleach + acid → Cl₂, esterification, sugar dehydration, thermal decompositions, combustion, and thermites. |
| **Vapour–liquid** | Antoine / Clausius–Clapeyron vapour pressures, Raoult's law with van Laar activity coefficients (ethanol–water azeotrope), immiscible layers (steam distillation), Henry's law gases, superheating/bumping, and freezing-point depression. |
| **Gas & Fire Grid** | Headspace pressure per vessel (popping stoppers, bursting clamped glass, vacuum implosion) coupled to a 2D room air grid with diffusion, buoyancy, extraction hoods, flammability limits, autoignition, and spreading flash fires. |
| **Gas Lines & Plumbing** | Conductance- and valve-limited gas flow, pressure regulators (to 5 atm), rotary vacuum pumps (~0.01 atm), gas syringes, elastic balloons, liquid siphons, and suck-back (including the ammonia fountain). |
| **Filtration & Chromatography** | Filter funnels with paper grades, Büchner suction, sintered glass, clogging, acid destruction of paper, plus packed silica chromatography columns with solvent-polarity retention. |
| **Electricity & HV Circuits** | 0–30 V DC supply (and optional 1 MV HV mode) with Kohlrausch solution conductivity, Nernst/overpotential electrolysis, Faraday plating/gas evolution, Ohm's law heating, fuse melting, and air breakdown arcs. |
| **Radioactivity & Neutron Activation** | Sealed Cs-137, Co-60, Am-241, Sr-90, and Am-Be sources, Ba-137m generator, Geiger counter Poisson clicks, inverse-square dose rates, natural K-40, and thermal neutron activation (`Na-24`, `Cl-38`, `Ag-108/110`, `Cu-64`, etc.). |
| **Exposure Dummy** | Qualitative physiological teaching manikin (`src/sim/body.ts`) modelling inhalation bands, skin/eye chemical contact, IV/IM syringe injection, cardiac arrest, CPR, and AED defibrillation. |

</details>

---

## Data & Known Simplifications

Thermochemical data lives in `src/chem/` (`substances.ts`, `aqueous-data.ts`, `reactions.ts`, `presets.ts`, and periodic/organic/synthesis modules), following NBS/NIST and standard handbook values. Entries are marked **tier A** (checked against reference behaviour in tests) or **tier B** (estimated/approximate, flagged in the vessel inspector).

<details>
<summary><strong>Click to expand known model simplifications</strong></summary>

- One temperature per vessel (glass and contents together); hot spots are approximated for alkali metals, burning solids, and mixing.
- Ideal solutions except where noted (HCl volatility, van Laar pairs with water); ionic strength does not alter `Ksp`.
- Combustion is largely complete; soot and CO appear only in dedicated reactions/detonations.
- The exposure dummy is a qualitative teaching model on compressed timescales—not a clinical dose calculator.
- Filtration uses single-plate gravity/suction flow without vapour drying through the filter cake.
- Radiation attenuation uses straight-line 2D point-source paths without scatter buildup.

</details>

---

## Project Layout

```text
src/chem      Substances, aqueous species, reaction rules, presets, registry & validation
src/sim       Headless deterministic engine: aqueous pH, chemistry, VLE physics, gas grid,
              tubing, filtration, electrochemistry, radiation, analytics, exposure dummy, worker
src/render    Canvas 2D glassware/apparatus renderer, WebGL2 bloom/FLIR post-FX, liquid sloshing,
              radiation-ray shielding overlay
src/ui        Sidebar, inspector, continuous WebAudio foley & event SFX
tests         415 Vitest unit, integration, chemistry-coverage, and fuzz tests
```
