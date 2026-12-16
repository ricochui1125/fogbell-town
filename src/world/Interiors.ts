import * as THREE from 'three';
import { LocationId } from '../types/game';
import { TextureLibrary } from '../engine/ProceduralTextures';
import {
  AnimatedWorldProps,
  buildStreetLamp,
  createPointedArchFrameGeometry,
  createPointedWindowShape,
  LampLightAnchor,
  MaterialPalette,
} from './ArchitectureKit';
import { INTERIOR_META } from './WorldCollision';
import { WaterRipplePool } from '../shaders/AtmosphereShaders';

export interface InteriorSceneBundle {
  group: THREE.Group;
  lamps: LampLightAnchor[];
  windowRainMats: THREE.ShaderMaterial[];
  animatedGears: THREE.Object3D[];
  flickerLights: { mat: THREE.MeshStandardMaterial; phase: number }[];
  isUnderground: boolean;
}

/**
 * Custom GLSL shader placed BEHIND interior tall stained-glass & mullioned windows:
 * Renders stormy dark blue-slate sky with live diagonal rain streaks falling OUTSIDE the window glass,
 * while zero rain ever falls inside the room!
 */
function createExteriorWindowRainMaterial(stainedGlassTex: THREE.CanvasTexture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlassMap: { value: stainedGlassTex },
      uUseStained: { value: stainedGlassTex ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uGlassMap;
      uniform float uUseStained;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        // Stormy blue-slate night sky outside the window
        vec3 stormSky = mix(vec3(0.14, 0.21, 0.34), vec3(0.28, 0.38, 0.54), vUv.y);

        // Diagonal slanted falling rain streaks visible OUTSIDE the window pane!
        vec2 slantUv = vec2(vUv.x * 28.0 + vUv.y * 6.5, vUv.y * 5.0 + uTime * 3.8);
        vec2 cell = floor(slantUv);
        vec2 f = fract(slantUv);
        float rnd = hash(cell);
        float streak = smoothstep(0.42, 0.5, f.x) * (1.0 - smoothstep(0.5, 0.58, f.x))
                     * smoothstep(0.05, 0.35, f.y) * (1.0 - smoothstep(0.65, 0.95, f.y))
                     * step(0.62, rnd);

        // Secondary faster rain layer outside
        vec2 slantUv2 = vec2(vUv.x * 42.0 + vUv.y * 9.5 + 7.3, vUv.y * 7.5 + uTime * 5.4);
        vec2 cell2 = floor(slantUv2);
        vec2 f2 = fract(slantUv2);
        float rnd2 = hash(cell2);
        float streak2 = smoothstep(0.44, 0.5, f2.x) * (1.0 - smoothstep(0.5, 0.56, f2.x))
                      * smoothstep(0.05, 0.4, f2.y) * (1.0 - smoothstep(0.7, 0.95, f2.y))
                      * step(0.72, rnd2);

        // Raindrops running slowly down the exterior window glass
        vec2 beadUv = vec2(vUv.x * 16.0, vUv.y * 12.0 + uTime * 0.22);
        float bead = smoothstep(0.86, 0.98, sin(beadUv.x * 6.28) * cos(beadUv.y * 6.28)) * 0.22;

        vec3 outsideRain = stormSky + vec3(0.68, 0.82, 1.0) * (streak * 0.85 + streak2 * 0.55 + bead);

        vec3 finalCol = outsideRain;
        if (uUseStained > 0.5) {
          vec3 stained = texture2D(uGlassMap, vUv).rgb;
          // Blend luminous stained glass panes with the bright falling rain streaks behind the translucent blue-violet glass!
          float leadMask = smoothstep(0.08, 0.22, dot(stained, vec3(0.33)));
          finalCol = stained * (0.95 + (streak * 0.85 + streak2 * 0.5) * 0.75) + outsideRain * 0.38 * leadMask;
        } else {
          // Mullioned Victorian window framing bars
          float barX = step(abs(fract(vUv.x * 2.0) - 0.5), 0.04) + step(vUv.x, 0.04) + step(0.96, vUv.x);
          float barY = step(abs(fract(vUv.y * 3.0) - 0.5), 0.03) + step(vUv.y, 0.03) + step(0.97, vUv.y);
          float frame = clamp(barX + barY, 0.0, 1.0);
          finalCol = mix(outsideRain * 1.15, vec3(0.08, 0.09, 0.12), frame);
        }

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}

function buildInteriorPlatforms(
  group: THREE.Group,
  mats: MaterialPalette,
  locationId: Exclude<LocationId, 'exterior'>
): void {
  const plats = INTERIOR_META[locationId].platforms;
  for (const p of plats) {
    const w = p.xMax - p.xMin;
    const cx = (p.xMin + p.xMax) * 0.5;
    const mat = p.material === 'wood' ? mats.darkWood : mats.warmStone;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, p.thickness, 2.5), mat);
    slab.position.set(cx, p.y - p.thickness * 0.5, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    // Back iron balustrade
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), mats.wroughtIron);
    topRail.position.set(cx, p.y + 0.86, -1.08);
    group.add(topRail);
    const posts = Math.max(2, Math.floor(w / 1.6));
    for (let i = 0; i <= posts; i++) {
      const px = p.xMin + (i / posts) * w;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.86, 0.06), mats.wroughtIron);
      post.position.set(px, p.y + 0.43, -1.08);
      group.add(post);
    }

    // Grounded cantilevered iron braces anchored flush into rear interior masonry wall
    for (const bx of [p.xMin + 0.8, p.xMax - 0.8]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 5.8), mats.wroughtIron);
      beam.position.set(bx, p.y - p.thickness - 0.08, -2.2);
      group.add(beam);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 4.9), mats.wroughtIron);
      brace.position.set(bx, p.y - p.thickness - 1.15, -2.85);
      brace.rotation.x = 0.52;
      group.add(brace);
    }
  }
}

