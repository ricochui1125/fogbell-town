import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const BokehDofShader = {
  uniforms: {
    tWorldColor: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.5 },
    uCameraFar: { value: 180.0 },
    uFocusDistance: { value: 16.5 },
    uFocusRange: { value: 5.5 },
    uMaxBlur: { value: 7.5 },
    uEnabled: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tWorldColor;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uFocusDistance;
    uniform float uFocusRange;
    uniform float uMaxBlur;
    uniform float uEnabled;
    varying vec2 vUv;

    float getLinearDepth(vec2 uv) {
      float d = texture2D(tDepth, uv).x;
      float viewZ = perspectiveDepthToViewZ(d, uCameraNear, uCameraFar);
      return -viewZ;
    }

    float computeCoC(float depth) {
      float diff = depth - uFocusDistance;
      if (diff > 0.0) {
        return clamp((diff - uFocusRange * 0.55) / (uFocusRange * 3.1), 0.0, 1.0);
      } else {
        return clamp((-diff - uFocusRange * 0.45) / (uFocusRange * 1.9), 0.0, 0.72);
      }
    }

    void main() {
      vec4 centerCol = texture2D(tWorldColor, vUv);
      if (uEnabled < 0.5) {
        gl_FragColor = centerCol;
        return;
      }

      float centerDepth = getLinearDepth(vUv);
      float centerCoC = computeCoC(centerDepth);

      if (centerCoC < 0.025) {
        gl_FragColor = centerCol;
        return;
      }

      vec2 texel = 1.0 / uResolution;
      float radius = centerCoC * uMaxBlur;

      vec3 acc = centerCol.rgb;
      float weightSum = 1.0;
      const float GOLDEN_ANGLE = 2.39996323;

      for (int i = 1; i <= 12; i++) {
        float fi = float(i);
        float r = sqrt(fi / 12.0) * radius;
        float theta = fi * GOLDEN_ANGLE;
        vec2 offset = vec2(cos(theta), sin(theta)) * r * texel;
        vec2 sampleUv = clamp(vUv + offset, vec2(0.001), vec2(0.999));

        float sampleDepth = getLinearDepth(sampleUv);
        float sampleCoC = computeCoC(sampleDepth);

        float bleedGuard = (sampleDepth < centerDepth - 2.2) ? sampleCoC : 1.0;
        vec3 sCol = texture2D(tWorldColor, sampleUv).rgb;

        float luma = dot(sCol, vec3(0.299, 0.587, 0.114));
        float bokehBoost = 1.0 + smoothstep(0.62, 1.35, luma) * 2.4 * centerCoC;

        float w = bleedGuard * bokehBoost;
        acc += sCol * w;
        weightSum += w;
      }

      gl_FragColor = vec4(acc / weightSum, centerCol.a);
    }
  `,
};

const TimeStopCompositeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tWorldDepth: { value: null as THREE.Texture | null },
    tGlennColor: { value: null as THREE.Texture | null },
    tGlennDepth: { value: null as THREE.Texture | null },
    uAspect: { value: 16 / 9 },
    uTime: { value: 0 },
    uTimeStopStrength: { value: 0 },
    uRippleRadius: { value: 0 },
    uRippleOrigin: { value: new THREE.Vector2(0.5, 0.45) },
    uVignetteStrength: { value: 0.30 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tWorldDepth;
    uniform sampler2D tGlennColor;
    uniform sampler2D tGlennDepth;
    uniform float uAspect;
    uniform float uTime;
    uniform float uTimeStopStrength;
    uniform float uRippleRadius;
    uniform vec2 uRippleOrigin;
    uniform float uVignetteStrength;
    varying vec2 vUv;

    vec3 acesToneMap(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec2 uv = vUv;
      vec2 delta = (uv - uRippleOrigin) * vec2(uAspect, 1.0);
      float dist = length(delta);

      float ringDist = abs(dist - uRippleRadius);
      float ringWave = exp(-pow(ringDist * 26.0, 2.0)) * uTimeStopStrength * step(0.01, uRippleRadius) * (1.0 - smoothstep(1.4, 2.2, uRippleRadius));
      if (ringWave > 0.002) {
        vec2 dir = normalize(delta + vec2(0.0001));
        uv += dir * sin(ringDist * 55.0 - uTime * 14.0) * 0.0085 * ringWave;
      }

      vec3 worldCol = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;

      if (uTimeStopStrength > 0.002) {
        float insideWave = 1.0 - smoothstep(uRippleRadius - 0.06, uRippleRadius + 0.02, dist);
        float monoFactor = insideWave * uTimeStopStrength;

        float luma = dot(worldCol, vec3(0.26, 0.59, 0.15));
        float contrastLuma = max(0.0, (luma - 0.35) * 1.18 + 0.35);
        vec3 monoCol = vec3(contrastLuma) * vec3(0.92, 0.96, 1.06);

        monoCol += vec3(0.85, 0.95, 1.15) * ringWave * 1.1;

        vec4 glennSample = texture2D(tGlennColor, vUv);
        float glennDepth = texture2D(tGlennDepth, vUv).x;
        float worldDepth = texture2D(tWorldDepth, vUv).x;

        float isGlennVisible = step(0.02, glennSample.a) * step(glennDepth, worldDepth + 0.002);
        vec3 baseResult = mix(worldCol, monoCol, monoFactor);
        vec3 vividGlenn = mix(worldCol, glennSample.rgb * 1.18, glennSample.a);
        worldCol = mix(baseResult, vividGlenn, isGlennVisible * monoFactor);
      }

      // Vignette in linear space
      vec2 centered = vUv - vec2(0.5);
      float vig = 1.0 - dot(centered, centered) * uVignetteStrength * 2.0;
      worldCol *= clamp(vig, 0.48, 1.0);

      // ACES Filmic tone mapping + linear -> sRGB
      worldCol = acesToneMap(worldCol * 1.08);
      worldCol = pow(worldCol, vec3(1.0 / 2.2));

      gl_FragColor = vec4(worldCol, 1.0);
    }
  `,
};

