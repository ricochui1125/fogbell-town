# Fogbell Town — Elegy of the Deep (`雾钟镇：深渊挽歌`)

A **2.5D Hand-Painted Gothic Soulslike Action-Adventure** inspired by *Hollow Knight: Silksong* and *Nine Sols (`九日`)* — built on a crisp **2x Retina 6-Layer 2.5D Canvas Engine** with TypeScript, procedural Web Audio 3-tier rain acoustics, and articulated full-body combat animation.

**Play Live:** https://ricochui1125.github.io/fogbell-town/

---

## Step 1 Architecture — World Map, Enterable Interiors & Character Moveset

### 1. High-Resolution 2.5D Hand-Painted Art (*Silksong* & *Nine Sols* Aesthetic)
- **2x Retina Painted Architecture & Props:** Crisp dark Gothic ink linework, layered gouache ashlar masonry, weathered moss staining, sapphire-and-violet stained glass, oxidized copper gazebos, and crimson autumn maple foliage.
- **6 Distinct Parallax Depth Layers:** Moonlit atmospheric sky & clouds → foggy distant Gothic skyline & shallow-DOF bokeh lanterns → mid-background coastal canal & trees → main street architecture & lamps → continuous flat wet cobblestone avenue with specular reflections → soft-blurred foreground calla lilies, benches, volumetric ground mist, and foreground rain.
- **Strict Ground Anchoring (`groundY = 0`):** Continuous straight flat cobblestone road with **zero floating platforms and zero floating or clipping props**—every building, tree, lamp, bench, and Cathedral step snaps mathematically flush to the street plane.
- **Environment-Locked Weather:** Lighting and weather states (`Overcast Mist`, `Twilight`, `Stormy Full Moon`) are bound strictly to each Fogbell Town district with zero manual toggles.

### 2. Interconnected Fogbell Town & 4 Enterable 2D Interiors (`F` Key)
Approach enterable doors or the Reverse Aqueduct hatch to reveal a floating `[F]` prompt and transition via smooth fade-to-black:
- **7 Exterior Districts:** Mist-Veiled Harbor & Pier, Flooded Cobblestone Avenue, Waterfront Promenade & Copper Gazebo, Sanctum Cathedral Plaza, Reverse-Flow Aqueduct Walk, Rusted Bell Tower & Waterwheel, and Cliffside Abyssal Overlook.
- **Indoors with Windows** *(Sanctum Cathedral Nave, Abandoned Tenement, Rusted Bell Tower Belfry)*: Zero rain falls indoors, slanted diagonal rain visibly streaks outside behind tall stained-glass/mullioned windows, and Web Audio switches to quiet low-pass muffled indoor rain (`BiquadFilterNode`).
- **Windowless Underground** *(Subterranean Alchemical Lab)*: Zero rain visuals and **0% rain audio**, replaced by cavernous room tone and echoing ceiling water drips.
- **Physical Umbrella Rain Deflection:** Holding the umbrella open (`Right Click`) physically deflects falling diagonal rain off the curved canopy into tiny clear droplets, carving a dry shelter corridor underneath Glenn.

### 3. Minimalist Custom HUD
- Clean top-left status showing only **Glenn Winston (`格伦·温斯顿`)** and **3 Silver Pocket-Watch / Glowing Lantern HP Seals** (3 hits = death; **no stamina bar**, no bottom skill bars, no debug/weather buttons).

### 4. Glenn Winston — Articulated Full-Body Moveset

| Input | Action |
| :--- | :--- |
| **`A` / `D`** | Upright gentlemanly stride with full hip/knee/arm counter-swing, flowing coat-tails & wet splashes |
| **`W`** | Jump; holding or opening the umbrella (`RMB`) mid-air slows descent into a graceful glide |
| **`SPACE`** | **Water-Shift Dodge (`穿水闪避`)** — Dissolves completely into a sleek, nearly invisible cluster of clear rainwater droplets & silver mist streaks (full i-frames) before smoothly reforming |
| **`Left Click`** | **3-Hit Umbrella Sweep Combo** — *Street Fighter*-style full-body anticipation, hip/torso twist, stepping lunge, and calligraphic silver-and-mist slash arcs |
| **`Hold Right Click`** | **Open Umbrella Guard (`举伞防御`)** — `0.22s` vulnerable canopy unfurl → braced rear-foot Active Guard with safe 360° ground-clamped aiming & physical rain blocking |
| **`Hold RMB + LMB`** | **Snap-Shut Heavy Thrust** — Crisp mechanical snap-shut into a deep classical Victorian fencing lunge |
| **`S`** | **Short Round-Trip Umbrella Skiff (30s CD)** — Invincible glide forward ~35% of screen width atop the inverted umbrella, then automatic smooth return to exact starting position |
| **`E`** | **Cane-Tap Time Stop (60s CD)** — Invincible cane-tap expands a monochrome grayscale wave across the world while keeping Glenn & his slashes in full color, freezing rain/world for 3s with delayed slash detonation |
| **`Q`** | **Aqueous Phantom Form (120s CD)** — Faint ghostly translucent silhouette for 6s; impacts pass harmlessly through and burst into subtle clear rainwater droplets |
| **`F`** | Enter / Exit nearby buildings and the underground alchemical lab hatch |

---

## Run & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle
```
