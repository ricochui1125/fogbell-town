# Fogbell Town — Elegy of the Deep (`雾钟镇：深渊挽歌`)

A **2.5D Hand-Painted Gothic Soulslike Action-Adventure** inspired by *Hollow Knight: Silksong*, *Have a Nice Death*, and *Nine Sols (`九日`)* — built on a crisp **2x Retina Multi-Plane 2.5D Engine** with TypeScript, a **60 fps articulated Headless Gentleman cutout skeletal rig**, Web Audio foley + 3-tier rain acoustics, and an original 5-tab single-language Settings UI.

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
- **Physical Umbrella Rain Deflection:** Holding the umbrella open (`Right Click`) naturally deflects falling diagonal rain off the black curved canopy into fine clear droplets, leaving a dry shelter zone beneath Glenn (zero fake white arc).

### 3. Minimalist HUD, Bottom Skill CD Row & Single-Language 5-Tab Settings (`ESC`)
- **Top-Left HUD:** Displays **Glenn Winston** (`格伦·温斯顿`) and **3 Silver Pocket-Watch HP Seals** (3 hits = death; **no stamina bar**, no manual weather toggles).
- **Minimal Bottom-Center Skill Cooldown Row:** Compact obsidian-glass tray with antique gold/crimson hairline borders showing **3 slots** (`S` 30s, `E` 60s, `Q` 120s), dynamic keycap badges, custom icons, vertical dark cooldown masks with live integer countdown (`24s`), and a ready pulse animation when coming off cooldown.
- **Original 5-Tab Single-Language Settings (`ESC`):** Framed in an original `1344×756` ornate crimson-and-obsidian UI shell (`public/assets/settings_bg_5tab.webp`). The top parchment ribbon displays strictly the Settings title (`SETTINGS` or `设置`) with no top language pill. Renders **strictly one language at a time** across 5 tabs: **Sound** (`声音`), **Display Mode** (`显示模式`), **Resolution** (`分辨率`), **Keybinds** (`按键`), and **Language** (`语言` — `English` / `简体中文`).

### 4. Protagonist: Headless Gentleman Glenn Winston — 60 fps Articulated Cutout Rig
Zero coded character blocks or stick-figure placeholders — Glenn is assembled from **12 freshly generated ink-painted transparent cutout PNGs** (`public/assets/rig/*.png`) driven by 60 fps analytical 2-bone IK limbs, damped floating spring physics, and unified offscreen compositing:
- **Headless Silhouette:** Empty negative space above the crisp high-collared black Victorian coat holds only the floating glossy silk top hat (`hat.png`), small subtle gold-rimmed translucent monocle (`monocle.png`), and bold curled white-silver handlebar mustache (`mustache.png`) with secondary spring-inertia drift.
- **Strict Closed-vs-Open Umbrella Rules:**

| Input | Action |
| :--- | :--- |
| **`A` / `D`** | Smooth 60 fps aristocratic stride with opposite-phase IK legs, trailing coat-tails, and rock-steady **closed** umbrella (zero jiggling) |
| **`W`** | Mid-air jump tuck / coat billow / landing cushion, plus slow-fall **open** umbrella glide when holding `RMB` |
| **`SPACE`** | **Water-Shift Dodge** — Dissolves into clear pale-silver rainwater droplets (full i-frames) playing `public/audio/dodge_splash.mp3` |
| **`Left Click`** | **3-Hit Continuous Diagonal Light Combo (Umbrella Strictly CLOSED)** — Upward sweep → reverse downward cross-sweep → spinning finisher with ~45ms hit-stop, translucent pale-silver slash arcs & `public/audio/umbrella_swish.mp3` |
| **`Hold Right Click`** | **Open Umbrella Guard** — 0.22s unfurling wind-up (interruptible before open), smooth 360° ground-clamped mouse aiming, natural rain deflection (zero white arc) |
| **`Hold RMB + LMB`** | **Snap-Shut Heavy Fencing Thrust** — Snaps umbrella strictly closed into a lunging rapier thrust |
| **`S`** | **Controllable Inverted Open-Umbrella Pogo Glide (`4.8s`, `30s` CD)** — **Open** inverted umbrella beneath boots in pogo-stick posture steered Left (`A`) and Right (`D`), invincible, zero white curve / yellow speed lines |
| **`E`** | **Deliberate Umbrella-Tip Time Stop (`60s` CD)** — Readable `0.50s` stomp planting closed silver tip flush on `groundY` with untouched `public/audio/cane_thump.mp3`; 3s monochrome freeze with full-color Glenn & world-space frozen rain |
| **`Q`** | **Aqueous Phantom (`120s` CD)** — Unified 50% opacity (`alpha = 0.5`) keeping 100% original full colors for 6s |
| **`F`** | Enter / Exit nearby buildings and the underground alchemical lab hatch |
| **`ESC`** | Open / Close 5-Tab Settings (`English` / `简体中文`) |

### 5. Real AudioBuffer Foley Clips (`public/audio/`)
`AudioEngine` loads MP3 clips via `fetch` + `decodeAudioData` with safe `try/catch` fallbacks:
- `public/audio/dodge_splash.mp3` (`SPACE` Water-Shift Dodge)
- `public/audio/cane_thump.mp3` (`E` Time-Stop Stomp — untouched)
- `public/audio/umbrella_swish.mp3` (`Left Click` Umbrella Sweep)
Replace any file in `public/audio/` directly to swap in custom studio recordings without code changes.

---

## Run & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle
```
