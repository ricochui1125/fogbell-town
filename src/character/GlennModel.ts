import * as THREE from 'three';
import { TextureLibrary } from '../engine/ProceduralTextures';
import { createAqueousPhantomMaterial } from '../shaders/CombatVFX';
import { UmbrellaRainShield } from '../shaders/WeatherSystem';
import { CharacterActionState, UmbrellaGuardState } from '../types/game';

interface OriginalMaterialRecord {
  mesh: THREE.Mesh;
  original: THREE.Material;
}

/**
 * Full-Body Articulated 3D Gentleman Rig for Glenn Winston:
 * Hierarchical pelvis -> spine/torso -> neck/head, shoulders -> elbows -> wrists -> umbrella,
 * hips -> knees -> ankles, plus 6 cloth-physics coat-tail panels.
 * Choreographed with full-body Street Fighter kinetic anticipation, hip/torso rotation,
 * knee flexion, weight shifts, and follow-through!
 */
export class GlennModel {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();

  // Hierarchical full-body skeletal joints
  private readonly pelvisPivot = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();

  private readonly leftLegPivot = new THREE.Group();
  private readonly leftShinPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly rightShinPivot = new THREE.Group();

  private readonly leftArmPivot = new THREE.Group();
  private readonly leftForearmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly rightForearmPivot = new THREE.Group();

  // Physics-driven Victorian coat-tails & shoulder capelet
  private readonly coatTails: THREE.Mesh[] = [];
  private readonly tailAngles: number[] = [0, 0, 0, 0, 0, 0];
  private readonly tailVelocities: number[] = [0, 0, 0, 0, 0, 0];
  private readonly mantlePivot = new THREE.Group();

  // Monocle gold star-glint & open-guard deflect shimmer
  private readonly monocleGlint: THREE.Sprite;
  private readonly guardAuraMesh: THREE.Mesh;
  private readonly guardAuraMat: THREE.MeshBasicMaterial;

  // Articulated 8-rib Black Mithril Umbrella + Concealed Silver Rapier
  public readonly umbrellaRoot = new THREE.Group();
  private readonly umbrellaCanopyGroup = new THREE.Group();
  private readonly umbrellaRibPivots: THREE.Group[] = [];
  private readonly umbrellaPanels: THREE.Mesh[] = [];
  private readonly silverBladeMesh: THREE.Mesh;
  private readonly skiffAnchor = new THREE.Group();

  // Aqueous Phantom material swap (Q only — SPACE dodge dissolves into true liquid wave!)
  private readonly aqueousMat: THREE.ShaderMaterial;
  private readonly originalMats: OriginalMaterialRecord[] = [];
  private currentlyAqueous = false;
  private currentFacingYaw = 0.24;
  private monocleFlashTimer = 0;
  private readonly tmpWorldCanopy = new THREE.Vector3();

