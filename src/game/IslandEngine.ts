import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { REGIONS } from '../data/knowledgeData';
import type { PlayerCosmetics, RegionId, RemotePlayerState } from '../types/game';
import { soundEngine } from './audio';
import {
  animateCharacterRig,
  CharacterRig,
  createStylizedCharacter,
  updateCharacterCosmetics,
  updateCharacterNameplate,
} from './character';
import { DayNightSystem } from './dayNight';
import { getRegionAt, groundHeightAt, resolveObstacleCollisions } from './terrain';
import { DynamicWeatherSystem, WEATHER_DESCRIPTIONS, WEATHER_LABELS } from './weather';
import { buildKnowledgeIslandWorld, InteractableTarget, WorldRefs } from './worldBuilder';
import type { DayPhase, TimeMode, WeatherMode, WeatherType } from '../types/game';

export interface EngineCallbacks {
  onStateSample: (sample: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    anim: 'idle' | 'walk' | 'run' | 'jump';
    regionId: RegionId;
    nearbyTarget: InteractableTarget | null;
    onCoopPlate: 1 | 2 | null;
    weather: WeatherType;
    dayPhase: DayPhase;
    clockText: string;
  }) => void;
  onInteract: (target: InteractableTarget) => void;
  onBlockedRegion: (message: string) => void;
  onWeatherChange?: (weather: WeatherType, message: string) => void;
}

export interface EngineExternalState {
  paused: boolean;
  playerName: string;
  playerLevel: number;
  cosmetics: PlayerCosmetics;
  unlockedRegions: Set<RegionId>;
  collectedClues: Set<string>;
  remotePlayers: RemotePlayerState[];
  cameraSensitivity: number;
  weatherMode: WeatherMode;
  timeMode: TimeMode;
}

