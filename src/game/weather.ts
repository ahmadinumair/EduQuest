import * as THREE from 'three';
import type { WeatherMode, WeatherType } from '../types/game';
import type { DayNightAtmosphere } from './dayNight';
import { groundHeightAt } from './terrain';

export const WEATHER_LABELS: Record<WeatherType, string> = {
  cerah: 'Cerah Tropis',
  kabut_pagi: 'Kabut Pagi',
  hujan_ringan: 'Hujan Tropis',
};

export const WEATHER_DESCRIPTIONS: Record<WeatherType, string> = {
  cerah: 'Langit cerah dan suasana nyaman menyinari Knowledge Island.',
  kabut_pagi: 'Kabut tipis menyelimuti lembah dan hutan pulau.',
  hujan_ringan: 'Hujan tropis turun menyegarkan pepohonan dan perairan pulau.',
};

interface WeatherModifier {
  fogDensity: number;
  skyTintStrength: number;
  skyTintDay: THREE.Color;
  skyTintNight: THREE.Color;
  sunGlowMult: number;
  keyLightMult: number;
  hemiMult: number;
  rimMult: number;
  cloudOpacity: number;
  cloudDarken: number;
  waterDarken: number;
  rainAmount: number;
  mistAmount: number;
  cloudCover: number;
}

const MODIFIERS: Record<WeatherType, WeatherModifier> = {
  cerah: {
    fogDensity: 0.0042,
    skyTintStrength: 0,
    skyTintDay: new THREE.Color(0xdcf0fa),
    skyTintNight: new THREE.Color(0x111e3b),
    sunGlowMult: 1.0,
    keyLightMult: 1.0,
    hemiMult: 1.0,
    rimMult: 1.0,
    cloudOpacity: 0.9,
    cloudDarken: 0.0,
    waterDarken: 0.0,
    rainAmount: 0,
    mistAmount: 0,
    cloudCover: 0.0,
  },
  kabut_pagi: {
    fogDensity: 0.0132,
    skyTintStrength: 0.42,
    skyTintDay: new THREE.Color(0xdce6ed),
    skyTintNight: new THREE.Color(0x283854),
    sunGlowMult: 0.52,
    keyLightMult: 0.72,
    hemiMult: 1.06,
    rimMult: 0.78,
    cloudOpacity: 0.94,
    cloudDarken: 0.06,
    waterDarken: 0.14,
    rainAmount: 0,
    mistAmount: 1.0,
    cloudCover: 0.42,
  },
  hujan_ringan: {
    fogDensity: 0.0108,
    skyTintStrength: 0.58,
    skyTintDay: new THREE.Color(0x73889c),
    skyTintNight: new THREE.Color(0x131d30),
    sunGlowMult: 0.12,
    keyLightMult: 0.48,
    hemiMult: 0.85,
    rimMult: 0.55,
    cloudOpacity: 0.96,
    cloudDarken: 0.36,
    waterDarken: 0.28,
    rainAmount: 1.0,
    mistAmount: 0.26,
    cloudCover: 0.86,
  },
};

const WEATHER_CYCLE: WeatherType[] = ['cerah', 'kabut_pagi', 'hujan_ringan'];
const CYCLE_INTERVAL_SEC = 45;

// Pre-allocated scratch colors for zero-GC updates
const _skyTop = new THREE.Color();
const _skyMid = new THREE.Color();
const _skyHorizon = new THREE.Color();
const _fogCol = new THREE.Color();
const _tintCol = new THREE.Color();
const _cloudCol = new THREE.Color();
const _waterCol = new THREE.Color();
const _rainDayCol = new THREE.Color(0xcbe4f7);
const _rainNightCol = new THREE.Color(0x5e7899);
const _mistDayCol = new THREE.Color(0xf1f7fb);
const _mistNightCol = new THREE.Color(0x475c7a);
const _darkSlate = new THREE.Color(0x162233);

function createMistSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(240, 247, 252, 0.55)');
  grad.addColorStop(0.5, 'rgba(232, 242, 248, 0.22)');
  grad.addColorStop(1, 'rgba(232, 242, 248, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface WeatherSceneTargets {
  scene: THREE.Scene;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  skyMat: THREE.ShaderMaterial;
  cloudMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshPhysicalMaterial;
}

export class DynamicWeatherSystem {
  private targets: WeatherSceneTargets;
  private mode: WeatherMode = 'auto';
  private activeWeather: WeatherType = 'cerah';
  private cycleIndex = 0;
  private cycleTimer = 0;

  private rainIntensity = 0;
  private mistIntensity = 0;
  private cloudCoverBlend = 0;
  private skyTintBlend = 0;
  private sunGlowMultBlend = 1;
  private keyLightMultBlend = 1;
  private hemiMultBlend = 1;
  private rimMultBlend = 1;
  private cloudDarkenBlend = 0;
  private waterDarkenBlend = 0;

