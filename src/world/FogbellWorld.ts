import * as THREE from 'three';
import { LightingMode } from '../types/game';
import { TextureLibrary } from '../engine/ProceduralTextures';
import {
  ATMOSPHERE_PALETTES,
  createOceanWaterMaterial,
  createReverseFlowWaterMaterial,
  createSkyBackdropMaterial,
  createVolumetricMistMaterial,
} from '../shaders/AtmosphereShaders';
import {
  AnimatedWorldProps,
  buildArchedStoneBridge,
  buildCallaLilyPatch,
  buildCopperFountainGazebo,
  buildGothicTownhouse,
  buildMapleTree,
  buildParkBench,
  buildRustedBellTower,
  buildSanctumCathedralFacade,
  buildStreetLamp,
  createMaterialPalette,
  MaterialPalette,
} from './ArchitectureKit';
import {
  BRIDGE_END_X,
  BRIDGE_START_X,
  getGroundHeight,
  WORLD_MAX_X,
  WORLD_MIN_X,
  WORLD_PLATFORMS,
} from './WorldCollision';

export class FogbellWorld {
  public readonly group = new THREE.Group();
  public readonly mats: MaterialPalette;
  public readonly props: AnimatedWorldProps = {
    waterwheel: null,
    fogbellPivot: null,
    fountainStreams: [],
    swayingTrees: [],
    stainedGlassMats: [],
    warmWindowMats: [],
    lampAnchors: [],
  };

  // Lighting rig
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly fog: THREE.FogExp2;

  // Dynamic shaders
  private readonly skyMesh: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly oceanMat: THREE.ShaderMaterial;
  private readonly reverseWaterMat: THREE.ShaderMaterial;
  private readonly mistMats: THREE.ShaderMaterial[] = [];

  // Pool of 8 dynamic PointLights following the 8 closest streetlamps to camera
  private readonly lampPool: THREE.PointLight[] = [];

  // Current lerped lighting values
  private currentLampMultiplier = ATMOSPHERE_PALETTES.overcast.lampMultiplier;
  private currentStainedEmissive = ATMOSPHERE_PALETTES.overcast.stainedGlassEmissive;

  constructor(scene: THREE.Scene, tex: TextureLibrary) {
    this.mats = createMaterialPalette(tex);

    // Fog & global directional/hemisphere lighting
    const initPal = ATMOSPHERE_PALETTES.overcast;
    this.fog = new THREE.FogExp2(initPal.fogColor.getHex(), initPal.fogDensity);
    scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight(
      initPal.ambientColor.getHex(),
      0x242c38,
      initPal.ambientIntensity
    );
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initPal.sunColor.getHex(), initPal.sunIntensity);
    this.sunLight.position.copy(initPal.sunPosition);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const sExtent = 28;
    this.sunLight.shadow.camera.left = -sExtent;
    this.sunLight.shadow.camera.right = sExtent;
    this.sunLight.shadow.camera.top = sExtent;
    this.sunLight.shadow.camera.bottom = -sExtent;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(initPal.fillColor.getHex(), initPal.fillIntensity);
    this.rimLight.position.set(16, 12, -22);
    scene.add(this.rimLight);

    // Dynamic 8-lamp pool
    for (let i = 0; i < 8; i++) {
      const pl = new THREE.PointLight(0xffbf69, 0, 14, 1.65);
      scene.add(pl);
      this.lampPool.push(pl);
    }