// Pre-allocated math objects for zero-GC render loop
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class IslandEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private externalState: EngineExternalState;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private world: WorldRefs;
  private dayNightSystem: DayNightSystem;
  private weatherSystem: DynamicWeatherSystem;
  private playerRig: CharacterRig;
  private remoteRigs = new Map<
    string,
    { rig: CharacterRig; targetPos: THREE.Vector3; targetYaw: number; anim: RemotePlayerState['anim'] }
  >();

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  // Player physics state
  private pos = new THREE.Vector3(0, groundHeightAt(0, 38), 38);
  private velY = 0;
  private grounded = true;
  private playerYaw = Math.PI; // Facing North (-Z) toward island center
  private camYaw = Math.PI;
  private camPitch = 0.38;
  private camDist = 8.2;

  // Input state
  private keys = new Set<string>();
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private joyVec = { x: 0, y: 0 };
  private lastBlockedToastAt = 0;
  private lastSampleAt = 0;
  private currentNearby: InteractableTarget | null = null;

  constructor(
    container: HTMLElement,
    initialCosmetics: PlayerCosmetics,
    playerName: string,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.externalState = {
      paused: false,
      playerName,
      playerLevel: 1,
      cosmetics: initialCosmetics,
      unlockedRegions: new Set<RegionId>(['alun_alun', 'hutan_pengetahuan']),
      collectedClues: new Set<string>(),
      remotePlayers: [],
      cameraSensitivity: 1.0,
      weatherMode: 'auto',
      timeMode: 'auto',
    };

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd4e8f5);
    this.scene.fog = new THREE.FogExp2(0xd4e8f5, 0.0042);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.26;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 420);

    // 3-Point + Hemisphere Outdoor Lighting (balanced to avoid daytime blowout)
    this.hemiLight = new THREE.HemisphereLight(0x9bd3f7, 0x4e7540, 0.56);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 1.18);
    this.sunLight.position.set(45, 65, 35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 145;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.radius = 1.6;
    this.sunLight.shadow.bias = -0.00022;
    this.sunLight.shadow.normalBias = 0.032;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xb0dcf7, 0.22);
    this.rimLight.position.set(-40, 28, -50);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildKnowledgeIslandWorld(this.scene, maxAniso, this.isSoftwareGl);

    this.dayNightSystem = new DayNightSystem(
      this.scene,
      this.world.skyMat,
      this.isSoftwareGl
    );

    this.weatherSystem = new DynamicWeatherSystem(
      {
        scene: this.scene,
        sunLight: this.sunLight,
        hemiLight: this.hemiLight,
        rimLight: this.rimLight,
        skyMat: this.world.skyMat,
        cloudMat: this.world.cloudMat,
        waterMat: this.world.waterMat,
      },
      this.isSoftwareGl,
      (weather, isAuto) => {
        const prefix = isAuto ? 'Cuaca berubah: ' : 'Cuaca diatur ke ';
        this.callbacks.onWeatherChange?.(
          weather,
          `${prefix}${WEATHER_LABELS[weather]}. ${WEATHER_DESCRIPTIONS[weather]}`
        );
      }
    );

    this.playerRig = createStylizedCharacter({
      name: playerName,
      subtitle: 'Kamu · Lv.1',
      cosmetics: initialCosmetics,
      showNameplate: true,
      accentColor: '#38bdf8',
    });
    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.root);

    if (!this.isSoftwareGl) {
      const renderTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: Math.min(4, this.renderer.capabilities.maxSamples || 2),
      });
      this.composer = new EffectComposer(this.renderer, renderTarget);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.composer.setSize(width, height);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // High threshold (>1.0) so only emissive crystals/lanterns bloom — zero daytime glare
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
        0.14,
        0.32,
        1.18
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());

      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.snapCamera();
    this.tick();
  }

  public updateExternalState(next: Partial<EngineExternalState>) {
    Object.assign(this.externalState, next);
    if (next.paused) {
      this.keys.clear();
      this.dragging = false;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    }
    if (next.playerName !== undefined || next.playerLevel !== undefined) {
      updateCharacterNameplate(
        this.playerRig,
        this.externalState.playerName,
        `Kamu · Lv.${this.externalState.playerLevel}`,
        '#38bdf8'
      );
    }
    if (next.cosmetics) {
      updateCharacterCosmetics(this.playerRig, next.cosmetics);
    }
    if (next.remotePlayers) {
      this.syncRemotePlayers(next.remotePlayers);
    }
    if (next.weatherMode) {
      this.weatherSystem.setMode(next.weatherMode);
    }
    if (next.timeMode) {
      this.dayNightSystem.setMode(next.timeMode);
    }
  }

  public setVirtualJoystick(x: number, y: number) {
    this.joyVec.x = x;
    this.joyVec.y = y;
  }

  public triggerJump() {
    if (this.grounded && !this.externalState.paused) {
      this.velY = 8.4;
      this.grounded = false;
      soundEngine.playJump();
    }
  }

  public triggerInteract() {
    if (!this.externalState.paused && this.currentNearby) {
      soundEngine.playClick();
      this.callbacks.onInteract(this.currentNearby);
    }
  }

  public teleportToRegion(regionId: RegionId): boolean {
    if (!this.externalState.unlockedRegions.has(regionId)) {
      const reg = REGIONS.find((r) => r.id === regionId);
      if (reg) {
        this.callbacks.onBlockedRegion(
          `Wilayah ${reg.name} belum terbuka (membutuhkan ${reg.requiredKp} KP).`
        );
      }
      return false;
    }
    const reg = REGIONS.find((r) => r.id === regionId);
    if (!reg) return false;
    const tx = reg.center.x;
    const tz = reg.center.z + 8;
    this.pos.set(tx, groundHeightAt(tx, tz), tz);
    this.velY = 0;
    this.grounded = true;
    this.snapCamera();
    return true;
  }

  public toggleCameraPreset() {
    this.camDist = this.camDist < 7 ? 10.5 : this.camDist < 10 ? 5.6 : 8.2;
  }

  private syncRemotePlayers(players: RemotePlayerState[]) {
    const activeIds = new Set(players.map((p) => p.id));

    // Remove left players and dispose their nameplate/mesh resources
    this.remoteRigs.forEach((entry, id) => {
      if (!activeIds.has(id)) {
        this.disposeObjectResources(entry.rig.root);
        this.scene.remove(entry.rig.root);
        this.remoteRigs.delete(id);
      }
    });

    // Add or update remote players
    for (const p of players) {
      let entry = this.remoteRigs.get(p.id);
      if (!entry) {
        const rig = createStylizedCharacter({
          name: p.name,
          subtitle: `Lv.${p.level} · ${p.kp} KP`,
          cosmetics: p.cosmetics,
          showNameplate: true,
          accentColor: '#34d399',
        });
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.yaw;
        this.scene.add(rig.root);
        entry = {
          rig,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          anim: p.anim,
        };
        this.remoteRigs.set(p.id, entry);
      } else {
        entry.targetPos.set(p.x, p.y, p.z);
        entry.targetYaw = p.yaw;
        entry.anim = p.anim;
        updateCharacterCosmetics(entry.rig, p.cosmetics);
        updateCharacterNameplate(entry.rig, p.name, `Lv.${p.level} · ${p.kp} KP`, '#34d399');
      }
    }
  }

  private snapCamera() {
    const offX = Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const offY = Math.sin(this.camPitch) * this.camDist + 1.8;
    const offZ = Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    this.camera.position.set(this.pos.x + offX, this.pos.y + offY, this.pos.z + offZ);
    this.camera.lookAt(this.pos.x, this.pos.y + 1.4, this.pos.z);
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onBlur = () => {
    this.keys.clear();
    this.dragging = false;
    this.joyVec.x = 0;
    this.joyVec.y = 0;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    this.keys.add(code);

    if (code === 'Space' && !this.externalState.paused) {
      e.preventDefault();
      this.triggerJump();
    }
    if ((code === 'KeyE' || code === 'Enter') && !this.externalState.paused && this.currentNearby) {
      e.preventDefault();
      this.triggerInteract();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.externalState.paused) return;
    this.dragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging || this.externalState.paused) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const sens = 0.0055 * this.externalState.cameraSensitivity;
    this.camYaw -= dx * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens, 0.12, 1.08);
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.externalState.paused) return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.005, 4.5, 15.0);
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.elapsedTime;

    let animState: 'idle' | 'walk' | 'run' | 'jump' = 'idle';

    if (!this.externalState.paused) {
      // Camera-relative movement input
      let inputX = this.joyVec.x;
      let inputZ = this.joyVec.y;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;

      const mag = Math.hypot(inputX, inputZ);
      const isRunning = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      if (mag > 0.08) {
        const normX = inputX / Math.max(1, mag);
        const normZ = inputZ / Math.max(1, mag);

        // Camera forward & right projected on XZ
        this.camera.getWorldDirection(_forward);
        _forward.y = 0;
        _forward.normalize();
        _right.crossVectors(_forward, _up).normalize();

        _moveDir.set(0, 0, 0);
        _moveDir.addScaledVector(_forward, -normZ);
        _moveDir.addScaledVector(_right, normX);
        if (_moveDir.lengthSq() > 0.001) {
          _moveDir.normalize();
          const speed = isRunning ? 12.2 : 7.4;
          const nextX = this.pos.x + _moveDir.x * speed * delta;
          const nextZ = this.pos.z + _moveDir.z * speed * delta;

          const resolved = resolveObstacleCollisions(
            nextX,
            nextZ,
            0.48,
            this.world.colliders,
            this.externalState.unlockedRegions
          );

          this.pos.x = resolved.x;
          this.pos.z = resolved.z;

          if (resolved.blockedRegionName && performance.now() - this.lastBlockedToastAt > 2500) {
            this.lastBlockedToastAt = performance.now();
            soundEngine.playHintTap();
            this.callbacks.onBlockedRegion(
              `Gerbang terkunci: ${resolved.blockedRegionName}. Selesaikan misi atau kumpulkan Kristal Pengetahuan!`
            );
          }

          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          // Shortest angle damping
          let diff = targetYaw - this.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerYaw += diff * (1 - Math.exp(-14 * delta));

          animState = isRunning ? 'run' : 'walk';
          if (this.grounded) {
            soundEngine.playStep(isRunning);
          }
        }
      }

      // Vertical physics & terrain grounding
      const onPier = Math.abs(this.pos.x) < 2.6 && this.pos.z >= 39 && this.pos.z <= 61;
      const floorY = onPier ? 1.68 : groundHeightAt(this.pos.x, this.pos.z);

      this.velY -= 22.0 * delta;
      this.pos.y += this.velY * delta;
      if (this.pos.y <= floorY) {
        this.pos.y = floorY;
        this.velY = 0;
        this.grounded = true;
      } else if (this.pos.y > floorY + 0.08) {
        this.grounded = false;
      }
      if (!this.grounded) animState = 'jump';
    }

    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.playerYaw;
    animateCharacterRig(this.playerRig, animState, delta);

    // Smoothly interpolate remote players
    this.remoteRigs.forEach((entry) => {
      entry.rig.root.position.x = THREE.MathUtils.damp(entry.rig.root.position.x, entry.targetPos.x, 10, delta);
      entry.rig.root.position.y = THREE.MathUtils.damp(entry.rig.root.position.y, entry.targetPos.y, 10, delta);
      entry.rig.root.position.z = THREE.MathUtils.damp(entry.rig.root.position.z, entry.targetPos.z, 10, delta);
      let diff = entry.targetYaw - entry.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.rig.root.rotation.y += diff * (1 - Math.exp(-10 * delta));
      animateCharacterRig(entry.rig, entry.anim, delta);
    });

    // Update continuous Day/Night cycle (sun, moon, stars, orbital lighting)
    const atmo = this.dayNightSystem.update(delta, this.weatherSystem.getCloudCoverFactor());
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.92, 1.02, atmo.nightFactor);

    // Update world animations, water ripples, night lanterns & gates
    this.world.update(
      elapsed,
      delta,
      this.externalState.unlockedRegions,
      this.externalState.collectedClues,
      atmo.nightFactor
    );

    // Update dynamic weather composed with current time-of-day atmosphere
    this.weatherSystem.update(delta, elapsed, this.pos.x, this.pos.y, this.pos.z, atmo);
    soundEngine.setRainIntensity(this.weatherSystem.getRainIntensity());

    // Follow player with directional shadow camera aligned to active celestial body (Sun/Moon)
    this.sunLight.position.set(
      this.pos.x + atmo.keyLightDir.x * 72,
      this.pos.y + Math.max(8, atmo.keyLightDir.y * 72),
      this.pos.z + atmo.keyLightDir.z * 72
    );
    this.sunLight.target.position.copy(this.pos);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.set(
      -atmo.keyLightDir.x * 55,
      26,
      -atmo.keyLightDir.z * 55
    );

    // Smooth damped third-person camera
    const offX = Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const offY = Math.sin(this.camPitch) * this.camDist + 1.8;
    const offZ = Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    _camDesired.set(this.pos.x + offX, this.pos.y + offY, this.pos.z + offZ);

    // Prevent camera from clipping below terrain or water
    const camGround = Math.max(0.6, groundHeightAt(_camDesired.x, _camDesired.z) + 1.0);
    if (_camDesired.y < camGround) _camDesired.y = camGround;

    const dampFactor = 1 - Math.exp(-10 * delta);
    this.camera.position.lerp(_camDesired, dampFactor);
    _lookTarget.set(this.pos.x, this.pos.y + 1.45, this.pos.z);
    this.camera.lookAt(_lookTarget);

    // Detect closest interactable & coop plate
    let closest: InteractableTarget | null = null;
    let closestDist = Infinity;
    let onCoopPlate: 1 | 2 | null = null;

    for (const t of this.world.interactables) {
      const dist = Math.hypot(this.pos.x - t.position.x, this.pos.z - t.position.z);
      if (t.kind === 'coop_pillar' && dist < 1.8 && t.pillarIndex) {
        onCoopPlate = t.pillarIndex;
      }
      if (dist <= t.radius && dist < closestDist) {
        closestDist = dist;
        closest = t;
      }
    }
    this.currentNearby = closest;

    // Sample UI & multiplayer state ~16 Hz
    const now = performance.now();
    if (now - this.lastSampleAt > 62) {
      this.lastSampleAt = now;
      this.callbacks.onStateSample({
        x: this.pos.x,
        y: this.pos.y,
        z: this.pos.z,
        yaw: this.playerYaw,
        anim: animState,
        regionId: getRegionAt(this.pos.x, this.pos.z),
        nearbyTarget: closest,
        onCoopPlate,
        weather: this.weatherSystem.getCurrentWeather(),
        dayPhase: atmo.dayPhase,
        clockText: atmo.clockText,
      });
    }

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private disposeObjectResources(root: THREE.Object3D) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
      const mat = (obj as THREE.Mesh | THREE.Sprite).material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        const spriteMat = mat as THREE.SpriteMaterial;
        if (spriteMat.map) spriteMat.map.dispose();
        mat.dispose();
      }
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.weatherSystem.dispose();
    this.dayNightSystem.dispose();
    this.world.dispose();
    this.disposeObjectResources(this.scene);
    this.scene.environment?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
