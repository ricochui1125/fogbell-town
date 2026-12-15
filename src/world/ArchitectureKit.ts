import * as THREE from 'three';
import { TextureLibrary } from '../engine/ProceduralTextures';
import { BRIDGE_BASE_Y, BRIDGE_END_X, BRIDGE_START_X, getBridgeArchY } from './WorldCollision';

export interface LampLightAnchor {
  position: THREE.Vector3;
  color: THREE.Color;
  baseIntensity: number;
  distance: number;
  haloSprite: THREE.Sprite;
  glassMat: THREE.MeshStandardMaterial;
}

export interface AnimatedWorldProps {
  waterwheel: THREE.Object3D | null;
  fogbellPivot: THREE.Object3D | null;
  fountainStreams: THREE.Mesh[];
  swayingTrees: { obj: THREE.Object3D; phase: number; amp: number }[];
  stainedGlassMats: THREE.MeshStandardMaterial[];
  warmWindowMats: THREE.MeshStandardMaterial[];
  lampAnchors: LampLightAnchor[];
}

export interface MaterialPalette {
  warmStone: THREE.MeshStandardMaterial;
  darkStone: THREE.MeshStandardMaterial;
  cobble: THREE.MeshStandardMaterial;
  verdigrisCopper: THREE.MeshStandardMaterial;
  agedBronze: THREE.MeshStandardMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  cathedralDoor: THREE.MeshStandardMaterial;
  stainedGlass: THREE.MeshStandardMaterial;
  warmWindow: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  crimsonFoliage: THREE.MeshStandardMaterial;
  darkFoliage: THREE.MeshStandardMaterial;
  lilyPetal: THREE.MeshStandardMaterial;
  fountainWater: THREE.MeshStandardMaterial;
}

export function createMaterialPalette(tex: TextureLibrary): MaterialPalette {
  const cobbleMap = tex.cobbleMap.clone();
  cobbleMap.needsUpdate = true;
  cobbleMap.repeat.set(16, 3);

  const cobbleRough = tex.cobbleRoughness.clone();
  cobbleRough.needsUpdate = true;
  cobbleRough.repeat.set(16, 3);

  const cobbleBump = tex.cobbleBump.clone();
  cobbleBump.needsUpdate = true;
  cobbleBump.repeat.set(16, 3);

  return {
    warmStone: new THREE.MeshStandardMaterial({
      map: tex.masonryMap,
      bumpMap: tex.masonryBump,
      bumpScale: 0.08,
      roughness: 0.84,
      metalness: 0.05,
    }),
    darkStone: new THREE.MeshStandardMaterial({
      map: tex.darkMasonryMap,
      bumpMap: tex.masonryBump,
      bumpScale: 0.09,
      roughness: 0.78,
      metalness: 0.08,
    }),
    cobble: new THREE.MeshStandardMaterial({
      map: cobbleMap,
      roughnessMap: cobbleRough,
      bumpMap: cobbleBump,
      bumpScale: 0.09,
      roughness: 0.42, // wet cobblestones shimmer under streetlamps & moonlight!
      metalness: 0.16,
    }),
    verdigrisCopper: new THREE.MeshStandardMaterial({
      map: tex.verdigrisCopperMap,
      bumpMap: tex.verdigrisCopperBump,
      bumpScale: 0.09,
      roughness: 0.42,
      metalness: 0.48,
    }),
    agedBronze: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9c7f52'),
      roughness: 0.42,
      metalness: 0.75,
    }),
    wroughtIron: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a1f28'),
      roughness: 0.48,
      metalness: 0.72,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      map: tex.woodPlankMap,
      bumpMap: tex.woodPlankBump,
      bumpScale: 0.05,
      roughness: 0.82,
      metalness: 0.05,
    }),
    slateRoof: new THREE.MeshStandardMaterial({
      map: tex.slateRoofMap,
      roughness: 0.56,
      metalness: 0.18,
    }),
    cathedralDoor: new THREE.MeshStandardMaterial({
      map: tex.cathedralDoorMap,
      roughness: 0.65,
      metalness: 0.25,
    }),
    stainedGlass: new THREE.MeshStandardMaterial({
      map: tex.stainedGlassMap,
      emissiveMap: tex.stainedGlassMap,
      emissive: new THREE.Color('#7da8ff'),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.1,
    }),
    warmWindow: new THREE.MeshStandardMaterial({
      map: tex.warmWindowMap,
      emissiveMap: tex.warmWindowMap,
      emissive: new THREE.Color('#ffb95c'),
      emissiveIntensity: 0.95,
      roughness: 0.3,
    }),
    bark: new THREE.MeshStandardMaterial({
      map: tex.barkMap,
      roughness: 0.92,
      metalness: 0.02,
    }),
    crimsonFoliage: new THREE.MeshStandardMaterial({
      map: tex.foliageClusterMap,
      alphaTest: 0.25,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.02,
    }),
    darkFoliage: new THREE.MeshStandardMaterial({
      map: tex.darkFoliageMap,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.02,
    }),
    lilyPetal: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f0ece0'),
      emissive: new THREE.Color('#4a4d42'),
      emissiveIntensity: 0.22,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }),
    fountainWater: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#74d4df'),
      emissive: new THREE.Color('#2c7d8f'),
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.72,
      roughness: 0.12,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
  };
}

