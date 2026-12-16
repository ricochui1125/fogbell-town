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
  interiorMarble: THREE.MeshStandardMaterial;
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
  velvetCrimson: THREE.MeshStandardMaterial;
}

function cloneRepeat(tex: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture {
  const t = tex.clone();
  t.needsUpdate = true;
  t.repeat.set(rx, ry);
  return t;
}

export function createMaterialPalette(tex: TextureLibrary): MaterialPalette {
  const cobbleMap = cloneRepeat(tex.wetCobble.map, 14, 2.5);
  const cobbleNormal = cloneRepeat(tex.wetCobble.normalMap, 14, 2.5);
  const cobbleRough = cloneRepeat(tex.wetCobble.roughnessMap, 14, 2.5);

  const marbleMap = cloneRepeat(tex.interiorMarble.map, 10, 3);
  const marbleNormal = cloneRepeat(tex.interiorMarble.normalMap, 10, 3);
  const marbleRough = cloneRepeat(tex.interiorMarble.roughnessMap, 10, 3);

  return {
    warmStone: new THREE.MeshStandardMaterial({
      map: tex.warmStone.map,
      normalMap: tex.warmStone.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: tex.warmStone.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.65,
    }),
    darkStone: new THREE.MeshStandardMaterial({
      map: tex.darkStone.map,
      normalMap: tex.darkStone.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: tex.darkStone.roughnessMap,
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 0.72,
    }),
    // Wet reflective cobblestones: roughnessMap drives 0.10 mirror puddles vs 0.78 damp stone!
    cobble: new THREE.MeshStandardMaterial({
      map: cobbleMap,
      normalMap: cobbleNormal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: cobbleRough,
      roughness: 1.0, // multiplied directly by roughnessMap (0.08 puddles -> 0.78 stones)
      metalness: 0.22,
      envMapIntensity: 1.65,
    }),
    interiorMarble: new THREE.MeshStandardMaterial({
      map: marbleMap,
      normalMap: marbleNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: marbleRough,
      roughness: 0.85,
      metalness: 0.14,
      envMapIntensity: 1.35,
    }),
    verdigrisCopper: new THREE.MeshStandardMaterial({
      map: tex.verdigrisCopper.map,
      normalMap: tex.verdigrisCopper.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: tex.verdigrisCopper.roughnessMap,
      roughness: 0.78,
      metalness: 0.56,
      envMapIntensity: 1.3,
    }),
    agedBronze: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#a48554'),
      roughness: 0.34,
      metalness: 0.82,
      envMapIntensity: 1.4,
    }),
    wroughtIron: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#191f28'),
      roughness: 0.42,
      metalness: 0.78,
      envMapIntensity: 1.1,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      map: tex.woodPlank.map,
      normalMap: tex.woodPlank.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: tex.woodPlank.roughnessMap,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.6,
    }),
    slateRoof: new THREE.MeshStandardMaterial({
      map: tex.slateRoof.map,
      normalMap: tex.slateRoof.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: tex.slateRoof.roughnessMap,
      roughness: 0.76,
      metalness: 0.22,
      envMapIntensity: 1.05,
    }),
    cathedralDoor: new THREE.MeshStandardMaterial({
      map: tex.cathedralDoor.map,
      normalMap: tex.cathedralDoor.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: tex.cathedralDoor.roughnessMap,
      color: new THREE.Color('#c9b3a3'),
      roughness: 0.9,
      metalness: 0.14,
      envMapIntensity: 0.35,
    }),
    stainedGlass: new THREE.MeshStandardMaterial({
      map: tex.stainedGlass.map,
      emissiveMap: tex.stainedGlass.emissiveMap,
      normalMap: tex.stainedGlass.normalMap,
      roughnessMap: tex.stainedGlass.roughnessMap,
      emissive: new THREE.Color('#80aeff'),
      emissiveIntensity: 1.45,
      roughness: 0.24,
      metalness: 0.08,
    }),
    warmWindow: new THREE.MeshStandardMaterial({
      map: tex.warmWindowMap,
      emissiveMap: tex.warmWindowMap,
      emissive: new THREE.Color('#ffbe64'),
      emissiveIntensity: 1.0,
      roughness: 0.25,
    }),
    bark: new THREE.MeshStandardMaterial({
      map: tex.barkMap,
      roughness: 0.92,
      metalness: 0.02,
    }),
    crimsonFoliage: new THREE.MeshStandardMaterial({
      map: tex.foliageClusterMap,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.82,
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
      roughness: 0.1,
      metalness: 0.15,
      side: THREE.DoubleSide,
    }),
    velvetCrimson: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4a1420'),
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  };
}

