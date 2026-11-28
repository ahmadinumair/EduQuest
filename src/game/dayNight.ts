import * as THREE from 'three';
import type { DayPhase, TimeMode } from '../types/game';

export const DAY_PHASE_LABELS: Record<DayPhase, string> = {
  fajar: 'Fajar',
  siang: 'Siang',
  senja: 'Senja',
  malam: 'Malam',
};

export const TIME_PHASE_PRESETS: Record<DayPhase, number> = {
  fajar: 0.255, // ~06:07
  siang: 0.5, // 12:00
  senja: 0.745, // ~17:53
  malam: 0.02, // ~00:29
};

// 150 detik untuk 1 siklus penuh 24 jam agar transisi siang, senja, dan malam terasa hidup
const FULL_DAY_SECONDS = 150;

export function getDayPhaseFromTime(timeOfDay: number): DayPhase {
  const hour = ((timeOfDay % 1) + 1) % 1 * 24;
  if (hour >= 5.0 && hour < 7.5) return 'fajar';
  if (hour >= 7.5 && hour < 17.0) return 'siang';
  if (hour >= 17.0 && hour < 19.25) return 'senja';
  return 'malam';
}

export function formatGameClock(timeOfDay: number): string {
  const norm = ((timeOfDay % 1) + 1) % 1;
  const totalMinutes = Math.floor(norm * 24 * 60);
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function createMoonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(110, 105, 16, 128, 128, 140);
  grad.addColorStop(0, '#fcfdff');
  grad.addColorStop(0.65, '#e2e9f5');
  grad.addColorStop(1, '#bcc9de');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle lunar maria & craters
  const craters = [
    { x: 82, y: 92, r: 28, a: 0.14 },
    { x: 146, y: 80, r: 22, a: 0.12 },
    { x: 164, y: 148, r: 34, a: 0.15 },
    { x: 96, y: 168, r: 20, a: 0.11 },
    { x: 122, y: 126, r: 16, a: 0.1 },
    { x: 58, y: 138, r: 14, a: 0.09 },
    { x: 185, y: 102, r: 13, a: 0.1 },
    { x: 112, y: 58, r: 12, a: 0.08 },
  ];
  for (const c of craters) {
    ctx.fillStyle = `rgba(110, 128, 158, ${c.a})`;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c.x - 1, c.y - 1, c.r * 0.92, -0.4, 2.2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlowSpriteTexture(innerColor: string, midColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.4, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStarSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(235, 244, 255, 0.85)');
  grad.addColorStop(0.65, 'rgba(180, 210, 255, 0.22)');
  grad.addColorStop(1, 'rgba(180, 210, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface SkyPalette {
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  waterColor: THREE.Color;
  cloudColor: THREE.Color;
}

const PAL_DAY: SkyPalette = {
  skyTop: new THREE.Color(0x3a82cf),
  skyMid: new THREE.Color(0x8bc5eb),
  skyHorizon: new THREE.Color(0xd6eaf7),
  fogColor: new THREE.Color(0xd4e8f5),
  hemiSky: new THREE.Color(0x9bd3f7),
  hemiGround: new THREE.Color(0x4e7540),
  waterColor: new THREE.Color(0x168fd1),
  cloudColor: new THREE.Color(0xf7ece2),
};

const PAL_GOLDEN: SkyPalette = {
  skyTop: new THREE.Color(0x2b4a7f),
  skyMid: new THREE.Color(0xc97b6d),
  skyHorizon: new THREE.Color(0xf7aa6d),
  fogColor: new THREE.Color(0xe8a77d),
  hemiSky: new THREE.Color(0xf2a879),
  hemiGround: new THREE.Color(0x4c4838),
  waterColor: new THREE.Color(0x1b6682),
  cloudColor: new THREE.Color(0xffd0ac),
};

const PAL_TWILIGHT: SkyPalette = {
  skyTop: new THREE.Color(0x111d40),
  skyMid: new THREE.Color(0x2b396b),
  skyHorizon: new THREE.Color(0x6b4b6d),
  fogColor: new THREE.Color(0x283252),
  hemiSky: new THREE.Color(0x4c629c),
  hemiGround: new THREE.Color(0x1f2b3d),
  waterColor: new THREE.Color(0x103b5e),
  cloudColor: new THREE.Color(0x7381a6),
};

const PAL_NIGHT: SkyPalette = {
  skyTop: new THREE.Color(0x050b1a),
  skyMid: new THREE.Color(0x0c1836),
  skyHorizon: new THREE.Color(0x192c54),
  fogColor: new THREE.Color(0x111e3b),
  hemiSky: new THREE.Color(0x324b82),
  hemiGround: new THREE.Color(0x152233),
  waterColor: new THREE.Color(0x0a2745),
  cloudColor: new THREE.Color(0x46587d),
};

const COL_SUN_NOON = new THREE.Color(0xfff5e4);
const COL_SUN_LOW = new THREE.Color(0xff994f);
const COL_MOON_LIGHT = new THREE.Color(0xa6c6fa);
const COL_RIM_DAY = new THREE.Color(0xb0dcf7);
const COL_RIM_GOLD = new THREE.Color(0xffb57d);
const COL_RIM_NIGHT = new THREE.Color(0x5b7fc2);

export interface DayNightAtmosphere {
  timeOfDay: number;
  dayPhase: DayPhase;
  clockText: string;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  keyLightDir: THREE.Vector3;
  keyLightColor: THREE.Color;
  keyLightIntensity: number;
  rimLightColor: THREE.Color;
  rimLightIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  waterColor: THREE.Color;
  cloudColor: THREE.Color;
  sunsetTint: number;
  sunGlow: number;
  moonGlow: number;
  nightFactor: number;
  environmentIntensity: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export class DayNightSystem {
  private scene: THREE.Scene;
  private skyMat: THREE.ShaderMaterial;

  private mode: TimeMode = 'auto';
  private timeOfDay = 0.36; // Mulai sekitar pukul 08:38 pagi yang cerah
  private currentPhase: DayPhase = 'siang';

  // 3D Moon + Halo
  private moonGroup: THREE.Group;
  private moonGeo: THREE.SphereGeometry;
  private moonMat: THREE.MeshBasicMaterial;
  private moonTex: THREE.CanvasTexture;
  private moonHaloMat: THREE.SpriteMaterial;
  private moonHaloTex: THREE.CanvasTexture;

  // 3D Starfield
  private starGeo: THREE.BufferGeometry;
  private starMat: THREE.PointsMaterial;
  private starTex: THREE.CanvasTexture;
  private starPoints: THREE.Points;

  // Pre-allocated state returned by update()
  public readonly state: DayNightAtmosphere = {
    timeOfDay: 0.36,
    dayPhase: 'siang',
    clockText: '08:38',
    sunDir: new THREE.Vector3(0.55, 0.45, 0.32).normalize(),
    moonDir: new THREE.Vector3(-0.55, -0.45, -0.32).normalize(),
    keyLightDir: new THREE.Vector3(0.55, 0.45, 0.32).normalize(),
    keyLightColor: new THREE.Color(0xfff2d4),
    keyLightIntensity: 1.55,
    rimLightColor: new THREE.Color(0xbbe6ff),
    rimLightIntensity: 0.45,
    hemiSky: new THREE.Color(0x93d5ff),
    hemiGround: new THREE.Color(0x486e44),
    hemiIntensity: 0.72,
    skyTop: new THREE.Color(0x2d74c4),
    skyMid: new THREE.Color(0x7cc4f0),
    skyHorizon: new THREE.Color(0xdcf0fa),
    fogColor: new THREE.Color(0xdcf0fa),
    waterColor: new THREE.Color(0x0c88a8),
    cloudColor: new THREE.Color(0xffffff),
    sunsetTint: 0,
    sunGlow: 1,
    moonGlow: 0,
    nightFactor: 0,
    environmentIntensity: 1,
  };

  private onPhaseChange?: (phase: DayPhase) => void;

  constructor(
    scene: THREE.Scene,
    skyMat: THREE.ShaderMaterial,
    isSoftwareGl: boolean,
    onPhaseChange?: (phase: DayPhase) => void
  ) {
    this.scene = scene;
    this.skyMat = skyMat;
    this.onPhaseChange = onPhaseChange;

    // 1. 3D Moon sphere + lunar glow sprite
    this.moonGroup = new THREE.Group();
    this.moonTex = createMoonTexture();
    this.moonGeo = new THREE.SphereGeometry(8.5, 22, 16);
    this.moonMat = new THREE.MeshBasicMaterial({
      map: this.moonTex,
      color: 0xf4f8ff,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const moonMesh = new THREE.Mesh(this.moonGeo, this.moonMat);
    moonMesh.renderOrder = -8;
    this.moonGroup.add(moonMesh);

    this.moonHaloTex = createGlowSpriteTexture('rgba(215, 232, 255, 0.65)', 'rgba(145, 185, 255, 0.18)');
    this.moonHaloMat = new THREE.SpriteMaterial({
      map: this.moonHaloTex,
      color: 0xdbeafe,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const moonHalo = new THREE.Sprite(this.moonHaloMat);
    moonHalo.scale.set(40, 40, 1);
    moonHalo.renderOrder = -8;
    this.moonGroup.add(moonHalo);

    this.moonGroup.frustumCulled = false;
    this.scene.add(this.moonGroup);

    // 2. 3D Starfield celestial dome
    const starCount = isSoftwareGl ? 520 : 1150;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const radius = 238;

    for (let i = 0; i < starCount; i++) {
      // Uniform distribution over upper dome + slight below-horizon margin
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(THREE.MathUtils.lerp(-0.12, 1.0, v));
      const sinPhi = Math.sin(phi);

      positions[i * 3] = radius * sinPhi * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * sinPhi * Math.sin(theta);

      // Subtle astrophysical color tinting (blue-white, pure white, pale gold)
      const tintPick = Math.random();
      let r = 1.0;
      let g = 1.0;
      let b = 1.0;
      if (tintPick < 0.25) {
        r = 0.78;
        g = 0.88;
        b = 1.0;
      } else if (tintPick > 0.78) {
        r = 1.0;
        g = 0.91;
        b = 0.74;
      }
      const brightness = 0.55 + Math.random() * 0.45;
      colors[i * 3] = r * brightness;
      colors[i * 3 + 1] = g * brightness;
      colors[i * 3 + 2] = b * brightness;
    }

    this.starTex = createStarSpriteTexture();
    this.starGeo = new THREE.BufferGeometry();
    this.starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.starMat = new THREE.PointsMaterial({
      map: this.starTex,
      size: isSoftwareGl ? 3.0 : 2.5,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    this.starPoints = new THREE.Points(this.starGeo, this.starMat);
    this.starPoints.renderOrder = -9;
    this.starPoints.frustumCulled = false;
    this.starPoints.visible = false;
    this.scene.add(this.starPoints);
  }

  public setMode(mode: TimeMode) {
    this.mode = mode;
    if (mode !== 'auto') {
      this.timeOfDay = TIME_PHASE_PRESETS[mode];
    }
  }

  public getMode(): TimeMode {
    return this.mode;
  }

  private blendPalettes(a: SkyPalette, b: SkyPalette, t: number) {
    this.state.skyTop.copy(a.skyTop).lerp(b.skyTop, t);
    this.state.skyMid.copy(a.skyMid).lerp(b.skyMid, t);
    this.state.skyHorizon.copy(a.skyHorizon).lerp(b.skyHorizon, t);
    this.state.fogColor.copy(a.fogColor).lerp(b.fogColor, t);
    this.state.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, t);
    this.state.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, t);
    this.state.waterColor.copy(a.waterColor).lerp(b.waterColor, t);
    this.state.cloudColor.copy(a.cloudColor).lerp(b.cloudColor, t);
  }

  public update(delta: number, cloudCoverFactor: number): DayNightAtmosphere {
    if (this.mode === 'auto') {
      this.timeOfDay = (this.timeOfDay + delta / FULL_DAY_SECONDS) % 1;
    }

    const phase = getDayPhaseFromTime(this.timeOfDay);
    if (phase !== this.currentPhase) {
      this.currentPhase = phase;
      this.onPhaseChange?.(phase);
    }

    this.state.timeOfDay = this.timeOfDay;
    this.state.dayPhase = phase;
    this.state.clockText = formatGameClock(this.timeOfDay);

    // Sun & Moon orbital directions
    // timeOfDay 0.25 -> sunAngle = 0 (sunrise east), 0.50 -> PI/2 (noon), 0.75 -> PI (sunset west)
    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    this.state.sunDir.set(Math.cos(sunAngle), Math.sin(sunAngle), 0.34).normalize();
    this.state.moonDir.copy(this.state.sunDir).negate();

    const sunEl = this.state.sunDir.y;
    const moonEl = this.state.moonDir.y;

    // 1. Interpolate sky/fog/water/hemisphere palettes cleanly across Night -> Twilight -> Golden -> Day
    if (sunEl >= 0.04) {
      const t = smoothstep(0.04, 0.34, sunEl);
      this.blendPalettes(PAL_GOLDEN, PAL_DAY, t);
    } else if (sunEl >= -0.06) {
      const t = smoothstep(-0.06, 0.04, sunEl);
      this.blendPalettes(PAL_TWILIGHT, PAL_GOLDEN, t);
    } else {
      const t = smoothstep(-0.22, -0.06, sunEl);
      this.blendPalettes(PAL_NIGHT, PAL_TWILIGHT, t);
    }

    // Golden-hour horizon glow peaks near sunrise & sunset
    const sunsetBell = Math.exp(-Math.pow((sunEl - 0.03) / 0.14, 2));
    this.state.sunsetTint = sunsetBell * (1 - cloudCoverFactor * 0.7);
    this.state.sunGlow = smoothstep(-0.05, 0.12, sunEl);
    this.state.moonGlow = smoothstep(-0.04, 0.14, moonEl) * (1 - cloudCoverFactor * 0.65);

    const nightFactor = 1 - smoothstep(-0.14, 0.1, sunEl);
    this.state.nightFactor = nightFactor;

    // 2. Key directional shadow light seamlessly hands off between Sun (day) and Moon (night) at sunEl == 0
    if (sunEl >= 0) {
      this.state.keyLightDir.copy(this.state.sunDir);
      const dayIntensity = smoothstep(0.0, 0.24, sunEl);
      this.state.keyLightIntensity = dayIntensity * 1.18;
      this.state.keyLightColor
        .copy(COL_SUN_LOW)
        .lerp(COL_SUN_NOON, smoothstep(0.02, 0.32, sunEl));
    } else {
      this.state.keyLightDir.copy(this.state.moonDir);
      const nightIntensity = smoothstep(0.0, 0.22, moonEl);
      this.state.keyLightIntensity = nightIntensity * 0.56;
      this.state.keyLightColor.copy(COL_MOON_LIGHT);
    }

    // Hemisphere & rim lighting stay balanced without harsh daytime glare
    this.state.hemiIntensity = THREE.MathUtils.lerp(0.56, 0.42, nightFactor);
    this.state.rimLightIntensity = THREE.MathUtils.lerp(0.22, 0.22, nightFactor);
    this.state.rimLightColor
      .copy(COL_RIM_DAY)
      .lerp(COL_RIM_GOLD, sunsetBell * 0.75)
      .lerp(COL_RIM_NIGHT, nightFactor);

    // Keep RoomEnvironment IBL subtle in daytime so surfaces never get blinding white studio reflections
    this.state.environmentIntensity = THREE.MathUtils.lerp(0.26, 0.12, nightFactor);

    // 3. Position 3D Moon & update starfield dome
    this.moonGroup.position.copy(this.state.moonDir).multiplyScalar(215);
    this.moonGroup.lookAt(0, 0, 0);
    const moonVisibility = smoothstep(-0.06, 0.08, moonEl) * (1 - cloudCoverFactor * 0.55);
    this.moonGroup.visible = moonVisibility > 0.01;
    this.moonMat.opacity = moonVisibility;
    this.moonHaloMat.opacity = moonVisibility * 0.72;

    const starOpacity = smoothstep(0.06, -0.14, sunEl) * (1 - cloudCoverFactor * 0.78) * 0.92;
    if (starOpacity > 0.01) {
      this.starPoints.visible = true;
      this.starMat.opacity = starOpacity;
      this.starPoints.rotation.y = this.timeOfDay * Math.PI * 0.35;
      this.starPoints.rotation.z = 0.22;
    } else {
      this.starPoints.visible = false;
    }

    // 4. Sync sun/moon vector uniforms into sky shader immediately
    (this.skyMat.uniforms.sunDir.value as THREE.Vector3).copy(this.state.sunDir);
    if (this.skyMat.uniforms.moonDir) {
      (this.skyMat.uniforms.moonDir.value as THREE.Vector3).copy(this.state.moonDir);
    }

    return this.state;
  }

  public dispose() {
    this.moonGeo.dispose();
    this.moonMat.dispose();
    this.moonTex.dispose();
    this.moonHaloMat.dispose();
    this.moonHaloTex.dispose();
    this.starGeo.dispose();
    this.starMat.dispose();
    this.starTex.dispose();
  }
}
