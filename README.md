# Fogbell Town — Elegy of the Deep (`雾钟镇：深渊挽歌`)

A **2.5D Hand-Painted Gothic Soulslike Action-Adventure** inspired by *Hollow Knight: Silksong* and *Nine Sols (`九日`)* — built on a crisp **2x Retina Multi-Plane 2.5D Engine** with TypeScript, procedural Web Audio SFX & 3-tier rain acoustics, and articulated full-body combat animation.

**Play Live:** https://ricochui1125.github.io/fogbell-town/

---

## Step 1 Architecture — World Map, Enterable Interiors & Character Moveset

### 1. High-Resolution 2.5D Hand-Painted Art (*Silksong* & *Nine Sols* Aesthetic)
- **2x Retina Painted Gothic Architecture:** Hand-painted weathered ashlar stonework, carved archivolts, glowing **warm amber-gold Cathedral rose & lancet stained-glass windows**, dark oak double doors, oxidized copper gazebos, vintage wrought-iron streetlamps, and wet cobblestone reflections.
- **Multi-Plane Parallax Depth & Clean Framing:** Distant moonlit coastal spires & overcast clouds → mid-background misty railings & lamps → main Gothic architecture plane → continuous flat wet cobblestone street with amber window & lamp reflections → slanted clear rainwater streaks and drifting crimson leaves (zero unwanted foreground grass or floating debug props).
- **Strict Ground Anchoring (`groundY = 0`):** Continuous straight flat cobblestone road with zero floating platforms and zero clipping.
- **Environment-Locked Weather:** Lighting and weather states (`Overcast Mist`, `Twilight`, `Stormy Full Moon`) are determined strictly by each Fogbell Town district with no manual weather toggles.

### 2. Interconnected Fogbell Town & 4 Enterable 2D Interiors (`F` Key)
Approach enterable doors or the Reverse Aqueduct hatch to reveal a centered `[F]` prompt and transition via smooth fade-to-black:
- **7 Exterior Districts:** Mist-Veiled Harbor & Pier, Flooded Cobblestone Avenue, Waterfront Copper Gazebo, Sanctum Cathedral Plaza, Reverse-Flow Aqueduct, Rusted Bell Tower, and Abyssal Cliff Overlook.
- **Indoors with Windows** *(Sanctum Cathedral Nave, Abandoned Tenement, Rusted Bell Tower Belfry)*: 1:1 unblocked edge-to-edge floor traversal, door-aligned `[F]` exit prompt, rain visibly streaking outside behind glowing amber-gold/mullioned windows, and quiet low-pass muffled Web Audio rain (`BiquadFilterNode`).
- **Windowless Underground** *(Subterranean Alchemical Lab)*: Zero rain visuals and **0% rain audio**, replaced by cavernous room tone and echoing ceiling water drips.
- **Physical Umbrella Rain Deflection:** Holding the umbrella open (`Right Click`) naturally deflects falling diagonal rain off the black curved canopy into fine clear droplets, leaving a dry shelter zone beneath Glenn.

### 3. Minimalist HUD & Strict Single-Language 4-Tab Hunter's Settings (`ESC`)
- **In-Game HUD:** Top-left panel only — displaying **Glenn Winston** (`格伦·温斯顿`) and **3 Silver Pocket-Watch HP Seals** (3 hits = death; **no stamina bar**, no bottom skill/control bar, no manual weather toggles).
- **4-Tab Single-Language Settings (`ESC`):** Framed in the crisp `1344×756` blank crimson-and-black ornate shell (`public/assets/settings_bg.webp`) with a minimal `EN / 中文` toggle pill seated inside the top center parchment ribbon banner. Renders **strictly one language at a time** across only 4 tabs: **Sound** (`声音`), **Display Mode** (`显示模式`), **Resolution** (`分辨率`), and **Keybinds** (`按键`).

### 4. Glenn Winston — Pure Hand-Painted Sprite-Sheet Animation (`drawImage`)
Zero procedural block/polygon character drawing — Glenn renders exclusively via `ctx.drawImage` from three scale-normalized, foot-grounded transparent sprite sheets (`public/assets/glenn_idle_walk.png`, `public/assets/glenn_combat.png`, `public/assets/glenn_actions.png`) layered with subtle 60 FPS squash/stretch, directional forward lean, fading real-sprite afterimages, ~45ms hit-stop, and ambient warm rim tinting:

| Input | Action |
| :--- | :--- |
| **`A` / `D`** | Smooth aristocratic walk cycle (`glenn_idle_walk.png` frames 1–4) with fluid horizontal facing flip |
| **`W`** | Athletic mid-air jump (`glenn_actions.png` frame 0) & slow-fall open-umbrella glide (`glenn_actions.png` frame 1) when holding `RMB` |
| **`SPACE`** | **Water-Shift Dodge** — Dissolves into clear rainwater droplets (full i-frames) playing `public/audio/puddle_step.mp3` |
| **`Left Click`** | **3-Hit Diagonal Umbrella Sweep** (`glenn_combat.png` frames 0–2) with translucent pale-silver slash arcs & `public/audio/umbrella_swish.mp3` |
| **`Hold Right Click`** | **Open Umbrella Guard** (`glenn_combat.png` frame 3 forward / `glenn_actions.png` frame 1 overhead) with 0.22s startup, 360° aiming & rain deflection |
| **`Hold RMB + LMB`** | **Snap-Shut Heavy Fencing Thrust** (`glenn_actions.png` frame 3) |
| **`S`** | **Extended Controllable Umbrella Pogo-Skiff (`4.8s`, `30s` CD)** — Clean `glenn_combat.png` frame 4 sprite gliding smoothly above cobblestones (zero white curves) while player steers Left (`A`) and Right (`D`) |
| **`E`** | **Cane-Tap Time Stop (`60s` CD)** — Deliberate `0.50s` stomp (`glenn_actions.png` frame 2) playing `public/audio/cane_thump.mp3`; 3s monochrome world freeze with full-color Glenn & world-anchored frozen rain |
| **`Q`** | **Aqueous Phantom (`120s` CD)** — Full-color sprite at `50%` opacity (`globalAlpha = 0.5`) for 6s |
| **`F`** | Enter / Exit nearby buildings and the underground alchemical lab hatch |
| **`ESC`** | Open / Close 4-Tab Settings (`EN / 中文`) |

### 5. Real AudioBuffer Foley Clips (`public/audio/`)
`AudioEngine` loads real MP3 clips via `fetch` + `decodeAudioData` with safe `try/catch` fallbacks:
- `public/audio/puddle_step.mp3` (`SPACE` Water-Shift Dodge)
- `public/audio/cane_thump.mp3` (`E` Time-Stop Stomp)
- `public/audio/umbrella_swish.mp3` (`Left Click` Umbrella Sweep)
Replace any file in `public/audio/` directly to swap in custom studio recordings without code changes.

---

## Run & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle
```