export function createPointedArchFrameGeometry(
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
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

export function createPointedWindowShape(w: number, h: number): THREE.Shape {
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
    emissiveIntensity: 2.7,
    roughness: 0.14,
  });

  const makeLanternHead = (lx: number, ly: number, lz: number, scale = 1.0) => {
    const head = new THREE.Group();
    head.position.set(lx, ly, lz);
    head.scale.setScalar(scale);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.56, 6), glassMat);
    head.add(glass);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 6), mats.wroughtIron);
    cap.position.y = 0.4;
    head.add(cap);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.2, 6), mats.wroughtIron);
    finial.position.y = 0.6;
    head.add(finial);
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.12, 6), mats.wroughtIron);
    baseRing.position.y = -0.32;
    head.add(baseRing);

    const haloMat = new THREE.SpriteMaterial({
      map: tex.softGlowMap,
      color: isEmerald ? '#4ef2c8' : '#ffbe66',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(3.4, 3.4, 1);
    head.add(halo);

    g.add(head);

    props.lampAnchors.push({
      position: new THREE.Vector3(x + lx, y + ly, z + lz),
      color: lightCol,
      baseIntensity: variant === 'double' ? 10.5 : 8.8,
      distance: 15,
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

  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.65, radius + 0.85, 0.36, sides), mats.warmStone);
  base1.position.y = 0.18;
  base1.receiveShadow = true;
  g.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.32, radius + 0.45, 0.32, sides), mats.warmStone);
  base2.position.y = 0.52;
  base2.receiveShadow = true;
  g.add(base2);

  const colH = 4.6;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.cos(a) * radius;
    const cz = Math.sin(a) * radius;

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, colH, 12), mats.warmStone);
    col.position.set(cx, 0.68 + colH / 2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.55, 0.68), mats.warmStone);
    ped.position.set(cx, 0.95, cz);
    ped.rotation.y = -a;
    g.add(ped);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.7), mats.warmStone);
    cap.position.set(cx, 0.68 + colH + 0.14, cz);
    cap.rotation.y = -a;
    g.add(cap);

    const pinnacle = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.35, 6), mats.warmStone);
    pinnacle.position.set(cx, 0.68 + colH + 0.95, cz);
    g.add(pinnacle);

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

  const domeGeo = new THREE.SphereGeometry(radius * 0.98, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const dome = new THREE.Mesh(domeGeo, mats.verdigrisCopper);
  dome.position.y = 0.68 + colH + 0.55;
  dome.scale.set(1, 0.88, 1);
  dome.castShadow = true;
  g.add(dome);

  const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 0.6, 8), mats.agedBronze);
  finialBase.position.y = 0.68 + colH + radius * 0.86 + 0.55;
  g.add(finialBase);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.8, 8), mats.agedBronze);
  spire.position.y = finialBase.position.y + 1.2;
  g.add(spire);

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

  const stream1 = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.48, 1.32, 14, 1, true), mats.fountainWater);
  stream1.position.y = 2.02;
  g.add(stream1);
  props.fountainStreams.push(stream1);

  const stream2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 1.15, 12, 1, true), mats.fountainWater);
  stream2.position.y = 3.3;
  g.add(stream2);
  props.fountainStreams.push(stream2);

  const innerLamp = buildStreetLamp(mats, tex, props, x, y + 4.9, z, 'wall');
  innerLamp.position.set(0, 4.9, -0.5);
  g.add(innerLamp);

  return g;
}