export class PostProcessingPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly worldRT: THREE.WebGLRenderTarget;
  private readonly glennRT: THREE.WebGLRenderTarget;
  private readonly composer: EffectComposer;
  private readonly bokehPass: ShaderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly compositePass: ShaderPass;

  public dofEnabled = true;

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;

    const rtParams: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      samples: 0,
    };

    this.worldRT = new THREE.WebGLRenderTarget(width, height, rtParams);
    this.worldRT.depthTexture = new THREE.DepthTexture(width, height);
    this.worldRT.depthTexture.type = THREE.UnsignedIntType;

    this.glennRT = new THREE.WebGLRenderTarget(width, height, rtParams);
    this.glennRT.depthTexture = new THREE.DepthTexture(width, height);
    this.glennRT.depthTexture.type = THREE.UnsignedIntType;

    this.composer = new EffectComposer(renderer);
    this.composer.setSize(width, height);

    this.bokehPass = new ShaderPass(BokehDofShader, 'none');
    this.bokehPass.uniforms.uResolution.value.set(width, height);
    this.composer.addPass(this.bokehPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.34, 0.55, 0.84);
    this.composer.addPass(this.bloomPass);

    this.compositePass = new ShaderPass(TimeStopCompositeShader);
    this.compositePass.uniforms.uAspect.value = width / Math.max(1, height);
    this.compositePass.renderToScreen = true;
    this.composer.addPass(this.compositePass);
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.worldRT.setSize(w, h);
    this.glennRT.setSize(w, h);
    this.composer.setSize(w, h);
    this.bokehPass.uniforms.uResolution.value.set(w, h);
    this.bloomPass.setSize(w, h);
    this.compositePass.uniforms.uAspect.value = w / h;
  }

  public render(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    worldGroup: THREE.Object3D,
    colorPreservedGroups: THREE.Object3D[],
    focusDistance: number,
    time: number,
    timeStopStrength: number,
    rippleRadius: number,
    rippleOriginNdc: THREE.Vector2
  ): void {
    this.renderer.setRenderTarget(this.worldRT);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear(true, true, true);
    this.renderer.render(scene, camera);

    if (timeStopStrength > 0.002) {
      const prevFog = scene.fog;
      const prevWorldVis = worldGroup.visible;
      const hiddenChildren: THREE.Object3D[] = [];
      const preservedSet = new Set<THREE.Object3D>(colorPreservedGroups);
      for (const child of scene.children) {
        if (child instanceof THREE.Light || preservedSet.has(child)) continue;
        if (child.visible) {
          child.visible = false;
          hiddenChildren.push(child);
        }
      }
      scene.fog = null;

      this.renderer.setRenderTarget(this.glennRT);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, true, true);
      this.renderer.render(scene, camera);

      for (const child of hiddenChildren) {
        child.visible = true;
      }
      worldGroup.visible = prevWorldVis;
      scene.fog = prevFog;
    }

    this.renderer.setRenderTarget(null);

    this.bokehPass.uniforms.tWorldColor.value = this.worldRT.texture;
    this.bokehPass.uniforms.tDepth.value = this.worldRT.depthTexture;
    this.bokehPass.uniforms.uCameraNear.value = camera.near;
    this.bokehPass.uniforms.uCameraFar.value = camera.far;
    this.bokehPass.uniforms.uFocusDistance.value = focusDistance;
    this.bokehPass.uniforms.uEnabled.value = this.dofEnabled ? 1.0 : 0.0;

    this.compositePass.uniforms.tWorldDepth.value = this.worldRT.depthTexture;
    this.compositePass.uniforms.tGlennColor.value = this.glennRT.texture;
    this.compositePass.uniforms.tGlennDepth.value = this.glennRT.depthTexture;
    this.compositePass.uniforms.uTime.value = time;
    this.compositePass.uniforms.uTimeStopStrength.value = timeStopStrength;
    this.compositePass.uniforms.uRippleRadius.value = rippleRadius;
    this.compositePass.uniforms.uRippleOrigin.value.copy(rippleOriginNdc);

    this.composer.render();
  }
}