function buildExitArchDoor(group: THREE.Group, mats: MaterialPalette, x: number, y: number, z = -3.6): void {
  const frame = new THREE.Mesh(createPointedArchFrameGeometry(3.2, 4.3, 2.2, 3.4, 0.55), mats.warmStone);
  frame.position.set(x, y, z + 0.25);
  group.add(frame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.3, 0.22), mats.cathedralDoor);
  door.position.set(x, y + 1.65, z + 0.05);
  group.add(door);
}

function addInteriorCandleSconce(
  group: THREE.Group,
  mats: MaterialPalette,
  tex: TextureLibrary,
  lamps: LampLightAnchor[],
  x: number,
  y: number,
  z: number,
  colorHex = '#ffba62',
  intensity = 8.5
): void {
  const dummyProps: AnimatedWorldProps = {
    waterwheel: null,
    fogbellPivot: null,
    fountainStreams: [],
    swayingTrees: [],
    stainedGlassMats: [],
    warmWindowMats: [],
    lampAnchors: lamps,
  };
  const variant = colorHex === '#55ffd8' ? 'emerald' : 'wall';
  const sconce = buildStreetLamp(mats, tex, dummyProps, x, y, z, variant);
  // Adjust intensity slightly for warm cozy interior mood
  const last = lamps[lamps.length - 1];
  if (last) {
    last.baseIntensity = intensity;
    last.color.set(colorHex);
  }
  group.add(sconce);
}

/**
 * 1. SANCTUM CATHEDRAL NAVE (Indoors with Tall Rain-Streaked Blue-Violet Stained Glass Windows!)
 */