/**
 * Helper to create a Gothic pointed arch opening extruded stone frame.
 */
function createPointedArchFrameGeometry(
  outerW: number,
  outerH: number,
  innerW: number,
  innerH: number,
  depth: number
): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  outer.moveTo(-outerW / 2, 0);
  outer.lineTo(outerW / 2, 0);
  outer.lineTo(outerW / 2, outerH);
  outer.lineTo(-outerW / 2, outerH);
  outer.closePath();

  const hole = new THREE.Path();
  const hw = innerW / 2;
  const springY = innerH * 0.58;
  hole.moveTo(-hw, 0);
  hole.lineTo(hw, 0);
  hole.lineTo(hw, springY);
  hole.quadraticCurveTo(hw * 0.86, innerH * 0.88, 0, innerH);
  hole.quadraticCurveTo(-hw * 0.86, innerH * 0.88, -hw, springY);
  hole.closePath();
  outer.holes.push(hole);

  const geom = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

function createPointedWindowShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const springY = h * 0.6;
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, springY);
  s.quadraticCurveTo(hw * 0.85, h * 0.88, 0, h);
  s.quadraticCurveTo(-hw * 0.85, h * 0.88, -hw, springY);
  s.closePath();
  return s;
}

/**
 * Builds a Victorian wrought-iron streetlamp (standing single, double-headed, or wall-mounted)
 * emitting warm amber glow + volumetric halo sprite, and registers its dynamic light anchor.
 */
export function buildStreetLamp(
  mats: MaterialPalette,
  tex: TextureLibrary,
  props: AnimatedWorldProps,
  x: number,
  y: number,
  z: number,
  variant: 'single' | 'double' | 'wall' | 'emerald' = 'single'
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const isEmerald = variant === 'emerald';
  const lightCol = new THREE.Color(isEmerald ? '#55ffd8' : '#ffbf69');
  const glassMat = new THREE.MeshStandardMaterial({
    color: isEmerald ? '#a8ffee' : '#fff3d4',
    emissive: isEmerald ? '#42e8be' : '#ffbb5c',
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });

  const makeLanternHead = (lx: number, ly: number, lz: number, scale = 1.0) => {
    const head = new THREE.Group();
    head.position.set(lx, ly, lz);
    head.scale.setScalar(scale);

    // Lantern glass body (tapered hexagonal prism)
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.56, 6), glassMat);
    head.add(glass);

    // Iron cap & spire finial
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 6), mats.wroughtIron);
    cap.position.y = 0.4;
    head.add(cap);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.2, 6), mats.wroughtIron);
    finial.position.y = 0.6;
    head.add(finial);
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.12, 6), mats.wroughtIron);
    baseRing.position.y = -0.32;
    head.add(baseRing);

    // Volumetric warm amber halo sprite
    const haloMat = new THREE.SpriteMaterial({
      map: tex.softGlowMap,
      color: isEmerald ? '#4ef2c8' : '#ffbe66',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(3.2, 3.2, 1);
    head.add(halo);

    g.add(head);

    props.lampAnchors.push({
      position: new THREE.Vector3(x + lx, y + ly, z + lz),
      color: lightCol,
      baseIntensity: variant === 'double' ? 9.5 : 8.0,
      distance: 14,
      haloSprite: halo,
      glassMat,
    });
  };

  if (variant === 'wall') {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.16), mats.wroughtIron);
    g.add(bracket);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.65), mats.wroughtIron);
    arm.position.set(0, 0.22, 0.3);
    g.add(arm);
    makeLanternHead(0, -0.02, 0.58, 0.92);
  } else {
    // Tall fluted iron lamppost
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.9, 8), mats.wroughtIron);
    base.position.y = 0.45;
    g.add(base);

    const poleH = variant === 'double' ? 4.4 : 4.65;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.12, poleH, 8), mats.wroughtIron);
    pole.position.y = 0.8 + poleH * 0.5;
    g.add(pole);

    if (variant === 'double') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.08), mats.wroughtIron);
      bar.position.y = poleH + 0.55;
      g.add(bar);
      makeLanternHead(-0.72, poleH + 0.88, 0, 1.02);
      makeLanternHead(0.72, poleH + 0.88, 0, 1.02);
    } else {
      makeLanternHead(0, poleH + 1.05, 0, 1.08);
    }
  }

  return g;
}