  // Rain streaks (LineSegments)
  private rainCount: number;
  private rainPositions: Float32Array;
  private rainVelocities: Float32Array;
  private rainLines: THREE.LineSegments;
  private rainMat: THREE.LineBasicMaterial;
  private rainGeo: THREE.BufferGeometry;

  // Ground/water splash rings (InstancedMesh)
  private splashCount: number;
  private splashInst: THREE.InstancedMesh;
  private splashMat: THREE.MeshBasicMaterial;
  private splashData: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  private splashDummy = new THREE.Object3D();

  // Morning mist wisps (Points)
  private mistCount: number;
  private mistPositions: Float32Array;
  private mistSeeds: Float32Array;
  private mistPoints: THREE.Points;
  private mistMat: THREE.PointsMaterial;
  private mistTex: THREE.CanvasTexture;
  private mistGeo: THREE.BufferGeometry;

  private onWeatherChange?: (weather: WeatherType, isAuto: boolean) => void;

  constructor(
    targets: WeatherSceneTargets,
    isSoftwareGl: boolean,
    onWeatherChange?: (weather: WeatherType, isAuto: boolean) => void
  ) {
    this.targets = targets;
    this.onWeatherChange = onWeatherChange;

    // 1. Rain Streak Particles (diagonal falling streaks in local volume around player)
    this.rainCount = isSoftwareGl ? 650 : 1400;
    this.rainPositions = new Float32Array(this.rainCount * 6);
    this.rainVelocities = new Float32Array(this.rainCount);

    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 68;
      const ry = Math.random() * 32;
      const rz = (Math.random() - 0.5) * 68;
      this.rainVelocities[i] = 24 + Math.random() * 10;

      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.18;
      this.rainPositions[idx + 4] = ry + 1.15;
      this.rainPositions[idx + 5] = rz - 0.08;
    }

    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe4f7,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.targets.scene.add(this.rainLines);

    // 2. Rain Splash Rings on Ground/Water
    this.splashCount = isSoftwareGl ? 24 : 52;
    const ringGeo = new THREE.RingGeometry(0.12, 0.24, 14);
    ringGeo.rotateX(-Math.PI / 2);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xdbeeff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.splashInst = new THREE.InstancedMesh(ringGeo, this.splashMat, this.splashCount);
    this.splashInst.frustumCulled = false;
    this.splashInst.visible = false;

    for (let i = 0; i < this.splashCount; i++) {
      this.splashData.push({
        x: (Math.random() - 0.5) * 34,
        y: 1,
        z: (Math.random() - 0.5) * 34,
        phase: Math.random(),
        speed: 1.6 + Math.random() * 0.9,
      });
    }
    this.targets.scene.add(this.splashInst);

    // 3. Mist Wisps (drifting low over island terrain)
    this.mistCount = isSoftwareGl ? 55 : 110;
    this.mistPositions = new Float32Array(this.mistCount * 3);
    this.mistSeeds = new Float32Array(this.mistCount);

    for (let i = 0; i < this.mistCount; i++) {
      const mx = (Math.random() - 0.5) * 140;
      const mz = (Math.random() - 0.5) * 150 - 10;
      const my = Math.max(0.8, groundHeightAt(mx, mz)) + 1.4 + Math.random() * 2.8;
      this.mistPositions[i * 3] = mx;
      this.mistPositions[i * 3 + 1] = my;
      this.mistPositions[i * 3 + 2] = mz;
      this.mistSeeds[i] = Math.random() * Math.PI * 2;
    }

