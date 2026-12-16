# Fogbell Town — Elegy of the Deep (`雾钟镇：深渊挽歌`)

A commercial-grade **2.5D Gothic Soulslike Action-Adventure** built with **Three.js 3D WebGL2, 1024×1024 procedural PBR materials, custom GLSL shaders, and TypeScript**, engineered for desktop Steam packaging (Electron/Tauri + Steamworks SDK) and modern WebGL2 browsers.

---

## Core Visual & Gameplay Architecture (Step 1 — World Map, Interiors & Character Moveset)

### 1. 3D PBR Rendering & Architecture
- **True Three.js 3D WebGL2 Pipeline:** HDR linear rendering, ACES Filmic tone mapping, real-time `2048×2048` `PCFSoftShadowMap` shadows, `THREE.FogExp2` depth mist, procedural PMREM cubemap reflections (`scene.environment`), Vogel-disk Bokeh Depth-of-Field, `UnrealBloomPass`, and depth-accurate Time-Stop selective monochrome composite.
- **1024×1024 Procedural PBR Maps:** Color (`map`), Sobel height-to-normal (`normalMap`), wetness contrast (`roughnessMap` contrasting `0.08–0.12` mirror rainwater puddles against `0.78` damp stone), and lead-masked stained-glass glow (`emissiveMap`).
- **Environment-Locked Weather:** No manual weather/time toggles—weather and lighting are strictly bound to each Fogbell Town district and interior.

### 2. Interconnected 420m Fogbell Town & 4 Enterable 3D Interiors (`F` Key)
Approach enterable doors or hatches to reveal a minimal floating `[F]` prompt and transition via smooth fade-to-black:
- **7 Exterior Districts:** Mist-Veiled Harbor & Pier, Flooded Cobblestone Avenue, East Arched Stone Bridge & Copper-Domed Fountain Gazebo, Sanctum Cathedral Plaza, Reverse-Flow Aqueduct, Rusted Bell Tower & Waterwheel Belfry, and Cliffside Abyssal Overlook.
- **Indoors with Windows** *(Sanctum Cathedral Nave, Abandoned Tenement, Rusted Bell Tower Belfry)*: Zero rain falls inside, slanted diagonal rain visibly streaks outside behind tall stained-glass/mullioned windows, and rain audio switches to quiet low-pass muffled indoor rain (`BiquadFilterNode`).
- **Windowless Underground** *(Subterranean Alchemical Lab via the Reverse Aqueduct iron hatch)*: Zero rain visuals and **0% rain audio**, replaced by echoing subterranean water drips and cavernous room tone.
- **Physical Umbrella Rain-Blocking:** Holding the umbrella open (`Right Click`) collides with and deflects falling raindrops off the curved canopy into bouncing droplets while carving a dry shelter corridor underneath Glenn.

### 3. Minimalist Custom HUD
- Clean top-left status showing only **Glenn Winston (`格伦·温斯顿`)** and **3 Silver Pocket-Watch / Glowing Lantern HP Seals** (3 hits = death; **no stamina system**).
- No bottom skill bars, control prompts, clocks, or debug toggles.

### 4. Glenn Winston — Full-Body Kinetic Moveset

| Input | Action |
| :--- | :--- |
| **`A` / `D`** | Upright gentlemanly stride with full hip/knee/arm counter-swing & wet cobblestone splashes |
| **`W`** | Jump; if umbrella is open beforehand or opened in mid-air (`RMB`), smoothly slows descent |
| **`SPACE`** | **Liquid-Water Dodge (`穿水闪避`)** — Dissolves completely into a translucent pale-silver rainwater wave & splash stream with full i-frames before splashing upward to reform |
| **`Left Click`** | **3-Hit Umbrella Sweep Combo** — *Street Fighter*-style full-body anticipation, hip/torso twist, stepping lunge, and angled 3D silver-and-water slash arcs |
| **`Hold Right Click`** | **Open Umbrella Guard (`举伞防御`)** — `0.22s` vulnerable deployment wind-up -> braced rear-foot Active Guard with 360° ground-clamped aiming & physical rain blocking |
| **`Hold RMB + LMB`** | **Snap-Shut Heavy Thrust** — Crisp mechanical snap-shut coil into a full classical épée fencing lunge |
| **`S`** | **Short Round-Trip Umbrella Skiff (30s CD)** — Invincible glide forward ~35–40% of screen width atop the inverted umbrella, then automatic smooth return to exact starting position |
| **`E`** | **Cane-Tap Time Stop (60s CD)** — Invincible cane-tap turns the entire world monochrome except full-color Glenn, freezing rain/world for 3s with simultaneous delayed slash detonation |
| **`Q`** | **Aqueous Phantom Form (120s CD)** — Translucent pale-silver rainwater phantom for 6s with droplet impact bursts |
| **`F`** | Enter / Exit nearby buildings and the underground alchemical lab hatch |

---

## Run & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle
```