/**
 * Builds the iconic Ornate Gothic Verdigris-Copper Gazebo with illuminated 3-tier fountain
 * directly inspired by Reference Screenshot #2!
 */
export function buildCopperFountainGazebo(
  mats: MaterialPalette,
  tex: TextureLibrary,
  props: AnimatedWorldProps,
  x: number,
  y: number,
  z: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const radius = 3.85;
  const sides = 8;

  // Stepped octagonal carved stone plinth
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.65, radius + 0.85, 0.36, sides), mats.warmStone);
  base1.position.y = 0.18;
  base1.receiveShadow = true;
  g.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.32, radius + 0.45, 0.32, sides), mats.warmStone);
  base2.position.y = 0.52;
  base2.receiveShadow = true;
  g.add(base2);

  // 8 Fluted columns + pointed Gothic stone arches + decorative pinnacles
  const colH = 4.6;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.cos(a) * radius;
    const cz = Math.sin(a) * radius;

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, colH, 10), mats.warmStone);
    col.position.set(cx, 0.68 + colH / 2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    // Column pedestal & capital
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.55, 0.68), mats.warmStone);
    ped.position.set(cx, 0.95, cz);
    ped.rotation.y = -a;
    g.add(ped);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.7), mats.warmStone);
    cap.position.set(cx, 0.68 + colH + 0.14, cz);
    cap.rotation.y = -a;
    g.add(cap);

    // Gothic spire pinnacle atop each column
    const pinnacle = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.35, 6), mats.warmStone);
    pinnacle.position.set(cx, 0.68 + colH + 0.95, cz);
    g.add(pinnacle);

    // Pointed gable beam spanning to next column
    const nextA = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 8;
    const nx = Math.cos(nextA) * radius;
    const nz = Math.sin(nextA) * radius;
    const midX = (cx + nx) * 0.5;
    const midZ = (cz + nz) * 0.5;
    const span = Math.hypot(nx - cx, nz - cz);
    const yaw = Math.atan2(nx - cx, nz - cz);

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-span / 2, 0);
    gableShape.lineTo(span / 2, 0);
    gableShape.lineTo(span / 2, 0.7);
    gableShape.lineTo(0, 1.65);
    gableShape.lineTo(-span / 2, 0.7);
    gableShape.closePath();

    const archHole = new THREE.Path();
    archHole.moveTo(-span * 0.42, 0);
    archHole.lineTo(span * 0.42, 0);
    archHole.quadraticCurveTo(span * 0.35, 0.65, 0, 1.05);
    archHole.quadraticCurveTo(-span * 0.35, 0.65, -span * 0.42, 0);
    gableShape.holes.push(archHole);

    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.38, bevelEnabled: false });
    gableGeo.translate(0, 0, -0.19);
    const gableMesh = new THREE.Mesh(gableGeo, mats.warmStone);
    gableMesh.position.set(midX, 0.68 + colH - 0.15, midZ);
    gableMesh.rotation.y = yaw + Math.PI / 2;
    g.add(gableMesh);
  }

  // Oxidized verdigris-green scalloped copper dome!
  const domeGeo = new THREE.SphereGeometry(radius * 0.98, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const dome = new THREE.Mesh(domeGeo, mats.verdigrisCopper);
  dome.position.y = 0.68 + colH + 0.55;
  dome.scale.set(1, 0.88, 1);
  dome.castShadow = true;
  g.add(dome);

  // Aged bronze cupola ribs & spire finial
  const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 0.6, 8), mats.agedBronze);
  finialBase.position.y = 0.68 + colH + radius * 0.86 + 0.55;
  g.add(finialBase);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.8, 8), mats.agedBronze);
  spire.position.y = finialBase.position.y + 1.2;
  g.add(spire);

  // Illuminated 3-tiered Gothic water fountain at center of gazebo
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 1.85, 0.72, 12), mats.warmStone);
  fBase.position.y = 1.04;
  g.add(fBase);
  const fPool = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.92, 0.12, 12), mats.fountainWater);
  fPool.position.y = 1.38;
  g.add(fPool);

  const fStem1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.48, 1.45, 10), mats.warmStone);
  fStem1.position.y = 2.05;
  g.add(fStem1);
  const fBowl1 = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 0.52, 0.42, 12), mats.warmStone);
  fBowl1.position.y = 2.68;
  g.add(fBowl1);

  const fStem2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.1, 10), mats.warmStone);
  fStem2.position.y = 3.35;
  g.add(fStem2);
  const fBowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.3, 0.3, 12), mats.warmStone);
  fBowl2.position.y = 3.9;
  g.add(fBowl2);

  // Translucent falling water curtains from tiers
  const stream1 = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.48, 1.32, 14, 1, true), mats.fountainWater);
  stream1.position.y = 2.02;
  g.add(stream1);
  props.fountainStreams.push(stream1);

  const stream2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 1.15, 12, 1, true), mats.fountainWater);
  stream2.position.y = 3.3;
  g.add(stream2);
  props.fountainStreams.push(stream2);

  // Warm interior hanging lantern glowing softly inside gazebo
  const innerLamp = buildStreetLamp(mats, tex, props, x, y + 4.9, z, 'wall');
  innerLamp.position.set(0, 4.9, -0.5);
  g.add(innerLamp);

  return g;
}

