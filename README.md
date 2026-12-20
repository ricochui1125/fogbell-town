# Fogbell Town — Elegy of the Deep (`雾钟镇：深渊挽歌`)

A hand-painted **2.5D Gothic Soulslike Action-Adventure** built with TypeScript, HTML5 Canvas, and Web Audio API (Step 1 foundation: 14-stage world exploration, `[X]` World Map Travel skill, and protagonist combat kit — enemies, bosses, and story encounters will be added in upcoming steps).

**Play Live:** https://ricochui1125.github.io/fogbell-town/

## Highlights

- **14 Hand-Painted Native 16:9 Lossless PNG Stages (`1344×756`, Zero Vertical Stretching, Zero Prop Overlays):**
  - Crisp edge-to-edge lossless PNG panels (`public/assets/maps/<stageId>/panel_01.png .. panel_NN.png`) rendered strictly at their exact natural aspect ratio (`scale = viewportHeight / img.naturalHeight`), with strictly zero panel duplication, zero horizontal mirroring (`allowPanelFlip: false`), zero pasted door/prop/checkpoint sprite overlays, zero coded waterfalls, and completely empty arenas ready for future enemy/boss encounters.
  - **Automated Startup & Load Validation (`src/world/MapValidator.ts`):** Verifies zero duplicate panel paths across all stages, forbids horizontal background flipping, validates walkable bounds, and checks every panel's `naturalWidth`/`naturalHeight` on load.
  - **Hard Physical Start/End Walls & Invisible `[F]` Door Triggers:** Every stage is bounded by solid architectural walls (`[minWalkableX, maxWalkableX]`) blocking walking, jumping, `SPACE` dodge, attack lunges, and `S` pogo-skiff gliding. All doorways, gates, ships, and archways are part of the background PNG artwork itself; pressing `[F]` at an invisible trigger zone aligned to the painted door triggers a fade-to-black transition with full input lock, unloads the departed stage's decoded PNG memory (`ArtAssets.unloadStage()`), and streams the next stage cleanly:
    - **Act I Exteriors:** Map 1 Town Entry & Flooded Plaza (with fortified entry portcullis, moored Victorian steam-sailing ship dock to **Map 2 Harbor Pier**, and east gatehouse), Map 3 Flooded Avenue & Tenements (entering **Map 4 Mariners' Tenement**), Map 5 Sunken Fish Market & Reverse Drains, Map 6 Cathedral Grand Steps.
    - **Sanctum Cathedral Hub & Upper Wings:** **Map 7 Cathedral Main Nave** (warm amber stained glass, column-aligned seamless bays with native Gothic stone doorways to **Map 8 Rusted Bell Tower**, **Map 9 Crimson Reliquary**, **Map 10–12 Cathedral Basement**, and **Map 13 High Altar**).
    - **Cathedral Basement & Abyssal Reservoir:** **Map 10 B1 Inverted Cistern** (unbroken pipes & static hand-painted waterfalls), **Map 11 B2 Distillation Labs**, **Map 12 B3 Incubation Vault**, and **Map 14 B4 Abyssal Reservoir** (empty chained subterranean sea cavern beneath the High Altar).
- **Character `[X]` World Map Travel Skill (No Checkpoints):**
  - Pressing **`X`** (rebindable in Settings → Keybinds, or clicking the `X` skill button) opens the 14-stage World Map menu to teleport directly to any region the player has previously visited.
  - Unvisited regions stay visibly locked until entered for the first time (persisted in `localStorage`).
  - **Combat Lock:** Cannot be opened or used during combat (`isInCombat`), displaying a combat-locked indicator on the `X` skill icon and toast feedback.
- **Headless Gentleman Protagonist — Glenn Winston (`格伦·温斯顿` / `格倫·溫斯頓`):**
  - 60 FPS articulated 12-part hand-painted cutout rig with anatomically grounded arm/grip hierarchy, damped floating top hat/monocle/mustache physics, and flowing Victorian coat-tails.
  - Strictly forward-only 3-hit closed-umbrella diagonal combo with painted transparent silver-and-mist slash PNGs, 0.22s wind-up open-umbrella Guard (`Hold Right Click`) + 360° ground-clamped aim + `Right+Left` snap-shut heavy thrust, silent `SPACE` rainwater-shift dodge, `S` player-steered (`A`/`D`) inverted open-umbrella pogo glide, `E` 3-second grayscale Time Stop with world-anchored frozen rain & stacked slash PNGs, and `Q` 50% full-color Aqueous Phantom form.
- **Zone-Specific Music & Web Audio Acoustics:**
  - Smooth per-zone crossfading between outdoor storm rain, harbor sea-swell, muffled Tenement rain + wooden room tone, solemn Cathedral pipe-organ & choral pad, echoing subterranean sewer water drips (0% rain), and deep abyssal cavern rumble.
- **Minimalist HUD, 5-Tab Single-Language Settings (`ESC`) & Developer Mode (`F1` / `~`):**
  - Top-left HUD displays only the 3 Silver Pocket-Watch HP seals, compact bottom-center `S` / `E` / `Q` + `X` skill bar, 5-tab single-language Settings (`Sound`, `Display Mode`, `Resolution`, `Keybinds`, `Language` supporting **`English`**, **`简体中文`**, and **`繁體中文`**), and `F1`/`~` Developer Mode (all 14 maps unlocked, 0s cooldowns, infinite HP).

## Local Development

```bash
npm install
npm run dev
npm run build
```
