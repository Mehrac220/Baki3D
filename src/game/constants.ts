import type { CarModelId, CarSpec, PaintSwatch, StreetZone, TimeMode } from './types';

export const PAINT_SWATCHES: PaintSwatch[] = [
  { id: 'crimson', name: 'Al qırmızı', hex: '#b8252a', metalness: 0.35, roughness: 0.24 },
  { id: 'ivory', name: 'Krem ağ', hex: '#dfd7c3', metalness: 0.16, roughness: 0.28 },
  { id: 'olive', name: 'Zeytun yaşılı', hex: '#6c7a3e', metalness: 0.25, roughness: 0.29 },
  { id: 'marinaBlue', name: 'Marina Bay göyü', hex: '#1d3c8e', metalness: 0.72, roughness: 0.16 },
  { id: 'bakuBlue', name: 'Xəzər mavisi', hex: '#2f6da8', metalness: 0.32, roughness: 0.26 },
  { id: 'yellow', name: 'Bakı sarısı', hex: '#d8a528', metalness: 0.22, roughness: 0.28 },
  { id: 'obsidian', name: 'Qara', hex: '#1a1b20', metalness: 0.45, roughness: 0.18 },
  { id: 'plum', name: 'Tünd vişnə', hex: '#5c1f35', metalness: 0.42, roughness: 0.22 },
  { id: 'emerald', name: 'Tünd yaşıl', hex: '#1f4d3b', metalness: 0.34, roughness: 0.25 },
];

export const CAR_SPECS: Record<CarModelId, CarSpec> = {
  '2106': {
    id: '2106',
    code: '2106',
    title: 'VAZ-2106',
    year: '1976',
    maxSpeedKmh: 158,
    accel: 13.8,
    driftFactor: 1.08,
    defaultPlate: '10-AA-006',
    defaultPaintId: 'ivory',
  },
  '2107': {
    id: '2107',
    code: '2107',
    title: 'VAZ-2107',
    year: '1982',
    maxSpeedKmh: 170,
    accel: 15.2,
    driftFactor: 1.16,
    defaultPlate: '99-ZZ-007',
    defaultPaintId: 'crimson',
  },
  f90: {
    id: 'f90',
    code: 'F90',
    title: 'BMW M5 F90',
    year: '2021',
    maxSpeedKmh: 255,
    accel: 21.8,
    driftFactor: 1.24,
    defaultPlate: '10-M5-090',
    defaultPaintId: 'marinaBlue',
  },
};

export const TIME_LABELS: Record<TimeMode, string> = {
  sunset: 'Qürub',
  night: 'Gecə',
  morning: 'Səhər',
};

export const CAMERA_LABELS = {
  chase: 'Arxa',
  cockpit: 'Salon',
  orbit: 'Kino',
} as const;

// World coordinate system (meters):
// Main boulevard (Neftçilər prospekti) runs along Z axis from z = +260 down to -1080,
// then climbs a smooth coastal hill ramp (-1080..-1380, Y: 0..24m) to Dövlət Bayrağı Meydanı (-1380..-1510).
// Spawn (4, 42) faces -Z (yaw = Math.PI):
//   - Straight ahead (-Z): Deniz Mall (Z = -580, "3.0 km") -> Hilltop Flag Square (Z = -1448, "+8.0 km")
//   - Right (+X): Caspian Sea & Dənizkənarı Bulvar
//   - Left (-X): Qız Qalası, İçərişəhər, Grand Hotel & Flame Towers
export const SPAWN_POS = { x: 4.0, z: 42.0, yaw: Math.PI };
export const DENIZ_MALL_CENTER = { x: 64.0, z: -580.0 };
export const DENIZ_MALL_Z_RANGE: [number, number] = [-635, -525];
export const SOYUQ_ELLER_Z_RANGE: [number, number] = [-356, -268];
export const HILL_RAMP_START_Z = -1080;
export const HILL_RAMP_END_Z = -1380;
export const FLAG_PLATEAU_Y = 24.0;
export const FLAG_CENTER = { x: 22.0, z: -1448.0 };

export const WORLD_BOUNDS = {
  minX: -140,
  maxX: 28,
  minZ: -1506,
  maxZ: 255,
};

export const ROAD_MAIN_HALF_W = 14.5; // 4 wide lanes (29m total)