/**
 * Builds the Grand Arched Gothic Stone Bridge following the EXACT collision height curve!
 * Directly inspired by Reference Screenshot #2!
 */
export function buildArchedStoneBridge(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const segments = 36;
  const span = BRIDGE_END_X - BRIDGE_START_X;
  const segW = span / segments;
  const deckDepth = 5.4;

  // Smooth continuous curved stone bridge arch spandrel (ExtrudeGeometry matching getBridgeArchY!)
  const archShape = new THREE.Shape();
  archShape.moveTo(BRIDGE_START_X, BRIDGE_BASE_Y - 2.6);
  for (let i = 0; i <= segments; i++) {
    const x = BRIDGE_START_X + (i / segments) * span;
    archShape.lineTo(x, getBridgeArchY(x) - 0.12);
  }
  archShape.lineTo(BRIDGE_END_X, BRIDGE_BASE_Y - 2.6);
  // Smooth curved arch soffit underside from East back to West
  const archBaseY = BRIDGE_BASE_Y - 2.55;
  const archPeakY = BRIDGE_BASE_Y + 2.45;
  for (let i = segments; i >= 0; i--) {
    const t = i / segments;
    const x = BRIDGE_START_X + t * span;
    const soffitArch = Math.pow(Math.sin(t * Math.PI), 1.15);
    const y = archBaseY + soffitArch * (archPeakY - archBaseY);
    archShape.lineTo(x, y);
  }
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: deckDepth - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  archGeo.translate(0, 0, -(deckDepth - 0.16) / 2);
  const archMesh = new THREE.Mesh(archGeo, mats.warmStone);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  g.add(archMesh);

  // Carved stone steps & low parapets curving seamlessly along top deck
  for (let i = 0; i < segments; i++) {
    const x0 = BRIDGE_START_X + i * segW;
    const x1 = x0 + segW;
    const xm = (x0 + x1) * 0.5;
    const y0 = getBridgeArchY(x0);
    const y1 = getBridgeArchY(x1);
    const ym = (y0 + y1) * 0.5;
    const slope = Math.atan2(y1 - y0, segW);

    const step = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.06, 0.24, deckDepth), mats.warmStone);
    step.position.set(xm, ym - 0.12, 0);
    step.rotation.z = slope;
    step.receiveShadow = true;
    g.add(step);

    const backParapet = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.08, 0.92, 0.4), mats.warmStone);
    backParapet.position.set(xm, ym + 0.44, -deckDepth * 0.5 + 0.24);
    backParapet.rotation.z = slope;
    g.add(backParapet);

    const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.08, 0.34, 0.32), mats.warmStone);
    frontCurb.position.set(xm, ym + 0.14, deckDepth * 0.5 - 0.2);
    frontCurb.rotation.z = slope;
    g.add(frontCurb);
  }

  // Bridge stone abutment piers descending deep into canal
  for (const px of [BRIDGE_START_X + 0.4, BRIDGE_END_X - 0.4]) {
    for (const pz of [-deckDepth * 0.5 + 0.25, deckDepth * 0.5 - 0.25]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.6, 1.1), mats.warmStone);
      pier.position.set(px, BRIDGE_BASE_Y - 1.1, pz);
      g.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 1.35), mats.warmStone);
      cap.position.set(px, BRIDGE_BASE_Y + 1.15, pz);
      g.add(cap);
    }
  }

  return g;
}

