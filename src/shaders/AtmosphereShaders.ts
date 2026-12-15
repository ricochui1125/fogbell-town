import * as THREE from 'three';
import { LightingMode } from '../types/game';

export interface AtmospherePalette {
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPosition: THREE.Vector3;
  fillColor: THREE.Color;
  fillIntensity: number;
  mistColor: THREE.Color;
  mistOpacity: number;
  moonOpacity: number;
  lampMultiplier: number;
  stainedGlassEmissive: number;
  waterTint: THREE.Color;
}

export const ATMOSPHERE_PALETTES: Record<LightingMode, AtmospherePalette> = {
  // Matches Reference Screenshot #1: cool slate-blue overcast mist, thick low fog, luminous stained glass & warm lamps
  overcast: {
    skyTop: new THREE.Color('#5a6b80'),
    skyMid: new THREE.Color('#78899c'),
    skyHorizon: new THREE.Color('#a3b1bf'),
    fogColor: new THREE.Color('#8e9dad'),
    fogDensity: 0.017,
    ambientColor: new THREE.Color('#9cb0c7'),
    ambientIntensity: 1.35,
    sunColor: new THREE.Color('#d4e0ee'),
    sunIntensity: 1.55,
    sunPosition: new THREE.Vector3(-18, 36, 26),
    fillColor: new THREE.Color('#768da8'),
    fillIntensity: 0.75,
    mistColor: new THREE.Color('#c7d3df'),
    mistOpacity: 0.56,
    moonOpacity: 0.16,
    lampMultiplier: 1.25,
    stainedGlassEmissive: 1.35,
    waterTint: new THREE.Color('#3b4e63'),
  },
  // Rich burnished Gothic twilight: amber-plum horizon, indigo zenith, dramatic lamp glow
  twilight: {
    skyTop: new THREE.Color('#19223b'),
    skyMid: new THREE.Color('#3e3554'),
    skyHorizon: new THREE.Color('#8f5d5c'),
    fogColor: new THREE.Color('#4a3e54'),
    fogDensity: 0.016,
    ambientColor: new THREE.Color('#756684'),
    ambientIntensity: 0.95,
    sunColor: new THREE.Color('#f2a574'),
    sunIntensity: 1.65,
    sunPosition: new THREE.Vector3(-34, 18, 22),
    fillColor: new THREE.Color('#495c8c'),
    fillIntensity: 0.7,
    mistColor: new THREE.Color('#7d6c80'),
    mistOpacity: 0.44,
    moonOpacity: 0.65,
    lampMultiplier: 1.85,
    stainedGlassEmissive: 1.55,
    waterTint: new THREE.Color('#272b42'),
  },
  // Matches Reference Screenshot #2: deep midnight indigo, colossal luminous full moon, golden bokeh lanterns
  fullmoon: {
    skyTop: new THREE.Color('#091024'),
    skyMid: new THREE.Color('#152242'),
    skyHorizon: new THREE.Color('#25365e'),
    fogColor: new THREE.Color('#18243f'),
    fogDensity: 0.0145,
    ambientColor: new THREE.Color('#4a628f'),
    ambientIntensity: 0.82,
    sunColor: new THREE.Color('#b6d0ff'),
    sunIntensity: 1.7,
    sunPosition: new THREE.Vector3(24, 34, -18),
    fillColor: new THREE.Color('#2b4070'),
    fillIntensity: 0.65,
    mistColor: new THREE.Color('#3c527a'),
    mistOpacity: 0.36,
    moonOpacity: 1.0,
    lampMultiplier: 2.35,
    stainedGlassEmissive: 1.65,
    waterTint: new THREE.Color('#142038'),
  },
};

