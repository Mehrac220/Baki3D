import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BakuAudioEngine } from './audio';
import { buildBakuWorld, type BakuWorldHandle, type TrafficLanePath } from './bakuWorld';
import { buildVazCar, type CarRig } from './carBuilder';
import {
  CAR_SPECS,
  DENIZ_MALL_CENTER,
  DENIZ_MALL_Z_RANGE,
  HILL_RAMP_END_Z,
  HILL_RAMP_START_Z,
  PAINT_SWATCHES,
  SOYUQ_ELLER_Z_RANGE,
  SPAWN_POS,
  STORAGE_KEYS,
  STREET_ZONES,
  WORLD_BOUNDS,
  getCoastalKmScale,
  getGroundY,
  getNextLandmarkLabel,
} from './constants';
import { createTextureBundle, type TextureBundle } from './textures';
import type {
  CameraMode,
  CarConfig,
  CarModelId,
  ControlInput,
  GameScreen,
  HudSnapshot,
  TimeMode,
} from './types';

interface TrafficCar {
  rig: CarRig;
  path: TrafficLanePath;
  segIndex: number;
  t: number;
  x: number;
  z: number;
  yaw: number;
  color: string;
}

interface SmokeParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

interface SkidMark {
  mesh: THREE.Mesh;
  age: number;
  active: boolean;
}

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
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

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function getStreetNameAt(x: number, z: number): string {
  let best = 'Neftçilər prospekti';
  let bestPrio = -1;
  for (const sz of STREET_ZONES) {
    if (x >= sz.minX && x <= sz.maxX && z >= sz.minZ && z <= sz.maxZ && sz.priority > bestPrio) {
      bestPrio = sz.priority;
      best = sz.name;
    }
  }
  return best;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();

const TRAFFIC_COLORS = [
  'ivory',
  'bakuBlue',
  'yellow',
  'emerald',
  'olive',
  'crimson',
  'obsidian',
  'plum',
];

export class BakuGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureBundle;
  private world: BakuWorldHandle;
  private audio = new BakuAudioEngine();
  private maxAnisotropy: number;

  // Lighting rig
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  // Player & Traffic
  private playerRig: CarRig;
  private config: CarConfig;
  private traffic: TrafficCar[] = [];

  // Particle & Skid pools
  private smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokeEmitAccum = 0;
  private skidPool: SkidMark[] = [];
  private skidCursor = 0;
  private skidEmitAccum = 0;

  // State
  private screen: GameScreen = 'menu';
  private timeMode: TimeMode = 'sunset';
  private cameraMode: CameraMode = 'chase';
  private headlightsOn = true;
  private webglLost = false;

  // Vehicle physics state
  private px = SPAWN_POS.x;
  private pz = SPAWN_POS.z;
  private yaw = SPAWN_POS.yaw; // Facing straight ahead (-Z) toward Deniz Mall (3 km) & hilltop Flag Square (+8 km)!
  private vx = 0;
  private vz = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;
  private slopePitch = 0;
  private smoothCamPos = new THREE.Vector3(SPAWN_POS.x, 2.7, SPAWN_POS.z + 8.5);
  private smoothLookAt = new THREE.Vector3(SPAWN_POS.x, 1.0, SPAWN_POS.z - 10.0);
  private orbitAngle = 0.65;
  private rpmNorm = 0.14;
  private gearIdx = 1;
  private distanceMeters = 0;
  private distanceKmScaled = 0;

  // Drift scoring
  private driftActive = false;
  private driftScore = 0;
  private driftCombo = 1;
  private driftGraceTimer = 0;
  private totalScore = 0;
  private bestScore = 0;
  private lastBankedBonus = 0;
  private lastBankedAt = 0;
  private isDriftingHard = false;

  // Input state
  private keys: ControlInput = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
  };
  private touch: ControlInput = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
  };
  private hornDown = false;

  // Loop management
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudAccum = 0;
  private elapsed = 0;

  constructor(
    container: HTMLElement,
    initialConfig: CarConfig,
    onHudUpdate: (snapshot: HudSnapshot) => void
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.onHudUpdate = onHudUpdate;

    // Load saved best score from localStorage
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.bestScore);
      if (saved) this.bestScore = Math.max(0, Number(saved) || 0);
    } catch {
      // Ignore storage failures
    }

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();

    // Mandatory RoomEnvironment IBL reflections for chrome bumpers & car clearcoat
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, w / Math.max(1, h), 0.12, 2100);

    // Procedural Textures & Baku World
    this.textures = createTextureBundle(this.maxAnisotropy);
    this.world = buildBakuWorld(this.textures);
    this.scene.add(this.world.group);

    // Balanced 3-point warm/cool outdoor rig
    this.hemiLight = new THREE.HemisphereLight(0xd99ca0, 0x3b2c32, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb46e, 2.35);
    this.sunLight.position.set(-75, 42, -140);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 260;
      const d = 62;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x8899dd, 0.65);
    this.rimLight.position.set(80, 28, 90);
    this.scene.add(this.rimLight);

    // Build Hero Player Car
    this.playerRig = buildVazCar(
      this.config.model,
      this.config.paintId,
      this.config.plate,
      this.textures,
      this.maxAnisotropy,
      { isPlayer: true, isSoftwareGl: this.isSoftwareGl }
    );
    this.playerRig.root.position.set(this.px, 0, this.pz);
    this.playerRig.root.rotation.y = this.yaw;
    this.scene.add(this.playerRig.root);

    // Build Smoke & Skidmark Pools
    this.initEffectsPools();

    // Build AI Traffic (6 cruising 06 & 07 sedans!)
    this.initTraffic();

    // Apply initial Sunset mood
    this.applyTimeMode(this.timeMode);

    // Pre-compile shaders on real GPUs to prevent first-frame hitch
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);

    // Immediate first HUD sync & start loop
    this.emitHud(true);
    this.clock.start();
    this.tick();
  }

  private initEffectsPools(): void {
    const smokeGeo = new THREE.PlaneGeometry(1.15, 1.15);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.smokePuff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        color: 0xe6dcd6,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePool.push({ mesh, vx: 0, vy: 0, vz: 0, age: 0, life: 0.9, active: false });
    }

    const skidGeo = new THREE.PlaneGeometry(0.28, 0.72);
    skidGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0e0c10,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(skidGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.skidPool.push({ mesh, age: 0, active: false });
    }
  }

  private initTraffic(): void {
    const models: CarModelId[] = ['2106', '2107', '2106', '2107', '2107', '2106'];
    const plates = ['10-BT-006', '90-MK-007', '99-AX-021', '10-LN-077', '77-SR-007', '10-BK-006'];

    models.forEach((m, idx) => {
      const path = this.world.trafficPaths[idx % this.world.trafficPaths.length];
      const paintId = TRAFFIC_COLORS[idx % TRAFFIC_COLORS.length];
      const sw = PAINT_SWATCHES.find((p) => p.id === paintId) ?? PAINT_SWATCHES[0];
      const rig = buildVazCar(m, paintId, plates[idx], this.textures, this.maxAnisotropy, {
        isPlayer: false,
        isSoftwareGl: this.isSoftwareGl,
      });
      rig.setLights(this.headlightsOn, false, false);

      const segIndex = (idx * 2) % path.points.length;
      const t = (idx % 3) * 0.28 + 0.1;
      const p0 = path.points[segIndex];
      const p1 = path.points[(segIndex + 1) % path.points.length];
      const x = THREE.MathUtils.lerp(p0.x, p1.x, t);
      const z = THREE.MathUtils.lerp(p0.z, p1.z, t);
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = yaw;
      this.scene.add(rig.root);

      this.traffic.push({
        rig,
        path,
        segIndex,
        t,
        x,
        z,
        yaw,
        color: sw.hex,
      });
    });
  }

  private applyTimeMode(mode: TimeMode): void {
    this.timeMode = mode;
    this.scene.background = this.textures.skyTextures[mode];

    if (mode === 'sunset') {
      this.scene.fog = new THREE.FogExp2(0x9b5a68, 0.00145);
      this.hemiLight.color.setHex(0xeaa49a);
      this.hemiLight.groundColor.setHex(0x3a2a30);
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.setHex(0xffb46e);
      this.sunLight.intensity = 2.45;
      this.sunLight.position.set(-75, 42, -150);
      this.rimLight.color.setHex(0x8899dd);
      this.rimLight.intensity = 0.65;
      this.renderer.toneMappingExposure = 1.12;
      this.headlightsOn = true;
    } else if (mode === 'night') {
      this.scene.fog = new THREE.FogExp2(0x16172d, 0.00165);
      this.hemiLight.color.setHex(0x4c5888);
      this.hemiLight.groundColor.setHex(0x1a1522);
      this.hemiLight.intensity = 0.72;
      this.sunLight.color.setHex(0x98b4ef);
      this.sunLight.intensity = 0.85;
      this.sunLight.position.set(60, 70, 80);
      this.rimLight.color.setHex(0xff8e5c);
      this.rimLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.15;
      this.headlightsOn = true;
    } else {
      this.scene.fog = new THREE.FogExp2(0xc4d8ea, 0.0011);
      this.hemiLight.color.setHex(0xd6ecff);
      this.hemiLight.groundColor.setHex(0x7c7064);
      this.hemiLight.intensity = 1.15;
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.5;
      this.sunLight.position.set(95, 110, 60);
      this.rimLight.color.setHex(0x9ac6f5);
      this.rimLight.intensity = 0.48;
      this.renderer.toneMappingExposure = 1.05;
      this.headlightsOn = false;
    }

    this.playerRig.setLights(this.headlightsOn, false, false);
    for (const tc of this.traffic) {
      tc.rig.setLights(this.headlightsOn, false, false);
    }
    this.world.updateEnvironment(mode, this.elapsed);
  }

  // --- Public Controls API for React Shell ---
  public setScreen(screen: GameScreen): void {
    this.screen = screen;
    if (screen === 'playing') {
      this.audio.unlock();
      // Gently align chase camera behind player on start
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      this.smoothCamPos.set(this.px - fx * 7.6, 2.75, this.pz - fz * 7.6);
      this.smoothLookAt.set(this.px + fx * 6.0, 1.05, this.pz + fz * 6.0);
    } else {
      this.audio.setHorn(false);
    }
    this.emitHud(true);
  }

  public setCarConfig(next: CarConfig): void {
    const modelChanged = next.model !== this.config.model;
    const paintChanged = next.paintId !== this.config.paintId;
    const plateChanged = next.plate !== this.config.plate;
    this.config = { ...next };

    if (modelChanged) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = buildVazCar(
        this.config.model,
        this.config.paintId,
        this.config.plate,
        this.textures,
        this.maxAnisotropy,
        { isPlayer: true, isSoftwareGl: this.isSoftwareGl }
      );
      this.playerRig.root.position.set(this.px, getGroundY(this.px, this.pz), this.pz);
      this.playerRig.root.rotation.y = this.yaw;
      this.playerRig.setLights(this.headlightsOn, false, false);
      this.scene.add(this.playerRig.root);
    } else {
      if (paintChanged) this.playerRig.setPaint(this.config.paintId);
      if (plateChanged) this.playerRig.setPlate(this.config.plate, this.maxAnisotropy);
    }
  }

  public setTimeMode(mode: TimeMode): void {
    this.applyTimeMode(mode);
    this.emitHud(true);
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'cockpit', 'orbit'];
    const nextIdx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this.cameraMode = order[nextIdx];
    this.emitHud(true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitHud(true);
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
    this.playerRig.setLights(this.headlightsOn, this.isBraking(), this.isReversing());
    this.emitHud(true);
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.unlock();
    this.audio.setMuted(next);
    return next;
  }

  public setHorn(on: boolean): void {
    this.audio.unlock();
    this.hornDown = on;
    this.audio.setHorn(on);
  }

  public resetCar(): void {
    this.px = SPAWN_POS.x;
    this.pz = SPAWN_POS.z;
    this.yaw = SPAWN_POS.yaw;
    this.vx = 0;
    this.vz = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.slopePitch = 0;
    this.driftActive = false;
    this.driftScore = 0;
    this.driftCombo = 1;
    this.playerRig.root.position.set(this.px, getGroundY(this.px, this.pz), this.pz);
    this.playerRig.root.rotation.set(0, this.yaw, 0);
    this.emitHud(true);
  }

  public teleportToLandmark(id: 'bayraq' | 'qiz-qalasi' | 'iceri' | 'deniz-mall' | 'bulvar' | 'soyuq-eller'): void {
    if (id === 'soyuq-eller') {
      // Right at the glowing entrance to Soyuq Əllər, İsti Ürək charity fair on Bulvar!
      this.px = 20.5;
      this.pz = -312.0;
      this.yaw = Math.PI * 0.5;
    } else if (id === 'bayraq') {
      // Climbing the dramatic final approach up the hill ramp toward Dövlət Bayrağı Meydanı!
      this.px = 4.0;
      this.pz = -1320.0;
      this.yaw = Math.PI + 0.08;
    } else if (id === 'deniz-mall') {
      // Waterfront pier entry facing the iconic 8-petal white & glass Deniz Mall (3 km down the coast)!
      this.px = 20.0;
      this.pz = DENIZ_MALL_CENTER.z;
      this.yaw = Math.PI * 0.5;
    } else if (id === 'bulvar') {
      // Scenic central Bulvar stretch facing straight toward Deniz Mall & coastal horizon!
      this.px = 19.0;
      this.pz = 62.0;
      this.yaw = Math.PI;
    } else if (id === 'qiz-qalasi') {
      // Open plaza right in front of the upgraded Qız Qalası facing the tower!
      this.px = -18.0;
      this.pz = 8.0;
      this.yaw = -Math.PI * 0.65;
    } else {
      // Right outside the iconic vaulted Old City Stone Arch Gate!
      this.px = -10.0;
      this.pz = -8.0;
      this.yaw = -Math.PI * 0.5;
    }
    this.vx = 0;
    this.vz = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.slopePitch = 0;
    this.driftActive = false;
    this.driftScore = 0;
    this.driftCombo = 1;
    const gy = getGroundY(this.px, this.pz);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.smoothCamPos.set(this.px - fx * 8.2, gy + 2.85, this.pz - fz * 8.2);
    this.smoothLookAt.set(this.px + fx * 12.0, gy + 2.8, this.pz + fz * 12.0);
    this.playerRig.root.position.set(this.px, gy, this.pz);
    this.playerRig.root.rotation.set(0, this.yaw, 0);
    this.emitHud(true);
  }

  public setTouchInput(partial: Partial<ControlInput>): void {
    if (this.screen === 'playing') this.audio.unlock();
    Object.assign(this.touch, partial);
  }

  private getInput(): ControlInput {
    return {
      throttle: this.keys.throttle || this.touch.throttle,
      brake: this.keys.brake || this.touch.brake,
      left: this.keys.left || this.touch.left,
      right: this.keys.right || this.touch.right,
      handbrake: this.keys.handbrake || this.touch.handbrake,
    };
  }

  private isBraking(): boolean {
    const inp = this.getInput();
    const fwdSpeed = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
    return inp.handbrake || (inp.brake && fwdSpeed > 0.5);
  }

  private isReversing(): boolean {
    const fwdSpeed = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
    return fwdSpeed < -0.6;
  }

  // --- Event Handlers ---
  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglLost = true;
    this.emitHud(true);
  };

  private handleContextRestored = (): void => {
    this.webglLost = false;
    this.emitHud(true);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Let user type inside license plate input field without driving!
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (this.screen === 'playing') {
      this.audio.unlock();
    }

    if (code === 'KeyW' || code === 'ArrowUp') this.keys.throttle = true;
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.brake = true;
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = true;
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = true;
    if (code === 'Space') this.keys.handbrake = true;
    if (code === 'KeyH' && !e.repeat) {
      this.hornDown = true;
      this.audio.setHorn(true);
    }
    if (code === 'KeyC' && !e.repeat && this.screen === 'playing') {
      this.cycleCamera();
    }
    if (code === 'KeyL' && !e.repeat) {
      this.toggleHeadlights();
    }
    if (code === 'KeyR' && !e.repeat && this.screen === 'playing') {
      this.resetCar();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') this.keys.throttle = false;
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.brake = false;
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = false;
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = false;
    if (code === 'Space') this.keys.handbrake = false;
    if (code === 'KeyH') {
      this.hornDown = false;
      this.audio.setHorn(false);
    }
  };

  // --- Simulation Step ---
  private updatePhysics(dt: number): void {
    const spec = CAR_SPECS[this.config.model];
    const inp = this.screen === 'playing'
      ? this.getInput()
      : { throttle: false, brake: false, left: false, right: false, handbrake: false };

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    // Right unit vector when forward = (sinY, cosY) -> (+X is left, -X is right)
    const rx = cosY;
    const rz = -sinY;

    let vForward = this.vx * sinY + this.vz * cosY;
    let vSide = this.vx * rx + this.vz * rz;

    const maxSpeedMs = spec.maxSpeedKmh / 3.6;

    // Acceleration / Braking / Reverse
    let accelCmd = 0;
    if (inp.throttle) {
      accelCmd = spec.accel * (1 - Math.max(0, vForward) / (maxSpeedMs * 1.15));
    }
    if (inp.brake) {
      if (vForward > 1.2) {
        accelCmd = -22.5;
      } else {
        accelCmd = -8.5 * (1 - Math.max(0, -vForward) / 14);
      }
    }

    // Handbrake slows forward speed slightly while freeing the rear tail
    if (inp.handbrake) {
      vForward *= Math.exp(-1.55 * dt);
    }

    vForward += accelCmd * dt;

    // Rolling resistance & aerodynamic drag
    if (!inp.throttle && !inp.brake) {
      vForward *= Math.exp(-0.78 * dt);
    }
    vForward = THREE.MathUtils.clamp(vForward, -13.5, maxSpeedMs);

    // Steering response
    const targetSteer = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
    const speedNorm = Math.min(1, Math.abs(vForward) / 28);
    const maxSteerAngle = THREE.MathUtils.lerp(0.62, 0.34, speedNorm);
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer * maxSteerAngle, 9.5, dt);

    // Angular velocity (yaw rate)
    const dirSign = vForward >= -0.25 ? 1 : -1;
    const turnSpeedFactor = Math.min(1, Math.abs(vForward) / 5.5);
    const driftBoost = inp.handbrake ? 1.52 : 1.0;
    const yawRate = this.steerAngle * 2.55 * turnSpeedFactor * driftBoost * spec.driftFactor * dirSign;
    this.yaw = normalizeAngle(this.yaw + yawRate * dt);

    // Lateral friction (low when handbrake held or sliding fast!)
    const slipSpeed = Math.abs(vSide);
    const isHardSlide = inp.handbrake || (slipSpeed > 3.8 && Math.abs(vForward) > 8);
    const latGrip = inp.handbrake ? 1.85 : isHardSlide ? 3.2 : 6.9;
    vSide *= Math.exp(-latGrip * dt);

    // Reconstruct world velocity using NEW heading so car rotates around rear smoothly
    const nSin = Math.sin(this.yaw);
    const nCos = Math.cos(this.yaw);
    const nRx = nCos;
    const nRz = -nSin;
    this.vx = nSin * vForward + nRx * vSide;
    this.vz = nCos * vForward + nRz * vSide;

    const prevX = this.px;
    const prevZ = this.pz;
    this.px += this.vx * dt;
    this.pz += this.vz * dt;

    // Gentle world & building collision resolution
    this.resolveCollisions();

    const stepDist = Math.hypot(this.px - prevX, this.pz - prevZ);
    if (this.screen === 'playing') {
      this.distanceMeters += stepDist;
      this.distanceKmScaled += stepDist * getCoastalKmScale(this.pz);
    }

    // RPM & Automatic 5-speed Gear simulation
    const speedKmh = Math.abs(vForward) * 3.6;
    if (vForward < -0.6) {
      this.gearIdx = -1;
      this.rpmNorm = Math.min(0.95, 0.22 + speedKmh / 48);
    } else if (speedKmh < 1.5) {
      this.gearIdx = inp.throttle ? 1 : 0;
      this.rpmNorm = THREE.MathUtils.damp(this.rpmNorm, inp.throttle ? 0.55 : 0.14, 7, dt);
    } else {
      const thresholds =
        this.config.model === 'f90'
          ? [0, 48, 92, 138, 188, 270]
          : [0, 32, 62, 96, 132, 185];
      let g = 1;
      for (let i = 1; i <= 5; i++) {
        if (speedKmh > thresholds[i - 1]) g = i;
      }
      this.gearIdx = g;
      const low = thresholds[g - 1];
      const high = thresholds[g];
      const targetRpm = 0.24 + ((speedKmh - low) / Math.max(10, high - low)) * 0.72;
      this.rpmNorm = THREE.MathUtils.damp(this.rpmNorm, THREE.MathUtils.clamp(targetRpm, 0.18, 0.98), 8, dt);
    }

    // Drift Scoring Logic
    const slipAngleDeg =
      Math.hypot(this.vx, this.vz) > 4.5
        ? Math.abs(Math.atan2(vSide, Math.abs(vForward) + 0.5)) * (180 / Math.PI)
        : 0;
    const driftingNow =
      this.screen === 'playing' &&
      speedKmh > 22 &&
      (slipAngleDeg > 13 || (inp.handbrake && speedKmh > 18));

    this.isDriftingHard = driftingNow;

    if (driftingNow) {
      this.driftActive = true;
      this.driftGraceTimer = 1.25;
      const ptsPerSec = (slipAngleDeg * 2.1 + speedKmh * 0.75) * (inp.handbrake ? 1.15 : 1.0);
      this.driftScore += ptsPerSec * dt;
      if (this.driftScore > 1800) this.driftCombo = 4;
      else if (this.driftScore > 850) this.driftCombo = 3;
      else if (this.driftScore > 320) this.driftCombo = 2;
      else this.driftCombo = 1;

      // Spawn smoke & skidmarks behind rear wheels
      this.emitDriftEffects(dt, slipAngleDeg / 38);
    } else if (this.driftActive) {
      this.driftGraceTimer -= dt;
      if (this.driftGraceTimer <= 0) {
        const banked = Math.round(this.driftScore * this.driftCombo);
        if (banked >= 50) {
          this.totalScore += banked;
          this.lastBankedBonus = banked;
          this.lastBankedAt = performance.now();
          if (this.totalScore > this.bestScore) {
            this.bestScore = this.totalScore;
            try {
              localStorage.setItem(STORAGE_KEYS.bestScore, String(this.bestScore));
            } catch {
              // Ignore storage quota
            }
          }
        }
        this.driftActive = false;
        this.driftScore = 0;
        this.driftCombo = 1;
      }
    }

    // Chassis Roll / Pitch / Wheel Animation
    const targetRoll = THREE.MathUtils.clamp((vSide * 0.014) + this.steerAngle * speedNorm * -0.09, -0.10, 0.10);
    const targetPitch = THREE.MathUtils.clamp(-accelCmd * 0.0042, -0.06, 0.06);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 9, dt);
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 8, dt);

    this.wheelSpin += (vForward / 0.31) * dt;

    // Align chassis cleanly to hill ramp elevation & pitch!
    const gy = getGroundY(this.px, this.pz);
    const gyFront = getGroundY(this.px + nSin * 1.6, this.pz + nCos * 1.6);
    const gyRear = getGroundY(this.px - nSin * 1.6, this.pz - nCos * 1.6);
    // Negative rotation.x tips nose (+Z) upward when front elevation > rear elevation
    const targetSlopePitch = -Math.atan2(gyFront - gyRear, 3.2);
    this.slopePitch = THREE.MathUtils.damp(this.slopePitch, targetSlopePitch, 10, dt);

    this.playerRig.root.position.set(this.px, gy, this.pz);
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.y = this.yaw;
    this.playerRig.root.rotation.x = this.slopePitch;
    this.playerRig.bodyGroup.rotation.z = this.bodyRoll;
    this.playerRig.bodyGroup.rotation.x = this.bodyPitch;

    for (const fp of this.playerRig.frontWheelPivots) {
      fp.rotation.y = this.steerAngle;
    }
    for (const ws of this.playerRig.wheelsSpin) {
      ws.rotation.x = this.wheelSpin;
    }

    // Live steering wheel + analog gauge needles!
    this.playerRig.steeringWheel.rotation.z = this.steerAngle * 2.1;
    // Speed needle: 0..180 km/h for Ladas, 0..260 km/h for M5 F90
    const gaugeMaxKmh = this.config.model === 'f90' ? 260 : 180;
    this.playerRig.speedNeedle.rotation.z = -THREE.MathUtils.lerp(-2.35, 2.35, Math.min(1, speedKmh / gaugeMaxKmh));
    this.playerRig.tachoNeedle.rotation.z = -THREE.MathUtils.lerp(-2.35, 2.35, this.rpmNorm);

    // Dynamic brake/reverse lights
    this.playerRig.setLights(this.headlightsOn, this.isBraking(), this.isReversing());

    // Update Web Audio engine & screech
    const slipNorm = driftingNow ? Math.min(1, slipAngleDeg / 38) : 0;
    this.audio.update(this.rpmNorm, inp.throttle, slipNorm, this.screen === 'playing');
    if (this.hornDown && this.screen === 'playing') {
      this.audio.setHorn(true);
    }
  }

  private resolveCollisions(): void {
    const r = 1.45;
    let hit = false;

    for (const box of this.world.colliders) {
      if (
        this.px + r > box.minX &&
        this.px - r < box.maxX &&
        this.pz + r > box.minZ &&
        this.pz - r < box.maxZ
      ) {
        const penLeft = this.px + r - box.minX;
        const penRight = box.maxX - (this.px - r);
        const penFront = this.pz + r - box.minZ;
        const penBack = box.maxZ - (this.pz - r);
        const minPen = Math.min(penLeft, penRight, penFront, penBack);

        if (minPen === penLeft) {
          this.px -= penLeft;
          this.vx = -Math.abs(this.vx) * 0.35;
        } else if (minPen === penRight) {
          this.px += penRight;
          this.vx = Math.abs(this.vx) * 0.35;
        } else if (minPen === penFront) {
          this.pz -= penFront;
          this.vz = -Math.abs(this.vz) * 0.35;
        } else {
          this.pz += penBack;
          this.vz = Math.abs(this.vz) * 0.35;
        }
        hit = true;
      }
    }

    // Hard outer fallback bounds
    if (this.px < WORLD_BOUNDS.minX) {
      this.px = WORLD_BOUNDS.minX;
      this.vx *= -0.3;
      hit = true;
    }
    const dynamicMaxX =
      this.pz <= HILL_RAMP_END_Z
        ? 56.0
        : this.pz < HILL_RAMP_START_Z
          ? 13.0
          : this.pz >= DENIZ_MALL_Z_RANGE[0] && this.pz <= DENIZ_MALL_Z_RANGE[1]
            ? 95.0
            : this.pz >= SOYUQ_ELLER_Z_RANGE[0] && this.pz <= SOYUQ_ELLER_Z_RANGE[1]
              ? 49.0
              : 32.5;
    if (this.px > dynamicMaxX) {
      this.px = dynamicMaxX;
      this.vx *= -0.3;
      hit = true;
    }
    if (this.pz < WORLD_BOUNDS.minZ) {
      this.pz = WORLD_BOUNDS.minZ;
      this.vz *= -0.3;
      hit = true;
    }
    if (this.pz > WORLD_BOUNDS.maxZ) {
      this.pz = WORLD_BOUNDS.maxZ;
      this.vz *= -0.3;
      hit = true;
    }

    // Soft collision with AI traffic cars
    for (const tc of this.traffic) {
      const dx = this.px - tc.x;
      const dz = this.pz - tc.z;
      const dist = Math.hypot(dx, dz);
      const minD = 3.1;
      if (dist > 0.01 && dist < minD) {
        const nx = dx / dist;
        const nz = dz / dist;
        const push = (minD - dist) * 0.8;
        this.px += nx * push;
        this.pz += nz * push;
        this.vx = nx * Math.max(4, Math.hypot(this.vx, this.vz) * 0.38);
        this.vz = nz * Math.max(4, Math.hypot(this.vx, this.vz) * 0.38);
        hit = true;
      }
    }

    if (hit) {
      const spd = Math.hypot(this.vx, this.vz);
      if (spd > 3.5) this.audio.playBump(spd / 20);
      // Break combo on heavy bump
      if (this.driftScore > 80 && spd > 10) {
        this.driftScore *= 0.45;
        this.driftCombo = 1;
      }
    }
  }

  private emitDriftEffects(dt: number, intensity: number): void {
    this.smokeEmitAccum += dt;
    this.skidEmitAccum += dt;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const rx = cosY;
    const rz = -sinY;

    if (this.smokeEmitAccum >= 0.045) {
      this.smokeEmitAccum = 0;
      for (const side of [-0.74, 0.74]) {
        const p = this.smokePool[this.smokeCursor];
        this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
        p.active = true;
        p.age = 0;
        p.life = 0.75 + Math.random() * 0.35;
        const wx = this.px - sinY * 1.25 + rx * side;
        const wz = this.pz - cosY * 1.25 + rz * side;
        p.mesh.position.set(wx, getGroundY(wx, wz) + 0.25, wz);
        p.mesh.scale.setScalar(0.65 + intensity * 0.45);
        p.vx = (Math.random() - 0.5) * 1.4;
        p.vy = 1.2 + Math.random() * 0.9;
        p.vz = (Math.random() - 0.5) * 1.4;
        p.mesh.visible = true;
      }
    }

    if (this.skidEmitAccum >= 0.03) {
      this.skidEmitAccum = 0;
      for (const side of [-0.74, 0.74]) {
        const sk = this.skidPool[this.skidCursor];
        this.skidCursor = (this.skidCursor + 1) % this.skidPool.length;
        sk.active = true;
        sk.age = 0;
        const wx = this.px - sinY * 1.20 + rx * side;
        const wz = this.pz - cosY * 1.20 + rz * side;
        sk.mesh.position.set(wx, getGroundY(wx, wz) + 0.045, wz);
        sk.mesh.rotation.order = 'YXZ';
        sk.mesh.rotation.y = this.yaw;
        sk.mesh.rotation.x = this.slopePitch;
        sk.mesh.visible = true;
        (sk.mesh.material as THREE.MeshBasicMaterial).opacity = 0.42;
      }
    }
  }

  private updateEffects(dt: number): void {
    for (const p of this.smokePool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const k = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.lookAt(this.camera.position);
      const scale = 0.7 + k * 2.1;
      p.mesh.scale.setScalar(scale);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.48;
    }

    for (const sk of this.skidPool) {
      if (!sk.active) continue;
      sk.age += dt;
      if (sk.age > 14) {
        sk.active = false;
        sk.mesh.visible = false;
      } else if (sk.age > 9) {
        (sk.mesh.material as THREE.MeshBasicMaterial).opacity = ((14 - sk.age) / 5) * 0.42;
      }
    }
  }

  private updateTraffic(dt: number): void {
    for (const tc of this.traffic) {
      const pts = tc.path.points;
      const p0 = pts[tc.segIndex];
      const p1 = pts[(tc.segIndex + 1) % pts.length];
      const segLen = Math.max(1, p0.distanceTo(p1));
      tc.t += (tc.path.speed * dt) / segLen;
      if (tc.t >= 1) {
        tc.t -= 1;
        tc.segIndex = (tc.segIndex + 1) % pts.length;
      }
      const a = pts[tc.segIndex];
      const b = pts[(tc.segIndex + 1) % pts.length];
      tc.x = THREE.MathUtils.lerp(a.x, b.x, tc.t);
      tc.z = THREE.MathUtils.lerp(a.z, b.z, tc.t);
      const targetYaw = Math.atan2(b.x - a.x, b.z - a.z);
      const diff = normalizeAngle(targetYaw - tc.yaw);
      tc.yaw = normalizeAngle(tc.yaw + diff * Math.min(1, dt * 6));
      tc.rig.root.position.set(tc.x, 0, tc.z);
      tc.rig.root.rotation.y = tc.yaw;
      for (const w of tc.rig.wheelsSpin) {
        w.rotation.x += (tc.path.speed / 0.31) * dt;
      }
    }
  }

  private updateCamera(dt: number): void {
    const speedKmh = Math.hypot(this.vx, this.vz) * 3.6;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const groundY = getGroundY(this.px, this.pz);

    if (this.screen === 'menu') {
      // Sleek showcase orbit framing the player's 06/07 with sunset Baku skyline behind!
      this.orbitAngle += dt * 0.16;
      const rad = 6.9;
      // Gently sway around the rear-3/4 to front-3/4 angle so both taillights & iconic grille are seen!
      const angle = this.yaw + Math.PI + Math.sin(this.orbitAngle) * 1.15;
      _camTargetPos.set(
        this.px + Math.sin(angle) * rad,
        groundY + 2.05 + Math.sin(this.orbitAngle * 1.5) * 0.25,
        this.pz + Math.cos(angle) * rad
      );
      _camLookAt.set(this.px, groundY + 0.92, this.pz);
      this.smoothCamPos.lerp(_camTargetPos, 1 - Math.exp(-3.5 * dt));
      this.smoothLookAt.lerp(_camLookAt, 1 - Math.exp(-4.5 * dt));
      this.camera.position.copy(this.smoothCamPos);
      this.camera.lookAt(this.smoothLookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'cockpit') {
      this.playerRig.cockpitAnchor.getWorldPosition(_vA);
      // Look forward down the hood from driver's eye following road pitch
      const lookYOff = -0.18 - Math.sin(this.slopePitch) * 18.0;
      _vB.set(
        _vA.x + fx * 18.0 + this.steerAngle * Math.cos(this.yaw) * 2.5,
        _vA.y + lookYOff,
        _vA.z + fz * 18.0 - this.steerAngle * Math.sin(this.yaw) * 2.5
      );
      this.camera.position.copy(_vA);
      this.camera.lookAt(_vB);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 66 + Math.min(8, speedKmh * 0.05), 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'orbit') {
      this.orbitAngle += dt * 0.55;
      const dist = 7.4;
      _camTargetPos.set(
        this.px + Math.sin(this.orbitAngle + this.yaw) * dist,
        groundY + 2.35,
        this.pz + Math.cos(this.orbitAngle + this.yaw) * dist
      );
      _camLookAt.set(this.px, groundY + 1.0, this.pz);
      this.smoothCamPos.lerp(_camTargetPos, 1 - Math.exp(-5.0 * dt));
      this.smoothLookAt.lerp(_camLookAt, 1 - Math.exp(-8.0 * dt));
      this.camera.position.copy(this.smoothCamPos);
      this.camera.lookAt(this.smoothLookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 52, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Default: Dynamic Third-Person Chase Camera with drift lag, hill tracking & speed FOV widening!
    const dist = 7.2 + Math.min(1.6, speedKmh * 0.01);
    const height = groundY + 2.65;
    _vC.set(this.vx, 0, this.vz);
    if (_vC.lengthSq() > 20) {
      _vC.normalize();
      _camTargetPos.set(
        this.px - (fx * 0.72 + _vC.x * 0.28) * dist,
        height,
        this.pz - (fz * 0.72 + _vC.z * 0.28) * dist
      );
    } else {
      _camTargetPos.set(this.px - fx * dist, height, this.pz - fz * dist);
    }
    const lookGroundY = getGroundY(this.px + fx * 6.5, this.pz + fz * 6.5);
    _camLookAt.set(this.px + fx * 6.5, lookGroundY + 1.05, this.pz + fz * 6.5);

    this.smoothCamPos.lerp(_camTargetPos, 1 - Math.exp(-6.5 * dt));
    this.smoothLookAt.lerp(_camLookAt, 1 - Math.exp(-10.0 * dt));
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookAt);

    const targetFov = 56 + Math.min(16, speedKmh * 0.11);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private emitHud(force = false): void {
    const speedKmh = Math.round(Math.hypot(this.vx, this.vz) * 3.6);
    const gearLabel =
      this.gearIdx === -1 ? 'R' : this.gearIdx === 0 ? 'N' : String(this.gearIdx);

    if (!force && this.hudAccum < 0.055) return;
    this.hudAccum = 0;

    this.onHudUpdate({
      speedKmh,
      rpmNorm: this.rpmNorm,
      gearLabel,
      driftActive: this.driftActive,
      driftScore: Math.round(this.driftScore),
      driftCombo: this.driftCombo,
      driftTimerNorm: THREE.MathUtils.clamp(this.driftGraceTimer / 1.25, 0, 1),
      totalScore: this.totalScore,
      bestScore: this.bestScore,
      distanceKm: this.distanceKmScaled,
      streetName: getStreetNameAt(this.px, this.pz),
      headlightsOn: this.headlightsOn,
      timeMode: this.timeMode,
      cameraMode: this.cameraMode,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      traffic: this.traffic.map((t) => ({ x: t.x, z: t.z, yaw: t.yaw, color: t.color })),
      lastBankedBonus: this.lastBankedBonus,
      lastBankedAt: this.lastBankedAt,
      webglLost: this.webglLost,
      isDriftingHard: this.isDriftingHard,
      nextLandmarkLabel: getNextLandmarkLabel(this.pz),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const dt = Math.min(0.05, this.clock.getDelta() || 0.016);
    this.elapsed += dt;
    this.hudAccum += dt;

    // World animations (rotating Baku Eye, animated Azerbaijan tricolor Flame Towers)
    this.world.ferrisWheel.rotation.x += dt * 0.11;
    this.world.updateEnvironment(this.timeMode, this.elapsed);

    // Keep shadow frustum anchored around player & hill elevation for crisp shadows everywhere
    if (!this.isSoftwareGl) {
      const pgy = getGroundY(this.px, this.pz);
      this.sunLight.target.position.set(this.px, pgy, this.pz);
      if (this.timeMode === 'sunset') {
        this.sunLight.position.set(this.px - 65, pgy + 42, this.pz - 115);
      } else if (this.timeMode === 'night') {
        this.sunLight.position.set(this.px + 55, pgy + 65, this.pz + 65);
      } else {
        this.sunLight.position.set(this.px + 80, pgy + 95, this.pz + 55);
      }
    }

    this.updatePhysics(dt);
    this.updateTraffic(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);

    if (!this.webglLost) {
      this.renderer.render(this.scene, this.camera);
    }

    this.emitHud(false);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.playerRig.dispose();
    for (const tc of this.traffic) {
      tc.rig.dispose();
    }
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