    this.mistTex = createMistSpriteTexture();
    this.mistGeo = new THREE.BufferGeometry();
    this.mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPositions, 3));
    this.mistMat = new THREE.PointsMaterial({
      map: this.mistTex,
      size: 16,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xf1f7fb,
    });
    this.mistPoints = new THREE.Points(this.mistGeo, this.mistMat);
    this.mistPoints.frustumCulled = false;
    this.mistPoints.visible = false;
    this.targets.scene.add(this.mistPoints);
  }

  public setMode(mode: WeatherMode) {
    this.mode = mode;
    if (mode !== 'auto' && mode !== this.activeWeather) {
      this.activeWeather = mode;
      this.cycleTimer = 0;
      this.onWeatherChange?.(this.activeWeather, false);
    } else if (mode === 'auto') {
      this.cycleTimer = 0;
    }
  }

  public getMode(): WeatherMode {
    return this.mode;
  }

  public getCurrentWeather(): WeatherType {
    return this.activeWeather;
  }

  public getRainIntensity(): number {
    return this.rainIntensity;
  }

  public getCloudCoverFactor(): number {
    return this.cloudCoverBlend;
  }

  public update(
    delta: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    atmo: DayNightAtmosphere
  ) {
    // Periodic auto-cycling
    if (this.mode === 'auto') {
      this.cycleTimer += delta;
      if (this.cycleTimer >= CYCLE_INTERVAL_SEC) {
        this.cycleTimer = 0;
        this.cycleIndex = (this.cycleIndex + 1) % WEATHER_CYCLE.length;
        this.activeWeather = WEATHER_CYCLE[this.cycleIndex];
        this.onWeatherChange?.(this.activeWeather, true);
      }
    }

    const mod = MODIFIERS[this.activeWeather];

    // Smoothly damp weather modifier scalars
    this.skyTintBlend = THREE.MathUtils.damp(this.skyTintBlend, mod.skyTintStrength, 0.75, delta);
    this.sunGlowMultBlend = THREE.MathUtils.damp(this.sunGlowMultBlend, mod.sunGlowMult, 0.75, delta);
    this.keyLightMultBlend = THREE.MathUtils.damp(this.keyLightMultBlend, mod.keyLightMult, 0.75, delta);
    this.hemiMultBlend = THREE.MathUtils.damp(this.hemiMultBlend, mod.hemiMult, 0.75, delta);
    this.rimMultBlend = THREE.MathUtils.damp(this.rimMultBlend, mod.rimMult, 0.75, delta);
    this.cloudDarkenBlend = THREE.MathUtils.damp(this.cloudDarkenBlend, mod.cloudDarken, 0.75, delta);
    this.waterDarkenBlend = THREE.MathUtils.damp(this.waterDarkenBlend, mod.waterDarken, 0.75, delta);
    this.cloudCoverBlend = THREE.MathUtils.damp(this.cloudCoverBlend, mod.cloudCover, 0.75, delta);

    // 1. Compose Day/Night baseline + weather tint
    _tintCol.copy(mod.skyTintDay).lerp(mod.skyTintNight, atmo.nightFactor);

    _skyTop.copy(atmo.skyTop).lerp(_tintCol, this.skyTintBlend * 0.72);
    _skyMid.copy(atmo.skyMid).lerp(_tintCol, this.skyTintBlend * 0.85);
    _skyHorizon.copy(atmo.skyHorizon).lerp(_tintCol, this.skyTintBlend);
    _fogCol.copy(atmo.fogColor).lerp(_tintCol, this.skyTintBlend);

    if (this.targets.scene.background instanceof THREE.Color) {
      this.targets.scene.background.copy(_fogCol);
    }
    if (this.targets.scene.fog instanceof THREE.FogExp2) {
      this.targets.scene.fog.color.copy(_fogCol);
      this.targets.scene.fog.density = THREE.MathUtils.damp(
        this.targets.scene.fog.density,
        mod.fogDensity,
        0.75,
        delta
      );
    }

    (this.targets.skyMat.uniforms.topColor.value as THREE.Color).copy(_skyTop);
    (this.targets.skyMat.uniforms.midColor.value as THREE.Color).copy(_skyMid);
    (this.targets.skyMat.uniforms.horizonColor.value as THREE.Color).copy(_skyHorizon);
    if (this.targets.skyMat.uniforms.sunGlow) {
      this.targets.skyMat.uniforms.sunGlow.value = atmo.sunGlow * this.sunGlowMultBlend;
    }
    if (this.targets.skyMat.uniforms.sunsetTint) {
      this.targets.skyMat.uniforms.sunsetTint.value = atmo.sunsetTint;
    }
    if (this.targets.skyMat.uniforms.moonGlow) {
      this.targets.skyMat.uniforms.moonGlow.value = atmo.moonGlow;
    }

    // 2. Directional sun/moon key light, hemisphere, rim & IBL environment
    this.targets.sunLight.color.copy(atmo.keyLightColor);
    this.targets.sunLight.intensity = atmo.keyLightIntensity * this.keyLightMultBlend;

    this.targets.hemiLight.color.copy(atmo.hemiSky).lerp(_tintCol, this.skyTintBlend * 0.4);
    this.targets.hemiLight.groundColor.copy(atmo.hemiGround);
    this.targets.hemiLight.intensity = atmo.hemiIntensity * this.hemiMultBlend;

    this.targets.rimLight.color.copy(atmo.rimLightColor);
    this.targets.rimLight.intensity = atmo.rimLightIntensity * this.rimMultBlend;

    this.targets.scene.environmentIntensity =
      atmo.environmentIntensity * (1 - this.cloudCoverBlend * 0.32);

    // 3. Clouds & Water tinting
    _cloudCol.copy(atmo.cloudColor).lerp(_darkSlate, this.cloudDarkenBlend * 0.55);
    this.targets.cloudMat.color.copy(_cloudCol);
    this.targets.cloudMat.opacity = THREE.MathUtils.damp(
      this.targets.cloudMat.opacity,
      mod.cloudOpacity,
      0.75,
      delta
    );

    _waterCol.copy(atmo.waterColor).lerp(_darkSlate, this.waterDarkenBlend * 0.45);
    this.targets.waterMat.color.copy(_waterCol);

    // 4. Particle Intensities
    this.rainIntensity = THREE.MathUtils.damp(this.rainIntensity, mod.rainAmount, 1.1, delta);
    this.mistIntensity = THREE.MathUtils.damp(this.mistIntensity, mod.mistAmount, 0.85, delta);

    // 5. Update Rain Streaks & Splashes (naturally tinted for day vs night)
    if (this.rainIntensity > 0.02) {
      this.rainLines.visible = true;
      this.rainMat.color.copy(_rainDayCol).lerp(_rainNightCol, atmo.nightFactor * 0.85);
      this.rainMat.opacity = this.rainIntensity * THREE.MathUtils.lerp(0.55, 0.36, atmo.nightFactor);

      const minX = playerX - 34;
      const maxX = playerX + 34;
      const minZ = playerZ - 34;
      const maxZ = playerZ + 34;
      const minY = Math.max(0, playerY - 2);
      const maxY = playerY + 30;

      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        const speed = this.rainVelocities[i];
        let x = this.rainPositions[idx] - 3.6 * delta;
        let y = this.rainPositions[idx + 1] - speed * delta;
        let z = this.rainPositions[idx + 2] - 1.5 * delta;

        if (y < minY || x < minX || x > maxX || z < minZ || z > maxZ) {
          x = minX + Math.random() * 68;
          z = minZ + Math.random() * 68;
          y = maxY - Math.random() * 6;
        }

        this.rainPositions[idx] = x;
        this.rainPositions[idx + 1] = y;
        this.rainPositions[idx + 2] = z;
        this.rainPositions[idx + 3] = x - 0.18;
        this.rainPositions[idx + 4] = y + 1.15;
        this.rainPositions[idx + 5] = z - 0.08;
      }
      (this.rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      // Ground/water splash rings
      this.splashInst.visible = true;
      this.splashMat.color.copy(_rainDayCol).lerp(_rainNightCol, atmo.nightFactor * 0.8);
      this.splashMat.opacity = this.rainIntensity * THREE.MathUtils.lerp(0.36, 0.22, atmo.nightFactor);
      for (let i = 0; i < this.splashCount; i++) {
        const sp = this.splashData[i];
        sp.phase += sp.speed * delta;
        if (sp.phase >= 1) {
          sp.phase -= 1;
          sp.x = playerX + (Math.random() - 0.5) * 34;
          sp.z = playerZ + (Math.random() - 0.5) * 34;
          sp.y = Math.max(0.06, groundHeightAt(sp.x, sp.z) + 0.05);
        }
        const scale = 0.3 + sp.phase * 1.45;
        this.splashDummy.position.set(sp.x, sp.y, sp.z);
        this.splashDummy.scale.set(scale, 1, scale);
        this.splashDummy.updateMatrix();
        this.splashInst.setMatrixAt(i, this.splashDummy.matrix);
      }
      this.splashInst.instanceMatrix.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
      this.splashInst.visible = false;
    }

    // 6. Update Mist Wisps (tinted by day/night horizon so mist never glows neon at night)
    if (this.mistIntensity > 0.02) {
      this.mistPoints.visible = true;
      this.mistMat.color.copy(_mistDayCol).lerp(_mistNightCol, atmo.nightFactor * 0.85);
      this.mistMat.opacity = this.mistIntensity * THREE.MathUtils.lerp(0.42, 0.24, atmo.nightFactor);
      for (let i = 0; i < this.mistCount; i++) {
        const idx = i * 3;
        const seed = this.mistSeeds[i];
        let mx = this.mistPositions[idx] + Math.sin(elapsed * 0.18 + seed) * 1.1 * delta;
        let mz = this.mistPositions[idx + 2] + Math.cos(elapsed * 0.14 + seed) * 0.9 * delta;
        if (mx > 75) mx = -75;
        if (mx < -75) mx = 75;
        if (mz > 65) mz = -90;
        if (mz < -90) mz = 65;
        this.mistPositions[idx] = mx;
        this.mistPositions[idx + 2] = mz;
      }
      (this.mistGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else {
      this.mistPoints.visible = false;
    }
  }

  public dispose() {
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.splashInst.geometry.dispose();
    this.splashMat.dispose();
    this.mistGeo.dispose();
    this.mistMat.dispose();
    this.mistTex.dispose();
  }
}