function buildCathedralNave(mats: MaterialPalette, tex: TextureLibrary): InteriorSceneBundle {
  const group = new THREE.Group();
  const lamps: LampLightAnchor[] = [];
  const windowRainMats: THREE.ShaderMaterial[] = [];

  // Polished Gothic marble nave floor + raised High Altar chancel at eastern end (x = 14..28)
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(46, 0.8, 12), mats.interiorMarble);
  mainFloor.position.set(-5, -0.4, -1.0);
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  const altarDais = new THREE.Mesh(new THREE.BoxGeometry(15, 1.6, 12), mats.interiorMarble);
  altarDais.position.set(22, 0.4, -1.0);
  altarDais.receiveShadow = true;
  group.add(altarDais);

  // Stone altar stairs (x = 14..18)
  for (let s = 0; s < 6; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2 * (s + 1), 10), mats.warmStone);
    step.position.set(14.3 + s * 0.65, 0.1 * (s + 1), -1.0);
    step.receiveShadow = true;
    group.add(step);
  }

  // Crimson velvet nave carpet runner
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(42, 2.4), mats.velvetCrimson);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(-4, 0.02, 0);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Monumental vaulted Gothic back wall & ceiling
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(62, 19, 1.4), mats.darkStone);
  backWall.position.set(0, 9.5, -5.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(62, 1.2, 14), mats.darkStone);
  ceiling.position.set(0, 18.8, -1.0);
  group.add(ceiling);

  // End walls
  for (const ex of [-28.5, 28.5]) {
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(2, 19, 14), mats.warmStone);
    endWall.position.set(ex, 9.5, -1.0);
    group.add(endWall);
  }

  // Tall Leaded Blue-and-Violet Stained Glass Windows with ANIMATED RAIN STREAKING OUTSIDE!
  const winMat = createExteriorWindowRainMaterial(tex.stainedGlass.map);
  windowRainMats.push(winMat);

  const winShape = createPointedWindowShape(3.6, 9.6);
  const winGeo = new THREE.ShapeGeometry(winShape);
  const posAttr = winGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    uvArr[i * 2] = (posAttr.getX(i) + 1.8) / 3.6;
    uvArr[i * 2 + 1] = posAttr.getY(i) / 9.6;
  }
  winGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

  for (let wx = -18; wx <= 18; wx += 9) {
    const winMesh = new THREE.Mesh(winGeo, winMat);
    winMesh.position.set(wx, 2.4, -4.42);
    group.add(winMesh);

    const frame = new THREE.Mesh(createPointedArchFrameGeometry(4.8, 10.6, 3.55, 9.55, 0.8), mats.warmStone);
    frame.position.set(wx, 2.3, -4.15);
    group.add(frame);

    // Volumetric colored stained-glass light beam shaft angling onto the polished nave marble!
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#6b9aff',
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 11.5), beamMat);
    beam.position.set(wx + 1.4, 4.5, -1.6);
    beam.rotation.set(-0.42, 0, -0.25);
    group.add(beam);

    // Sapphire bounce light anchor onto marble floor
    const glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.softGlowMap,
        color: '#6f9bff',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glowSprite.position.set(wx, 6.2, -3.7);
    glowSprite.scale.set(6.5, 9.5, 1);
    group.add(glowSprite);
    lamps.push({
      position: new THREE.Vector3(wx, 4.0, -1.8),
      color: new THREE.Color('#6a92ff'),
      baseIntensity: 6.5,
      distance: 15,
      haloSprite: glowSprite,
      glassMat: mats.stainedGlass,
    });
  }

  // Towering fluted Gothic nave columns + wrought-iron sconces
  for (let cx = -22.5; cx <= 22.5; cx += 9) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.64, 18.5, 14), mats.warmStone);
    col.position.set(cx, 9.25, -3.4);
    col.castShadow = true;
    group.add(col);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 1.5), mats.warmStone);
    ped.position.set(cx, 0.6, -3.4);
    group.add(ped);

    addInteriorCandleSconce(group, mats, tex, lamps, cx, 4.3, -2.7, '#ffbe66', 9.0);
  }

  // Carved oak cathedral pews in midground/background
  for (let px = -15; px <= 9; px += 4.2) {
    const pew = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 0.9), mats.darkWood);
    pew.position.set(px, 0.5, -2.1);
    pew.receiveShadow = true;
    group.add(pew);
  }

  // Ornate Stone High Altar at eastern end (x = 22.5)
  const altar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.35, 1.9), mats.warmStone);
  altar.position.set(22.5, 1.88, -1.4);
  group.add(altar);
  const altarCloth = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.25, 2.0), mats.velvetCrimson);
  altarCloth.position.set(22.5, 2.48, -1.4);
  group.add(altarCloth);
  // Twin tall bronze altar candelabras
  for (const ax of [20.2, 24.8]) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 2.4, 8), mats.agedBronze);
    stand.position.set(ax, 2.4, -1.8);
    group.add(stand);
    addInteriorCandleSconce(group, mats, tex, lamps, ax, 3.8, -1.9, '#ffd07a', 10.5);
  }

  buildExitArchDoor(group, mats, -24.0, 0, -4.3);
  buildInteriorPlatforms(group, mats, 'cathedral_nave');

  return { group, lamps, windowRainMats, animatedGears: [], flickerLights: [], isUnderground: false };
}

