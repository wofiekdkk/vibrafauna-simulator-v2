/** Static farm layout: zones, paths, sensors, cameras. Pure data, no Three.js. */
export const FARM_HALF = 56; // fence at +-56 m
export const WORLD_HALF = 100;
export const POND = { x: 34, z: 24, radius: 9, waterY: -0.4, floorY: -1.0 };

export type ZoneKind = 'grazing' | 'feeding' | 'water' | 'grass' | 'central' | 'approach';
export interface Zone { id: string; name: string; kind: ZoneKind; x: number; z: number; r: number; color: string }

export const ZONES: Zone[] = [
  { id: 'graze', name: 'Livestock Grazing Zone', kind: 'grazing', x: -26, z: -18, r: 20, color: '#7ec850' },
  { id: 'feed', name: 'Feeding Area', kind: 'feeding', x: 20, z: -22, r: 10, color: '#e0b050' },
  { id: 'water', name: 'Water Area', kind: 'water', x: 34, z: 24, r: 13, color: '#4aa3df' },
  { id: 'grass', name: 'Open Grassland', kind: 'grass', x: -22, z: 28, r: 18, color: '#a6d36b' },
  { id: 'central', name: 'Central Field', kind: 'central', x: 0, z: 0, r: 12, color: '#cfd4d9' },
  { id: 'appN', name: 'North Wildlife Approach', kind: 'approach', x: 0, z: -64, r: 10, color: '#e5604f' },
  { id: 'appE', name: 'East Wildlife Approach', kind: 'approach', x: 65, z: -4, r: 10, color: '#e5604f' },
  { id: 'appW', name: 'West Wildlife Approach', kind: 'approach', x: -65, z: 16, r: 10, color: '#e5604f' },
];
export const ZONE_BY_ID: Record<string, Zone> = Object.fromEntries(ZONES.map((z) => [z.id, z]));

/** Farm paths as polylines (x,z). Gate is on the south fence at x=0. */
export const PATHS: [number, number][][] = [
  [[0, 58], [0, 32], [-4, 14], [10, -4], [20, -14]],
  [[-4, 14], [-16, 2], [-26, -10]],
  [[0, 32], [18, 36], [34, 32]],
  [[20, -14], [32, -30], [42, -42]],
];

export interface SensorDef { id: string; name: string; x: number; z: number; zoneId: string; role: string; offline?: boolean }
export const SENSOR_DEFS: SensorDef[] = [
  { id: 'S01', name: 'MPU6050 #1', x: -26, z: -18, zoneId: 'graze', role: 'Physical accelerometer / gyroscope' },
  { id: 'S02', name: 'MPU6050 #2', x: -39, z: -6, zoneId: 'graze', role: 'Physical accelerometer / gyroscope' },
  { id: 'S03', name: 'SW-420', x: -14, z: -31, zoneId: 'graze', role: 'Physical digital vibration switch' },
  { id: 'S04', name: 'Central Field', x: 0, z: 0, zoneId: 'central', role: 'Central farm area' },
  { id: 'S05', name: 'Feeding Zone', x: 20, z: -20, zoneId: 'feed', role: 'Feeding zone' },
  { id: 'S06', name: 'Water Edge', x: 34, z: 15, zoneId: 'water', role: 'Water area' },
  { id: 'S07', name: 'Open Grass', x: -22, z: 27, zoneId: 'grass', role: 'Livestock grazing' },
  { id: 'S08', name: 'North Perimeter', x: 0, z: -54, zoneId: 'appN', role: 'Perimeter / wildlife approach' },
  { id: 'S09', name: 'East Perimeter', x: 54, z: -4, zoneId: 'appE', role: 'Perimeter / wildlife approach' },
  { id: 'S10', name: 'West Perimeter', x: -54, z: 16, zoneId: 'appW', role: 'Perimeter / wildlife approach', offline: true },
];

export interface CameraDef {
  id: string; name: string; x: number; z: number; height: number;
  targetX: number; targetY: number; targetZ: number; fov: number; zoneId: string; area: string; range: number;
}
export const CAMERA_DEFS: CameraDef[] = [
  { id: 'CAM01', name: 'Grazing West', x: -49, z: -10, height: 5, targetX: -26, targetY: 0, targetZ: -18, fov: 60, zoneId: 'graze', area: 'Livestock grazing (west)', range: 30 },
  { id: 'CAM02', name: 'Grazing North', x: -8, z: -40, height: 5, targetX: -22, targetY: 0, targetZ: -22, fov: 60, zoneId: 'graze', area: 'Livestock grazing (north)', range: 30 },
  { id: 'CAM03', name: 'Feeding Area', x: 6, z: -35, height: 5, targetX: 20, targetY: 0, targetZ: -22, fov: 55, zoneId: 'feed', area: 'Feeding troughs & hay', range: 28 },
  { id: 'CAM04', name: 'Water Hole', x: 47, z: 36, height: 5, targetX: 34, targetY: 0, targetZ: 24, fov: 55, zoneId: 'water', area: 'Pond & drinking area', range: 26 },
  { id: 'CAM05', name: 'Central Field', x: 16, z: 14, height: 7, targetX: 0, targetY: 0, targetZ: 0, fov: 65, zoneId: 'central', area: 'Central field & main path', range: 28 },
  { id: 'CAM06', name: 'South Pasture', x: -6, z: 46, height: 5, targetX: -22, targetY: 0, targetZ: 28, fov: 60, zoneId: 'grass', area: 'Open grassland', range: 30 },
  { id: 'CAM07', name: 'North Approach', x: 14, z: -50, height: 6, targetX: 0, targetY: 0, targetZ: -62, fov: 60, zoneId: 'appN', area: 'North fence line & forest edge', range: 22 },
  { id: 'CAM08', name: 'East Approach', x: 47, z: 8, height: 6, targetX: 63, targetY: 0, targetZ: -4, fov: 60, zoneId: 'appE', area: 'East fence line & forest edge', range: 24 },
];
export const CAMERA_BY_ID: Record<string, CameraDef> = Object.fromEntries(CAMERA_DEFS.map((c) => [c.id, c]));

export function zoneName(x: number, z: number): string {
  let best: Zone | null = null;
  let bestK = 1.15;
  for (const zn of ZONES) {
    const k = Math.hypot(x - zn.x, z - zn.z) / zn.r;
    if (k < bestK) { bestK = k; best = zn; }
  }
  if (best) return best.name;
  return Math.max(Math.abs(x), Math.abs(z)) > FARM_HALF ? 'outside perimeter' : 'open farmland';
}
