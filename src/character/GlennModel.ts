import * as THREE from 'three';
import { TextureLibrary } from '../engine/ProceduralTextures';
import { createAqueousPhantomMaterial } from '../shaders/CombatVFX';
import { CharacterActionState, UmbrellaGuardState } from '../types/game';

interface OriginalMaterialRecord {
  mesh: THREE.Mesh;
  original: THREE.Material;
}

export class GlennModel {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();

  // Articulated anatomical hierarchy
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly leftShinPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly rightShinPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly rightForearmPivot = new THREE.Group();

  // Flowing cloth-physics coat-tails & shoulder mantle
  private readonly coatTails: THREE.Mesh[] = [];
  private readonly tailAngles: number[] = [0, 0, 0, 0];
  private readonly tailVelocities: number[] = [0, 0, 0, 0];
  private readonly mantlePivot = new THREE.Group();

  // Monocle glint & guard aura
  private readonly monocleGlint: THREE.Sprite;
  private readonly guardAuraMesh: THREE.Mesh;
  private readonly guardAuraMat: THREE.MeshBasicMaterial;

  // Articulated Black Mithril Umbrella + Concealed Silver Rapier
  public readonly umbrellaRoot = new THREE.Group();
  private readonly umbrellaCanopyGroup = new THREE.Group();
  private readonly umbrellaRibPivots: THREE.Group[] = [];
  private readonly umbrellaPanels: THREE.Mesh[] = [];
  private readonly silverBladeMesh: THREE.Mesh;
  private readonly skiffAnchor = new THREE.Group();

  // Aqueous Phantom / Water-Shift liquid material swapping
  private readonly aqueousMat: THREE.ShaderMaterial;
  private readonly originalMats: OriginalMaterialRecord[] = [];
  private currentlyAqueous = false;
  private currentFacingYaw = Math.PI * 0.5; // +X facing in 2.5D side-scroll
  private monocleFlashTimer = 0;