/**
 * 2. ABANDONED TENEMENT INTERIOR (Indoors with Rain-Streaked Mullioned Windows & Warm Hearth)
 */
function buildTenementInterior(mats: MaterialPalette, tex: TextureLibrary): InteriorSceneBundle {
  const group = new THREE.Group();
  const lamps: LampLightAnchor[] = [];
  const windowRainMats: THREE.ShaderMaterial[] = [];

  const floor = new THREE.Mesh(new THREE.BoxGeometry(34, 0.6, 10), mats.darkWood);
  floor.position.set(0, -0.3, -1.0);
  floor.receiveShadow = true;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(34, 11.5, 1.0), mats.warmStone);
  backWall.position.set(0, 5.75, -4.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(34, 0.8, 10), mats.darkWood);
  ceiling.position.set(0, 11.2, -1.0);
  group.add(ceiling);

  // Exposed ceiling timber rafters
  for (let rx = -14; rx <= 14; rx += 4) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 9.5), mats.darkWood);
    beam.position.set(rx, 10.6, -1.0);
    group.add(beam);
  }

  // Tall Victorian mullioned windows showing ANIMATED DIAGONAL RAIN falling outside!
  const winMat = createExteriorWindowRainMaterial(null);
  windowRainMats.push(winMat);
  for (const wx of [-4.5, 5.5, 11.2]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.4), winMat);
    pane.position.set(wx, 4.2, -3.62);
    group.add(pane);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.25, 0.35), mats.darkWood);
    frame.position.set(wx, 1.95, -3.55);
    group.add(frame);
    // Crimson drapes flanking window
    for (const side of [-1.42, 1.42]) {
      const drape = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.7, 0.22), mats.velvetCrimson);
      drape.position.set(wx + side, 4.2, -3.48);
      group.add(drape);
    }
  }

  // Gothic stone fireplace with warm embers at x = 0.5
  const hearth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 1.4), mats.darkStone);
  hearth.position.set(0.5, 1.6, -3.2);
  group.add(hearth);
  const fireGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.1, 0.4),
    new THREE.MeshBasicMaterial({ color: '#ff8e38' })
  );
  fireGlow.position.set(0.5, 0.65, -2.6);
  group.add(fireGlow);
  addInteriorCandleSconce(group, mats, tex, lamps, 0.5, 1.4, -2.4, '#ff9848', 11.5);
  addInteriorCandleSconce(group, mats, tex, lamps, -9.5, 3.6, -3.5, '#ffbe66', 7.5);
  addInteriorCandleSconce(group, mats, tex, lamps, 9.0, 5.2, -3.5, '#ffbe66', 7.5);

  // Mahogany parlor table & chairs
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.2), mats.darkWood);
  table.position.set(-5.0, 0.95, -2.0);
  group.add(table);
  for (const lx of [-6.2, -3.8]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.9), mats.darkWood);
    leg.position.set(lx, 0.47, -2.0);
    group.add(leg);
  }

  buildExitArchDoor(group, mats, -12.5, 0, -3.7);
  buildInteriorPlatforms(group, mats, 'tenement_interior');

  return { group, lamps, windowRainMats, animatedGears: [], flickerLights: [], isUnderground: false };
}

/**
 * 3. SUBTERRANEAN ALCHEMICAL LAB (Windowless Underground Vault — 0% Rain Visuals & 0% Rain Audio!)
 */