export function createSkyBackdropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: ATMOSPHERE_PALETTES.overcast.skyTop.clone() },
      uMidColor: { value: ATMOSPHERE_PALETTES.overcast.skyMid.clone() },
      uHorizonColor: { value: ATMOSPHERE_PALETTES.overcast.skyHorizon.clone() },
      uMoonOpacity: { value: ATMOSPHERE_PALETTES.overcast.moonOpacity },
      uMoonUv: { value: new THREE.Vector2(0.52, 0.57) },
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
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uMoonOpacity;
      uniform vec2 uMoonUv;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float y = clamp(vUv.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.05, 0.52, y));
        col = mix(col, uTopColor, smoothstep(0.45, 0.96, y));

        // Drifting storm cloud bands
        vec2 cloudUv = vec2(vUv.x * 5.2 + uTime * 0.012, vUv.y * 3.4);
        float c1 = fbm(cloudUv);
        float c2 = fbm(cloudUv * 1.9 - vec2(uTime * 0.018, 0.3));
        float clouds = smoothstep(0.38, 0.78, c1 * 0.65 + c2 * 0.35);
        col = mix(col, mix(uHorizonColor, vec3(0.86, 0.9, 0.96), 0.25), clouds * 0.22 * smoothstep(0.15, 0.65, y));

        // Subtle stars when moon is bright (night/twilight)
        if (uMoonOpacity > 0.35) {
          vec2 starCell = floor(vUv * vec2(160.0, 80.0));
          float starRand = hash(starCell);
          if (starRand > 0.992) {
            float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + starRand * 80.0);
            col += vec3(0.85, 0.92, 1.0) * twinkle * smoothstep(0.42, 0.85, y) * (uMoonOpacity - 0.3);
          }
        }

        // Luminous Full Moon framed cleanly in the night sky
        vec2 delta = (vUv - uMoonUv) * vec2(2.15, 1.0);
        float dist = length(delta);

        // Outer atmospheric moon corona
        float halo = exp(-dist * 5.8) * 0.62 + exp(-dist * 16.0) * 0.55;
        col += vec3(0.84, 0.9, 1.0) * halo * uMoonOpacity;

        // Crisp glowing lunar disc with subtle mare craters
        float moonEdge = 1.0 - smoothstep(0.068, 0.073, dist);
        if (moonEdge > 0.001) {
          float mare = fbm(delta * 26.0 + vec2(3.1, 1.7));
          vec3 moonCol = mix(vec3(0.88, 0.92, 0.98), vec3(1.18, 1.17, 1.12), smoothstep(0.32, 0.68, mare));
          col = mix(col, moonCol, moonEdge * uMoonOpacity);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: false,
  });
}