/**
 * Builds the towering Sanctum Cathedral Facade with pointed-arch double doors,
 * Gothic tracery tympanum, fluted stone pillars, glowing sapphire-and-violet stained glass lancets,
 * and wrought-iron wall lanterns — directly inspired by Reference Screenshot #1!
 */
export function buildSanctumCathedralFacade(
  mats: MaterialPalette,
  tex: TextureLibrary,
  props: AnimatedWorldProps,
  centerX: number,
  baseY: number,
  zPos: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(centerX, baseY, zPos);

  // Main monumental limestone facade wall
  const wallW = 28;
  const wallH = 22;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH, 3.2), mats.warmStone);
  wall.position.set(0, wallH / 2, -1.6);
  wall.receiveShadow = true;
  g.add(wall);

  // Recessed central pointed-arch cathedral portal (3 nested stepped Gothic archivolts!)
  const archSpecs = [
    { ow: 11.4, oh: 13.8, iw: 9.2, ih: 11.4, d: 0.9, z: 0.65 },
    { ow: 9.6, oh: 12.2, iw: 7.4, ih: 9.8, d: 0.8, z: 0.1 },
    { ow: 7.8, oh: 10.6, iw: 5.8, ih: 8.4, d: 0.7, z: -0.35 },
  ];
  for (const a of archSpecs) {
    const frameGeo = createPointedArchFrameGeometry(a.ow, a.oh, a.iw, a.ih, a.d);
    const frameMesh = new THREE.Mesh(frameGeo, mats.warmStone);
    frameMesh.position.set(0, 0, a.z);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    g.add(frameMesh);
  }

  // Grand double slate-blue iron-bound Cathedral Doors
  const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.8, 0.32), mats.cathedralDoor);
  door.position.set(0, 2.9, -0.45);
  g.add(door);

  // Carved stone lintel & Gothic tracery tympanum above the doors
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.55, 0.72), mats.warmStone);
  lintel.position.set(0, 5.85, -0.2);
  g.add(lintel);

  // Rose-tracery trefoil rings inside the pointed tympanum
  for (const rx of [-1.25, 0, 1.25]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.11, 8, 18), mats.warmStone);
    ring.position.set(rx, rx === 0 ? 7.35 : 6.75, -0.1);
    g.add(ring);
  }

  // Towering flanking fluted stone columns
  for (const cx of [-6.0, -4.7, 4.7, 6.0, -12.8, 12.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 14.5, 12), mats.warmStone);
    col.position.set(cx, 7.25, 0.85);
    col.castShadow = true;
    g.add(col);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.1, 1.25), mats.warmStone);
    ped.position.set(cx, 0.55, 0.85);
    g.add(ped);
  }

  // Brilliant Glowing Blue-and-Violet Stained-Glass Lancet Windows (flanking left & right!)
  const winShape = createPointedWindowShape(3.5, 7.4);
  const winGeo = new THREE.ShapeGeometry(winShape);
  // Normalize UVs cleanly onto 0..1 so diamond-quarry stained glass maps crisply!
  const posAttr = winGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    uvArr[i * 2] = (vx + 1.75) / 3.5;
    uvArr[i * 2 + 1] = vy / 7.4;
  }
  winGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

  for (const wx of [-9.1, 9.1]) {
    const winMesh = new THREE.Mesh(winGeo, mats.stainedGlass);
    winMesh.position.set(wx, 1.65, 0.08);
    g.add(winMesh);

    const winFrameGeo = createPointedArchFrameGeometry(4.5, 8.2, 3.45, 7.35, 0.65);
    const winFrame = new THREE.Mesh(winFrameGeo, mats.warmStone);
    winFrame.position.set(wx, 1.55, 0.26);
    g.add(winFrame);

    // Subtle cool sapphire light glow halo on window
    const glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.softGlowMap,
        color: '#5a88ff',
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glowSprite.position.set(wx, 5.2, 0.65);
    glowSprite.scale.set(6.5, 9.0, 1);
    g.add(glowSprite);
  }
  props.stainedGlassMats.push(mats.stainedGlass);

  // Upper central Gothic Rose Window & twin spires rising into the sky
  const roseBg = new THREE.Mesh(new THREE.CircleGeometry(2.5, 24), mats.stainedGlass);
  roseBg.position.set(0, 16.5, 0.1);
  g.add(roseBg);
  const roseRing = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.32, 10, 24), mats.warmStone);
  roseRing.position.set(0, 16.5, 0.25);
  g.add(roseRing);

  for (const sx of [-11.5, 11.5]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 14, 4.8), mats.warmStone);
    tower.position.set(sx, 20, -1.2);
    g.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 11, 4), mats.slateRoof);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(sx, 32.5, -1.2);
    g.add(spire);
  }

  // Twin wrought-iron wall-mounted lanterns right beside the Cathedral arch (matching Screenshot #1!)
  for (const lx of [-5.25, 5.25]) {
    const lantern = buildStreetLamp(mats, tex, props, centerX + lx, baseY + 5.15, zPos + 1.05, 'wall');
    lantern.position.set(lx, 5.15, 1.05);
    g.add(lantern);
  }

  // Broad multi-tiered stone steps apron
  for (let s = 0; s < 3; s++) {
    const stepW = 14 + s * 2.2;
    const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, 0.16, 1.8 + s * 0.8), mats.warmStone);
    step.position.set(0, -0.08 - s * 0.15, 1.4 + s * 0.4);
    step.receiveShadow = true;
    g.add(step);
  }

  return g;
}