function buildAlchemicalLab(mats: MaterialPalette, tex: TextureLibrary): InteriorSceneBundle {
  const group = new THREE.Group();
  const lamps: LampLightAnchor[] = [];

  // Damp vaulted subterranean stone chamber (completely sealed underground!)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(52, 0.8, 12), mats.cobble);
  floor.position.set(0, -0.4, -1.0);
  floor.receiveShadow = true;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(52, 13.5, 1.6), mats.darkStone);
  backWall.position.set(0, 6.75, -4.6);
  backWall.receiveShadow = true;
  group.add(backWall);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(52, 1.2, 12), mats.darkStone);
  ceiling.position.set(0, 12.8, -1.0);
  group.add(ceiling);

  // Heavy vaulted cistern stone ribs & iron pipes across ceiling
  for (let rx = -20; rx <= 20; rx += 8) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 13.0, 2.2), mats.warmStone);
    col.position.set(rx, 6.5, -3.8);
    group.add(col);
  }
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 48, 10), mats.agedBronze);
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(0, 9.8, -3.2);
  group.add(pipe);

  // Glowing Alchemical Ten-Month God-Blood & Emerald Distillation Vats!
  const emeraldVatMat = new THREE.MeshStandardMaterial({
    color: '#2cd6a8',
    emissive: '#1ca884',
    emissiveIntensity: 1.5,
    transparent: true,
    opacity: 0.78,
    roughness: 0.12,
  });
  const crimsonVatMat = new THREE.MeshStandardMaterial({
    color: '#b8253a',
    emissive: '#8f182c',
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.82,
    roughness: 0.15,
  });

  for (let i = 0; i < 4; i++) {
    const vx = -10 + i * 7.2;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1.1, 12), mats.darkStone);
    ped.position.set(vx, 0.55, -2.7);
    group.add(ped);

    const vat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 3.2, 16),
      i === 2 ? crimsonVatMat : emeraldVatMat
    );
    vat.position.set(vx, 2.7, -2.7);
    group.add(vat);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.35, 12), mats.agedBronze);
    cap.position.set(vx, 4.4, -2.7);
    group.add(cap);

    addInteriorCandleSconce(
      group,
      mats,
      tex,
      lamps,
      vx,
      3.4,
      -2.2,
      i === 2 ? '#ff5e6e' : '#55ffd8',
      9.2
    );
  }

  // Iron exit ladder climbing up to the street hatch at x = -20.5
  for (const side of [-0.45, 0.45]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 12, 8), mats.wroughtIron);
    rail.position.set(-20.5 + side, 6.0, -3.4);
    group.add(rail);
  }
  for (let ry = 0.6; ry < 11.5; ry += 0.55) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), mats.wroughtIron);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(-20.5, ry, -3.4);
    group.add(rung);
  }
  addInteriorCandleSconce(group, mats, tex, lamps, -19.0, 3.5, -3.5, '#ffbe66', 8.0);

  buildInteriorPlatforms(group, mats, 'alchemical_lab');

  return { group, lamps, windowRainMats: [], animatedGears: [], flickerLights: [], isUnderground: true };
}

/**
 * 4. RUSTED BELL TOWER BELFRY INTERIOR (Indoors with Tall Rain-Streaked Windows & Turning Clockwork Gears)
 */
