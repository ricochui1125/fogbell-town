# Fogbell Town — Elegy of the Deep (`雾钟镇：深渊挽歌`)

A **2.5D Hand-Painted Gothic Soulslike Action-Adventure** inspired by *Hollow Knight: Silksong*, *Have a Nice Death*, and *Nine Sols (`九日`)* — built on a crisp **2x Retina Multi-Plane 2.5D Engine** with TypeScript, **14 expansive Hollow Knight-scale stages**, a **60 fps articulated Headless Gentleman cutout rig**, painterly transparent PNG slash VFX, **Black Victorian British Telephone Booth** checkpoints with Fast Travel, and a **Developer Mode (`F1` / `~`)**.

**Play Live:** https://ricochui1125.github.io/fogbell-town/

---

## Step 1 Architecture — 14-Stage World Graph, Checkpoints & Combat Kit

### 1. Expansive 14-Stage Interconnected World (100% Hand-Painted Textures)
Every stage is a spacious, self-contained side-scrolling stage (72m–132m wide) built strictly from hand-painted artwork (`贴图`) with centered `[F]` transitions on painted gates, oak doors, spiral stair doors, stone basement stairwells, ascending arches, and the altar water sluice:

- **Act I — Exterior Fogbell Town (Full Rain & Outdoor Acoustics)**
  1. **Map 1 — Town Entry & Flooded Plaza (`110m`):** Starting plaza, pier gate to Map 2, east gate to Map 3 (space for Boss #1 *The Drowned Walker*).
  2. **Map 2 — Harbor Pier (`96m`, Optional):** Rain-soaked timber pier decking, coastal warehouses & mist (Boss #2 *Barnacle-Clad Harbor Master*).
  3. **Map 3 — Flooded Avenue & Tenement District (`124m`):** Long cobblestone avenue with oak doorway into Map 4 and east gate to Map 5.
  4. **Map 4 — Mariners' Tenement (`72m`, Optional Windowed Interior):** Visible rain streaking outside windows + muffled low-pass rain audio (Boss #3 *Weeping Widow* & *Navigation Log* room).
  5. **Map 5 — Sunken Fish Market & Reverse-Drain Plaza (`118m`):** Flooded market stalls & upward-flowing reverse drainage channels (Boss #4 *Goblin Shark Fiend* & *Shell Music Box*).
  6. **Map 6 — Cathedral Grand Steps (`110m`):** Stormy moonlit brazier-lined approach to Sanctum Cathedral's Main Oak Doors (Boss #8 *Abyssal Bishop*).
- **Sanctum Cathedral Interior — Central Hub & Upper Wings**
  7. **Map 7 — Cathedral Main Nave (`132m`, Central Hub):** Expansive warm-amber stained-glass hall (muffled indoor rain) housing **all 5 Cathedral portals** — Far-West Oak Exit (Map 6), West-Center Spiral Stair Door (Map 8), Center-Right Stone Basement Stairwell (Map 10 — basement strictly inside Cathedral), East-Side Iron Door (Map 9), and East Ascending Arch guarded by Boss #9 (*Choir of Silent Bells*) to Map 13.
  8. **Map 8 — Rusted Bell Tower (`76m`, Windowed Upper Interior):** Soaring storm-window belfry with colossal oxidized bronze fogbell centerpiece & Sister Serena's alcove.
  9. **Map 9 — Crimson Reliquary (`82m`, Optional Windowless Interior):** 0% rain visuals & audio; coral-relic display vault (Boss #10 *Saint Vane*).
- **Cathedral Basement Complex (Windowless — 0% Rain Visuals & Audio, Echoing Drips)**
  10. **Map 10 — B1: Inverted Cistern (`112m`):** Vaulted stone cistern with upward drainpipes (Boss #5 *Amalgam of the Rejected*).
  11. **Map 11 — B2: Distillation & Experimentation Labs (`118m`):** Boiling blood vats & surgical labs (Boss #6 *Chief Apothecary Malakor*).
  12. **Map 12 — B3: Ten-Month Incubation Vault (`114m`):** Aging glass incubation cylinders & return stairwell shortcut back to Map 7 (Boss #7 *Ten-Month Twins*).
- **Summit & Deepest Sub-Level**
  13. **Map 13 — High Altar (`104m`, Open Shattered Roof):** Exposed to full-moon tempest rain; Pontiff Throne dais (Boss #11 *Sea-Abyss Pontiff*) & rear Water Sluice to Map 14.
  14. **Map 14 — B4: Abyssal Reservoir (`116m`, Windowless Cavern):** Subterranean abyssal sea cavern housing the colossal shackled Old God (4 Endings & Boss #12 *Omen of the Deep*).

### 2. Black British Telephone Booth Checkpoints & Fast Travel (`F`)
- Hand-painted **Black Victorian British Telephone Booths** (`phone_booth_dormant.png` / `phone_booth_lit.png`) placed across all 14 stages.
- **First `[F]`:** Illuminates the booth's glass in warm amber, sets respawn checkpoint, and restores all 3 Silver Pocket-Watch HP icons.
- **Subsequent `[F]`:** Opens the single-language dark-obsidian **Telephone Booth Fast-Travel Menu** to warp with fade-to-black to any unlocked stage.

### 3. Developer Mode (`F1` or `~`)
- Toggles a minimal corner `DEV` badge (completely hidden when off):
  - **All 14 Checkpoints Unlocked** inside the Fast-Travel Menu for instant warping to any map.
  - **0s Skill Cooldowns** (`S`, `E`, `Q` stay clear/ready for instant testing).
  - **Infinite Health** (zero HP loss).

### 4. Protagonist, Painterly Forward-Only Slash PNGs & Clean UI/Audio
- **60 fps Articulated Headless Gentleman Rig (`public/assets/rig/*.png`):** Floating black top hat, subtle gold monocle, and white handlebar mustache with spring physics; strictly closed umbrella on Idle/Walk/3-Hit Light Combo/Heavy Thrust/`E` Stomp; open umbrella on `Hold RMB` Guard (360° ground-clamped) & player-steered `S` inverted pogo glide (`4.8s`); unified 50% full-color `Q` phantom.
- **Painterly Transparent Slash PNGs (`public/assets/vfx/slash_*.png`):** Zero coded white curve strokes; strikes hit and render strictly **forward** in Glenn's facing direction (`x >= playerCenterX` facing right, `x <= playerCenterX` facing left) and preserve full world-space **Time-Stop (`E`) stacking** until simultaneous delayed execution.
- **Clean HUD & 5-Tab Settings (`ESC`):** Top-left shows **only the 3 Silver Pocket-Watch HP icons** (no name text, no stamina bar); sleek bottom-center `S`/`E`/`Q` CD row; original 5-tab single-language Settings UI (`Sound`, `Display Mode`, `Resolution`, `Keybinds`, `Language`) with Preview Clips removed and no top language pill.
- **Audio (`public/audio/`):** `SPACE` Water-Shift Dodge is **100% silent**; untouched `cane_thump.mp3` for `E` Time Stop; crisp `umbrella_swish.mp3` for `Left Click`; 3-tier Web Audio rain acoustics (outdoor / muffled windowed indoor / silent underground).

---

## Run & Build

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle
```
