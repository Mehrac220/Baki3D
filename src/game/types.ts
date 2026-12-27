export type CarModelId = '2106' | '2107' | 'f90';

export type TimeMode = 'sunset' | 'night' | 'morning';

export type CameraMode = 'chase' | 'cockpit' | 'orbit';

export type GameScreen = 'menu' | 'playing';

export interface PaintSwatch {
  id: string;
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export interface CarSpec {
  id: CarModelId;
  code: string;
  title: string;
  year: string;
  maxSpeedKmh: number;
  accel: number;
  driftFactor: number;
  defaultPlate: string;
  defaultPaintId: string;
}

export interface CarConfig {
  model: CarModelId;
  paintId: string;
  plate: string;
}

export interface StreetZone {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  priority: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind?: 'building' | 'wall' | 'water' | 'arch-pillar';
}

export interface MinimapTrafficDot {
  x: number;
  z: number;
  yaw: number;
  color: string;
}

export interface HudSnapshot {
  speedKmh: number;
  rpmNorm: number;
  gearLabel: string;
  driftActive: boolean;
  driftScore: number;
  driftCombo: number;
  driftTimerNorm: number;
  totalScore: number;
  bestScore: number;
  distanceKm: number;
  streetName: string;
  headlightsOn: boolean;
  timeMode: TimeMode;
  cameraMode: CameraMode;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  traffic: MinimapTrafficDot[];
  lastBankedBonus: number;
  lastBankedAt: number;
  webglLost: boolean;
  isDriftingHard: boolean;
  nextLandmarkLabel: string;
}

export interface ControlInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}