// Smooth continuous elevation (meters) shared by 3D geometry, cars, cameras, and effects.
export function getGroundY(_x: number, z: number): number {
  if (z >= HILL_RAMP_START_Z) return 0;
  if (z <= HILL_RAMP_END_Z) return FLAG_PLATEAU_Y;
  const t = (HILL_RAMP_START_Z - z) / (HILL_RAMP_START_Z - HILL_RAMP_END_Z);
  const smooth = t * t * (3 - 2 * t);
  return FLAG_PLATEAU_Y * smooth;
}

// Coastal route distance readout scaled cleanly to 3.0 km (Spawn -> Dəniz Mall) & 8.0 km (Dəniz Mall -> Bayraq Meydanı).
export function getNextLandmarkLabel(z: number): string {
  if (z > DENIZ_MALL_CENTER.z + 45) {
    const ratio = (z - DENIZ_MALL_CENTER.z) / (SPAWN_POS.z - DENIZ_MALL_CENTER.z);
    const km = Math.max(0.1, Math.min(9.9, ratio * 3.0));
    return `Dəniz Mall · ${km.toFixed(1)} km`;
  }
  if (z > FLAG_CENTER.z + 55) {
    const ratio = (z - FLAG_CENTER.z) / (DENIZ_MALL_CENTER.z - FLAG_CENTER.z);
    const km = Math.max(0.1, Math.min(9.9, ratio * 8.0));
    return `Bayraq təpəsi · ${km.toFixed(1)} km`;
  }
  return 'Bayraq Meydanı · Çatdınız';
}

// Convert actual world distance traveled along highway into coastal-scaled km for matching odometer feel.
export function getCoastalKmScale(z: number): number {
  if (z > DENIZ_MALL_CENTER.z) {
    return 3.0 / (SPAWN_POS.z - DENIZ_MALL_CENTER.z);
  }
  return 8.0 / (DENIZ_MALL_CENTER.z - FLAG_CENTER.z);
}

export const STREET_ZONES: StreetZone[] = [
  {
    id: 'bayraq-meydani',
    name: 'Dövlət Bayrağı Meydanı',
    minX: -36,
    maxX: 64,
    minZ: -1520,
    maxZ: -1370,
    priority: 7,
  },
  {
    id: 'bayraq-yoxusu',
    name: 'Bayraq təpəsi yoxuşu',
    minX: -30,
    maxX: 38,
    minZ: -1375,
    maxZ: -1075,
    priority: 6,
  },
  {
    id: 'soyuq-eller',
    name: 'Soyuq Əllər, İsti Ürək',
    minX: 14,
    maxX: 56,
    minZ: -358,
    maxZ: -266,
    priority: 7,
  },
  {
    id: 'deniz-mall',
    name: 'Dəniz Mall',
    minX: 16,
    maxX: 102,
    minZ: -635,
    maxZ: -525,
    priority: 6,
  },
  {
    id: 'qiz-qalasi',
    name: 'Qız Qalası',
    minX: -66,
    maxX: -16,
    minZ: -2,
    maxZ: 48,
    priority: 5,
  },
  {
    id: 'old-city-alley',
    name: 'İçərişəhər',
    minX: -108,
    maxX: -32,
    minZ: -115,
    maxZ: 45,
    priority: 4,
  },
  {
    id: 'azneft',
    name: 'Azneft dairəsi',
    minX: -28,
    maxX: 24,
    minZ: -158,
    maxZ: -108,
    priority: 3,
  },
  {
    id: 'flame-road',
    name: 'Alov yolu',
    minX: -135,
    maxX: -30,
    minZ: -230,
    maxZ: -115,
    priority: 2,
  },
  {
    id: 'bulvar',
    name: 'Dənizkənarı Bulvar',
    minX: 14,
    maxX: 44,
    minZ: -1080,
    maxZ: 245,
    priority: 3,
  },
  {
    id: 'nizami-cross',
    name: 'İstiqlaliyyət küçəsi',
    minX: -135,
    maxX: -24,
    minZ: 45,
    maxZ: 215,
    priority: 2,
  },
  {
    id: 'neftchilar',
    name: 'Neftçilər prospekti',
    minX: -24,
    maxX: 20,
    minZ: -1085,
    maxZ: 255,
    priority: 1,
  },
];

export const STORAGE_KEYS = {
  bestScore: 'baki3d_best_score_v1',
  carConfig: 'baki3d_car_config_v1',
};

export function getPaintSwatch(id: string): PaintSwatch {
  return PAINT_SWATCHES.find((s) => s.id === id) ?? PAINT_SWATCHES[0];
}
