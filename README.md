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

### 3. Minimalist HUD & High-Resolution 5-Tab Hunter's Settings Menu (`ESC`)
- **In-Game HUD:** Top-left panel only — displaying **Glenn Winston (`格伦·温斯顿`)** and **3 Silver Pocket-Watch HP Seals** (3 hits = death; **no stamina bar**, no bottom skill/control bar, no manual weather toggles).
- **5-Tab Hunter's Settings Overlay (`ESC`):** Framed in the high-resolution crimson-and-black Victorian `"HUNTER'S SETTINGS · 猎魔人设置"` UI artwork with 5 clean tabs (`GENERAL · 基础设置`, `GRAPHICS · 画面表现`, `AUDIO · 声音音效`, `CONTROLS · 按键操作`, `GAMEPLAY · 游戏选项`), bilingual sliders/toggles, SFX preview buttons, and custom keybinds (`R` restores defaults, `F` applies).

### 4. Glenn Winston — 12-Layer Volumetric 2.5D Rig & AAA Moveset
Built with **12 depth-sorted painterly-shaded layers**, brim/lapel ambient occlusion, real-time **dynamic warm amber rim lighting** reacting to nearby streetlamps and glowing yellow Cathedral windows, grounded dual contact shadows, dedicated 3/4 turn-around pivots, and motion afterimages:

| Input | Action |
| :--- | :--- |
| **`A` / `D`** | Aristocratic stride with heel-to-toe boot roll, hip/shoulder counter-rotation, dedicated 3/4 turn-around pivot, flowing split coat-tails & steady zero-jiggle umbrella |
| **`W`** | Athletic jump anticipation crouch → ascent/apex/descent coat billow → weighted knee-bend landing cushion (hold `RMB` mid-air for slow-fall umbrella glide) |
| **`SPACE`** | **Water-Shift Dodge (`穿水闪避`)** — Dissolves into clear rainwater droplets & silver mist streaks (full i-frames) with 3-layer realistic puddle-step splash SFX (surface slap + spray burst + 21 micro-droplet chirps) |
| **`Left Click`** | **3-Hit Diagonal Umbrella Sweep Combo (`斜着横扫`)** — Full-body weight transfers, motion afterimages & kinetic hit-stop (~45ms): (1) diagonal upward lunge, (2) reverse diagonal downward cross-sweep, (3) 360° spinning finisher, paired with ~105ms whip bandpass-sweep SFX (`350Hz → 2600Hz → 850Hz`) |
| **`Hold Right Click`** | **Open Umbrella Guard (`举伞防御`)** — `0.22s` vulnerable canopy unfurl → braced Active Guard with impact recoil, 360° ground-clamped aiming & natural rain deflection |
| **`Hold RMB + LMB`** | **Snap-Shut Heavy Thrust** — Crisp mechanical snap-shut into a deep classical Victorian fencing lunge with afterimages |
| **`S`** | **Extended Controllable Umbrella Pogo-Skiff Ride (`4.8s` duration, `30s` CD)** — Invincible; rides the upside-down **fully open** black umbrella vertically in pogo-stick posture while freely steering Left (`A`) and Right (`D`) with dynamic facing & lean (zero yellow lines) |
| **`E`** | **Deliberate Umbrella-Tip Time Stop (`60s` CD)** — Readable `0.50s` umbrella-tip ground stomp with one single solid heavy low-pitched knock (`115Hz → 42Hz` + `220Hz` contact transient, zero chimes); turns the world grayscale for 3s while keeping Glenn in full color and freezing all raindrops in world space |
| **`Q`** | **50% Full-Color Aqueous Phantom (`120s` CD)** — Renders Glenn at 50% opacity preserving 100% original volumetric colors for 6s; strikes pass harmlessly through with subtle water ripples |
| **`F`** | Enter / Exit nearby buildings and the underground alchemical lab hatch |
| **`ESC`** | Open / Close 5-Tab Hunter's Settings (`猎魔人设置`) |

---

## Run & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle
```