/**
 * Builds a lush painterly Crimson Autumn Maple Tree (or dark Gothic cypress/maple)
 * with sculpted organic trunk, spreading boughs, and dense multi-plane leaf canopies.
 */
export function buildMapleTree(
  mats: MaterialPalette,
  props: AnimatedWorldProps,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  crimson = true,
  seed = 1
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  // Main gnarled trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 4.6, 8), mats.bark);
  trunk.position.y = 2.3;
  trunk.rotation.z = ((seed % 5) - 2) * 0.04;
  trunk.castShadow = true;
  g.add(trunk);

  // Diverging primary limbs
  const limbAngles = [-0.62, 0.54, -0.25, 0.35];
  const canopyGroup = new THREE.Group();
  canopyGroup.position.y = 4.4;
  g.add(canopyGroup);

  const leafMat = crimson ? mats.crimsonFoliage : mats.darkFoliage;
  const clusterGeo = new THREE.PlaneGeometry(3.4, 3.4);

  for (let i = 0; i < limbAngles.length; i++) {
    const a = limbAngles[i];
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 2.8, 6), mats.bark);
    limb.position.set(Math.sin(a) * 1.1, 0.8 + (i % 2) * 0.5, (i % 2 === 0 ? 0.35 : -0.35));
    limb.rotation.z = -a;
    canopyGroup.add(limb);
  }

  // Layered intersecting foliage cards so the crown looks lush, volumetric, and painterly from 2.5D!
  const offsets: [number, number, number, number][] = [
    [0, 1.8, 0.2, 1.35],
    [-1.9, 1.2, 0.5, 1.18],
    [1.9, 1.35, 0.4, 1.22],
    [-1.1, 2.7, -0.4, 1.12],
    [1.2, 2.5, -0.3, 1.15],
    [0, 3.3, 0.0, 1.05],
    [-2.5, 0.5, 0.8, 0.92],
    [2.5, 0.7, 0.7, 0.96],
    [0.2, 0.8, 1.1, 0.95],
  ];

  for (let i = 0; i < offsets.length; i++) {
    const [ox, oy, oz, sc] = offsets[i];
    const card = new THREE.Mesh(clusterGeo, leafMat);
    card.position.set(ox, oy, oz);
    card.scale.setScalar(sc);
    card.rotation.set(
      (((seed + i * 7) % 10) - 5) * 0.06,
      (((seed + i * 11) % 10) - 5) * 0.09,
      ((seed + i * 3) % 12) * 0.5
    );
    canopyGroup.add(card);
  }

  props.swayingTrees.push({ obj: canopyGroup, phase: seed * 1.3, amp: 0.028 });
  return g;
}