export function createVolumetricMistMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: ATMOSPHERE_PALETTES.overcast.mistColor.clone() },
      uOpacity: { value: ATMOSPHERE_PALETTES.overcast.mistOpacity },
      uSeed: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vec2(vWorldPos.x * 0.085 + uTime * 0.08 + uSeed, vUv.y * 2.2);
        float n1 = fbm(p);
        float n2 = fbm(p * 1.75 - vec2(uTime * 0.045, 0.5));
        float density = smoothstep(0.24, 0.82, n1 * 0.6 + n2 * 0.4);

        float vFade = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.32, 0.98, vUv.y));
        float hFade = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.96, 1.0, vUv.x));

        float alpha = density * vFade * hFade * uOpacity;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createOceanWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: ATMOSPHERE_PALETTES.overcast.waterTint.clone() },
      uMoonColor: { value: new THREE.Color('#c8dcff') },
      uLampColor: { value: new THREE.Color('#ffbe66') },
      uMoonStrength: { value: 0.45 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 pos = position;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        float wave = sin(wp.x * 0.42 + wp.z * 0.21 + uTime * 1.6) * 0.11
                   + cos(wp.z * 0.58 - wp.x * 0.17 - uTime * 1.2) * 0.08
                   + sin((wp.x * 0.77 + wp.z * 1.13) + uTime * 2.2) * 0.035;
        pos.y += wave;
        vWave = wave;
        wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uMoonColor;
      uniform vec3 uLampColor;
      uniform float uMoonStrength;
      varying vec3 vWorldPos;
      varying float vWave;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Organic non-repeating coastal ripple shimmer (no grid artifacts!)
        vec2 wp = vWorldPos.xz;
        float r1 = noise(wp * vec2(0.65, 1.45) + vec2(uTime * 0.45, -uTime * 0.35));
        float r2 = noise(wp * vec2(1.35, 2.8) + vec2(-uTime * 0.6, uTime * 0.5));
        float ridge = smoothstep(0.62, 0.94, r1 * 0.55 + r2 * 0.45);
        float glint = pow(ridge, 3.0);

        vec3 col = uTint * (0.76 + vWave * 1.25 + r1 * 0.22);

        // Soft organic horizontal moonlight streaks on dark canal & ocean ripples
        col += uMoonColor * glint * (0.22 + uMoonStrength * 0.48);

        // Gentle warm amber reflection ribbons beneath bridge & harbor lanterns
        float warmBand = smoothstep(0.55, 0.92, noise(wp * vec2(0.18, 0.42) + vec2(0.0, uTime * 0.25)));
        col += uLampColor * ridge * warmBand * 0.24;

        // Subtle crest foam
        float foam = smoothstep(0.14, 0.21, vWave) * r2;
        col = mix(col, vec3(0.76, 0.84, 0.9), foam * 0.26);

        gl_FragColor = vec4(col, 0.94);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

export function createReverseFlowWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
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
      varying vec2 vUv;

      void main() {
        // Notice: flowing UPWARD (-uTime on vUv.y) against gravity!
        float stream1 = sin(vUv.x * 22.0 + sin(vUv.y * 8.0 - uTime * 3.8) * 1.4) * 0.5 + 0.5;
        float ribbons = smoothstep(0.42, 0.92, sin((vUv.y * 14.0 - uTime * 5.2) + stream1 * 2.0) * 0.5 + 0.5);
        float bubbles = smoothstep(0.84, 0.98, sin(vUv.x * 42.0) * cos(vUv.y * 26.0 - uTime * 7.5));

        vec3 base = mix(vec3(0.12, 0.42, 0.52), vec3(0.36, 0.86, 0.94), ribbons * 0.72);
        base += vec3(0.72, 0.98, 1.0) * bubbles * 0.85;

        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float vertFade = smoothstep(0.0, 0.1, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float alpha = (0.38 + ribbons * 0.34 + bubbles * 0.2) * edgeFade * vertFade;
        gl_FragColor = vec4(base, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export interface RippleInstance {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  maxAge: number;
  maxRadius: number;
  active: boolean;
}

export class WaterRipplePool {
  public readonly group = new THREE.Group();
  private readonly ripples: RippleInstance[] = [];
  private cursor = 0;

  constructor(poolSize = 48) {
    const geom = new THREE.PlaneGeometry(2, 2);
    geom.rotateX(-Math.PI / 2);

    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uProgress: { value: 1.0 },
          uColor: { value: new THREE.Color('#b6daf2') },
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
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float d = length(vUv - vec2(0.5)) * 2.0;
            float r1 = uProgress * 0.95;
            float r2 = max(0.0, uProgress - 0.18) * 0.85;
            float ring1 = exp(-pow((d - r1) * 22.0, 2.0));
            float ring2 = exp(-pow((d - r2) * 26.0, 2.0)) * 0.55;
            float fade = (1.0 - uProgress) * (1.0 - uProgress);
            float alpha = (ring1 + ring2) * fade * 0.65;
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.ripples.push({
        mesh,
        mat,
        age: 1,
        maxAge: 0.7,
        maxRadius: 1,
        active: false,
      });
    }
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    maxRadius = 0.75,
    maxAge = 0.72,
    colorHex = '#b6daf2'
  ): void {
    const r = this.ripples[this.cursor];
    this.cursor = (this.cursor + 1) % this.ripples.length;
    r.active = true;
    r.age = 0;
    r.maxAge = maxAge;
    r.maxRadius = maxRadius;
    r.mesh.position.set(x, y + 0.035, z);
    r.mesh.scale.setScalar(maxRadius);
    r.mat.uniforms.uProgress.value = 0;
    r.mat.uniforms.uColor.value.set(colorHex);
    r.mesh.visible = true;
  }

  public update(dt: number): void {
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.age += dt;
      const p = r.age / r.maxAge;
      if (p >= 1) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        r.mat.uniforms.uProgress.value = p;
      }
    }
  }
}
