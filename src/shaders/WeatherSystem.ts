import * as THREE from 'three';
import { WeatherMode } from '../types/game';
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

export class WeatherSystem {
  public readonly group = new THREE.Group();
  private readonly rainMesh: THREE.InstancedMesh;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly drops: RainDrop[] = [];
  private readonly rainCount = 820;

  private readonly leafMesh: THREE.InstancedMesh;
  private readonly leafMat: THREE.MeshBasicMaterial;
  private readonly leaves: MapleLeaf[] = [];
  private readonly leafCount = 155;

  private readonly dummy = new THREE.Object3D();
  private mode: WeatherMode = 'storm_leaves';
  private rainRippleTimer = 0;

  // Slanted diagonal rainfall angle matching Screenshot #1
  private readonly rainSlantX = -4.2;

  constructor(mapleLeafMap: THREE.CanvasTexture) {
    // Rain streaks
    const rainGeo = new THREE.PlaneGeometry(0.022, 1.0);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d2e2f5'),
      transparent: true,
      opacity: 0.42,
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
        z: -10 + Math.random() * 19, // spans background, midground, and close foreground!
        speed: 17 + Math.random() * 11,
        length: 0.95 + Math.random() * 1.15,
      });
    }
    this.group.add(this.rainMesh);

    // Drifting crimson maple leaves (midground + large softly out-of-focus foreground leaves!)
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

  public getMode(): WeatherMode {
    return this.mode;
  }

  public update(
    dt: number,
    elapsed: number,
    cameraX: number,
    cameraY: number,
    getGroundY: (x: number) => number,
    ripples: WaterRipplePool
  ): void {
    const rainActiveCount =
      this.mode === 'storm_leaves'
        ? this.rainCount
        : this.mode === 'drizzle'
          ? Math.floor(this.rainCount * 0.55)
          : this.mode === 'mist'
            ? Math.floor(this.rainCount * 0.18)
            : Math.floor(this.rainCount * 0.25);

    this.rainMat.opacity =
      this.mode === 'storm_leaves'
        ? 0.44
        : this.mode === 'drizzle'
          ? 0.34
          : 0.16;

    const leafActiveCount =
      this.mode === 'storm_leaves'
        ? this.leafCount
        : this.mode === 'drizzle'
          ? Math.floor(this.leafCount * 0.35)
          : Math.floor(this.leafCount * 0.22);

    const spanX = 44;
    const minX = cameraX - spanX * 0.5;
    const maxX = cameraX + spanX * 0.5;
    const minY = cameraY - 9;
    const maxY = cameraY + 15;
    const slantAngle = Math.atan2(this.rainSlantX, -22);

    for (let i = 0; i < this.rainCount; i++) {
      if (i >= rainActiveCount) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const d = this.drops[i];
      if (dt > 0) {
        d.x += this.rainSlantX * dt;
        d.y -= d.speed * dt;
        if (d.y < minY) {
          d.y = maxY - Math.random() * 2;
          d.x = minX + Math.random() * spanX;
        }
        if (d.x < minX) d.x += spanX;
        if (d.x > maxX) d.x -= spanX;
      }

      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.rotation.set(0, 0, -slantAngle);
      this.dummy.scale.set(1, d.length, 1);
      this.dummy.updateMatrix();
      this.rainMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rainMesh.instanceMatrix.needsUpdate = true;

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

    // Ambient raindrop puddles ripples on wet ground
    if (dt > 0 && (this.mode === 'storm_leaves' || this.mode === 'drizzle')) {
      this.rainRippleTimer -= dt;
      const interval = this.mode === 'storm_leaves' ? 0.065 : 0.13;
      if (this.rainRippleTimer <= 0) {
        this.rainRippleTimer = interval;
        const rx = cameraX + (Math.random() - 0.5) * 24;
        const rz = (Math.random() - 0.5) * 4.5;
        const gy = getGroundY(rx);
        ripples.spawn(rx, gy, rz, 0.32 + Math.random() * 0.36, 0.55 + Math.random() * 0.25, '#a8cee8');
      }
    }
  }
}
