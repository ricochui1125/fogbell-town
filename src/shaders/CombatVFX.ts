import * as THREE from 'three';

interface SlashArc {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  duration: number;
  frozenInTimeStop: boolean;
  detonating: boolean;
  originPos: THREE.Vector3;
  baseScale: number;
}

interface DropletParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  scale: number;
  active: boolean;
}

interface CaneShockwave {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  maxAge: number;
  active: boolean;
}

function createCurvedSlashGeometry(radius = 2.15, width = 0.78, arcAngle = Math.PI * 0.92): THREE.BufferGeometry {
  const segs = 32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = -arcAngle * 0.5 + t * arcAngle;
    const widthProfile = Math.sin(t * Math.PI) * width;
    const rOuter = radius + widthProfile * 0.52;
    const rInner = Math.max(0.25, radius - widthProfile * 0.58);

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const zCurve = Math.sin(t * Math.PI) * 0.52;

    positions.push(cos * rInner, sin * rInner * 0.35, zCurve * 0.5);
    uvs.push(t, 0);
    positions.push(cos * rOuter, sin * rOuter * 0.35, zCurve);
    uvs.push(t, 1);

    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createSlashShaderMaterial(isHeavy: boolean, isFrozenEcho: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(isHeavy ? '#ffffff' : '#eef5fc') },
      uWaterColor: { value: new THREE.Color(isFrozenEcho ? '#9cd8f5' : '#8cb8d6') },
      uFrozen: { value: isFrozenEcho ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uWaterColor;
      uniform float uFrozen;
      varying vec2 vUv;

      void main() {
        float head = clamp(uProgress * 2.4, 0.0, 1.15);
        float tail = clamp((uProgress - 0.25) * 1.45, 0.0, 1.0);
        float sweepMask = smoothstep(tail - 0.08, tail + 0.16, vUv.x) * (1.0 - smoothstep(head - 0.12, head + 0.04, vUv.x));

        if (uFrozen > 0.5) {
          float pulse = 0.72 + 0.28 * sin(uTime * 8.0 + vUv.x * 12.0);
          sweepMask = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x)) * pulse;
        }

        float silverEdge = smoothstep(0.66, 0.95, vUv.y);
        float waterRibbon = sin(vUv.x * 26.0 - uTime * 14.0) * 0.5 + 0.5;
        float bodyMask = smoothstep(0.05, 0.35, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));

        vec3 col = mix(uWaterColor * (0.75 + waterRibbon * 0.55), uCoreColor * 1.65, silverEdge);
        float fade = uFrozen > 0.5 ? 0.92 : (1.0 - smoothstep(0.45, 1.0, uProgress));
        float alpha = sweepMask * bodyMask * fade * (0.7 + silverEdge * 0.55);

        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Natural refractive pale-silver / slate-blue rainwater shader for Q (Aqueous Phantom Form)
 * matching the surrounding storm rain color & lighting (NOT bright cartoon blue!).
 */
export function createAqueousPhantomMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.74 },
      uRippleBurst: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        float wobble = sin(pos.y * 9.0 - uTime * 7.0) * 0.014 + cos(pos.x * 9.0 + uTime * 5.2) * 0.011;
        pos += normal * wobble;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uRippleBurst;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;

      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 2.3);
        float caustic = sin(vWorldPos.y * 17.0 - uTime * 8.5) * cos(vWorldPos.x * 13.0 + uTime * 5.5) * 0.5 + 0.5;
        // Pale silver-slate rainwater matching the Fogbell Town storm atmosphere
        vec3 deepRainSlate = vec3(0.24, 0.33, 0.44);
        vec3 silverRim = vec3(0.84, 0.91, 0.98) * (1.15 + uRippleBurst * 0.75);
        vec3 col = mix(deepRainSlate, silverRim, clamp(fresnel * 0.85 + caustic * 0.25, 0.0, 1.0));
        float alpha = clamp(0.22 + fresnel * 0.66 + uRippleBurst * 0.22, 0.0, 0.92) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Sculpted horizontal surging liquid-water wave mesh used for SPACE (True Liquid-Water Dodge).
 * Matches the exact translucent pale-silver / slate-blue storm rainwater palette!
 */
function createWaterDodgeWaveGeometry(): THREE.BufferGeometry {
  // Smooth organic surging wave crest stretching horizontally along +X
  const geom = new THREE.SphereGeometry(1.0, 22, 14);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Flatten bottom to skim along cobblestones, sweep crest forward like a breaking rainwater surge!
    y = Math.max(-0.1, y * 0.55 + 0.42);
    x = x * 1.45 + y * 0.48; // forward curling wave crest!
    z = z * 0.48;
    // Taper trailing tail smoothly
    if (x < 0) {
      y *= Math.max(0.22, 1.0 + x * 0.42);
      z *= Math.max(0.25, 1.0 + x * 0.35);
    }
    pos.setXYZ(i, x, y, z);
  }
  geom.computeVertexNormals();
  return geom;
}

function createWaterDodgeWaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      varying float vHeight;
      void main() {
        vUv = uv;
        vec3 p = position;
        float ripple = sin(p.x * 6.5 - uTime * 18.0) * 0.065 + cos(p.y * 8.0 + uTime * 14.0) * 0.04;
        p += normal * ripple;
        vHeight = p.y;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      varying float vHeight;

      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 1.9);
        float streak = sin(vUv.x * 28.0 - uTime * 22.0) * 0.5 + 0.5;
        float foam = smoothstep(0.55, 0.95, vHeight) * (0.55 + 0.45 * streak);

        // Exact translucent pale-silver / cool slate rainwater matching surrounding rain!
        vec3 rainSlate = vec3(0.32, 0.42, 0.54);
        vec3 silverCrest = vec3(0.88, 0.94, 1.0);
        vec3 col = mix(rainSlate, silverCrest, clamp(fresnel * 0.78 + foam * 0.55, 0.0, 1.0));
        float alpha = clamp((0.28 + fresnel * 0.58 + foam * 0.3) * uIntensity, 0.0, 0.9);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export class CombatVFXManager {
  public readonly group = new THREE.Group();

  private readonly slashGeo = createCurvedSlashGeometry(2.15, 0.78, Math.PI * 0.92);
  private readonly heavyLanceGeo = new THREE.ConeGeometry(0.55, 3.6, 16, 1, true);
  private readonly slashes: SlashArc[] = [];

  // True liquid rainwater surge wave mesh + upward reform splash column for SPACE dodge!
  private readonly dodgeWaveMesh: THREE.Mesh;
  private readonly dodgeWaveMat: THREE.ShaderMaterial;
  private readonly reformSplashMesh: THREE.Mesh;
  private readonly reformSplashMat: THREE.ShaderMaterial;
  private reformAge = 1;
  private reformDur = 0.24;

  // Rainwater splash droplets (matching natural pale-silver/slate rainwater!)
  private readonly dropletMesh: THREE.InstancedMesh;
  private readonly droplets: DropletParticle[] = [];
  private dropletCursor = 0;
  private readonly dummy = new THREE.Object3D();

  private readonly shockwaves: CaneShockwave[] = [];

  // Ready hook for Boss Monocle Weakness Break shrinking target ring
  private readonly breakRingMesh: THREE.Mesh;
  private breakRingProgress = -1;

  constructor() {
    this.heavyLanceGeo.rotateZ(-Math.PI / 2);

    // Liquid rainwater dodge surge wave
    this.dodgeWaveMat = createWaterDodgeWaveMaterial();
    this.dodgeWaveMesh = new THREE.Mesh(createWaterDodgeWaveGeometry(), this.dodgeWaveMat);
    this.dodgeWaveMesh.visible = false;
    this.group.add(this.dodgeWaveMesh);

    // Upward vertical water splash fountain column when Glenn dissolves & reforms from SPACE dodge
    const colGeo = new THREE.CylinderGeometry(0.28, 0.62, 2.05, 16, 4, true);
    colGeo.translate(0, 1.02, 0);
    this.reformSplashMat = createWaterDodgeWaveMaterial();
    this.reformSplashMesh = new THREE.Mesh(colGeo, this.reformSplashMat);
    this.reformSplashMesh.visible = false;
    this.group.add(this.reformSplashMesh);

    // Rainwater splash droplet pool (natural silver-slate rainwater tint!)
    const dropGeo = new THREE.SphereGeometry(0.068, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d2e2f2'),
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const maxDrops = 320;
    this.dropletMesh = new THREE.InstancedMesh(dropGeo, dropMat, maxDrops);
    this.dropletMesh.frustumCulled = false;
    for (let i = 0; i < maxDrops; i++) {
      this.droplets.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 1,
        maxAge: 0.5,
        scale: 1,
        active: false,
      });
    }
    this.group.add(this.dropletMesh);

    // Cane-tap ground shockwave rings
    const waveGeo = new THREE.PlaneGeometry(1, 1);
    waveGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uProgress: { value: 1 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uProgress;
          varying vec2 vUv;
          void main() {
            float d = length(vUv - vec2(0.5)) * 2.0;
            float r = uProgress;
            float mainRing = exp(-pow((d - r) * 24.0, 2.0));
            float innerRing = exp(-pow((d - r * 0.72) * 32.0, 2.0)) * 0.55;
            float fade = 1.0 - smoothstep(0.55, 1.0, uProgress);
            vec3 col = mix(vec3(0.84, 0.92, 1.0), vec3(0.95, 0.82, 0.56), mainRing);
            float alpha = (mainRing + innerRing) * fade * 0.95;
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(waveGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({ mesh, mat, age: 1, maxAge: 1.1, active: false });
    }

    // Monocle Weakness Break Ring (ready for Boss encounters)
    this.breakRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 32),
      new THREE.MeshBasicMaterial({
        color: '#f2d28b',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.breakRingMesh.visible = false;
    this.group.add(this.breakRingMesh);
  }

  public updateWaterDodgeWave(active: boolean, x: number, y: number, facing: 1 | -1, progress: number): void {
    this.dodgeWaveMesh.visible = active;
    if (!active) return;

    // Smooth wave surge intensity envelope (peaks cleanly mid-dash!)
    const env = Math.sin(Math.min(1, progress) * Math.PI);
    this.dodgeWaveMat.uniforms.uIntensity.value = Math.max(0.2, env * 1.15);
    this.dodgeWaveMesh.position.set(x, y + 0.05, 0);
    this.dodgeWaveMesh.scale.set(facing * (0.95 + env * 0.45), 0.72 + env * 0.42, 0.92);
  }

  public spawnWaterReformColumn(x: number, y: number): void {
    this.reformAge = 0;
    this.reformDur = 0.26;
    this.reformSplashMesh.position.set(x, y, 0);
    this.reformSplashMesh.visible = true;
    this.spawnWaterBurst(new THREE.Vector3(x, y + 0.4, 0), 26, 0, 4.4);
  }

  public triggerWeaknessBreakWindow(worldPos: THREE.Vector3): void {
    this.breakRingMesh.position.copy(worldPos);
    this.breakRingProgress = 0;
    this.breakRingMesh.visible = true;
  }

  public spawnSweepSlash(
    origin: THREE.Vector3,
    facing: 1 | -1,
    comboStep: number,
    isTimeStopped: boolean
  ): void {
    const mat = createSlashShaderMaterial(false, isTimeStopped);
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.copy(origin);
    mesh.position.y += 1.25;
    mesh.position.x += facing * 0.55;
    mesh.position.z += 0.25;

    const flipY = facing < 0 ? Math.PI : 0;
    if (comboStep === 1) {
      mesh.rotation.set(0.38, flipY, -0.14 * facing);
    } else if (comboStep === 2) {
      mesh.rotation.set(-0.42, flipY, 0.28 * facing);
      mesh.scale.set(1.08, -1.0, 1.08);
    } else {
      mesh.rotation.set(0.18, flipY, 0.06 * facing);
      mesh.scale.set(1.28, 1.15, 1.28);
    }

    this.group.add(mesh);
    this.slashes.push({
      mesh,
      mat,
      age: 0,
      duration: 0.34,
      frozenInTimeStop: isTimeStopped,
      detonating: false,
      originPos: mesh.position.clone(),
      baseScale: comboStep === 3 ? 1.28 : 1.06,
    });

    this.spawnWaterBurst(
      new THREE.Vector3(origin.x + facing * 1.45, origin.y + 1.25, origin.z + 0.15),
      15,
      facing * 4.5,
      2.6
    );
  }

  public spawnHeavyThrust(origin: THREE.Vector3, facing: 1 | -1, isTimeStopped: boolean): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uFrozen: { value: isTimeStopped ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        uniform float uTime;
        uniform float uFrozen;
        varying vec2 vUv;
        void main() {
          float spiral = sin(vUv.x * 32.0 + vUv.y * 16.0 - uTime * 22.0) * 0.5 + 0.5;
          float tip = smoothstep(0.0, 0.85, vUv.y);
          float fade = uFrozen > 0.5 ? 0.92 : (1.0 - smoothstep(0.3, 1.0, uProgress));
          vec3 col = mix(vec3(0.55, 0.78, 0.94), vec3(1.18, 1.24, 1.32), tip * 0.65 + spiral * 0.35);
          float alpha = (0.35 + spiral * 0.65) * (1.0 - abs(vUv.y - 0.5) * 1.8) * fade;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(this.heavyLanceGeo, mat);
    mesh.position.set(origin.x + facing * 2.0, origin.y + 1.22, origin.z + 0.15);
    if (facing < 0) mesh.rotation.y = Math.PI;
    this.group.add(mesh);

    this.slashes.push({
      mesh,
      mat,
      age: 0,
      duration: 0.42,
      frozenInTimeStop: isTimeStopped,
      detonating: false,
      originPos: mesh.position.clone(),
      baseScale: 1.0,
    });

    this.spawnSweepSlash(origin, facing, 3, isTimeStopped);
    this.spawnWaterBurst(
      new THREE.Vector3(origin.x + facing * 2.1, origin.y + 1.2, origin.z),
      26,
      facing * 7.5,
      3.5
    );
  }

  public releaseFrozenTimeStopSlashes(): number {
    let released = 0;
    for (const s of this.slashes) {
      if (s.frozenInTimeStop) {
        s.frozenInTimeStop = false;
        s.detonating = true;
        s.age = 0;
        s.duration = 0.38;
        if (s.mat.uniforms.uFrozen) s.mat.uniforms.uFrozen.value = 0.0;
        this.spawnWaterBurst(s.originPos, 18, 0, 4.8);
        released++;
      }
    }
    return released;
  }

  public spawnCaneTapShockwave(pos: THREE.Vector3): void {
    const wave = this.shockwaves.find((w) => !w.active) ?? this.shockwaves[0];
    wave.active = true;
    wave.age = 0;
    wave.maxAge = 1.15;
    wave.mesh.position.set(pos.x, pos.y + 0.06, pos.z);
    wave.mesh.scale.setScalar(1);
    wave.mesh.visible = true;
    wave.mat.uniforms.uProgress.value = 0;
  }

  public spawnWaterBurst(
    origin: THREE.Vector3,
    count: number,
    biasVx = 0,
    spread = 3.2
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.droplets[this.dropletCursor];
      this.dropletCursor = (this.dropletCursor + 1) % this.droplets.length;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.34 + Math.random() * 0.4;
      p.scale = 0.55 + Math.random() * 1.15;
      p.pos.set(
        origin.x + (Math.random() - 0.5) * 0.42,
        origin.y + (Math.random() - 0.5) * 0.38,
        origin.z + (Math.random() - 0.5) * 0.35
      );
      p.vel.set(
        biasVx + (Math.random() - 0.5) * spread * 2.0,
        1.4 + Math.random() * spread * 1.35,
        (Math.random() - 0.5) * spread * 1.1
      );
    }
  }

  public update(dt: number, elapsed: number): void {
    this.dodgeWaveMat.uniforms.uTime.value = elapsed;
    this.reformSplashMat.uniforms.uTime.value = elapsed;

    // Upward water splash column when dissolving / reforming from Liquid-Water Dodge
    if (this.reformSplashMesh.visible) {
      this.reformAge += dt;
      const p = this.reformAge / this.reformDur;
      if (p >= 1) {
        this.reformSplashMesh.visible = false;
      } else {
        const stretchY = 0.35 + Math.sin(p * Math.PI) * 1.05;
        const flareR = 0.75 + p * 0.65;
        this.reformSplashMesh.scale.set(flareR, stretchY, flareR);
        this.reformSplashMat.uniforms.uIntensity.value = (1 - p) * 1.2;
      }
    }

    // Optional Boss Monocle Weakness Break ring animation
    if (this.breakRingProgress >= 0) {
      this.breakRingProgress += dt * 0.85;
      if (this.breakRingProgress >= 1) {
        this.breakRingProgress = -1;
        this.breakRingMesh.visible = false;
      } else {
        const sc = 2.6 - this.breakRingProgress * 2.1;
        this.breakRingMesh.scale.setScalar(sc);
      }
    }

    // Slashes
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      if (s.mat.uniforms.uTime) s.mat.uniforms.uTime.value = elapsed;
      if (s.frozenInTimeStop) {
        s.mat.uniforms.uProgress.value = 0.42;
        continue;
      }
      s.age += dt;
      const p = s.age / s.duration;
      if (p >= 1) {
        this.group.remove(s.mesh);
        s.mat.dispose();
        this.slashes.splice(i, 1);
      } else {
        s.mat.uniforms.uProgress.value = p;
        if (s.detonating) {
          const boost = 1.0 + Math.sin(p * Math.PI) * 0.25;
          s.mesh.scale.setScalar(s.baseScale * boost);
        }
      }
    }

    // Water droplets
    for (let i = 0; i < this.droplets.length; i++) {
      const p = this.droplets[i];
      if (!p.active) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.dropletMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.dropletMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vel.y -= 13.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const life = 1.0 - p.age / p.maxAge;
      this.dummy.position.copy(p.pos);
      this.dummy.scale.setScalar(p.scale * life);
      this.dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.dropletMesh.instanceMatrix.needsUpdate = true;

    // Cane-tap shockwaves
    for (const w of this.shockwaves) {
      if (!w.active) continue;
      w.age += dt;
      const p = w.age / w.maxAge;
      if (p >= 1) {
        w.active = false;
        w.mesh.visible = false;
      } else {
        w.mat.uniforms.uProgress.value = p;
        w.mesh.scale.setScalar(2.0 + p * 26.0);
      }
    }
  }
}