/**
 * Builds a Victorian wooden park bench with wrought-iron scroll legs (great for midground & foreground parallax!).
 */
export function buildParkBench(mats: MaterialPalette, x: number, y: number, z: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  // Slatted timber seat & backrest
  for (let i = 0; i < 3; i++) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.07, 0.18), mats.darkWood);
    seat.position.set(0, 0.56, -0.2 + i * 0.2);
    g.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.06), mats.darkWood);
    back.position.set(0, 0.85 + i * 0.19, -0.32 - i * 0.03);
    back.rotation.x = -0.14;
    g.add(back);
  }

  // Wrought-iron end frames
  for (const lx of [-1.22, 1.22]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), mats.wroughtIron);
    legF.position.set(lx, 0.31, 0.24);
    g.add(legF);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, 0.08), mats.wroughtIron);
    legB.position.set(lx, 0.61, -0.32);
    g.add(legB);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.62), mats.wroughtIron);
    arm.position.set(lx, 0.78, -0.02);
    g.add(arm);
  }

  return g;
}

/**
 * Builds a cluster of foreground dark hedges and luminous white Calla Lilies (matching Screenshot #1 foreground!).
 */
export function buildCallaLilyPatch(mats: MaterialPalette, x: number, y: number, z: number, width = 3.2): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Dark clipped foliage clusters
  const bushGeo = new THREE.PlaneGeometry(1.6, 1.3);
  const bushCount = Math.max(3, Math.floor(width * 1.4));
  for (let i = 0; i < bushCount; i++) {
    const bx = -width * 0.5 + (i / (bushCount - 1)) * width;
    const bush = new THREE.Mesh(bushGeo, mats.darkFoliage);
    bush.position.set(bx, 0.52, (i % 2) * 0.25);
    bush.rotation.y = ((i % 3) - 1) * 0.22;
    g.add(bush);
  }

  // White calla lily trumpets peeking out
  const stemGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.75, 5);
  const spatheGeo = new THREE.ConeGeometry(0.11, 0.28, 7, 1, true);
  for (let i = 0; i < 6; i++) {
    const lx = -width * 0.4 + (i / 5) * width * 0.85;
    const stem = new THREE.Mesh(stemGeo, mats.darkFoliage);
    stem.position.set(lx, 0.45 + (i % 2) * 0.14, 0.32);
    stem.rotation.z = ((i % 3) - 1) * 0.18;
    g.add(stem);

    const flower = new THREE.Mesh(spatheGeo, mats.lilyPetal);
    flower.position.set(lx + ((i % 3) - 1) * 0.07, 0.85 + (i % 2) * 0.14, 0.36);
    flower.rotation.set(0.35, i * 0.9, Math.PI + ((i % 3) - 1) * 0.22);
    g.add(flower);
  }

  return g;
}

/**
 * Builds a tall Victorian/Gothic coastal townhouse with steep pitched slate roof, chimneys,
 * arched stone doorway, and glowing amber mullioned windows.
 */
export function buildGothicTownhouse(
  mats: MaterialPalette,
  props: AnimatedWorldProps,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth = 5.5,
  useDarkStone = false
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const wallMat = useDarkStone ? mats.darkStone : mats.warmStone;
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  body.position.set(0, height / 2, -depth / 2);
  body.receiveShadow = true;
  g.add(body);

  // Steep pitched Gothic gable roof
  const roofH = 3.8 + width * 0.25;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-width * 0.54, 0);
  roofShape.lineTo(width * 0.54, 0);
  roofShape.lineTo(0, roofH);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: depth + 0.5, bevelEnabled: false });
  roofGeo.translate(0, 0, -(depth + 0.5) / 2);
  const roof = new THREE.Mesh(roofGeo, mats.slateRoof);
  roof.position.set(0, height, -depth / 2);
  g.add(roof);

  // Chimney stack
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.8, 0.9), mats.darkStone);
  chimney.position.set(width * 0.24, height + roofH * 0.65, -depth * 0.4);
  g.add(chimney);

  // Cornice ledges
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.32, 0.5), mats.warmStone);
  cornice.position.set(0, height - 0.1, 0.1);
  g.add(cornice);

  // Glowing mullioned Victorian windows across floors
  const floors = Math.max(2, Math.floor(height / 3.8));
  const cols = Math.max(2, Math.floor(width / 3.0));
  for (let f = 1; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const wx = -width * 0.34 + (cols > 1 ? (c / (cols - 1)) * width * 0.68 : 0);
      const wy = 2.6 + f * 3.3;
      if (wy > height - 1.4) continue;

      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.05), mats.warmWindow);
      win.position.set(wx, wy, 0.06);
      g.add(win);

      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.34), mats.warmStone);
      sill.position.set(wx, wy - 1.08, 0.12);
      g.add(sill);
    }
  }
  props.warmWindowMats.push(mats.warmWindow);

  // Recessed arched ground doorway
  const doorArch = createPointedArchFrameGeometry(2.6, 3.6, 1.85, 3.0, 0.42);
  const doorFrame = new THREE.Mesh(doorArch, mats.warmStone);
  doorFrame.position.set(0, 0, 0.12);
  g.add(doorFrame);

  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.9, 0.18), mats.darkWood);
  doorPanel.position.set(0, 1.45, -0.05);
  g.add(doorPanel);

  return g;
}