  constructor(tex: TextureLibrary) {
    this.root.add(this.bodyPivot);

    this.aqueousMat = createAqueousPhantomMaterial();

    // Bespoke Victorian PBR materials
    const coatMat = new THREE.MeshStandardMaterial({
      map: tex.clothMap,
      color: new THREE.Color('#202736'),
      roughness: 0.72,
      metalness: 0.08,
    });
    const darkHatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#131720'),
      roughness: 0.58,
      metalness: 0.12,
    });
    const waistcoatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4a1824'),
      roughness: 0.65,
      metalness: 0.08,
    });
    const cravatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ebe5d8'),
      roughness: 0.75,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d9beaa'),
      roughness: 0.68,
    });
    const silverHairMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cfd5de'),
      roughness: 0.55,
      metalness: 0.15,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e2be76'),
      emissive: new THREE.Color('#6a4e1c'),
      emissiveIntensity: 0.38,
      roughness: 0.24,
      metalness: 0.88,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#15171c'),
      roughness: 0.34,
      metalness: 0.22,
    });
    const trouserMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a1f2b'),
      roughness: 0.78,
    });
    const mithrilClothMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#151a24'),
      roughness: 0.38,
      metalness: 0.45,
      side: THREE.DoubleSide,
    });
    const silverBladeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eef7ff'),
      emissive: new THREE.Color('#6db4df'),
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.94,
    });

    const track = (mesh: THREE.Mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.originalMats.push({ mesh, original: mesh.material as THREE.Material });
      return mesh;
    };

    // === LEGS & POLISHED VICTORIAN BOOTS ===
    const buildLeg = (hipPivot: THREE.Group, shinPivot: THREE.Group, sideZ: number) => {
      hipPivot.position.set(0, 0.92, sideZ);
      this.bodyPivot.add(hipPivot);

      const thigh = track(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.48, 10), trouserMat));
      thigh.position.y = -0.24;
      hipPivot.add(thigh);

      shinPivot.position.y = -0.46;
      hipPivot.add(shinPivot);

      const calf = track(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.42, 10), leatherMat));
      calf.position.y = -0.21;
      shinPivot.add(calf);

      const boot = track(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.13), leatherMat));
      boot.position.set(0.05, -0.41, 0);
      shinPivot.add(boot);

      const buckle = track(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.145), goldMat));
      buckle.position.set(0.02, -0.34, 0);
      shinPivot.add(buckle);
    };
    buildLeg(this.leftLegPivot, this.leftShinPivot, -0.12);
    buildLeg(this.rightLegPivot, this.rightShinPivot, 0.12);

    // === TAILORED VICTORIAN TORSO ===
    this.torsoGroup.position.set(0, 0.94, 0);
    this.bodyPivot.add(this.torsoGroup);

    // Waistcoat core & upright tailored chest
    const lowerTorso = track(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.34, 12), coatMat));
    lowerTorso.position.y = 0.16;
    this.torsoGroup.add(lowerTorso);

    const upperChest = track(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.185, 0.38, 12), coatMat));
    upperChest.position.y = 0.48;
    upperChest.scale.set(0.92, 1, 1.15);
    this.torsoGroup.add(upperChest);

    // Crimson Victorian waistcoat front & brass buttons
    const vest = track(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.25), waistcoatMat));
    vest.position.set(0.14, 0.34, 0);
    this.torsoGroup.add(vest);

    for (let i = 0; i < 4; i++) {
      const btn = track(new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), goldMat));
      btn.position.set(0.215, 0.2 + i * 0.095, 0.045);
      this.torsoGroup.add(btn);
      const btn2 = track(new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), goldMat));
      btn2.position.set(0.215, 0.2 + i * 0.095, -0.045);
      this.torsoGroup.add(btn2);
    }

    // Crisp white Victorian cravat & high upright coat collar
    const cravat = track(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.14), cravatMat));
    cravat.position.set(0.15, 0.56, 0);
    this.torsoGroup.add(cravat);

    const collar = track(
      new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.16, 12, 1, true, 0.4, Math.PI * 1.75), coatMat)
    );
    collar.position.set(-0.01, 0.68, 0);
    this.torsoGroup.add(collar);

    // Shoulder mantle / capelet
    this.mantlePivot.position.set(0, 0.64, 0);
    this.torsoGroup.add(this.mantlePivot);
    const mantle = track(new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.34, 12, 1, true), coatMat));
    mantle.position.y = -0.14;
    mantle.scale.set(0.9, 1, 1.12);
    this.mantlePivot.add(mantle);

    // 4 Articulated Flowing Cloth-Physics Coat-Tails!
    const tailSpecs: [number, number, number, number][] = [
      [-0.14, -0.02, -0.12, 0.2],
      [-0.16, -0.02, 0.12, 0.2],
      [-0.04, -0.02, -0.19, 0.16],
      [-0.04, -0.02, 0.19, 0.16],
    ];
    for (const [tx, ty, tz, tw] of tailSpecs) {
      const geo = new THREE.BoxGeometry(0.045, 0.72, tw);
      geo.translate(0, -0.36, 0); // pivot at waist!
      const tail = track(new THREE.Mesh(geo, coatMat));
      tail.position.set(tx, ty, tz);
      this.torsoGroup.add(tail);
      this.coatTails.push(tail);
    }

    // === HEAD, SILVER HAIR, MUSTACHE, GOLD MONOCLE & TALL BLACK TOP HAT ===
    this.headGroup.position.set(0.02, 0.78, 0);
    this.torsoGroup.add(this.headGroup);

    const head = track(new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat));
    head.scale.set(1.02, 1.12, 0.94);
    head.position.y = 0.08;
    this.headGroup.add(head);

    // Distinguished nose & stern aristocratic brow
    const nose = track(new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.075, 6), skinMat));
    nose.rotation.z = -Math.PI * 0.45;
    nose.position.set(0.155, 0.075, 0);
    this.headGroup.add(nose);

    // Swept silver gentleman's hair at back & temples
    const backHair = track(new THREE.Mesh(new THREE.SphereGeometry(0.142, 10, 10), silverHairMat));
    backHair.position.set(-0.045, 0.08, 0);
    backHair.scale.set(0.95, 1.02, 1.02);
    this.headGroup.add(backHair);

    // Aristocratic silver mustache & neat pointed goatee
    const stacheL = track(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.028, 0.085), silverHairMat));
    stacheL.position.set(0.142, 0.032, 0.035);
    stacheL.rotation.y = 0.28;
    this.headGroup.add(stacheL);
    const stacheR = track(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.028, 0.085), silverHairMat));
    stacheR.position.set(0.142, 0.032, -0.035);
    stacheR.rotation.y = -0.28;
    this.headGroup.add(stacheR);
    const goatee = track(new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.07, 6), silverHairMat));
    goatee.rotation.x = Math.PI;
    goatee.position.set(0.118, -0.035, 0);
    this.headGroup.add(goatee);

    // Glinting Gold-Rimmed Monocle + Fine Gold Chain (on facing-camera right eye!)
    const monocleRim = track(new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 8, 16), goldMat));
    monocleRim.position.set(0.142, 0.105, 0.054);
    monocleRim.rotation.y = Math.PI * 0.48;
    this.headGroup.add(monocleRim);

    const monocleLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.035, 14),
      new THREE.MeshBasicMaterial({
        color: '#fff4cf',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    monocleLens.position.set(0.145, 0.105, 0.054);
    monocleLens.rotation.y = Math.PI * 0.48;
    this.headGroup.add(monocleLens);

    // Fine gold chain looping from monocle to collar
    const chain = track(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 6, 12, Math.PI * 0.9), goldMat));
    chain.position.set(0.11, 0.02, 0.085);
    chain.rotation.z = Math.PI * 1.15;
    this.headGroup.add(chain);

    // Star-glint sprite over the monocle!
    this.monocleGlint = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.starGlintMap,
        color: '#ffe8a3',
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.monocleGlint.position.set(0.18, 0.11, 0.09);
    this.monocleGlint.scale.set(0.28, 0.28, 1);
    this.headGroup.add(this.monocleGlint);

    // Iconic Tall Black Victorian Top Hat (礼帽) with crimson ribbon & bronze clasp!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(-0.01, 0.21, 0);
    hatGroup.rotation.z = -0.05; // slight dignified gentlemanly tilt
    this.headGroup.add(hatGroup);

    const brim = track(new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.026, 18), darkHatMat));
    brim.scale.set(1.12, 1, 0.98);
    hatGroup.add(brim);

    // Gently flared Victorian stove-pipe crown
    const crown = track(new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.148, 0.34, 16), darkHatMat));
    crown.position.y = 0.18;
    hatGroup.add(crown);

    const hatBand = track(new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.151, 0.058, 16), waistcoatMat));
    hatBand.position.y = 0.045;
    hatGroup.add(hatBand);

    const hatClasp = track(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.045), goldMat));
    hatClasp.position.set(0.148, 0.045, 0.04);
    hatGroup.add(hatClasp);

    // === ARMS (LEFT OFF-HAND POISED, RIGHT HAND WIELDING BLACK MITHRIL UMBRELLA) ===
    this.leftArmPivot.position.set(0.0, 0.6, -0.25);
    this.torsoGroup.add(this.leftArmPivot);
    const lUpper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.34, 8), coatMat));
    lUpper.position.y = -0.17;
    this.leftArmPivot.add(lUpper);
    const lFore = track(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.32, 8), coatMat));
    lFore.position.set(0.05, -0.46, 0);
    lFore.rotation.z = 0.24;
    this.leftArmPivot.add(lFore);
    const lGlove = track(new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), leatherMat));
    lGlove.position.set(0.09, -0.63, 0);
    this.leftArmPivot.add(lGlove);

    // Right arm (Umbrella fencing arm)
    this.rightArmPivot.position.set(0.02, 0.6, 0.25);
    this.torsoGroup.add(this.rightArmPivot);
    const rUpper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.34, 8), coatMat));
    rUpper.position.y = -0.17;
    this.rightArmPivot.add(rUpper);

    this.rightForearmPivot.position.set(0, -0.32, 0);
    this.rightArmPivot.add(this.rightForearmPivot);
    const rFore = track(new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.32, 8), coatMat));
    rFore.position.y = -0.16;
    this.rightForearmPivot.add(rFore);
    const rCuff = track(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.05, 8), cravatMat));
    rCuff.position.y = -0.31;
    this.rightForearmPivot.add(rCuff);
    const rGlove = track(new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), leatherMat));
    rGlove.position.y = -0.35;
    this.rightForearmPivot.add(rGlove);

    // === BLACK MITHRIL-WOVEN LONG UMBRELLA + CONCEALED SILVER RAPIER ===
    // Umbrella shaft points along +Y from handle (y = 0) to ferrule tip (y = 1.48)
    this.umbrellaRoot.position.set(0, -0.35, 0);
    this.rightForearmPivot.add(this.umbrellaRoot);

    // Curved ebony crook handle with brass pommel
    const handleHook = track(new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.017, 6, 12, Math.PI), leatherMat));
    handleHook.position.set(-0.068, -0.05, 0);
    handleHook.rotation.z = Math.PI;
    this.umbrellaRoot.add(handleHook);

    const collarGold = track(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.06, 8), goldMat));
    collarGold.position.y = 0.08;
    this.umbrellaRoot.add(collarGold);

    // Main slender mithril shaft
    const shaft = track(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.46, 8), leatherMat));
    shaft.position.y = 0.72;
    this.umbrellaRoot.add(shaft);

    // Concealed gleaming silver rapier edge / spearhead ferrule
    this.silverBladeMesh = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.36, 4), silverBladeMat);
    this.silverBladeMesh.position.y = 1.56;
    this.umbrellaRoot.add(this.silverBladeMesh);

    // Articulated 8-Rib Mithril Umbrella Canopy (physically unfolds from 0 -> 1!)
    this.umbrellaCanopyGroup.position.set(0, 1.32, 0);
    this.umbrellaRoot.add(this.umbrellaCanopyGroup);

    const ribCount = 8;
    for (let i = 0; i < ribCount; i++) {
      const a = (i / ribCount) * Math.PI * 2;
      const ribPivot = new THREE.Group();
      ribPivot.rotation.y = a;
      this.umbrellaCanopyGroup.add(ribPivot);

      // Rib spoke extending downward from top hub when closed, opening outward to dome!
      const spoke = track(new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.88, 0.014), goldMat));
      spoke.position.set(0, -0.44, 0);
      ribPivot.add(spoke);

      // Triangular fabric gore panel spanning between ribs
      const goreGeo = new THREE.BufferGeometry();
      const panelW = 0.68;
      const verts = new Float32Array([
        0, 0, 0,
        -panelW * 0.5, -0.86, 0.02,
        panelW * 0.5, -0.86, 0.02,
      ]);
      goreGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      goreGeo.computeVertexNormals();
      const gore = track(new THREE.Mesh(goreGeo, mithrilClothMat));
      ribPivot.add(gore);

      this.umbrellaRibPivots.push(ribPivot);
      this.umbrellaPanels.push(gore);
    }

    // Active Guard luminous deflect rim aura around open canopy
    this.guardAuraMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#9be0ff'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.guardAuraMesh = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.035, 8, 28), this.guardAuraMat);
    this.guardAuraMesh.rotation.x = Math.PI / 2;
    this.guardAuraMesh.position.y = 1.06;
    this.umbrellaRoot.add(this.guardAuraMesh);

    // Anchor beneath boots for Umbrella Skiff Ride (`S`)
    this.skiffAnchor.position.set(0, 0.14, 0);
    this.bodyPivot.add(this.skiffAnchor);
  }

  public triggerMonocleFlash(): void {
    this.monocleFlashTimer = 0.55;
  }

  public setAqueousMode(active: boolean, elapsed: number, rippleBurst = 0): void {
    this.aqueousMat.uniforms.uTime.value = elapsed;
    this.aqueousMat.uniforms.uRippleBurst.value = rippleBurst;

    if (active === this.currentlyAqueous) return;
    this.currentlyAqueous = active;

    for (const rec of this.originalMats) {
      rec.mesh.material = active ? this.aqueousMat : rec.original;
    }
  }

  /**
   * Animates Glenn Winston's aristocratic posture, gait, cloth-physics coat-tails,
   * 360° aimed umbrella guard, umbrella unfolding ribs, attacks, cane-tap, and skiff ride!
   */
  public updateVisuals(params: {
    dt: number;
    elapsed: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    action: CharacterActionState;
    actionTimer: number;
    guardState: UmbrellaGuardState;
    umbrellaOpenAmount: number;
    umbrellaAimAngle: number;
    isAirborne: boolean;
    isGliding: boolean;
    isAqueousDodge: boolean;
    isAqueousPhantom: boolean;
    phantomRippleBurst: number;
  }): void {
    const {
      dt,
      elapsed,
      vx,
      vy,
      facing,
      action,
      actionTimer,
      guardState,
      umbrellaOpenAmount,
      umbrellaAimAngle,
      isAirborne,
      isGliding,
      isAqueousDodge,
      isAqueousPhantom,
      phantomRippleBurst,
    } = params;

    // 1. Aqueous form swap + Dodge liquid wave stretch
    this.setAqueousMode(isAqueousDodge || isAqueousPhantom, elapsed, phantomRippleBurst);
    if (isAqueousDodge) {
      this.bodyPivot.scale.set(1.38, 0.74, 0.85);
      this.bodyPivot.position.y = -0.14;
    } else {
      this.bodyPivot.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 16));
      const targetBodyY = action === 'skiff' ? 0.52 : 0;
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, targetBodyY, Math.min(1, dt * 14));
    }

    // 2. Smooth aristocratic facing yaw (slightly angled ~18° toward camera so monocle, waistcoat & silhouette shine!)
    const targetYaw = facing > 0 ? 0.24 : Math.PI - 0.24;
    // Shortest-angle yaw lerp
    let yawDiff = targetYaw - this.currentFacingYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.currentFacingYaw += yawDiff * Math.min(1, dt * 15);
    this.bodyPivot.rotation.y = this.currentFacingYaw;

    // 3. Monocle golden star-glint animation
    if (this.monocleFlashTimer > 0) {
      this.monocleFlashTimer = Math.max(0, this.monocleFlashTimer - dt);
    }
    const basePulse = 0.5 + 0.35 * Math.sin(elapsed * 2.8);
    const flashBoost = this.monocleFlashTimer > 0 ? (this.monocleFlashTimer / 0.55) * 1.45 : 0;
    const glintScale = 0.24 + basePulse * 0.08 + flashBoost * 0.42;
    this.monocleGlint.scale.set(glintScale, glintScale, 1);
    (this.monocleGlint.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.55 + basePulse * 0.3 + flashBoost);

    // 4. Leg & upright torso animation
    const speedRatio = Math.min(1, Math.abs(vx) / 7.2);
    const strideFreq = 8.4;
    const stridePhase = elapsed * strideFreq;

    if (action === 'skiff') {
      // Poised standing stance riding atop the inverted umbrella skiff!
      this.leftLegPivot.rotation.z = 0.22;
      this.leftShinPivot.rotation.z = -0.18;
      this.rightLegPivot.rotation.z = -0.24;
      this.rightShinPivot.rotation.z = -0.12;
      this.torsoGroup.rotation.z = -0.06; // subtle dignified forward lean into the wind
      this.torsoGroup.position.y = 0.94 + Math.sin(elapsed * 10) * 0.03;
    } else if (isAirborne) {
      // Graceful airborne gentleman stance (even calmer when gliding with open umbrella!)
      this.leftLegPivot.rotation.z = isGliding ? -0.14 : 0.26;
      this.leftShinPivot.rotation.z = isGliding ? -0.12 : -0.45;
      this.rightLegPivot.rotation.z = isGliding ? 0.16 : -0.18;
      this.rightShinPivot.rotation.z = isGliding ? -0.08 : -0.22;
      this.torsoGroup.rotation.z = isGliding ? 0.03 : THREE.MathUtils.clamp(-vy * 0.012, -0.12, 0.1);
      this.torsoGroup.position.y = 0.94;
    } else if (speedRatio > 0.06 && (action === 'walk' || guardState !== 'closed')) {
      // Upright, aristocratic gentlemanly stride
      const amp = 0.52 * speedRatio;
      const lAngle = Math.sin(stridePhase) * amp;
      const rAngle = Math.sin(stridePhase + Math.PI) * amp;
      this.leftLegPivot.rotation.z = lAngle;
      this.leftShinPivot.rotation.z = Math.min(0, -Math.cos(stridePhase) * 0.45 * speedRatio - 0.08);
      this.rightLegPivot.rotation.z = rAngle;
      this.rightShinPivot.rotation.z = Math.min(0, -Math.cos(stridePhase + Math.PI) * 0.45 * speedRatio - 0.08);
      this.torsoGroup.position.y = 0.94 + Math.abs(Math.sin(stridePhase)) * 0.045 * speedRatio;
      this.torsoGroup.rotation.z = -0.05 * speedRatio; // dignified upright bearing
    } else {
      // Regal idle breathing stance
      const breathe = Math.sin(elapsed * 2.1);
      this.leftLegPivot.rotation.z = THREE.MathUtils.lerp(this.leftLegPivot.rotation.z, 0.06, dt * 10);
      this.leftShinPivot.rotation.z = THREE.MathUtils.lerp(this.leftShinPivot.rotation.z, -0.04, dt * 10);
      this.rightLegPivot.rotation.z = THREE.MathUtils.lerp(this.rightLegPivot.rotation.z, -0.08, dt * 10);
      this.rightShinPivot.rotation.z = THREE.MathUtils.lerp(this.rightShinPivot.rotation.z, -0.02, dt * 10);
      this.torsoGroup.position.y = 0.94 + breathe * 0.015;
      this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, 0, dt * 10);
    }

    // 5. Left off-hand aristocratic poise (tucked gracefully behind back or balancing during swings!)
    if (action === 'attack1' || action === 'attack2' || action === 'attack3' || action === 'heavy_thrust') {
      this.leftArmPivot.rotation.z = -0.58;
      this.leftArmPivot.rotation.x = 0.18;
    } else if (action === 'skiff') {
      this.leftArmPivot.rotation.z = -0.35;
      this.leftArmPivot.rotation.x = -0.25;
    } else {
      this.leftArmPivot.rotation.z = -0.18 - Math.sin(stridePhase) * 0.22 * speedRatio;
      this.leftArmPivot.rotation.x = 0.08;
    }

    // 6. Umbrella parent attachment (skiff beneath boots vs right gloved hand!)
    if (action === 'skiff') {
      if (this.umbrellaRoot.parent !== this.skiffAnchor) {
        this.skiffAnchor.add(this.umbrellaRoot);
      }
      // Inverted open umbrella gliding visibly beneath Glenn's boots like a gleaming black mithril skiff!
      this.umbrellaRoot.position.set(0.08, 0.92, 0);
      this.umbrellaRoot.rotation.set(0, 0, Math.PI - 0.12);
      this.rightArmPivot.rotation.set(0, 0, 0.35);
      this.rightForearmPivot.rotation.set(0, 0, 0.25);
    } else {
      if (this.umbrellaRoot.parent !== this.rightForearmPivot) {
        this.rightForearmPivot.add(this.umbrellaRoot);
      }
      this.umbrellaRoot.position.set(0, -0.35, 0);

      if (action === 'timestop_cast') {
        // Aristocratic vertical cane-tap onto the cobblestones!
        const tapP = Math.sin(Math.min(1, actionTimer / 0.36) * Math.PI);
        const armZ = 0.56 + tapP * 0.16;
        this.rightArmPivot.rotation.set(0, 0, armZ);
        this.rightForearmPivot.rotation.set(0, 0, 0);
        this.umbrellaRoot.rotation.set(0, 0, Math.PI - armZ);
      } else if (action === 'attack1') {
        const p = Math.min(1, actionTimer / 0.27);
        const swing = -1.25 + Math.sin(p * Math.PI * 0.85) * 2.55;
        this.rightArmPivot.rotation.set(0.22, swing, Math.PI * 0.5);
        this.rightForearmPivot.rotation.set(0, 0, 0);
        this.umbrellaRoot.rotation.set(0, 0, Math.PI);
      } else if (action === 'attack2') {
        const p = Math.min(1, actionTimer / 0.27);
        const swing = 1.3 - Math.sin(p * Math.PI * 0.85) * 2.65;
        this.rightArmPivot.rotation.set(-0.24, swing, Math.PI * 0.54);
        this.rightForearmPivot.rotation.set(0, 0, 0);
        this.umbrellaRoot.rotation.set(0, 0, Math.PI);
      } else if (action === 'attack3') {
        const p = Math.min(1, actionTimer / 0.34);
        const swing = -1.35 + p * 2.95;
        this.rightArmPivot.rotation.set(0.1, swing, Math.PI * 0.52);
        this.rightForearmPivot.rotation.set(0, 0, 0);
        this.umbrellaRoot.rotation.set(0, 0, Math.PI);
      } else if (action === 'heavy_thrust') {
        // Crisp aristocratic fencing lunge with snap-shut silver rapier umbrella!
        const p = Math.min(1, actionTimer / 0.44);
        const ext = Math.sin(Math.min(1, p * 2.4) * Math.PI * 0.5);
        this.torsoGroup.rotation.z = -0.18 * ext;
        this.rightArmPivot.rotation.set(0, 0, Math.PI * 0.5 * ext);
        this.rightForearmPivot.rotation.set(0, 0, 0);
        this.umbrellaRoot.rotation.set(0, 0, Math.PI);
      } else if (guardState !== 'closed' || isGliding) {
        // 360° Ground-Clamped Open Umbrella Guard & Glide Aiming!
        // localAim = 0 (+X forward), PI/2 (+Y straight up overhead), PI (-X backward)
        const localAim = facing > 0 ? umbrellaAimAngle : Math.PI - umbrellaAimAngle;
        const clampedAim = THREE.MathUtils.clamp(localAim, 0.04, Math.PI - 0.04);

        this.rightArmPivot.rotation.set(0, 0, clampedAim + Math.PI * 0.5);
        this.rightForearmPivot.rotation.set(0, 0, 0);
        this.umbrellaRoot.rotation.set(0, 0, Math.PI);
      } else {
        // Gentlemanly walking-cane carry when closed & idle/striding
        const armSwing = 0.2 + Math.sin(stridePhase + Math.PI) * 0.25 * speedRatio;
        this.rightArmPivot.rotation.set(0, 0, armSwing);
        this.rightForearmPivot.rotation.set(0, 0, 0.14);
        this.umbrellaRoot.rotation.set(0, 0, Math.PI - armSwing - 0.22);
      }
    }

    // 7. Physically animate the 8 Mithril Umbrella Canopy Ribs opening & closing!
    const open = THREE.MathUtils.clamp(umbrellaOpenAmount, 0, 1);
    const ribSpread = 0.07 + open * 1.18;
    const panelWidthScale = 0.08 + open * 0.96;
    for (let i = 0; i < this.umbrellaRibPivots.length; i++) {
      this.umbrellaRibPivots[i].rotation.x = ribSpread;
      this.umbrellaPanels[i].scale.set(panelWidthScale, 1, 1);
    }

    // Concealed silver rapier blade extends gleamingly during swings & heavy thrust!
    const isAttacking =
      action === 'attack1' || action === 'attack2' || action === 'attack3' || action === 'heavy_thrust';
    const targetBladeScale = action === 'heavy_thrust' ? 2.35 : isAttacking ? 1.65 : 0.72;
    this.silverBladeMesh.scale.y = THREE.MathUtils.lerp(this.silverBladeMesh.scale.y, targetBladeScale, Math.min(1, dt * 18));

    // Active Guard & Umbrella Skiff luminous silver-aqua rim aura around open canopy!
    const auraTarget =
      action === 'skiff'
        ? 0.92 + Math.sin(elapsed * 14) * 0.08
        : guardState === 'active'
          ? 0.55 + Math.sin(elapsed * 7) * 0.14
          : 0;
    this.guardAuraMat.opacity = THREE.MathUtils.lerp(this.guardAuraMat.opacity, auraTarget, Math.min(1, dt * 16));

    // 8. Live Cloth-Physics Coat-Tails (spring-damper trailing wind, horizontal stride, and glide updraft!)
    const forwardSpeedLocal = vx * facing;
    const targetTailDrag =
      THREE.MathUtils.clamp(-forwardSpeedLocal * 0.068, -0.78, 0.42) +
      (isGliding ? -0.45 : isAirborne && vy < -2 ? -0.35 : 0) +
      (action === 'heavy_thrust' ? -0.58 : 0);

    for (let i = 0; i < this.coatTails.length; i++) {
      const windWave = Math.sin(elapsed * 4.4 + i * 1.45) * (0.055 + Math.abs(forwardSpeedLocal) * 0.015);
      const target = targetTailDrag + windWave;
      const stiffness = 34;
      const damping = 7.5;
      const force = (target - this.tailAngles[i]) * stiffness - this.tailVelocities[i] * damping;
      this.tailVelocities[i] += force * dt;
      this.tailAngles[i] += this.tailVelocities[i] * dt;
      this.coatTails[i].rotation.z = this.tailAngles[i];
    }
    this.mantlePivot.rotation.z = this.tailAngles[0] * 0.35;
  }
}
