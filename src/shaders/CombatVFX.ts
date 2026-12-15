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

function createCurvedSlashGeometry(radius = 2.1, width = 0.72, arcAngle = Math.PI * 0.88): THREE.BufferGeometry {
  const segs = 32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = -arcAngle * 0.5 + t * arcAngle;
    // Taper tip & tail smoothly like a razor crescent cleave
    const widthProfile = Math.sin(t * Math.PI) * width;
    const rOuter = radius + widthProfile * 0.52;
    const rInner = Math.max(0.25, radius - widthProfile * 0.58);

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Slightly curved in 3D so horizontal swings read clearly on a 2.5D plane
    const zCurve = Math.sin(t * Math.PI) * 0.48;

    positions.push(cos * rInner, sin * rInner * 0.35, zCurve * 0.5);
    uvs.push(t, 0);

    positions.push(cos * rOuter, sin * rOuter * 0.35, zCurve);
    uvs.push(t, 1);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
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
      uCoreColor: { value: new THREE.Color(isHeavy ? '#ffffff' : '#eef7ff') },
      uWaterColor: { value: new THREE.Color(isFrozenEcho ? '#7ae2ff' : isHeavy ? '#5fd4ff' : '#4ab8eb') },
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
        // Sweeping crescent wipe from tail (0) to leading edge (1)
        float head = clamp(uProgress * 2.4, 0.0, 1.15);
        float tail = clamp((uProgress - 0.25) * 1.45, 0.0, 1.0);
        float sweepMask = smoothstep(tail - 0.08, tail + 0.16, vUv.x) * (1.0 - smoothstep(head - 0.12, head + 0.04, vUv.x));

        // When frozen in Time Stop, keep the entire glowing crescent hovering until release!
        if (uFrozen > 0.5) {
          float pulse = 0.72 + 0.28 * sin(uTime * 8.0 + vUv.x * 12.0);
          sweepMask = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x)) * pulse;
        }

        // Sharp silver outer blade edge + swirling water spray inner trail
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

export function createAqueousPhantomMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.72 },
      uRippleBurst: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        float wobble = sin(pos.y * 8.0 - uTime * 6.5) * 0.016 + cos(pos.x * 9.0 + uTime * 5.0) * 0.012;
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
        float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 2.2);
        float caustic = sin(vWorldPos.y * 16.0 - uTime * 8.0) * cos(vWorldPos.x * 14.0 + uTime * 5.0) * 0.5 + 0.5;
        vec3 deepAqua = vec3(0.08, 0.36, 0.56);
        vec3 rimSilver = vec3(0.74, 0.96, 1.0) * (1.2 + uRippleBurst * 0.8);
        vec3 col = mix(deepAqua, rimSilver, clamp(fresnel * 0.85 + caustic * 0.28, 0.0, 1.0));
        float alpha = clamp(0.26 + fresnel * 0.65 + uRippleBurst * 0.2, 0.0, 0.95) * uOpacity;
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

  private readonly dropletMesh: THREE.InstancedMesh;
  private readonly droplets: DropletParticle[] = [];
  private dropletCursor = 0;
  private readonly dummy = new THREE.Object3D();

  private readonly shockwaves: CaneShockwave[] = [];

  constructor() {
    this.heavyLanceGeo.rotateZ(-Math.PI / 2);

    // Water splash droplet pool (for Water-Shift dodge, slashes, skiff wake, phantom impact bursts)
    const dropGeo = new THREE.SphereGeometry(0.075, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#bceeff'),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const maxDrops = 260;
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

    // Cane-tap ground shockwave pool
    const waveGeo = new THREE.PlaneGeometry(1, 1);
    waveGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uProgress: { value: 1 },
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
          varying vec2 vUv;
          void main() {
            float d = length(vUv - vec2(0.5)) * 2.0;
            float r = uProgress;
            float mainRing = exp(-pow((d - r) * 24.0, 2.0));
            float innerRing = exp(-pow((d - r * 0.72) * 32.0, 2.0)) * 0.55;
            float fade = 1.0 - smoothstep(0.55, 1.0, uProgress);
            vec3 col = mix(vec3(0.82, 0.92, 1.0), vec3(0.95, 0.82, 0.56), mainRing);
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
    mesh.position.x += facing * 0.45;
    mesh.position.z += 0.25;

    // Angled 3D-arcing horizontal cleaves clearly legible on 2.5D plane
    const flipY = facing < 0 ? Math.PI : 0;
    if (comboStep === 1) {
      mesh.rotation.set(0.38, flipY, -0.14 * facing);
    } else if (comboStep === 2) {
      mesh.rotation.set(-0.42, flipY, 0.28 * facing);
      mesh.scale.set(1.08, -1.0, 1.08);
    } else {
      mesh.rotation.set(0.18, flipY, 0.06 * facing);
      mesh.scale.set(1.26, 1.15, 1.26);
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
      baseScale: comboStep === 3 ? 1.26 : 1.05,
    });

    // Spray water droplets along the silver arc
    this.spawnWaterBurst(
      new THREE.Vector3(origin.x + facing * 1.4, origin.y + 1.25, origin.z + 0.15),
      14,
      facing * 4.5,
      2.6
    );
  }

  public spawnHeavyThrust(origin: THREE.Vector3, facing: 1 | -1, isTimeStopped: boolean): void {
    // Piercing helical silver-water lance + wide horizontal flash ring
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
          vec3 col = mix(vec3(0.36, 0.82, 1.0), vec3(1.15, 1.25, 1.35), tip * 0.65 + spiral * 0.35);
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
    mesh.position.set(origin.x + facing * 1.9, origin.y + 1.22, origin.z + 0.15);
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

    // Also add an outer sweeping cleave arc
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
        if (s.mat.uniforms.uFrozen) {
          s.mat.uniforms.uFrozen.value = 0.0;
        }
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
      p.maxAge = 0.35 + Math.random() * 0.42;
      p.scale = 0.55 + Math.random() * 1.15;
      p.pos.set(
        origin.x + (Math.random() - 0.5) * 0.4,
        origin.y + (Math.random() - 0.5) * 0.4,
        origin.z + (Math.random() - 0.5) * 0.35
      );
      p.vel.set(
        biasVx + (Math.random() - 0.5) * spread * 2.0,
        1.2 + Math.random() * spread * 1.25,
        (Math.random() - 0.5) * spread * 1.1
      );
    }
  }

  public update(dt: number, elapsed: number): void {
    // Update slash arcs
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      if (s.mat.uniforms.uTime) s.mat.uniforms.uTime.value = elapsed;

      if (s.frozenInTimeStop) {
        // Hover crisply in mid-air during Time Stop!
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

    // Update water droplets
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
      p.vel.y -= 13.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const life = 1.0 - p.age / p.maxAge;
      this.dummy.position.copy(p.pos);
      this.dummy.scale.setScalar(p.scale * life);
      this.dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.dropletMesh.instanceMatrix.needsUpdate = true;

    // Update cane-tap shockwaves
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