export function buildArchedStoneBridge(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const segments = 36;
  const span = BRIDGE_END_X - BRIDGE_START_X;
  const segW = span / segments;
  const deckDepth = 5.4;

  const archShape = new THREE.Shape();
  archShape.moveTo(BRIDGE_START_X, BRIDGE_BASE_Y - 2.6);
  for (let i = 0; i <= segments; i++) {
    const x = BRIDGE_START_X + (i / segments) * span;
    archShape.lineTo(x, getBridgeArchY(x) - 0.12);
  }
  archShape.lineTo(BRIDGE_END_X, BRIDGE_BASE_Y - 2.6);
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

  const wallW = 28;
  const wallH = 22;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH, 3.2), mats.warmStone);
  wall.position.set(0, wallH / 2, -1.6);
  wall.receiveShadow = true;
  g.add(wall);

  // Carved horizontal Gothic cornices breaking up the facade height
  for (const cy of [10.4, 14.2, 21.8]) {
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(wallW + 0.8, 0.48, 0.95), mats.warmStone);
    cornice.position.set(0, cy, 0.25);
    g.add(cornice);
  }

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

  // Carved recessed oak double cathedral doors (enterable with `F`!)
  const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.8, 0.34), mats.cathedralDoor);
  door.position.set(0, 2.9, -0.45);
  g.add(door);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.55, 0.72), mats.warmStone);
  lintel.position.set(0, 5.85, -0.2);
  g.add(lintel);

  for (const rx of [-1.25, 0, 1.25]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.11, 8, 18), mats.warmStone);
    ring.position.set(rx, rx === 0 ? 7.35 : 6.75, -0.1);
    g.add(ring);
  }

  for (const cx of [-6.0, -4.7, 4.7, 6.0, -12.8, 12.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 14.5, 14), mats.warmStone);
    col.position.set(cx, 7.25, 0.85);
    col.castShadow = true;
    g.add(col);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.1, 1.25), mats.warmStone);
    ped.position.set(cx, 0.55, 0.85);
    g.add(ped);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 1.3), mats.warmStone);
    cap.position.set(cx, 14.5, 0.85);
    g.add(cap);
  }

  // Glowing Leaded Blue-and-Violet Stained Glass Lancet Windows casting sapphire light onto wet cobblestones!
  const winShape = createPointedWindowShape(3.5, 7.4);
  const winGeo = new THREE.ShapeGeometry(winShape);
  const posAttr = winGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    uvArr[i * 2] = (posAttr.getX(i) + 1.75) / 3.5;
    uvArr[i * 2 + 1] = posAttr.getY(i) / 7.4;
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

    const glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.softGlowMap,
        color: '#648eff',
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glowSprite.position.set(wx, 5.2, 0.65);
    glowSprite.scale.set(6.8, 9.2, 1);
    g.add(glowSprite);

    // Register stained-glass sapphire-violet light anchor so wet plaza stones catch colored light spill!
    props.lampAnchors.push({
      position: new THREE.Vector3(centerX + wx, baseY + 3.6, zPos + 2.8),
      color: new THREE.Color('#6a95ff'),
      baseIntensity: 7.5,
      distance: 13,
      haloSprite: glowSprite,
      glassMat: mats.stainedGlass,
    });
  }
  props.stainedGlassMats.push(mats.stainedGlass);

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

  for (const lx of [-5.25, 5.25]) {
    const lantern = buildStreetLamp(mats, tex, props, centerX + lx, baseY + 5.15, zPos + 1.05, 'wall');
    lantern.position.set(lx, 5.15, 1.05);
    g.add(lantern);
  }

  for (let s = 0; s < 3; s++) {
    const stepW = 14 + s * 2.2;
    const step = new THREE.Mesh(new THREE.BoxGeometry(stepW, 0.16, 1.8 + s * 0.8), mats.warmStone);
    step.position.set(0, -0.08 - s * 0.15, 1.4 + s * 0.4);
    step.receiveShadow = true;
    g.add(step);
  }

  return g;
}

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

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 4.6, 8), mats.bark);
  trunk.position.y = 2.3;
  trunk.rotation.z = ((seed % 5) - 2) * 0.04;
  trunk.castShadow = true;
  g.add(trunk);

  const limbAngles = [-0.62, 0.54, -0.25, 0.35];
  const canopyGroup = new THREE.Group();
  canopyGroup.position.y = 4.4;
  g.add(canopyGroup);

  const leafMat = crimson ? mats.crimsonFoliage : mats.darkFoliage;
  const clusterGeo = new THREE.PlaneGeometry(3.4, 3.4);

  for (let i = 0; i < limbAngles.length; i++) {
    const a = limbAngles[i];
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 2.8, 6), mats.bark);
    limb.position.set(Math.sin(a) * 1.1, 0.8 + (i % 2) * 0.5, i % 2 === 0 ? 0.35 : -0.35);
    limb.rotation.z = -a;
    canopyGroup.add(limb);
  }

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

