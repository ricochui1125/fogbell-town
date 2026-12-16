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

### 3. Minimalist HUD & Hunter's Settings Menu (`ESC`)
- **In-Game HUD:** Top-left panel only — displaying **Glenn Winston (`格伦·温斯顿`)** and **3 Silver Pocket-Watch HP Seals** (3 hits = death; **no stamina bar**, no bottom skill/control bar, no manual weather toggles).
- **Hunter's Settings Overlay (`ESC`):** Framed in the crimson-and-black Victorian `"HUNTER'S SETTINGS · 猎魔人设置"` interface with bilingual controls for Language (`简体中文` / `繁體中文` / `English`), Master/Rain/SFX volume & SFX preview buttons, Fullscreen toggle, and custom Keybinds (`R` restores defaults, `F` applies).

### 4. Glenn Winston — Redesigned Veteran Demon Hunter Moveset

| Input | Action |
| :--- | :--- |
| **`A` / `D`** | Dignified aristocratic stride with flowing crimson-lined split coattails & steady, zero-jiggle closed umbrella |
| **`W`** | Jump; opening or holding the umbrella (`RMB`) mid-air slows descent into a graceful glide |
| **`SPACE`** | **Water-Shift Dodge (`穿水闪避`)** — Dissolves into clear rainwater droplets & silver mist streaks (full i-frames) with liquid splash/droplet Web Audio SFX |
| **`Left Click`** | **3-Hit Diagonal Umbrella Sweep Combo (`斜着横扫`)** — Full-body weight shifts: (1) diagonal upward lunge, (2) reverse diagonal downward cross-sweep, (3) spinning wide diagonal-horizontal finisher, paired with ~105ms whip/racket bandpass-sweep SFX (`350Hz → 2600Hz → 850Hz`) |
| **`Hold Right Click`** | **Open Umbrella Guard (`举伞防御`)** — `0.22s` vulnerable canopy unfurl → braced Active Guard with 360° ground-clamped mouse aiming & natural rain deflection |
| **`Hold RMB + LMB`** | **Snap-Shut Heavy Thrust** — Crisp mechanical snap-shut into a lunging high-stagger fencing thrust |
| **`S`** | **Inverted Open-Umbrella Pogo-Skiff Glide (30s CD)** — Invincible; rides the upside-down **fully open** umbrella in a smooth, readable pogo-stick posture forward (~52% screen width) and smoothly glides back to the starting position |
| **`E`** | **Deliberate Umbrella-Tip Time Stop (60s CD)** — Readable `0.50s` umbrella-tip ground stomp with metallic ferrule strike + deep floor thud SFX; turns the world grayscale for 3s while keeping Glenn in full color and freezing all raindrops at their exact world-space coordinates |
| **`Q`** | **50% Full-Color Aqueous Phantom (120s CD)** — Renders Glenn at 50% opacity preserving 100% original full colors for 6s; incoming strikes pass harmlessly through with subtle clear water ripples |
| **`F`** | Enter / Exit nearby buildings and the underground alchemical lab hatch |
| **`ESC`** | Open / Close Hunter's Settings (`猎魔人设置`) |

---

## Run & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle
```