  constructor(tex: TextureLibrary) {
    this.root.add(this.bodyPivot);
    this.bodyPivot.add(this.pelvisPivot);

    this.aqueousMat = createAqueousPhantomMaterial();

    const coatMat = new THREE.MeshStandardMaterial({
      map: tex.clothMap,
      normalMap: tex.clothNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      color: new THREE.Color('#202736'),
      roughness: 0.7,
      metalness: 0.08,
    });
    const darkHatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#131720'),
      roughness: 0.52,
      metalness: 0.14,
    });
    const waistcoatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4f1724'),
      roughness: 0.62,
      metalness: 0.08,
    });
    const cravatMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ebe5d8'),
      roughness: 0.72,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d9beaa'),
      roughness: 0.65,
    });
    const silverHairMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d2d8e2'),
      roughness: 0.5,
      metalness: 0.16,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e6c278'),
      emissive: new THREE.Color('#6a4e1c'),
      emissiveIntensity: 0.4,
      roughness: 0.22,
      metalness: 0.9,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#14161c'),
      roughness: 0.3,
      metalness: 0.24,
    });
    const trouserMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#191f2b'),
      roughness: 0.76,
    });
    const mithrilClothMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#141924'),
      roughness: 0.34,
      metalness: 0.48,
      side: THREE.DoubleSide,
    });
    const silverBladeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eef7ff'),
      emissive: new THREE.Color('#84b4d8'),
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.95,
    });

    const track = (mesh: THREE.Mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.originalMats.push({ mesh, original: mesh.material as THREE.Material });
      return mesh;
    };

    // Pelvis sits at natural hip height (y = 0.94) so knees can bend deeply on lunges & anticipation!
    this.pelvisPivot.position.set(0, 0.94, 0);

    // === ARTICULATED LEGS (HIP -> KNEE -> ANKLE/BOOT) ===
    const buildLeg = (hipPivot: THREE.Group, shinPivot: THREE.Group, sideZ: number) => {
      hipPivot.position.set(0, -0.02, sideZ);
      this.pelvisPivot.add(hipPivot);

      const thigh = track(new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.088, 0.48, 10), trouserMat));
      thigh.position.y = -0.24;
      hipPivot.add(thigh);

      shinPivot.position.y = -0.46;
      hipPivot.add(shinPivot);

      const calf = track(new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.068, 0.44, 10), leatherMat));
      calf.position.y = -0.22;
      shinPivot.add(calf);

      const boot = track(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.135), leatherMat));
      boot.position.set(0.055, -0.42, 0);
      shinPivot.add(boot);

      const buckle = track(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.15), goldMat));
      buckle.position.set(0.02, -0.35, 0);
      shinPivot.add(buckle);
    };
    buildLeg(this.leftLegPivot, this.leftShinPivot, -0.125);
    buildLeg(this.rightLegPivot, this.rightShinPivot, 0.125);

    // === TAILORED VICTORIAN TORSO (SPINE TWIST + PITCH) ===
    this.torsoGroup.position.set(0, 0.0, 0);
    this.pelvisPivot.add(this.torsoGroup);

    const lowerTorso = track(new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.165, 0.34, 12), coatMat));
    lowerTorso.position.y = 0.16;
    this.torsoGroup.add(lowerTorso);

    const upperChest = track(new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.19, 0.39, 12), coatMat));
    upperChest.position.y = 0.49;
    upperChest.scale.set(0.92, 1, 1.16);
    this.torsoGroup.add(upperChest);

    const vest = track(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.25), waistcoatMat));
    vest.position.set(0.145, 0.34, 0);
    this.torsoGroup.add(vest);

    for (let i = 0; i < 4; i++) {
      for (const bz of [-0.045, 0.045]) {
        const btn = track(new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), goldMat));
        btn.position.set(0.22, 0.2 + i * 0.095, bz);
        this.torsoGroup.add(btn);
      }
    }

    const cravat = track(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.14), cravatMat));
    cravat.position.set(0.15, 0.57, 0);
    this.torsoGroup.add(cravat);

    const collar = track(
      new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.17, 12, 1, true, 0.4, Math.PI * 1.75), coatMat)
    );
    collar.position.set(-0.01, 0.69, 0);
    this.torsoGroup.add(collar);

    this.mantlePivot.position.set(0, 0.65, 0);
    this.torsoGroup.add(this.mantlePivot);
    const mantle = track(new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.35, 12, 1, true), coatMat));
    mantle.position.y = -0.14;
    mantle.scale.set(0.9, 1, 1.14);
    this.mantlePivot.add(mantle);

    // 6 Articulated Flowing Cloth-Physics Victorian Coat-Tail Panels!
    const tailSpecs: [number, number, number, number][] = [
      [-0.16, -0.02, -0.14, 0.18],
      [-0.17, -0.02, 0.0, 0.19],
      [-0.16, -0.02, 0.14, 0.18],
      [-0.04, -0.02, -0.2, 0.15],
      [-0.04, -0.02, 0.2, 0.15],
      [0.05, -0.02, -0.17, 0.12],
    ];
    for (const [tx, ty, tz, tw] of tailSpecs) {
      const geo = new THREE.BoxGeometry(0.042, 0.76, tw);
      geo.translate(0, -0.38, 0);
      const tail = track(new THREE.Mesh(geo, coatMat));
      tail.position.set(tx, ty, tz);
      this.torsoGroup.add(tail);
      this.coatTails.push(tail);
    }

    // === HEAD, SILVER HAIR, MUSTACHE, GOLD MONOCLE & TALL BLACK TOP HAT ===
    this.headGroup.position.set(0.02, 0.79, 0);
    this.torsoGroup.add(this.headGroup);

    const head = track(new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 12), skinMat));
    head.scale.set(1.02, 1.12, 0.94);
    head.position.y = 0.08;
    this.headGroup.add(head);

    const nose = track(new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.075, 6), skinMat));
    nose.rotation.z = -Math.PI * 0.45;
    nose.position.set(0.156, 0.075, 0);
    this.headGroup.add(nose);

    const backHair = track(new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), silverHairMat));
    backHair.position.set(-0.045, 0.08, 0);
    this.headGroup.add(backHair);

    const stacheL = track(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.028, 0.085), silverHairMat));
    stacheL.position.set(0.144, 0.032, 0.035);
    stacheL.rotation.y = 0.28;
    this.headGroup.add(stacheL);
    const stacheR = track(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.028, 0.085), silverHairMat));
    stacheR.position.set(0.144, 0.032, -0.035);
    stacheR.rotation.y = -0.28;
    this.headGroup.add(stacheR);
    const goatee = track(new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.07, 6), silverHairMat));
    goatee.rotation.x = Math.PI;
    goatee.position.set(0.12, -0.035, 0);
    this.headGroup.add(goatee);

    const monocleRim = track(new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 8, 16), goldMat));
    monocleRim.position.set(0.144, 0.105, 0.054);
    monocleRim.rotation.y = Math.PI * 0.48;
    this.headGroup.add(monocleRim);

    const monocleLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.035, 14),
      new THREE.MeshBasicMaterial({ color: '#fff4cf', transparent: true, opacity: 0.48, side: THREE.DoubleSide })
    );
    monocleLens.position.set(0.147, 0.105, 0.054);
    monocleLens.rotation.y = Math.PI * 0.48;
    this.headGroup.add(monocleLens);

    const chain = track(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 6, 12, Math.PI * 0.9), goldMat));
    chain.position.set(0.11, 0.02, 0.085);
    chain.rotation.z = Math.PI * 1.15;
    this.headGroup.add(chain);

    this.monocleGlint = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.starGlintMap,
        color: '#ffe8a3',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.monocleGlint.position.set(0.18, 0.11, 0.09);
    this.monocleGlint.scale.set(0.28, 0.28, 1);
    this.headGroup.add(this.monocleGlint);

    // Tall Black Victorian Top Hat
    const hatGroup = new THREE.Group();
    hatGroup.position.set(-0.01, 0.21, 0);
    hatGroup.rotation.z = -0.05;
    this.headGroup.add(hatGroup);

    const brim = track(new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.026, 18), darkHatMat));
    brim.scale.set(1.12, 1, 0.98);
    hatGroup.add(brim);

    const crown = track(new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.148, 0.35, 16), darkHatMat));
    crown.position.y = 0.185;
    hatGroup.add(crown);

    const hatBand = track(new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.151, 0.06, 16), waistcoatMat));
    hatBand.position.y = 0.048;
    hatGroup.add(hatBand);

    const hatClasp = track(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.045), goldMat));
    hatClasp.position.set(0.148, 0.048, 0.04);
    hatGroup.add(hatClasp);

    // === LEFT ARM (SHOULDER -> ELBOW -> GLOVED HAND FOR FULL-BODY COUNTERBALANCE!) ===
    this.leftArmPivot.position.set(0.0, 0.61, -0.255);
    this.torsoGroup.add(this.leftArmPivot);
    const lUpper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.34, 8), coatMat));
    lUpper.position.y = -0.17;
    this.leftArmPivot.add(lUpper);

    this.leftForearmPivot.position.set(0, -0.32, 0);
    this.leftArmPivot.add(this.leftForearmPivot);
    const lFore = track(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.32, 8), coatMat));
    lFore.position.y = -0.16;
    this.leftForearmPivot.add(lFore);
    const lCuff = track(new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.052, 0.05, 8), cravatMat));
    lCuff.position.y = -0.31;
    this.leftForearmPivot.add(lCuff);
    const lGlove = track(new THREE.Mesh(new THREE.SphereGeometry(0.053, 8, 8), leatherMat));
    lGlove.position.y = -0.35;
    this.leftForearmPivot.add(lGlove);

    // === RIGHT ARM (SHOULDER -> ELBOW -> WRIST -> BLACK MITHRIL UMBRELLA) ===
    this.rightArmPivot.position.set(0.02, 0.61, 0.255);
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

    // === BLACK MITHRIL LONG UMBRELLA + CONCEALED SILVER RAPIER ===
    this.umbrellaRoot.position.set(0, -0.35, 0);
    this.rightForearmPivot.add(this.umbrellaRoot);

    const handleHook = track(new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.017, 6, 12, Math.PI), leatherMat));
    handleHook.position.set(-0.068, -0.05, 0);
    handleHook.rotation.z = Math.PI;
    this.umbrellaRoot.add(handleHook);

    const collarGold = track(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.06, 8), goldMat));
    collarGold.position.y = 0.08;
    this.umbrellaRoot.add(collarGold);

    const shaft = track(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.46, 8), leatherMat));
    shaft.position.y = 0.72;
    this.umbrellaRoot.add(shaft);

    this.silverBladeMesh = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.38, 4), silverBladeMat);
    this.silverBladeMesh.position.y = 1.56;
    this.umbrellaRoot.add(this.silverBladeMesh);

    this.umbrellaCanopyGroup.position.set(0, 1.32, 0);
    this.umbrellaRoot.add(this.umbrellaCanopyGroup);

    const ribCount = 8;
    for (let i = 0; i < ribCount; i++) {
      const a = (i / ribCount) * Math.PI * 2;
      const ribPivot = new THREE.Group();
      ribPivot.rotation.y = a;
      this.umbrellaCanopyGroup.add(ribPivot);

      const spoke = track(new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.9, 0.014), goldMat));
      spoke.position.set(0, -0.45, 0);
      ribPivot.add(spoke);

      const goreGeo = new THREE.BufferGeometry();
      const panelW = 0.7;
      const verts = new Float32Array([0, 0, 0, -panelW * 0.5, -0.88, 0.02, panelW * 0.5, -0.88, 0.02]);
      goreGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      goreGeo.computeVertexNormals();
      const gore = track(new THREE.Mesh(goreGeo, mithrilClothMat));
      ribPivot.add(gore);

      this.umbrellaRibPivots.push(ribPivot);
      this.umbrellaPanels.push(gore);
    }

    this.guardAuraMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#c8e2f8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.guardAuraMesh = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.035, 8, 28), this.guardAuraMat);
    this.guardAuraMesh.rotation.x = Math.PI / 2;
    this.guardAuraMesh.position.y = 1.06;
    this.umbrellaRoot.add(this.guardAuraMesh);

    this.skiffAnchor.position.set(0, 0.14, 0);
    this.bodyPivot.add(this.skiffAnchor);
  }

  public triggerMonocleFlash(): void {
    this.monocleFlashTimer = 0.55;
  }

  /**
   * Computes exact world-space umbrella canopy dome coordinates so WeatherSystem blocks
   * and deflects falling diagonal rain cleanly with a dry shelter zone directly beneath Glenn!
   */
  public getWorldRainShield(umbrellaOpenAmount: number, aimAngle: number, isDissolved: boolean): UmbrellaRainShield {
    const active = !isDissolved && umbrellaOpenAmount > 0.55;
    if (!active) {
      return { active: false, centerX: 0, centerY: 0, radius: 0, aimAngle };
    }
    this.umbrellaCanopyGroup.getWorldPosition(this.tmpWorldCanopy);
    return {
      active: true,
      centerX: this.tmpWorldCanopy.x,
      centerY: this.tmpWorldCanopy.y - 0.12,
      radius: 0.94 * umbrellaOpenAmount,
      aimAngle,
    };
  }

  public setAqueousPhantom(active: boolean, elapsed: number, rippleBurst = 0): void {
    this.aqueousMat.uniforms.uTime.value = elapsed;
    this.aqueousMat.uniforms.uRippleBurst.value = rippleBurst;
    if (active === this.currentlyAqueous) return;
    this.currentlyAqueous = active;
    for (const rec of this.originalMats) {
      rec.mesh.material = active ? this.aqueousMat : rec.original;
    }
  }

  /**
   * Street Fighter-style full-body kinetic choreography engaging pelvis, spine twist,
   * knee bends, rear-foot bracing, shoulder drive, off-hand counterbalance, head tracking,
   * and live cloth-physics coat-tails!
   */
  public updateVisuals(params: {
    dt: number;
    elapsed: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    action: CharacterActionState;
    actionTimer: number;
    actionDuration: number;
    guardState: UmbrellaGuardState;
    umbrellaOpenAmount: number;
    umbrellaAimAngle: number;
    isAirborne: boolean;
    isGliding: boolean;
    isDissolvedInWaterDodge: boolean;
    isAqueousPhantom: boolean;
    phantomRippleBurst: number;
    skiffPhase: 'forward' | 'turn' | 'return' | 'none';
  }): void {
    const {
      dt,
      elapsed,
      vx,
      vy,
      facing,
      action,
      actionTimer,
      actionDuration,
      guardState,
      umbrellaOpenAmount,
      umbrellaAimAngle,
      isAirborne,
      isGliding,
      isDissolvedInWaterDodge,
      isAqueousPhantom,
      phantomRippleBurst,
      skiffPhase,
    } = params;

    // 1. True Liquid-Water Dodge (`SPACE`): completely hide solid humanoid during liquid surge!
    this.bodyPivot.visible = !isDissolvedInWaterDodge;
    if (isDissolvedInWaterDodge) return;

    // Q Aqueous Phantom material swap (natural pale-silver/slate rainwater)
    this.setAqueousPhantom(isAqueousPhantom, elapsed, phantomRippleBurst);

    // 2. Smooth aristocratic facing yaw (angled ~18° toward camera for heroic profile readability)
    const targetYaw = facing > 0 ? 0.24 : Math.PI - 0.24;
    let yawDiff = targetYaw - this.currentFacingYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.currentFacingYaw += yawDiff * Math.min(1, dt * 16);
    this.bodyPivot.rotation.y = this.currentFacingYaw;

    // Body height elevation on skiff
    const targetBodyY = action === 'skiff' ? 0.44 : 0;
    this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, targetBodyY, Math.min(1, dt * 15));

    // 3. Monocle glint flare
    if (this.monocleFlashTimer > 0) this.monocleFlashTimer = Math.max(0, this.monocleFlashTimer - dt);
    const basePulse = 0.5 + 0.35 * Math.sin(elapsed * 2.8);
    const flashBoost = this.monocleFlashTimer > 0 ? (this.monocleFlashTimer / 0.55) * 1.45 : 0;
    const glintScale = 0.24 + basePulse * 0.08 + flashBoost * 0.42;
    this.monocleGlint.scale.set(glintScale, glintScale, 1);
    (this.monocleGlint.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.58 + basePulse * 0.28 + flashBoost);

    // 4. Full-body kinetic pose targets (interpolated cleanly for weighty Street Fighter snap!)
    let pelvisY = 0.94;
    let pelvisX = 0;
    let torsoTwistY = 0;
    let torsoLeanZ = 0;
    let headPitchZ = 0;
    let lHipZ = 0.06, lKneeZ = -0.05, rHipZ = -0.08, rKneeZ = -0.03;
    let lArmZ = -0.18, lArmX = 0.08, lElbowZ = 0.28;
    let rArmZ = 0.22, rArmY = 0, rArmX = 0, rElbowZ = 0.14;
    let umbZ = Math.PI - 0.42;

    const speedRatio = Math.min(1, Math.abs(vx) / 7.4);
    const stridePhase = elapsed * 8.6;
    const p = actionDuration > 0 ? Math.min(1, actionTimer / actionDuration) : 0;

    if (action === 'skiff') {
      // Poised standing stance riding atop inverted umbrella skiff (leans into forward dash & gracefully pivots back!)
      const leanDir = skiffPhase === 'return' ? 0.12 : -0.12;
      pelvisY = 0.94 + Math.sin(elapsed * 12) * 0.035;
      torsoLeanZ = leanDir;
      torsoTwistY = skiffPhase === 'turn' ? Math.PI * 0.45 : -0.25;
      lHipZ = 0.28; lKneeZ = -0.24;
      rHipZ = -0.28; rKneeZ = -0.16;
      lArmZ = -0.52; lArmX = -0.28; lElbowZ = 0.32;
      rArmZ = 0.42; rElbowZ = 0.35;
    } else if (action === 'timestop_cast') {
      // Regal cane-tap flourish: brief tall lift anticipation -> crisp downward cobblestone tap!
      const tapWave = p < 0.32 ? p / 0.32 : 1 - (p - 0.32) / 0.68;
      pelvisY = 0.95 - (p > 0.32 ? 0.04 * (1 - p) : 0);
      torsoTwistY = 0.18;
      torsoLeanZ = p > 0.3 ? -0.06 : 0.04;
      headPitchZ = p > 0.3 ? -0.08 : 0.03;
      lHipZ = 0.12; lKneeZ = -0.08; rHipZ = -0.14; rKneeZ = -0.06;
      lArmZ = -0.45; lArmX = -0.25; lElbowZ = 0.85; // left hand poised behind Victorian back!
      rArmZ = 0.58 + tapWave * 0.22; rElbowZ = 0;
      umbZ = Math.PI - rArmZ;
    } else if (action === 'attack1') {
      // STREET FIGHTER HIT 1: Anticipation wind-up -> explosive hip/torso whip -> follow-through!
      if (p < 0.22) {
        const t = p / 0.22;
        pelvisY = 0.94 - 0.12 * t;
        pelvisX = -0.12 * t;
        torsoTwistY = -0.78 * t;
        torsoLeanZ = 0.1 * t;
        lHipZ = 0.36 * t; lKneeZ = -0.46 * t;
        rHipZ = -0.28 * t; rKneeZ = -0.25 * t;
        lArmZ = 0.55 * t; lElbowZ = 0.45;
        rArmZ = Math.PI * 0.48; rArmY = -1.35 * t; rArmX = 0.25; rElbowZ = 0.1;
        umbZ = Math.PI;
      } else if (p < 0.65) {
        const t = (p - 0.22) / 0.43;
        const snap = 1 - Math.pow(1 - t, 3);
        pelvisY = 0.82 - 0.04 * Math.sin(t * Math.PI);
        pelvisX = -0.12 + 0.34 * snap;
        torsoTwistY = -0.78 + 1.68 * snap; // explosive 96° chest & hip drive!
        torsoLeanZ = -0.2 * snap;
        lHipZ = 0.56 * snap; lKneeZ = -0.58 * snap;
        rHipZ = -0.52 * snap; rKneeZ = -0.14;
        lArmZ = -0.88 * snap; lArmX = -0.3; lElbowZ = 0.2;
        rArmZ = Math.PI * 0.52; rArmY = -1.35 + 2.75 * snap; rArmX = 0.22; rElbowZ = 0;
        umbZ = Math.PI;
      } else {
        const t = (p - 0.65) / 0.35;
        pelvisY = lerp(0.84, 0.94, t);
        pelvisX = lerp(0.22, 0, t);
        torsoTwistY = lerp(0.9, 0, t);
        torsoLeanZ = lerp(-0.18, 0, t);
        lHipZ = lerp(0.5, 0.06, t); lKneeZ = lerp(-0.5, -0.05, t);
        rHipZ = lerp(-0.48, -0.08, t); rKneeZ = -0.12 * (1 - t);
        lArmZ = lerp(-0.85, -0.18, t);
        rArmZ = lerp(Math.PI * 0.52, 0.25, t); rArmY = lerp(1.4, 0, t); rElbowZ = 0.1 * t;
        umbZ = Math.PI;
      }
    } else if (action === 'attack2') {
      // STREET FIGHTER HIT 2: Low drop coil -> surging rising diagonal cleave!
      if (p < 0.2) {
        const t = p / 0.2;
        pelvisY = 0.94 - 0.17 * t;
        torsoTwistY = 0.72 * t;
        torsoLeanZ = -0.14 * t;
        lHipZ = 0.45 * t; lKneeZ = -0.62 * t;
        rHipZ = -0.38 * t; rKneeZ = -0.35 * t;
        lArmZ = -0.65 * t;
        rArmZ = Math.PI * 0.38; rArmY = 1.35 * t; rArmX = -0.25; rElbowZ = 0.12;
        umbZ = Math.PI;
      } else if (p < 0.66) {
        const t = (p - 0.2) / 0.46;
        const snap = 1 - Math.pow(1 - t, 3);
        pelvisY = 0.77 + 0.22 * snap; // explosive upward weight drive!
        pelvisX = 0.22 * snap;
        torsoTwistY = 0.72 - 1.56 * snap;
        torsoLeanZ = -0.14 + 0.26 * snap;
        lHipZ = 0.42 * (1 - snap * 0.4); lKneeZ = -0.25;
        rHipZ = -0.36; rKneeZ = -0.12;
        lArmZ = -0.78; lArmX = 0.22;
        rArmZ = Math.PI * 0.42 + 0.45 * snap; rArmY = 1.35 - 2.75 * snap; rArmX = -0.26; rElbowZ = 0;
        umbZ = Math.PI;
      } else {
        const t = (p - 0.66) / 0.34;
        pelvisY = lerp(0.98, 0.94, t);
        torsoTwistY = lerp(-0.84, 0, t);
        torsoLeanZ = lerp(0.12, 0, t);
        lHipZ = lerp(0.26, 0.06, t); rHipZ = lerp(-0.34, -0.08, t);
        rArmZ = lerp(Math.PI * 0.6, 0.24, t); rArmY = lerp(-1.4, 0, t);
        umbZ = Math.PI;
      }
    } else if (action === 'attack3') {
      // STREET FIGHTER HIT 3: Deep stepping kinetic pivot flourish finisher!
      if (p < 0.24) {
        const t = p / 0.24;
        pelvisY = 0.94 - 0.18 * t;
        torsoTwistY = -1.05 * t;
        torsoLeanZ = -0.12 * t;
        lHipZ = 0.52 * t; lKneeZ = -0.65 * t;
        rHipZ = -0.48 * t; rKneeZ = -0.22 * t;
        lArmZ = 0.62 * t;
        rArmZ = Math.PI * 0.5; rArmY = -1.5 * t; rElbowZ = 0;
        umbZ = Math.PI;
      } else if (p < 0.68) {
        const t = (p - 0.24) / 0.44;
        const snap = 1 - Math.pow(1 - t, 3.2);
        pelvisY = 0.76 + 0.06 * snap;
        pelvisX = 0.36 * snap;
        torsoTwistY = -1.05 + 2.25 * snap;
        torsoLeanZ = -0.24 * snap;
        lHipZ = 0.68 * snap; lKneeZ = -0.68 * snap;
        rHipZ = -0.66 * snap; rKneeZ = -0.1;
        lArmZ = -1.05 * snap; lArmX = -0.35; lElbowZ = 0.15;
        rArmZ = Math.PI * 0.53; rArmY = -1.5 + 3.15 * snap; rArmX = 0.12; rElbowZ = 0;
        umbZ = Math.PI;
      } else {
        const t = (p - 0.68) / 0.32;
        pelvisY = lerp(0.82, 0.94, t);
        pelvisX = lerp(0.36, 0, t);
        torsoTwistY = lerp(1.2, 0, t);
        torsoLeanZ = lerp(-0.24, 0, t);
        lHipZ = lerp(0.65, 0.06, t); lKneeZ = lerp(-0.65, -0.05, t);
        rHipZ = lerp(-0.64, -0.08, t); rKneeZ = -0.06;
        lArmZ = lerp(-1.0, -0.18, t);
        rArmZ = lerp(Math.PI * 0.53, 0.24, t); rArmY = lerp(1.65, 0, t);
        umbZ = Math.PI;
      }
    } else if (action === 'heavy_thrust') {
      // CLASSICAL MASTER ÉPÉE FENCING LUNGE (Snap-Shut Heavy Thrust!):
      if (p < 0.16) {
        // Snap-shut mechanical recoil & heavy rear-leg compression
        const t = p / 0.16;
        pelvisY = 0.94 - 0.22 * t;
        pelvisX = -0.18 * t;
        torsoTwistY = -0.62 * t;
        torsoLeanZ = 0.08 * t;
        lHipZ = 0.42 * t; lKneeZ = -0.58 * t;
        rHipZ = -0.45 * t; rKneeZ = -0.62 * t;
        lArmZ = 0.35 * t; lElbowZ = 0.8;
        rArmZ = 0.65; rElbowZ = 1.15 * t;
        umbZ = Math.PI - 0.6;
      } else if (p < 0.65) {
        // Explosive full-extension Victorian fencing lunge!
        const t = (p - 0.16) / 0.49;
        const snap = 1 - Math.pow(1 - t, 3.5);
        pelvisY = 0.72;
        pelvisX = -0.18 + 0.58 * snap;
        torsoTwistY = -0.62 + 1.38 * snap; // chest turns razor-sideways like an Olympic fencer!
        torsoLeanZ = -0.22 * snap;
        lHipZ = 0.78 * snap; lKneeZ = -0.82 * snap; // deep front fencing knee!
        rHipZ = -0.74 * snap; rKneeZ = -0.06; // fully locked trailing leg!
        lArmZ = -1.25 * snap; lArmX = -0.25; lElbowZ = 0.1; // aristocratic balance arm straight back!
        rArmZ = Math.PI * 0.52; rArmY = 0; rElbowZ = 0;
        umbZ = Math.PI;
      } else {
        const t = (p - 0.65) / 0.35;
        pelvisY = lerp(0.72, 0.94, t);
        pelvisX = lerp(0.4, 0, t);
        torsoTwistY = lerp(0.76, 0, t);
        torsoLeanZ = lerp(-0.22, 0, t);
        lHipZ = lerp(0.76, 0.06, t); lKneeZ = lerp(-0.8, -0.05, t);
        rHipZ = lerp(-0.72, -0.08, t); rKneeZ = -0.04;
        lArmZ = lerp(-1.2, -0.18, t);
        rArmZ = lerp(Math.PI * 0.52, 0.24, t); rElbowZ = 0.14 * t;
        umbZ = Math.PI;
      }
    } else if (guardState !== 'closed' || isGliding) {
      // 360° Ground-Clamped Open Umbrella Guard & Slow-Fall Glide!
      // Full-body braced rear-foot defensive stance tracking the mouse angle!
      const localAim = facing > 0 ? umbrellaAimAngle : Math.PI - umbrellaAimAngle;
      const clampedAim = THREE.MathUtils.clamp(localAim, 0.04, Math.PI - 0.04);
      const aimVerticalBias = Math.sin(clampedAim); // 0 = horizontal, 1 = straight overhead

      pelvisY = isAirborne ? 0.94 : 0.87 + aimVerticalBias * 0.05;
      torsoTwistY = -0.34; // angled defensive profile
      torsoLeanZ = (aimVerticalBias - 0.5) * 0.14;
      headPitchZ = (aimVerticalBias - 0.45) * 0.22;

      if (isAirborne) {
        lHipZ = -0.14; lKneeZ = -0.16;
        rHipZ = 0.18; rKneeZ = -0.12;
      } else if (speedRatio > 0.08) {
        const amp = 0.36 * speedRatio;
        lHipZ = Math.sin(stridePhase) * amp + 0.12;
        lKneeZ = -0.26 - Math.max(0, Math.cos(stridePhase)) * 0.28;
        rHipZ = Math.sin(stridePhase + Math.PI) * amp - 0.16;
        rKneeZ = -0.22 - Math.max(0, Math.cos(stridePhase + Math.PI)) * 0.28;
      } else {
        // Braced rear foot & bent front knee ready to deflect incoming impacts!
        lHipZ = 0.34; lKneeZ = -0.38;
        rHipZ = -0.36; rKneeZ = -0.22;
      }

      lArmZ = -0.38; lArmX = -0.22; lElbowZ = 0.65;
      rArmZ = clampedAim + Math.PI * 0.5;
      rElbowZ = 0;
      umbZ = Math.PI;
    } else if (isAirborne) {
      // Athletic airborne jump / fall posture
      pelvisY = 0.94;
      torsoLeanZ = THREE.MathUtils.clamp(-vy * 0.015, -0.14, 0.12);
      torsoTwistY = 0.08;
      lHipZ = vy > 0 ? 0.48 : 0.22; lKneeZ = vy > 0 ? -0.72 : -0.42;
      rHipZ = vy > 0 ? -0.24 : -0.16; rKneeZ = -0.26;
      lArmZ = -0.45; lElbowZ = 0.4;
      rArmZ = 0.35; rElbowZ = 0.22;
      umbZ = Math.PI - 0.52;
    } else if (speedRatio > 0.06) {
      // Measured aristocratic gentleman's stride with natural arm counter-swing & torso rotation!
      const amp = 0.54 * speedRatio;
      pelvisY = 0.94 + Math.abs(Math.sin(stridePhase)) * 0.048 * speedRatio;
      torsoTwistY = Math.sin(stridePhase) * 0.12 * speedRatio;
      torsoLeanZ = -0.055 * speedRatio;
      lHipZ = Math.sin(stridePhase) * amp;
      lKneeZ = Math.min(0, -Math.cos(stridePhase) * 0.52 * speedRatio - 0.08);
      rHipZ = Math.sin(stridePhase + Math.PI) * amp;
      rKneeZ = Math.min(0, -Math.cos(stridePhase + Math.PI) * 0.52 * speedRatio - 0.08);
      lArmZ = -0.16 - Math.sin(stridePhase) * 0.34 * speedRatio;
      lElbowZ = 0.25 + Math.max(0, Math.sin(stridePhase)) * 0.22 * speedRatio;
      rArmZ = 0.18 + Math.sin(stridePhase + Math.PI) * 0.26 * speedRatio;
      rElbowZ = 0.16;
      umbZ = Math.PI - rArmZ - 0.22;
    } else {
      // Dignified aristocratic idle breathing & subtle weight shift
      const breathe = Math.sin(elapsed * 2.1);
      const sway = Math.sin(elapsed * 1.05);
      pelvisY = 0.94 + breathe * 0.014;
      torsoTwistY = sway * 0.045;
      torsoLeanZ = breathe * 0.014;
      headPitchZ = -breathe * 0.018;
      lHipZ = 0.07; lKneeZ = -0.05;
      rHipZ = -0.09; rKneeZ = -0.03;
      lArmZ = -0.18 - breathe * 0.03; lElbowZ = 0.32;
      rArmZ = 0.2 + breathe * 0.02; rElbowZ = 0.14;
      umbZ = Math.PI - rArmZ - 0.24;
    }

    // Apply hierarchical transforms smoothly
    const jointSnap = Math.min(1, dt * (action.startsWith('attack') || action === 'heavy_thrust' ? 28 : 16));
    this.pelvisPivot.position.y = lerp(this.pelvisPivot.position.y, pelvisY, jointSnap);
    this.pelvisPivot.position.x = lerp(this.pelvisPivot.position.x, pelvisX, jointSnap);

    this.torsoGroup.rotation.y = lerp(this.torsoGroup.rotation.y, torsoTwistY, jointSnap);
    this.torsoGroup.rotation.z = lerp(this.torsoGroup.rotation.z, torsoLeanZ, jointSnap);
    this.headGroup.rotation.z = lerp(this.headGroup.rotation.z, headPitchZ, jointSnap);
    // Keep head looking steadily toward target despite torso twist!
    this.headGroup.rotation.y = lerp(this.headGroup.rotation.y, -torsoTwistY * 0.55, jointSnap);

    this.leftLegPivot.rotation.z = lerp(this.leftLegPivot.rotation.z, lHipZ, jointSnap);
    this.leftShinPivot.rotation.z = lerp(this.leftShinPivot.rotation.z, lKneeZ, jointSnap);
    this.rightLegPivot.rotation.z = lerp(this.rightLegPivot.rotation.z, rHipZ, jointSnap);
    this.rightShinPivot.rotation.z = lerp(this.rightShinPivot.rotation.z, rKneeZ, jointSnap);

    this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, lArmZ, jointSnap);
    this.leftArmPivot.rotation.x = lerp(this.leftArmPivot.rotation.x, lArmX, jointSnap);
    this.leftForearmPivot.rotation.z = lerp(this.leftForearmPivot.rotation.z, lElbowZ, jointSnap);

    this.rightArmPivot.rotation.set(
      lerp(this.rightArmPivot.rotation.x, rArmX, jointSnap),
      lerp(this.rightArmPivot.rotation.y, rArmY, jointSnap),
      lerp(this.rightArmPivot.rotation.z, rArmZ, jointSnap)
    );
    this.rightForearmPivot.rotation.z = lerp(this.rightForearmPivot.rotation.z, rElbowZ, jointSnap);

    // 5. Umbrella parent attachment (skiff beneath boots vs gloved right hand)
    if (action === 'skiff') {
      if (this.umbrellaRoot.parent !== this.skiffAnchor) this.skiffAnchor.add(this.umbrellaRoot);
      this.umbrellaRoot.position.set(0.06, 0.96, 0);
      this.umbrellaRoot.rotation.set(0, 0, Math.PI - (skiffPhase === 'return' ? -0.1 : 0.1));
    } else {
      if (this.umbrellaRoot.parent !== this.rightForearmPivot) this.rightForearmPivot.add(this.umbrellaRoot);
      this.umbrellaRoot.position.set(0, -0.35, 0);
      this.umbrellaRoot.rotation.set(0, 0, umbZ);
    }

    // 6. Physically animate 8 Mithril Umbrella Canopy Ribs opening & closing
    const open = THREE.MathUtils.clamp(umbrellaOpenAmount, 0, 1);
    const ribSpread = 0.07 + open * 1.18;
    const panelWidthScale = 0.08 + open * 0.96;
    for (let i = 0; i < this.umbrellaRibPivots.length; i++) {
      this.umbrellaRibPivots[i].rotation.x = ribSpread;
      this.umbrellaPanels[i].scale.set(panelWidthScale, 1, 1);
    }

    const isAttacking = action.startsWith('attack') || action === 'heavy_thrust';
    const targetBladeScale = action === 'heavy_thrust' ? 2.4 : isAttacking ? 1.7 : 0.72;
    this.silverBladeMesh.scale.y = lerp(this.silverBladeMesh.scale.y, targetBladeScale, Math.min(1, dt * 18));

    const auraTarget =
      action === 'skiff'
        ? 0.85 + Math.sin(elapsed * 14) * 0.1
        : guardState === 'active'
          ? 0.48 + Math.sin(elapsed * 7) * 0.12
          : 0;
    this.guardAuraMat.opacity = lerp(this.guardAuraMat.opacity, auraTarget, Math.min(1, dt * 16));

    // 7. Live 6-Panel Spring-Damper Cloth-Physics Coat-Tails reacting to velocity, lunges, & torso torque!
    const forwardSpeedLocal = vx * facing;
    const targetTailDrag =
      THREE.MathUtils.clamp(-forwardSpeedLocal * 0.072, -0.82, 0.45) +
      (isGliding ? -0.48 : isAirborne && vy < -2 ? -0.36 : 0) +
      (action === 'heavy_thrust' ? -0.62 : 0) -
      Math.abs(torsoTwistY) * 0.24;

    for (let i = 0; i < this.coatTails.length; i++) {
      const windWave = Math.sin(elapsed * 4.5 + i * 1.15) * (0.055 + Math.abs(forwardSpeedLocal) * 0.015);
      const target = targetTailDrag + windWave;
      const force = (target - this.tailAngles[i]) * 36 - this.tailVelocities[i] * 7.4;
      this.tailVelocities[i] += force * dt;
      this.tailAngles[i] += this.tailVelocities[i] * dt;
      this.coatTails[i].rotation.z = this.tailAngles[i];
    }
    this.mantlePivot.rotation.z = this.tailAngles[0] * 0.35;
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