    // Sky Backdrop with Full Moon & Storm Clouds (follows camera X with gentle parallax)
    this.skyMat = createSkyBackdropMaterial();
    this.skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(240, 115), this.skyMat);
    this.skyMesh.position.set(187, 30, -68);
    this.group.add(this.skyMesh);

    this.oceanMat = createOceanWaterMaterial();
    this.reverseWaterMat = createReverseFlowWaterMaterial();

    // Build all layers of the ~420m world
    this.buildContinuousTerrain();
    this.buildWaterBodies();
    this.buildElevatedPlatforms();
    this.buildZone1Harbor(tex);
    this.buildZone2FloodedAvenue(tex);
    this.buildZone3BridgeAndGazebo(tex);
    this.buildZone4CathedralPlaza(tex);
    this.buildZone5ReverseAqueduct(tex);
    this.buildZone6BellTower(tex);
    this.buildZone7AbyssalCliff(tex);
    this.buildFarBackgroundSilhouettesAndBokeh(tex);
    this.buildForegroundParallaxLayer();
    this.buildVolumetricGroundMist();

    scene.add(this.group);
  }

  private buildContinuousTerrain(): void {
    // Build smooth walkable road / plaza strips along the entire world, skipping the arched stone bridge span (built separately)
    const addGroundStrip = (x0: number, x1: number, depth: number, mat: THREE.Material, yOff = 0) => {
      const steps = Math.max(4, Math.ceil((x1 - x0) / 2.2));
      const dx = (x1 - x0) / steps;
      for (let i = 0; i < steps; i++) {
        const ax = x0 + i * dx;
        const bx = ax + dx;
        const mx = (ax + bx) * 0.5;
        const ya = getGroundHeight(ax);
        const yb = getGroundHeight(bx);
        const ym = (ya + yb) * 0.5;
        const slope = Math.atan2(yb - ya, dx);
        const segLen = Math.hypot(dx, yb - ya) + 0.08;

        const block = new THREE.Mesh(new THREE.BoxGeometry(segLen, 1.2, depth), mat);
        block.position.set(mx, ym - 0.6 + yOff, 0);
        block.rotation.z = slope;
        block.receiveShadow = true;
        this.group.add(block);

        // Sub-foundation dark stone skirt down below water level so there are never floating gaps
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(segLen, 7.5, depth + 0.4), this.mats.darkStone);
        skirt.position.set(mx, ym - 4.8 + yOff, -0.35);
        this.group.add(skirt);
      }
    };

    // Harbor timber pier deck (-46 .. 12)
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(58, 0.42, 6.2), this.mats.darkWood);
    pierDeck.position.set(-17, -0.21, 0);
    pierDeck.receiveShadow = true;
    this.group.add(pierDeck);

    // Harbor pilings under pier
    for (let px = -43; px <= 11; px += 4.5) {
      for (const pz of [-2.6, 2.6]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 5.2, 8), this.mats.darkWood);
        pile.position.set(px, -2.5, pz);
        this.group.add(pile);
      }
    }

    // Seawall steps + Flooded Avenue (12 .. BRIDGE_START_X)
    addGroundStrip(12, BRIDGE_START_X + 0.5, 9.2, this.mats.cobble);

    // East Gazebo Terrace + Cathedral Plaza + Aqueduct Stairs + Bell Tower + Cliff (BRIDGE_END_X .. 382)
    addGroundStrip(BRIDGE_END_X - 0.5, 332, 9.6, this.mats.cobble);
    addGroundStrip(332, 382, 8.8, this.mats.darkStone);

    // Subtle reflective puddle sheen planes along the Flooded Avenue & Cathedral Plaza
    const puddleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2d435a'),
      roughness: 0.06,
      metalness: 0.55,
      transparent: true,
      opacity: 0.46,
    });
    const puddleSpans: [number, number, number][] = [
      [28, 86, 1.115],
      [130, 179, 1.115],
      [207, 226, 1.115],
      [240, 274, -1.085],
    ];
    for (const [x0, x1, y] of puddleSpans) {
      const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 5.2), puddleMat);
      pMesh.rotation.x = -Math.PI / 2;
      pMesh.position.set((x0 + x1) * 0.5, y, 0.2);
      pMesh.receiveShadow = true;
      this.group.add(pMesh);
    }
  }

  private buildWaterBodies(): void {
    // Western Harbor Abyssal Ocean (-135 .. 16)
    const westSea = new THREE.Mesh(new THREE.PlaneGeometry(160, 120, 48, 24), this.oceanMat);
    westSea.rotation.x = -Math.PI / 2;
    westSea.position.set(-62, -1.55, -22);
    this.group.add(westSea);

    // Canal running under the East Arched Stone Bridge (86 .. 134)
    const canal = new THREE.Mesh(new THREE.PlaneGeometry(54, 95, 24, 24), this.oceanMat);
    canal.rotation.x = -Math.PI / 2;
    canal.position.set(110, -1.55, -18);
    this.group.add(canal);

    // Eastern Abyssal Ocean beyond Cliff Overlook (355 .. 520)
    const eastSea = new THREE.Mesh(new THREE.PlaneGeometry(190, 130, 48, 24), this.oceanMat);
    eastSea.rotation.x = -Math.PI / 2;
    eastSea.position.set(445, -2.1, -24);
    this.group.add(eastSea);
  }

  private buildElevatedPlatforms(): void {
    for (const p of WORLD_PLATFORMS) {
      const w = p.xMax - p.xMin;
      const cx = (p.xMin + p.xMax) * 0.5;
      const mat = p.material === 'wood' ? this.mats.darkWood : this.mats.warmStone;

      // Platform slab
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, p.thickness, 2.3), mat);
      slab.position.set(cx, p.y - p.thickness * 0.5, 0);
      slab.castShadow = true;
      slab.receiveShadow = true;
      this.group.add(slab);

      // Decorative wrought-iron Gothic balustrade on back edge
      const railH = 0.85;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), this.mats.wroughtIron);
      topBar.position.set(cx, p.y + railH, -1.02);
      this.group.add(topBar);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.04), this.mats.wroughtIron);
      midBar.position.set(cx, p.y + railH * 0.48, -1.02);
      this.group.add(midBar);

      const posts = Math.max(2, Math.floor(w / 1.4));
      for (let i = 0; i <= posts; i++) {
        const px = p.xMin + (i / posts) * w;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH, 0.06), this.mats.wroughtIron);
        post.position.set(px, p.y + railH * 0.5, -1.02);
        this.group.add(post);
      }

      // Grounded cantilevered iron support struts & diagonal braces anchored cleanly back into rear facade wall!
      const anchorCount = Math.max(2, Math.floor(w / 4.2) + 1);
      for (let i = 0; i < anchorCount; i++) {
        const bx = p.xMin + 0.75 + (anchorCount > 1 ? (i / (anchorCount - 1)) * (w - 1.5) : 0);
        // Horizontal cantilever beam extending back to Z = -4.6 wall
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 5.2), this.mats.wroughtIron);
        beam.position.set(bx, p.y - p.thickness - 0.07, -2.0);
        this.group.add(beam);

        // Angled wrought-iron diagonal brace anchoring cleanly down into the rear wall
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.8), this.mats.wroughtIron);
        brace.position.set(bx, p.y - p.thickness - 0.95, -2.6);
        brace.rotation.x = 0.52;
        this.group.add(brace);
      }
    }
  }

  private buildZone1Harbor(tex: TextureLibrary): void {
    // Timber harbor cranes, cargo crates, mooring bollards, seawall stone quay, distant lighthouse
    for (let x = -38; x <= 8; x += 9) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.75, 8), this.mats.wroughtIron);
      bollard.position.set(x, 0.37, 2.45);
      this.group.add(bollard);
    }

    // Harbor lamps along pier
    for (const lx of [-34, -18, -4, 10]) {
      this.group.add(buildStreetLamp(this.mats, tex, this.props, lx, getGroundHeight(lx), -2.4, 'single'));
    }

    // Harbor warehouse & customs house behind the pier
    this.group.add(buildGothicTownhouse(this.mats, this.props, -24, 0, -5.2, 12, 9.5, 6, true));
    this.group.add(buildGothicTownhouse(this.mats, this.props, -8, 0, -5.6, 10.5, 11.5, 6, false));
    this.group.add(buildGothicTownhouse(this.mats, this.props, 7, 0.5, -5.4, 9.5, 10.8, 6, true));

    // Distant coastal sea lighthouse silhouetted in the western mist
    const lh = new THREE.Group();
    lh.position.set(-54, -1.5, -24);
    const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.6, 22, 12), this.mats.warmStone);
    lhTower.position.y = 11;
    lh.add(lhTower);
    const lhCap = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.2, 10), this.mats.verdigrisCopper);
    lhCap.position.y = 24.4;
    lh.add(lhCap);
    const lhBeacon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.softGlowMap,
        color: '#ffd98a',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lhBeacon.position.y = 22.4;
    lhBeacon.scale.set(9.5, 9.5, 1);
    lh.add(lhBeacon);
    this.group.add(lh);

    // Timber pier end gate
    const gatePost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), this.mats.darkWood);
    gatePost.position.set(WORLD_MIN_X - 0.5, 1.8, -1.8);
    this.group.add(gatePost);
  }

  private buildZone2FloodedAvenue(tex: TextureLibrary): void {
    const buildings: [number, number, number, boolean][] = [
      [27, 9.5, 12.5, false],
      [37.5, 10.2, 14.2, true],
      [48.5, 9.8, 13.0, false],
      [59, 10.6, 15.2, true],
      [70, 9.6, 12.8, false],
      [81, 11.2, 14.6, true],
    ];
    for (const [bx, w, h, dark] of buildings) {
      this.group.add(buildGothicTownhouse(this.mats, this.props, bx, 1.1, -4.4, w, h, 5.8, dark));
    }

    for (const lx of [24, 38, 52, 66, 80, 90]) {
      this.group.add(buildStreetLamp(this.mats, tex, this.props, lx, 1.1, -2.9, lx === 52 ? 'double' : 'single'));
    }

    this.group.add(buildMapleTree(this.mats, this.props, 32, 1.1, -3.5, 1.05, true, 1));
    this.group.add(buildMapleTree(this.mats, this.props, 62, 1.1, -3.6, 1.18, true, 2));
    this.group.add(buildMapleTree(this.mats, this.props, 86, 1.1, -3.4, 1.08, true, 3));

    this.group.add(buildParkBench(this.mats, 44, 1.1, -2.5));
    this.group.add(buildParkBench(this.mats, 74, 1.1, -2.5));
  }

  private buildZone3BridgeAndGazebo(tex: TextureLibrary): void {
    this.group.add(buildArchedStoneBridge(this.mats));

    this.group.add(buildStreetLamp(this.mats, tex, this.props, BRIDGE_START_X + 0.5, 1.25, -2.6, 'single'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, BRIDGE_END_X - 0.5, 1.25, -2.6, 'double'));

    this.group.add(buildCopperFountainGazebo(this.mats, tex, this.props, 138, 1.1, -3.6));

    this.group.add(buildStreetLamp(this.mats, tex, this.props, 133.2, 1.1, -1.8, 'double'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 146.5, 1.1, -2.8, 'single'));

    this.group.add(buildMapleTree(this.mats, this.props, 129, 1.1, -6.5, 1.25, false, 4));
    this.group.add(buildMapleTree(this.mats, this.props, 149.5, 1.1, -4.6, 1.15, true, 5));

    // Complete wrought-iron waterfront fence with posts & top/bottom horizontal rails!
    const fenceStart = 127;
    const fenceEnd = 152;
    const fenceLen = fenceEnd - fenceStart;
    const fenceMid = (fenceStart + fenceEnd) * 0.5;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(fenceLen, 0.08, 0.08), this.mats.wroughtIron);
    topRail.position.set(fenceMid, 2.22, -3.9);
    this.group.add(topRail);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(fenceLen, 0.06, 0.06), this.mats.wroughtIron);
    botRail.position.set(fenceMid, 1.38, -3.9);
    this.group.add(botRail);

    for (let fx = fenceStart; fx <= fenceEnd; fx += 1.6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.18, 0.07), this.mats.wroughtIron);
      post.position.set(fx, 1.68, -3.9);
      this.group.add(post);
    }
  }

  private buildZone4CathedralPlaza(tex: TextureLibrary): void {
    this.group.add(buildSanctumCathedralFacade(this.mats, tex, this.props, 191, 1.55, -4.6));

    for (const sideX of [165, 217]) {
      const cloister = new THREE.Mesh(new THREE.BoxGeometry(20, 10.5, 3.2), this.mats.warmStone);
      cloister.position.set(sideX, 6.3, -6.2);
      this.group.add(cloister);

      for (let i = -1; i <= 1; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 4.6), this.mats.stainedGlass);
        win.position.set(sideX + i * 5.2, 5.4, -4.52);
        this.group.add(win);
      }
    }

    this.group.add(buildMapleTree(this.mats, this.props, 174.5, 1.1, -2.5, 1.38, true, 6));
    this.group.add(buildMapleTree(this.mats, this.props, 207.5, 1.1, -2.4, 1.42, true, 7));
    this.group.add(buildMapleTree(this.mats, this.props, 159.0, 1.1, -3.4, 1.2, true, 8));
    this.group.add(buildMapleTree(this.mats, this.props, 222.0, 1.1, -3.2, 1.18, true, 9));

    this.group.add(buildStreetLamp(this.mats, tex, this.props, 166, 1.1, -2.5, 'single'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 178, 1.1, -2.2, 'single'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 204, 1.1, -2.2, 'single'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 218, 1.1, -2.5, 'single'));

    this.group.add(buildParkBench(this.mats, 174, 1.1, -2.8));
    this.group.add(buildParkBench(this.mats, 208.5, 1.1, -2.8));
    this.group.add(buildCallaLilyPatch(this.mats, 182.5, 1.1, -3.5, 4.2));
    this.group.add(buildCallaLilyPatch(this.mats, 199.5, 1.1, -3.5, 4.2));
  }

  private buildZone5ReverseAqueduct(tex: TextureLibrary): void {
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(58, 17, 3.2), this.mats.darkStone);
    backWall.position.set(256, 6.8, -6.5);
    this.group.add(backWall);

    for (let x = 234; x <= 280; x += 9.2) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 16.5, 4.5), this.mats.warmStone);
      pier.position.set(x, 6.8, -4.6);
      this.group.add(pier);

      // Vertical wrought-iron sluice bars framing the reverse-flow channel without dark solid box artifacts
      for (let bar = -1.2; bar <= 1.25; bar += 0.6) {
        const ironBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.6, 0.08), this.mats.wroughtIron);
        ironBar.position.set(x + 4.6 + bar, 0.9, -4.78);
        this.group.add(ironBar);
      }

      // Upward-flowing reverse-gravity glowing rainwater column!
      const stream = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 14.5), this.reverseWaterMat);
      stream.position.set(x + 4.6, 5.5, -4.65);
      this.group.add(stream);
    }

    this.group.add(buildStreetLamp(this.mats, tex, this.props, 236, -0.3, -2.8, 'single'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 248, -1.1, -2.8, 'emerald'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 261, -1.1, -2.8, 'emerald'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 274, -1.1, -2.8, 'single'));
  }

  private buildZone6BellTower(tex: TextureLibrary): void {
    // Towering Rusted Bell Tower with giant turning waterwheel & suspended Bronze Fogbell!
    this.group.add(buildRustedBellTower(this.mats, tex, this.props, 307, 1.6, -2.4));

    // Heavy iron anchor chains draped near the belfry
    for (let i = 0; i < 12; i++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 6, 12), this.mats.wroughtIron);
      link.position.set(317.5, 2.2 + i * 0.85, -3.2);
      link.rotation.y = (i % 2) * (Math.PI / 2);
      this.group.add(link);
    }

    // Courtyard lamps & autumn maples
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 290, 1.6, -2.5, 'single'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 319, 1.6, -2.5, 'double'));
    this.group.add(buildMapleTree(this.mats, this.props, 288, 1.6, -4.5, 1.15, true, 10));
    this.group.add(buildMapleTree(this.mats, this.props, 325, 1.6, -4.2, 1.22, false, 11));
  }

  private buildZone7AbyssalCliff(tex: TextureLibrary): void {
    // Craggy basalt sea cliff overlooking the roaring ocean & full moon
    const cliffRock = new THREE.Mesh(new THREE.CylinderGeometry(16, 24, 14, 9), this.mats.darkStone);
    cliffRock.position.set(364, -3.8, -1.5);
    this.group.add(cliffRock);

    // Ancient ruined Gothic sea-arch framing the moonlit ocean overlook
    for (const ax of [348, 356]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 6.2, 10), this.mats.warmStone);
      col.position.set(ax, 6.3, -2.6);
      this.group.add(col);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.9, 1.4), this.mats.warmStone);
    beam.position.set(352, 9.6, -2.6);
    this.group.add(beam);

    // Dramatic wind-swept lone crimson maple at the cliff edge
    this.group.add(buildMapleTree(this.mats, this.props, 368, 3.2, -3.6, 1.32, true, 12));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 344, 3.1, -2.4, 'single'));
    this.group.add(buildStreetLamp(this.mats, tex, this.props, 364, 3.2, -2.4, 'single'));
    this.group.add(buildParkBench(this.mats, 358, 3.2, -2.4));

    // Wrought-iron cliffside overlook railing at WORLD_MAX_X
    const endRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 4.6), this.mats.wroughtIron);
    endRail.position.set(WORLD_MAX_X + 0.5, 3.95, 0);
    this.group.add(endRail);
  }

  private buildFarBackgroundSilhouettesAndBokeh(tex: TextureLibrary): void {
    // Distant silhouetted Gothic castle, cathedral spires, and coastal mountain ridges (Z = -28 .. -54)
    const silMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#131b2c'),
    });

    const farRidge = new THREE.Group();
    for (let x = -70; x <= 420; x += 22) {
      const h = 11 + Math.abs(Math.sin(x * 0.045)) * 18;
      const w = 16 + Math.abs(Math.cos(x * 0.07)) * 14;
      const z = -34 - (Math.abs(Math.sin(x * 0.13)) * 18);

      const keep = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8), silMat);
      keep.position.set(x, h * 0.5 - 3, z);
      farRidge.add(keep);

      // Gothic castle spires rising from the distant silhouette (matching Screenshot #2 background!)
      if (Math.sin(x * 0.17) > -0.25) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.24, 9 + (x % 7), 4), silMat);
        spire.position.set(x - w * 0.2, h + 1.5, z);
        farRidge.add(spire);

        const spire2 = new THREE.Mesh(new THREE.ConeGeometry(w * 0.16, 12, 4), silMat);
        spire2.position.set(x + w * 0.22, h + 3.2, z);
        farRidge.add(spire2);
      }
    }
    this.group.add(farRidge);

    // Distant warm golden town lantern bokeh orbs (shallow DOF blooms these into dreamy circles like Screenshot #2!)
    for (let i = 0; i < 65; i++) {
      const bx = -40 + i * 6.5 + Math.sin(i * 3.7) * 2.8;
      const by = 1.8 + Math.abs(Math.sin(i * 1.9)) * 11.5;
      const bz = -19 - Math.abs(Math.cos(i * 2.3)) * 22;

      const orb = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.softGlowMap,
          color: i % 9 === 0 ? '#8eb8ff' : '#ffcf7d',
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sc = 1.2 + (i % 4) * 0.45;
      orb.position.set(bx, by, bz);
      orb.scale.set(sc, sc, 1);
      this.group.add(orb);
    }
  }

  private buildForegroundParallaxLayer(): void {
    // Rich foreground silhouettes at Z = +4.2 .. +6.5 (benches, calla lilies, dark iron railings)
    // matching the lush foreground framing in Screenshot #1!
    const fgBenches = [36, 78, 173, 212, 300];
    for (const bx of fgBenches) {
      this.group.add(buildParkBench(this.mats, bx, getGroundHeight(bx) - 0.15, 4.4, 1.18));
    }

    const fgLilies = [46, 84, 146, 198, 224, 314, 354];
    for (const lx of fgLilies) {
      this.group.add(buildCallaLilyPatch(this.mats, lx, getGroundHeight(lx) - 0.12, 4.75, 4.0));
    }

    // Occasional dramatic foreground overhanging crimson tree limbs (softly blurred by shallow DOF!)
    this.group.add(buildMapleTree(this.mats, this.props, 54, 1.1, 6.2, 1.25, true, 14));
    this.group.add(buildMapleTree(this.mats, this.props, 161, 1.1, 6.4, 1.32, true, 15));
    this.group.add(buildMapleTree(this.mats, this.props, 226, 1.1, 6.5, 1.28, true, 16));
  }

  private buildVolumetricGroundMist(): void {
    // Three multi-depth continuous FBM ground mist ribbons hugging the wet streets & plaza
    const layers: [number, number, number][] = [
      [1.8, 4.2, 0.0],
      [-1.4, 5.2, 14.3],
      [-7.5, 7.6, 29.7],
    ];
    for (const [z, h, seed] of layers) {
      const mat = createVolumetricMistMaterial();
      mat.uniforms.uSeed.value = seed;
      const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(460, h), mat);
      ribbon.position.set(170, h * 0.42 + 0.3, z);
      this.group.add(ribbon);
      this.mistMats.push(mat);
    }
  }

  public update(
    worldDt: number,
    worldElapsed: number,
    cameraX: number,
    lightingMode: LightingMode
  ): void {
    // Keep sky backdrop centered behind camera with subtle moon parallax
    this.skyMesh.position.x = cameraX;
    this.skyMat.uniforms.uTime.value = worldElapsed;
    this.oceanMat.uniforms.uTime.value = worldElapsed;
    this.reverseWaterMat.uniforms.uTime.value = worldElapsed;

    // Move directional shadow frustum cleanly with camera so shadows stay crisp across all 400m!
    const targetPal = ATMOSPHERE_PALETTES[lightingMode];
    this.sunLight.position.set(
      cameraX + targetPal.sunPosition.x,
      targetPal.sunPosition.y,
      targetPal.sunPosition.z
    );
    this.sunLight.target.position.set(cameraX, 1.5, 0);
    this.sunLight.target.updateMatrixWorld();

    // Smoothly blend atmospheric lighting & shader uniforms (always runs smoothly even if user toggles lighting!)
    const blend = Math.min(1, 0.06);
    this.skyMat.uniforms.uTopColor.value.lerp(targetPal.skyTop, blend);
    this.skyMat.uniforms.uMidColor.value.lerp(targetPal.skyMid, blend);
    this.skyMat.uniforms.uHorizonColor.value.lerp(targetPal.skyHorizon, blend);
    this.skyMat.uniforms.uMoonOpacity.value = THREE.MathUtils.lerp(
      this.skyMat.uniforms.uMoonOpacity.value,
      targetPal.moonOpacity,
      blend
    );

    this.fog.color.lerp(targetPal.fogColor, blend);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, targetPal.fogDensity, blend);

    this.hemiLight.color.lerp(targetPal.ambientColor, blend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, targetPal.ambientIntensity, blend);
    this.sunLight.color.lerp(targetPal.sunColor, blend);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, targetPal.sunIntensity, blend);
    this.rimLight.color.lerp(targetPal.fillColor, blend);
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, targetPal.fillIntensity, blend);

    this.oceanMat.uniforms.uTint.value.lerp(targetPal.waterTint, blend);
    this.oceanMat.uniforms.uMoonStrength.value = THREE.MathUtils.lerp(
      this.oceanMat.uniforms.uMoonStrength.value,
      targetPal.moonOpacity,
      blend
    );

    this.currentLampMultiplier = THREE.MathUtils.lerp(
      this.currentLampMultiplier,
      targetPal.lampMultiplier,
      blend
    );
    this.currentStainedEmissive = THREE.MathUtils.lerp(
      this.currentStainedEmissive,
      targetPal.stainedGlassEmissive,
      blend
    );
    for (const sm of this.props.stainedGlassMats) {
      sm.emissiveIntensity = this.currentStainedEmissive;
    }

    for (const mm of this.mistMats) {
      mm.uniforms.uTime.value = worldElapsed;
      mm.uniforms.uColor.value.lerp(targetPal.mistColor, blend);
      mm.uniforms.uOpacity.value = THREE.MathUtils.lerp(mm.uniforms.uOpacity.value, targetPal.mistOpacity, blend);
    }

    // Animate world props (freezes automatically when worldDt === 0 during Time Stop!)
    if (worldDt > 0) {
      if (this.props.waterwheel) {
        this.props.waterwheel.rotation.z -= worldDt * 0.55;
      }
      if (this.props.fogbellPivot) {
        this.props.fogbellPivot.rotation.z = Math.sin(worldElapsed * 0.95) * 0.16;
      }
      for (const stream of this.props.fountainStreams) {
        stream.rotation.y += worldDt * 1.4;
      }
      for (const t of this.props.swayingTrees) {
        t.obj.rotation.z = Math.sin(worldElapsed * 1.35 + t.phase) * t.amp;
      }
    }

    // Assign the 8 dynamic PointLights to the 8 closest streetlamps around the camera
    const sorted = this.props.lampAnchors
      .map((anchor) => ({ anchor, dist: Math.abs(anchor.position.x - cameraX) }))
      .sort((a, b) => a.dist - b.dist);

    for (let i = 0; i < this.lampPool.length; i++) {
      const pl = this.lampPool[i];
      const entry = sorted[i];
      if (!entry || entry.dist > 38) {
        pl.intensity = 0;
        continue;
      }
      const flicker = 0.94 + 0.06 * Math.sin(worldElapsed * 5.2 + i * 2.1);
      pl.position.copy(entry.anchor.position);
      pl.color.copy(entry.anchor.color);
      pl.distance = entry.anchor.distance;
      pl.intensity = entry.anchor.baseIntensity * this.currentLampMultiplier * flicker;
    }

    // Update lamp halo opacity gently with lighting state
    for (const a of this.props.lampAnchors) {
      const mat = a.haloSprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.min(0.85, 0.36 * this.currentLampMultiplier);
    }
  }
}
