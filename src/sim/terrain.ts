import { POND, PATHS, FARM_HALF } from './layout';

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function baseHeight(x: number, z: number): number {
  let h =
    1.1 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05 - 0.4) +
    0.6 * Math.sin(x * 0.11 + z * 0.09 + 2) +
    0.25 * Math.sin(x * 0.27 + 0.5) * Math.sin(z * 0.23 + 1.1) +
    0.12 * Math.sin(x * 0.61 + z * 0.53);
  const edge = Math.max(Math.abs(x), Math.abs(z)) - (FARM_HALF + 6);
  if (edge > 0) h += edge * 0.07 + edge * edge * 0.004; // forested hills beyond the fence
  return h;
}

/** Terrain height at world (x,z). Single source of truth for terrain mesh AND animal grounding. */
export function heightAt(x: number, z: number): number {
  const base = baseHeight(x, z);
  const d = Math.hypot(x - POND.x, z - POND.z);
  const w = 1 - smoothstep(4, 11, d);
  return base * (1 - w) + POND.floorY * w;
}

export interface GroundPose { y: number; pitch: number; roll: number }

/**
 * Fit a plane through four foot contact points (front/back/left/right of the body footprint)
 * so the animal sits on the slope. Heading convention: forward = (sin h, cos h) in (x,z).
 * Positive pitch lowers the front (+Z local); positive roll raises local +X.
 */
export function groundPose(x: number, z: number, heading: number, halfLen: number, halfWid: number): GroundPose {
  const s = Math.sin(heading), c = Math.cos(heading);
  const hf = heightAt(x + s * halfLen, z + c * halfLen);
  const hb = heightAt(x - s * halfLen, z - c * halfLen);
  const hr = heightAt(x + c * halfWid, z - s * halfWid);
  const hl = heightAt(x - c * halfWid, z + s * halfWid);
  return {
    y: (hf + hb + hr + hl) / 4,
    pitch: Math.atan2(hb - hf, 2 * halfLen),
    roll: Math.atan2(hr - hl, 2 * halfWid),
  };
}

export function distToPaths(x: number, z: number): number {
  let best = Infinity;
  for (const p of PATHS) {
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
    }
  }
  return best;
}