function buildBellTowerInterior(mats: MaterialPalette, tex: TextureLibrary): InteriorSceneBundle {
  const group = new THREE.Group();
  const lamps: LampLightAnchor[] = [];
  const windowRainMats: THREE.ShaderMaterial[] = [];
  const animatedGears: THREE.Object3D[] = [];

  const floor = new THREE.Mesh(new THREE.BoxGeometry(26, 0.6, 10), mats.darkWood);
  floor.position.set(0, -0.3, -1.0);
  floor.receiveShadow = true;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 20, 1.4), mats.darkStone);
  backWall.position.set(0, 10, -4.4);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Tall lancet windows on upper walls with visible rain streaking OUTSIDE!
  const winMat = createExteriorWindowRainMaterial(null);
  windowRainMats.push(winMat);
  for (const [wx, wy] of [[-5.5, 6.0], [5.5, 6.0], [0, 12.2]]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5.2), winMat);
    pane.position.set(wx, wy, -3.65);
    group.add(pane);
  }

  // Interlocking turning rusted iron gears driven by the exterior rain waterwheel!
  for (const [gx, gy, gr, spdSign] of [[-3.5, 5.2, 2.2, 1], [0.4, 7.6, 1.7, -1]]) {
    const gear = new THREE.Group();
    gear.position.set(gx, gy, -3.1);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.18, 8, 20), mats.wroughtIron);
    gear.add(rim);
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.16, gr * 2, 0.14), mats.wroughtIron);
      sp.rotation.z = (i / 8) * Math.PI;
      gear.add(sp);
    }
    gear.userData.dir = spdSign;
    group.add(gear);
    animatedGears.push(gear);
  }

  // Heavy iron bell chains descending from upper belfry
  for (let i = 0; i < 16; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 12), mats.agedBronze);
    link.position.set(2.5, 1.0 + i * 0.78, -2.5);
    link.rotation.y = (i % 2) * (Math.PI / 2);
    group.add(link);
  }

  addInteriorCandleSconce(group, mats, tex, lamps, -6.5, 3.6, -3.6, '#ffbe66', 9.0);
  addInteriorCandleSconce(group, mats, tex, lamps, 6.5, 7.2, -3.6, '#ffbe66', 9.0);
  addInteriorCandleSconce(group, mats, tex, lamps, 0, 13.0, -3.6, '#ffd27d', 10.0);

  buildExitArchDoor(group, mats, -8.5, 0, -3.7);
  buildInteriorPlatforms(group, mats, 'bell_tower_interior');

  return { group, lamps, windowRainMats, animatedGears, flickerLights: [], isUnderground: false };
}

export class InteriorManager {
  public readonly bundles: Record<Exclude<LocationId, 'exterior'>, InteriorSceneBundle>;
  private undergroundDripTimer = 1.4;

  constructor(scene: THREE.Scene, mats: MaterialPalette, tex: TextureLibrary) {
    this.bundles = {
      cathedral_nave: buildCathedralNave(mats, tex),
      tenement_interior: buildTenementInterior(mats, tex),
      alchemical_lab: buildAlchemicalLab(mats, tex),
      bell_tower_interior: buildBellTowerInterior(mats, tex),
    };

    for (const key of Object.keys(this.bundles) as Exclude<LocationId, 'exterior'>[]) {
      this.bundles[key].group.visible = false;
      scene.add(this.bundles[key].group);
    }
  }

  public setActiveLocation(loc: LocationId): void {
    for (const key of Object.keys(this.bundles) as Exclude<LocationId, 'exterior'>[]) {
      this.bundles[key].group.visible = key === loc;
    }
  }

  public getActiveLamps(loc: LocationId): LampLightAnchor[] {
    if (loc === 'exterior') return [];
    return this.bundles[loc].lamps;
  }

  public update(
    loc: LocationId,
    worldDt: number,
    worldElapsed: number,
    ripples: WaterRipplePool,
    onUndergroundDrip?: () => void
  ): void {
    if (loc === 'exterior') return;
    const bundle = this.bundles[loc];

    for (const m of bundle.windowRainMats) {
      m.uniforms.uTime.value = worldElapsed;
    }
    if (worldDt > 0) {
      for (const gear of bundle.animatedGears) {
        gear.rotation.z += worldDt * 0.65 * (gear.userData.dir ?? 1);
      }

      // Subtle echoing subterranean ceiling water drips in the windowless underground lab!
      if (bundle.isUnderground) {
        this.undergroundDripTimer -= worldDt;
        if (this.undergroundDripTimer <= 0) {
          this.undergroundDripTimer = 1.6 + Math.random() * 2.4;
          const dx = (Math.random() - 0.5) * 32;
          ripples.spawn(dx, 0.0, (Math.random() - 0.5) * 2.2, 0.45, 0.85, '#8ee8d8');
          onUndergroundDrip?.();
        }
      }
    }
  }
}