/**
 * Builds the towering Rusted Bell Tower with animated giant rain-driven wooden waterwheel
 * and suspended oxidized Bronze Fogbell (Act III landmark!).
 */
export function buildRustedBellTower(
  mats: MaterialPalette,
  tex: TextureLibrary,
  props: AnimatedWorldProps,
  x: number,
  y: number,
  z: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Lower stone shaft
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(9.6, 15.5, 7.6), mats.darkStone);
  shaft.position.set(0, 7.75, -3.8);
  shaft.receiveShadow = true;
  g.add(shaft);

  // Corner buttresses
  for (const bx of [-4.9, 4.9]) {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.3, 14.2, 1.8), mats.warmStone);
    buttress.position.set(bx, 7.1, -0.3);
    g.add(buttress);
  }

  // Open Belfry Chamber (y = 15.5 .. 22.0) with 4 stone corner piers so the giant Bronze Bell is visible!
  for (const px of [-3.9, 3.9]) {
    for (const pz of [-0.9, -6.7]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.8, 1.4), mats.warmStone);
      pier.position.set(px, 18.8, pz);
      g.add(pier);
    }
  }

  // Belfry pointed spire roof (oxidized copper + slate)
  const belfryRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 8.5, 4), mats.verdigrisCopper);
  belfryRoof.rotation.y = Math.PI / 4;
  belfryRoof.position.set(0, 26.2, -3.8);
  g.add(belfryRoof);

  // Crossbeam & Giant Suspended Bronze Fogbell (gently tolls/sways!)
  const beam = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.55, 0.65), mats.darkWood);
  beam.position.set(0, 21.3, -3.5);
  g.add(beam);

  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 21.1, -3.5);
  g.add(bellPivot);

  const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 2.05, 2.9, 16), mats.agedBronze);
  bellBody.position.y = -2.1;
  bellPivot.add(bellBody);
  const bellLip = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.22, 8, 20), mats.agedBronze);
  bellLip.rotation.x = Math.PI / 2;
  bellLip.position.y = -3.5;
  bellPivot.add(bellLip);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), mats.wroughtIron);
  clapper.position.y = -3.65;
  bellPivot.add(clapper);
  props.fogbellPivot = bellPivot;

  // Giant Rain-Driven Wooden Waterwheel mounted on the left face of the Bell Tower!
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(-5.2, 6.2, -1.2);
  g.add(wheelGroup);

  const rim1 = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.24, 8, 24), mats.darkWood);
  rim1.position.z = 0.45;
  wheelGroup.add(rim1);
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.24, 8, 24), mats.darkWood);
  rim2.position.z = -0.45;
  wheelGroup.add(rim2);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 10), mats.wroughtIron);
  hub.rotation.x = Math.PI / 2;
  wheelGroup.add(hub);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7.2, 0.16), mats.darkWood);
    spoke.rotation.z = a;
    wheelGroup.add(spoke);

    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 1.15), mats.darkWood);
    paddle.position.set(Math.cos(a) * 3.75, Math.sin(a) * 3.75, 0);
    paddle.rotation.z = a + Math.PI / 2;
    wheelGroup.add(paddle);
  }
  props.waterwheel = wheelGroup;

  // Warm belfry beacon lantern
  const belfryLamp = buildStreetLamp(mats, tex, props, x, y + 17.6, z - 2.2, 'wall');
  belfryLamp.position.set(0, 17.6, -2.2);
  g.add(belfryLamp);

  return g;
}
