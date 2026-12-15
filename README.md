# Fogbell Town — Elegy of the Deep (`雾钟镇：深渊挽歌`)

A commercial-grade **2.5D Gothic Soulslike Action-Adventure** built with **TypeScript, Three.js, custom WebGL2 GLSL shaders, and Vite**, designed for desktop Steam distribution (via Electron / Tauri + Steamworks SDK) and modern WebGL2 browsers.

---

## Current Milestone: Step 1 — Large World Map & Protagonist Moveset

> Stories, regular enemies, and the 12 bosses will be built in subsequent milestones on top of this core engine, map, and character controller.

### 1. Interconnected 420-Meter Fogbell Town 2.5D World (7 Landmark Zones)
Explore a continuous, multi-elevation Victorian/Gothic coastal town with layered foreground/midground/far-background parallax, shallow Bokeh Depth-of-Field, volumetric ground mist, wet cobblestone specular reflections, diagonal slanted rain, water ripples, and drifting crimson maple leaves:

1. **Mist-Veiled Harbor & Pier (`雾隐旧港与栈桥`)** — Stormy abyssal ocean shader, weathered timber pier & pilings, mooring bollards, cargo scaffolds, and distant fog-veiled lighthouse.
2. **Flooded Cobblestone Avenue (`积水石板街与旧城区`)** — Rain-slicked tenements with warm glowing mullioned windows, puddles with live ripples, wrought-iron streetlamps, park benches, and jumpable balconies.
3. **East Arched Stone Bridge & Copper Gazebo (`东侧石拱桥与青铜凉亭`)** — Curved cut-stone Gothic arched bridge spanning a misty canal, an ornate octagonal stone gazebo topped with an oxidized verdigris-green scalloped copper dome and illuminated 3-tier fountain, and distant golden bokeh town lights under the full moon.
4. **Sanctum Cathedral Plaza (`圣所大教堂广场`)** — Towering arched Gothic cathedral portal with carved stone archivolts, dark iron-bound double doors, luminous blue-and-violet diamond-lattice stained-glass lancets, flanking crimson autumn maple trees, wall lanterns, and foreground calla lilies.
5. **Reverse-Flow Aqueduct & Cistern (`逆流暗渠与炼金阶梯`)** — Sunken vaulted stone arches featuring eerie luminescent rainwater visibly flowing *upward* against gravity, with multi-tier stone catwalks.
6. **Rusted Bell Tower & Waterwheel Belfry (`锈蚀钟楼与水车塔`)** — Soaring Gothic belfry featuring a turning rain-driven wooden waterwheel, suspended swaying Bronze Fogbell, and a vertical exterior platforming ascent designed for jump + open-umbrella slow-fall gliding.
7. **Cliffside Abyssal Overlook (`深渊悬崖观海台`)** — Craggy basalt sea cliff and ruined Gothic sea-arch overlooking the endless abyssal ocean beneath the full moon.

### 2. Protagonist: Glenn Winston (`格伦·温斯顿`)
An elderly British gentleman and retired demon hunter featuring a tall black top hat, glinting gold-rimmed monocle with chain, tailored Victorian long coat with spring-damper cloth-physics coat-tails, and an articulated 8-rib black mithril-woven long umbrella concealing a silver rapier blade.

### Controls

| Input | Action |
| :--- | :--- |
| **`A` / `D`** | Move Left / Right (graceful aristocratic stride with wet cobblestone splashes) |
| **`W`** | Jump (if umbrella is open beforehand or opened in mid-air via `RMB`, smoothly glides down slowly) |
| **`SPACE`** | **Water-Shift Dodge (`穿水闪避`)** — Dissolves into a shimmering aqueous dash with full invincibility frames |
| **`Left Click`** | **Umbrella Sweep Attack (`雨伞横扫攻击`)** — 3-hit melee combo with angled 3D silver-and-water slash trails |
| **`Hold Right Click`** | **Open Umbrella Guard (`举伞防御`)** — `0.22s` vulnerable deployment startup, then Active Guard with 360° ground-clamped mouse aiming |
| **`Hold RMB + LMB`** | **Snap-Shut Heavy Thrust (`快速收伞重击`)** — Snaps umbrella shut with mechanical click into a high-stagger lunging thrust |
| **`S`** | **Umbrella Skiff Ride (`乘伞突进` · 30s CD)** — Invincible rapid glide perched atop the inverted open umbrella |
| **`E`** | **Gentleman's Cane-Tap Time Stop (`敲伞时停` · 60s CD)** — Invincible cane-tap turns the entire world monochrome except full-color Glenn, freezing rain/world for 3s; slashes performed during Time Stop detonate simultaneously on resume |
| **`Q`** | **Aqueous Phantom Form (`化水虚影` · 120s CD)** — Transforms into a translucent flowing water phantom for 6s with impact ripple bursts |
| **`1` / `2` / `3`** | Switch Lighting Atmosphere (Overcast Mist / Twilight / Stormy Full Moon) |
| **`V`** | Cycle Weather (Storm + Maple Leaves / Drizzle / Heavy Fog / Light Mist) |
| **`R`** | Sandbox Utility: Reset All Skill Cooldowns |
| **`Tab` / `H`** | Toggle Controls Legend / Hide HUD |

---

## Development & Steam Packaging

```bash
npm install
npm run dev      # Start local dev server on http://localhost:5173
npm run build    # Type-check and build production bundle to dist/
```

The project is architected cleanly with zero external runtime asset dependencies (all PBR textures, shaders, and Web Audio sound effects are generated procedurally or bundled locally) so it can be wrapped directly in Electron or Tauri with `steamworks.js` for Windows/macOS/Linux Steam builds.
