import * as THREE from 'three';
import { AcousticEnvironment, WeatherMode } from '../types/game';
import { WaterRipplePool } from './AtmosphereShaders';

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  length: number;
}

interface MapleLeaf {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  vRotX: number;
  vRotY: number;
  vRotZ: number;
  phase: number;
  scale: number;
}

interface CanopyBounceDrop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  active: boolean;
}

export interface UmbrellaRainShield {
  active: boolean;
  centerX: number;
  centerY: number;
  radius: number;
  aimAngle: number;
}

export class WeatherSystem {
  public readonly group = new THREE.Group();
  private readonly rainMesh: THREE.InstancedMesh;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly drops: RainDrop[] = [];
  private readonly rainCount = 900;

  private readonly bounceMesh: THREE.InstancedMesh;
  private readonly bounces: CanopyBounceDrop[] = [];
  private bounceCursor = 0;

  private readonly leafMesh: THREE.InstancedMesh;
  private readonly leafMat: THREE.MeshBasicMaterial;
  private readonly leaves: MapleLeaf[] = [];
  private readonly leafCount = 150;

  private readonly dummy = new THREE.Object3D();
  private mode: WeatherMode = 'storm_leaves';
  private rainRippleTimer = 0;

  // Continuous diagonal rain slant matching Gothic storm atmosphere
  private readonly rainSlantX = -4.2;

  constructor(mapleLeafMap: THREE.CanvasTexture) {
    const rainGeo = new THREE.PlaneGeometry(0.022, 1.0);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#cfddee'),
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, this.rainMat, this.rainCount);
    this.rainMesh.frustumCulled = false;

    for (let i = 0; i < this.rainCount; i++) {
      this.drops.push({
        x: (Math.random() - 0.5) * 44,
        y: Math.random() * 22,
        z: -10 + Math.random() * 19,
        speed: 18 + Math.random() * 10,
        length: 0.95 + Math.random() * 1.15,
      });
    }
    this.group.add(this.rainMesh);