export function buildParkBench(mats: MaterialPalette, x: number, y: number, z: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  for (let i = 0; i < 3; i++) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.07, 0.18), mats.darkWood);
    seat.position.set(0, 0.56, -0.2 + i * 0.2);
    g.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.06), mats.darkWood);
    back.position.set(0, 0.85 + i * 0.19, -0.32 - i * 0.03);
    back.rotation.x = -0.14;
    g.add(back);
  }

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

export function buildCallaLilyPatch(mats: MaterialPalette, x: number, y: number, z: number, width = 3.2): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const bushGeo = new THREE.PlaneGeometry(1.6, 1.3);
  const bushCount = Math.max(3, Math.floor(width * 1.4));
  for (let i = 0; i < bushCount; i++) {
    const bx = -width * 0.5 + (i / (bushCount - 1)) * width;
    const bush = new THREE.Mesh(bushGeo, mats.darkFoliage);
    bush.position.set(bx, 0.52, (i % 2) * 0.25);
    bush.rotation.y = ((i % 3) - 1) * 0.22;
    g.add(bush);
  }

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

export function buildGothicTownhouse(
  mats: MaterialPalette,
  props: AnimatedWorldProps,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth = 5.5,
  useDarkStone = false,
  isEnterable = false
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const wallMat = useDarkStone ? mats.darkStone : mats.warmStone;
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  body.position.set(0, height / 2, -depth / 2);
  body.receiveShadow = true;
  g.add(body);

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

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.8, 0.9), mats.darkStone);
  chimney.position.set(width * 0.24, height + roofH * 0.65, -depth * 0.4);
  g.add(chimney);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.34, 0.55), mats.warmStone);
  cornice.position.set(0, height - 0.1, 0.1);
  g.add(cornice);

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

  const doorArch = createPointedArchFrameGeometry(2.6, 3.6, 1.85, 3.0, 0.42);
  const doorFrame = new THREE.Mesh(doorArch, mats.warmStone);
  doorFrame.position.set(0, 0, 0.12);
  g.add(doorFrame);

  const doorPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 2.9, 0.18),
    isEnterable ? mats.cathedralDoor : mats.darkWood
  );
  doorPanel.position.set(0, 1.45, -0.05);
  g.add(doorPanel);

  // Subtle warm threshold light above enterable tenement doors
  if (isEnterable) {
    const transom = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.42),
      new THREE.MeshBasicMaterial({ color: '#ffcf7d' })
    );
    transom.position.set(0, 3.12, 0.08);
    g.add(transom);
  }

  return g;
}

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

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(9.6, 15.5, 7.6), mats.darkStone);
  shaft.position.set(0, 7.75, -3.8);
  shaft.receiveShadow = true;
  g.add(shaft);

  // Carved enterable Gothic door at ground base of Bell Tower!
  const doorFrame = new THREE.Mesh(createPointedArchFrameGeometry(3.2, 4.2, 2.2, 3.4, 0.55), mats.warmStone);
  doorFrame.position.set(0, 0, 0.08);
  g.add(doorFrame);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.3, 0.22), mats.cathedralDoor);
  doorLeaf.position.set(0, 1.65, -0.08);
  g.add(doorLeaf);

  for (const bx of [-4.9, 4.9]) {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.3, 14.2, 1.8), mats.warmStone);
    buttress.position.set(bx, 7.1, -0.3);
    g.add(buttress);
  }

  for (const px of [-3.9, 3.9]) {
    for (const pz of [-0.9, -6.7]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.8, 1.4), mats.warmStone);
      pier.position.set(px, 18.8, pz);
      g.add(pier);
    }
  }

  const belfryRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 8.5, 4), mats.verdigrisCopper);
  belfryRoof.rotation.y = Math.PI / 4;
  belfryRoof.position.set(0, 26.2, -3.8);
  g.add(belfryRoof);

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

  const belfryLamp = buildStreetLamp(mats, tex, props, x, y + 17.6, z - 2.2, 'wall');
  belfryLamp.position.set(0, 17.6, -2.2);
  g.add(belfryLamp);

  return g;
}