    // Deflected rainwater splash sparks spraying off the open umbrella's curved canopy!
    const bounceGeo = new THREE.SphereGeometry(0.036, 5, 5);
    const bounceMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d6e5f4'),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const maxBounce = 96;
    this.bounceMesh = new THREE.InstancedMesh(bounceGeo, bounceMat, maxBounce);
    this.bounceMesh.frustumCulled = false;
    for (let i = 0; i < maxBounce; i++) {
      this.bounces.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, maxAge: 0.28, active: false,
      });
    }
    this.group.add(this.bounceMesh);

    // Drifting crimson maple leaves
    const leafGeo = new THREE.PlaneGeometry(0.45, 0.45);
    this.leafMat = new THREE.MeshBasicMaterial({
      map: mapleLeafMap,
      transparent: true,
      alphaTest: 0.08,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.leafMesh = new THREE.InstancedMesh(leafGeo, this.leafMat, this.leafCount);
    this.leafMesh.frustumCulled = false;

    for (let i = 0; i < this.leafCount; i++) {
      const isForeground = i < 28;
      this.leaves.push({
        x: (Math.random() - 0.5) * 46,
        y: Math.random() * 18,
        z: isForeground ? 4.2 + Math.random() * 5.2 : -6 + Math.random() * 9.5,
        vx: -1.4 - Math.random() * 1.6,
        vy: -0.95 - Math.random() * 1.1,
        rotX: Math.random() * Math.PI * 2,
        rotY: Math.random() * Math.PI * 2,
        rotZ: Math.random() * Math.PI * 2,
        vRotX: (Math.random() - 0.5) * 2.8,
        vRotY: (Math.random() - 0.5) * 3.2,
        vRotZ: (Math.random() - 0.5) * 2.4,
        phase: Math.random() * Math.PI * 2,
        scale: isForeground ? 1.35 + Math.random() * 0.95 : 0.65 + Math.random() * 0.65,
      });
    }
    this.group.add(this.leafMesh);
  }

  public setMode(mode: WeatherMode): void {
    this.mode = mode;
  }

  private spawnCanopyBounce(x: number, y: number, z: number, sideDir: number): void {
    const b = this.bounces[this.bounceCursor];
    this.bounceCursor = (this.bounceCursor + 1) % this.bounces.length;
    b.active = true;
    b.age = 0;
    b.maxAge = 0.2 + Math.random() * 0.16;
    b.x = x;
    b.y = y;
    b.z = z;
    b.vx = sideDir * (1.4 + Math.random() * 2.2);
    b.vy = 1.6 + Math.random() * 2.4;
    b.vz = (Math.random() - 0.5) * 1.6;
  }

  public update(
    dt: number,
    elapsed: number,
    cameraX: number,
    cameraY: number,
    acousticEnv: AcousticEnvironment,
    getGroundY: (x: number) => number,
    ripples: WaterRipplePool,
    shield: UmbrellaRainShield
  ): void {
    // Strictly ZERO rain or outdoor leaves inside buildings or underground vaults!
    const isOutdoor = acousticEnv === 'outdoor';
    this.group.visible = isOutdoor;
    if (!isOutdoor) return;

    const rainActiveCount =
      this.mode === 'tempest'
        ? this.rainCount
        : this.mode === 'storm_leaves'
          ? Math.floor(this.rainCount * 0.88)
          : this.mode === 'drizzle'
            ? Math.floor(this.rainCount * 0.52)
            : Math.floor(this.rainCount * 0.3);

    this.rainMat.opacity =
      this.mode === 'tempest'
        ? 0.52
        : this.mode === 'storm_leaves'
          ? 0.44
          : this.mode === 'drizzle'
            ? 0.34
            : 0.22;

    const leafActiveCount =
      this.mode === 'storm_leaves'
        ? this.leafCount
        : this.mode === 'tempest'
          ? Math.floor(this.leafCount * 0.85)
          : this.mode === 'drizzle'
            ? Math.floor(this.leafCount * 0.3)
            : Math.floor(this.leafCount * 0.22);

    const spanX = 44;
    const minX = cameraX - spanX * 0.5;
    const maxX = cameraX + spanX * 0.5;
    const minY = cameraY - 9;
    const maxY = cameraY + 15;
    const slantAngle = Math.atan2(this.rainSlantX, -22);
    const slantSlope = this.rainSlantX / -22; // horizontal shift per meter of fall

    for (let i = 0; i < this.rainCount; i++) {
      if (i >= rainActiveCount) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const d = this.drops[i];
      let occludedUnderUmbrella = false;

      if (dt > 0) {
        const prevY = d.y;
        d.x += this.rainSlantX * dt;
        d.y -= d.speed * dt;

        // Physical Umbrella Rain-Blocking Collision & Dry Shelter Corridor!
        if (shield.active && Math.abs(d.z) < 1.95) {
          // Project drop position along diagonal rain vector up to canopy height
          const dyBelow = shield.centerY - d.y;
          if (dyBelow >= -0.35) {
            const xAtCanopy = d.x - dyBelow * slantSlope;
            const dxFromCenter = xAtCanopy - shield.centerX;
            const canopyDomeCurve = Math.sqrt(
              Math.max(0, 1 - (dxFromCenter / shield.radius) * (dxFromCenter / shield.radius))
            );
            const canopySurfaceY = shield.centerY - 0.15 + canopyDomeCurve * 0.38;

            if (Math.abs(dxFromCenter) <= shield.radius) {
              // Raindrop just struck the upper curved canopy surface -> deflect & spawn bounce droplets!
              if (prevY >= canopySurfaceY - 0.15 && d.y <= canopySurfaceY + 0.2) {
                const sideDir = dxFromCenter >= 0 ? 1 : -1;
                this.spawnCanopyBounce(d.x, canopySurfaceY + 0.04, d.z * 0.35, sideDir);
                // Recycle deflected drop back to sky immediately so it never passes through!
                d.y = maxY - Math.random() * 2;
                d.x = minX + Math.random() * spanX;
                occludedUnderUmbrella = true;
              } else if (d.y < canopySurfaceY) {
                // Inside dry shelter corridor directly beneath the umbrella canopy!
                occludedUnderUmbrella = true;
              }
            }
          }
        }

        if (d.y < minY) {
          d.y = maxY - Math.random() * 2;
          d.x = minX + Math.random() * spanX;
        }
        if (d.x < minX) d.x += spanX;
        if (d.x > maxX) d.x -= spanX;
      } else if (shield.active && Math.abs(d.z) < 1.95) {
        // Keep dry shelter zone cleanly preserved even when frozen in Time Stop!
        const dyBelow = shield.centerY - d.y;
        if (dyBelow > 0) {
          const xAtCanopy = d.x - dyBelow * slantSlope;
          if (Math.abs(xAtCanopy - shield.centerX) <= shield.radius) {
            occludedUnderUmbrella = true;
          }
        }
      }

      if (occludedUnderUmbrella) {
        this.dummy.scale.set(0, 0, 0);
      } else {
        this.dummy.position.set(d.x, d.y, d.z);
        this.dummy.rotation.set(0, 0, -slantAngle);
        this.dummy.scale.set(1, d.length, 1);
      }
      this.dummy.updateMatrix();
      this.rainMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rainMesh.instanceMatrix.needsUpdate = true;

    // Update deflected umbrella canopy bounce droplets
    for (let i = 0; i < this.bounces.length; i++) {
      const b = this.bounces[i];
      if (!b.active) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.bounceMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      if (dt > 0) {
        b.age += dt;
        if (b.age >= b.maxAge) {
          b.active = false;
          this.dummy.scale.set(0, 0, 0);
          this.dummy.updateMatrix();
          this.bounceMesh.setMatrixAt(i, this.dummy.matrix);
          continue;
        }
        b.vy -= 14.5 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
      }
      const life = 1 - b.age / b.maxAge;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(Math.max(0.01, life * 1.15));
      this.dummy.updateMatrix();
      this.bounceMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.bounceMesh.instanceMatrix.needsUpdate = true;

    // Update drifting crimson maple leaves
    for (let i = 0; i < this.leafCount; i++) {
      if (i >= leafActiveCount) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.leafMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const l = this.leaves[i];
      if (dt > 0) {
        const gust = Math.sin(elapsed * 1.4 + l.phase) * 0.85;
        l.x += (l.vx + gust) * dt;
        l.y += (l.vy + Math.cos(elapsed * 2.1 + l.phase) * 0.35) * dt;
        l.rotX += l.vRotX * dt;
        l.rotY += l.vRotY * dt;
        l.rotZ += l.vRotZ * dt;

        if (l.y < minY) {
          l.y = maxY;
          l.x = minX + Math.random() * spanX;
        }
        if (l.x < minX - 2) l.x += spanX + 4;
        if (l.x > maxX + 2) l.x -= spanX + 4;
      }

      this.dummy.position.set(l.x, l.y, l.z);
      this.dummy.rotation.set(l.rotX, l.rotY, l.rotZ);
      this.dummy.scale.setScalar(l.scale);
      this.dummy.updateMatrix();
      this.leafMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.leafMesh.instanceMatrix.needsUpdate = true;

    // Ambient raindrop puddle ripples (skipping dry shelter zone directly under Glenn's open umbrella!)
    if (dt > 0 && (this.mode === 'storm_leaves' || this.mode === 'tempest' || this.mode === 'drizzle')) {
      this.rainRippleTimer -= dt;
      const interval = this.mode === 'tempest' ? 0.05 : this.mode === 'storm_leaves' ? 0.07 : 0.14;
      if (this.rainRippleTimer <= 0) {
        this.rainRippleTimer = interval;
        const rx = cameraX + (Math.random() - 0.5) * 24;
        const rz = (Math.random() - 0.5) * 4.5;
        const gy = getGroundY(rx);
        const underShield =
          shield.active &&
          Math.abs(rz) < 1.2 &&
          Math.abs(rx - (shield.centerX + (shield.centerY - gy) * slantSlope)) < shield.radius;
        if (!underShield) {
          ripples.spawn(rx, gy, rz, 0.32 + Math.random() * 0.36, 0.55 + Math.random() * 0.25, '#b6cde0');
        }
      }
    }
  }
}
