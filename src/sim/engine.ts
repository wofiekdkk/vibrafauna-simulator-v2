/**
 * VibraFauna simulation engine. Pure TypeScript (no React / Three.js).
 * Owns livestock, wildlife movement, camera-related events and the event log.
 * Rendering reads this state directly each frame; the dashboard gets throttled snapshots.
 */
import { mulberry32, range, type Rng } from './rng';
import { FARM_HALF, POND, ZONE_BY_ID, zoneName } from './layout';

export type Kind = 'cow' | 'deer' | 'fox';
export type Behavior = 'idle' | 'walk' | 'graze' | 'rest';
export type Intent = 'wander' | 'approach' | 'leave' | 'herd';

export interface Animal {
  id: string; kind: Kind; index: number;
  x: number; z: number; heading: number; speed: number; angVel: number;
  behavior: Behavior; intent: Intent; timer: number;
  goalX: number; goalZ: number;
  phase: number; headDown: number; lie: number;
  walkSpeed: number; sociability: number; homeX: number; homeZ: number;
  lastEventT: number; nearPerimeter: boolean; perimeterT: number; exiting: boolean;
  intrusionStage?: 'enter' | 'leave' | 'deep';
}

export type EventType = 'movement' | 'sensor' | 'wildlife' | 'camera' | 'system';
export type Severity = 'info' | 'notice' | 'warning';
export interface SimEvent { id: number; t: number; type: EventType; severity: Severity; message: string }

export interface Metrics { livestockTotal: number; livestockMoving: number; camerasOnline: number; camerasTotal: number; wildlifeTotal: number; wildlifeMoving: number; wildlifeNearPerimeter: number; }
export interface Snapshot { time: number; metrics: Metrics; events: SimEvent[]; eventVersion: number }

const LABEL: Record<Kind, string> = { cow: 'Cow', deer: 'Deer', fox: 'Fox' };
const MAX_EVENTS = 120;

const WILD_HOMES = [
  { x: -6, z: -70 }, { x: 8, z: -74 }, { x: 70, z: -8 }, { x: 72, z: 6 },
  { x: -70, z: 12 }, { x: -72, z: 26 }, { x: 62, z: -56 }, { x: -60, z: 60 },
];
const WILD_KINDS: Kind[] = ['deer', 'deer', 'deer', 'fox', 'deer', 'fox', 'deer', 'fox'];
export const COW_COUNT = 18;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

interface MotionCfg { accel: number; decel: number; turnMax: number; sepRadius: number; boundary: (a: Animal) => [number, number] }

export class Simulation {
  time = 0;
  seed: number;
  rng: Rng;
  cows: Animal[] = [];
  wildlife: Animal[] = [];
  events: SimEvent[] = [];
  eventVersion = 0;
  wildlifeEnabled = true;
  private nextEventId = 1;

  constructor(seed = 1337) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.reset(seed, false);
  }

  /** Rebuild the whole world from the seed. Clears events and movement state. */
  reset(seed = this.seed, announce = true) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.time = 0;
    this.nextEventId = 1;
    this.events = [];
    this.spawnCows();
    this.spawnWildlife();
    this.eventVersion++;
    this.pushEvent('system', announce ? 'Simulation reset to initial state' : `Farm simulation initialised (seed ${seed}; camera network ready)`, 'info');
  }

  pushEvent(type: EventType, message: string, severity: Severity = 'info') {
    this.events.push({ id: this.nextEventId++, t: this.time, type, severity, message });
    if (this.events.length > MAX_EVENTS) this.events.shift();
    this.eventVersion++;
  }

  // ---------------------------------------------------------------- spawning
  private newAnimal(kind: Kind, index: number, id: string, x: number, z: number, homeX: number, homeZ: number): Animal {
    const r = this.rng;
    const speedBase = kind === 'cow' ? range(r, 0.85, 1.2) : kind === 'deer' ? range(r, 1.2, 1.7) : range(r, 1.3, 1.8);
    return {
      id, kind, index, x, z, heading: r() * Math.PI * 2, speed: 0, angVel: 0,
      behavior: 'idle', intent: 'wander', timer: range(r, 0.5, 8),
      goalX: x, goalZ: z, phase: r() * Math.PI * 2, headDown: 0, lie: 0,
      walkSpeed: speedBase, sociability: range(r, 0.3, 0.9), homeX, homeZ,
      lastEventT: -999, nearPerimeter: false, perimeterT: -999, exiting: false,
    };
  }

  private spawnCows() {
    const herds = [
      { zone: ZONE_BY_ID.graze, n: 8 }, { zone: ZONE_BY_ID.grass, n: 6 },
      { zone: ZONE_BY_ID.central, n: 2 }, { zone: ZONE_BY_ID.feed, n: 2 },
    ];
    this.cows = [];
    let idx = 0;
    for (const h of herds) {
      for (let k = 0; k < h.n; k++) {
        let x = h.zone.x, z = h.zone.z;
        for (let tries = 0; tries < 40; tries++) {
          const ang = this.rng() * Math.PI * 2;
          const rad = range(this.rng, 0.15, 0.75) * h.zone.r;
          x = h.zone.x + Math.cos(ang) * rad; z = h.zone.z + Math.sin(ang) * rad;
          const ok = this.cows.every((c) => Math.hypot(c.x - x, c.z - z) > 3.2);
          if (ok && Math.hypot(x - POND.x, z - POND.z) > POND.radius + 3) break;
        }
        const id = `C${String(idx + 1).padStart(2, '0')}`;
        const a = this.newAnimal('cow', idx, id, x, z, h.zone.x, h.zone.z);
        a.behavior = (['graze', 'graze', 'idle', 'rest'] as Behavior[])[Math.floor(this.rng() * 4)];
        if (a.behavior === 'graze') a.headDown = 1;
        if (a.behavior === 'rest') a.lie = 1;
        this.cows.push(a); idx++;
      }
    }
  }

  private spawnWildlife() {
    this.wildlife = WILD_HOMES.map((h, i) => {
      const a = this.newAnimal(WILD_KINDS[i], i, `W${String(i + 1).padStart(2, '0')}`, h.x + range(this.rng, -4, 4), h.z + range(this.rng, -4, 4), h.x, h.z);
      this.clampWild(a);
      a.timer = range(this.rng, 3, 25);
      return a;
    });
  }

  // ---------------------------------------------------------------- stepping
  /** Advance by dt seconds of simulation time (sub-stepped for stability at high speed). */
  advance(dt: number) {
    let rem = dt;
    while (rem > 1e-6) { const h = Math.min(rem, 0.05); this.step(h); rem -= h; }
  }

  private step(dt: number) {
    this.time += dt;
    const cowCfg: MotionCfg = { accel: 0.55, decel: 0.9, turnMax: 0.7, sepRadius: 3.0, boundary: (a) => this.cowBoundary(a) };
    const wildCfg: MotionCfg = { accel: 1.0, decel: 1.4, turnMax: 1.2, sepRadius: 2.0, boundary: (a) => this.wildBoundary(a) };

    for (const a of this.cows) {
      if (!a.exiting) {
        a.timer -= dt;
        if (a.timer <= 0) this.chooseCowBehavior(a);
      }
      this.move(a, dt, this.cows, cowCfg);
    }
    const departed = this.cows.filter((a) => a.exiting && a.z > FARM_HALF + 1);
    departed.forEach((a) => {
      const message = `CATTLE EXIT ALERT — Cow ${a.id} has left the farm through the south gate.`;
      this.pushEvent('movement', message, 'warning');
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('eri-cattle-exited', { detail: { cowId: a.id, gate: 'south', simulated: true } }));
    });
    this.cows = this.cows.filter((a) => !(a.exiting && a.z > FARM_HALF + 1));
    for (const a of this.wildlife) {
      if (!this.wildlifeEnabled) { a.speed = 0; continue; }
      // Intrusion routes are scripted; don't let random wildlife behavior overwrite them.
      if (!a.intrusionStage) {
        a.timer -= dt;
        if (a.timer <= 0) this.chooseWildBehavior(a);
      }
      this.move(a, dt, this.wildlife, wildCfg);
      this.checkPerimeter(a);
    }


  }

  private move(a: Animal, dt: number, group: Animal[], cfg: MotionCfg) {
    let desired = 0;
    if (a.behavior === 'walk') {
      const dx = a.goalX - a.x, dz = a.goalZ - a.z;
      const dist = Math.hypot(dx, dz) || 1;
      let vx = dx / dist, vz = dz / dist;
      for (const n of group) {
        if (n === a) continue;
        const ex = a.x - n.x, ez = a.z - n.z, d = Math.hypot(ex, ez);
        if (d < cfg.sepRadius && d > 1e-3) { const w = (cfg.sepRadius - d) / cfg.sepRadius; vx += (ex / d) * w * 1.8; vz += (ez / d) * w * 1.8; }
      }
      const pdx = a.x - POND.x, pdz = a.z - POND.z, pd = Math.hypot(pdx, pdz), pr = POND.radius + 2.5;
      if (pd < pr && pd > 1e-3) { const w = Math.min(2, (pr - pd) / 2); vx += (pdx / pd) * w * 2; vz += (pdz / pd) * w * 2; }
      const [bx, bz] = cfg.boundary(a);
      vx += bx * 2.5; vz += bz * 2.5;
      const diff = wrap(Math.atan2(vx, vz) - a.heading);
      const target = clamp(diff * 1.8, -cfg.turnMax, cfg.turnMax);
      a.angVel += (target - a.angVel) * Math.min(1, dt * 3.5);
      desired = a.walkSpeed * Math.max(0.2, Math.cos(Math.min(Math.abs(diff), Math.PI / 2))) * (dist < 4 ? clamp(dist / 4, 0.35, 1) : 1);
      if (dist < 1.6) a.timer = 0;
    } else {
      a.angVel *= Math.max(0, 1 - dt * 4);
    }
    a.speed += clamp(desired - a.speed, -cfg.decel * dt, cfg.accel * dt);
    if (a.speed < 0.01 && desired === 0) a.speed = 0;
    a.heading = wrap(a.heading + a.angVel * dt * (0.25 + 0.75 * Math.min(1, a.speed / 0.5)));
    a.x += Math.sin(a.heading) * a.speed * dt;
    a.z += Math.cos(a.heading) * a.speed * dt;
    const stride = a.kind === 'cow' ? 1.2 : a.kind === 'deer' ? 1.0 : 0.5;
    a.phase += (a.speed / stride) * Math.PI * 2 * dt;
    a.headDown += ((a.behavior === 'graze' ? 1 : 0) - a.headDown) * Math.min(1, dt * 2);
    const wantLie = a.behavior === 'rest' && a.speed < 0.05 ? 1 : 0;
    a.lie += (wantLie - a.lie) * Math.min(1, dt * 1.2);
    if (a.kind === 'cow') {
      if (!a.exiting) {
        const B = FARM_HALF - 2.5; a.x = clamp(a.x, -B, B); a.z = clamp(a.z, -B, B);
      }
    } else {
      const intrusionDistance = Math.hypot(a.goalX - a.x, a.goalZ - a.z);
      if (a.intrusionStage === 'enter' && intrusionDistance < 1.8) {
        // Once inside, turn toward the nearest fence edge and leave.
        a.intrusionStage = 'leave';
        a.intent = 'leave';
        a.behavior = 'walk';
        if (Math.abs(a.x) > Math.abs(a.z)) {
          a.goalX = Math.sign(a.x || 1) * (FARM_HALF + 24);
          a.goalZ = a.z;
        } else {
          a.goalX = a.x;
          a.goalZ = Math.sign(a.z || 1) * (FARM_HALF + 24);
        }
      } else if (a.intrusionStage === 'deep' && intrusionDistance < 1.8) {
        // Deep-entry mode finishes inside the farm instead of wandering randomly.
        a.behavior = 'idle';
        a.intent = 'approach';
        a.speed = 0;
        a.goalX = a.x;
        a.goalZ = a.z;
      } else if (a.intrusionStage === 'leave' && Math.max(Math.abs(a.x), Math.abs(a.z)) > FARM_HALF + 4) {
        a.intrusionStage = undefined;
        a.intent = 'wander';
        a.timer = 0;
      }
      this.clampWild(a);
    }
  }

  private cowBoundary(a: Animal): [number, number] {
    if (a.exiting) return [0, 0];
    const lim = FARM_HALF - 10; let bx = 0, bz = 0;
    if (a.x > lim) bx = -(a.x - lim) / 8; else if (a.x < -lim) bx = (-lim - a.x) / 8;
    if (a.z > lim) bz = -(a.z - lim) / 8; else if (a.z < -lim) bz = (-lim - a.z) / 8;
    return [bx, bz];
  }

  private wildBoundary(a: Animal): [number, number] {
    if (a.intrusionStage) return [0, 0];
    const cheb = Math.max(Math.abs(a.x), Math.abs(a.z));
    if (cheb < FARM_HALF + 3.5) { const m = Math.hypot(a.x, a.z) || 1; return [(a.x / m) * 1.5, (a.z / m) * 1.5]; }
    if (cheb > 88) { const m = Math.hypot(a.x, a.z) || 1; return [(-a.x / m) * 1.5, (-a.z / m) * 1.5]; }
    return [0, 0];
  }

  private clampWild(a: Animal) {
    if (a.intrusionStage) {
      a.x = clamp(a.x, -88, 88);
      a.z = clamp(a.z, -88, 88);
      return;
    }
    const cheb = Math.max(Math.abs(a.x), Math.abs(a.z));
    const lo = FARM_HALF + 2.5, hi = 90;
    if (cheb < lo && cheb > 1e-3) { a.x *= lo / cheb; a.z *= lo / cheb; }
    else if (cheb > hi) { a.x *= hi / cheb; a.z *= hi / cheb; }
  }

  // ---------------------------------------------------------------- behaviour selection
  private chooseCowBehavior(a: Animal) {
    const r = this.rng(), cur = a.behavior;
    let next: Behavior;
    if (cur === 'walk') next = r < 0.6 ? 'graze' : r < 0.85 ? 'idle' : 'rest';
    else if (cur === 'graze') next = r < 0.45 ? 'walk' : r < 0.75 ? 'graze' : r < 0.9 ? 'idle' : 'rest';
    else if (cur === 'rest') next = r < 0.5 ? 'idle' : 'graze';
    else next = r < 0.5 ? 'graze' : r < 0.85 ? 'walk' : 'rest';
    a.behavior = next;
    if (next === 'walk') {
      this.pickCowGoal(a);
      a.timer = range(this.rng, 25, 45);
      if (this.time - a.lastEventT > 25) {
        a.lastEventT = this.time;
        this.pushEvent('movement', `Animal movement detected: Cow ${a.id} walking in ${zoneName(a.x, a.z)} (${a.intent === 'herd' ? 'joining herd' : 'relocating'}, ${a.walkSpeed.toFixed(1)} m/s)`, 'info');
      }
    } else if (next === 'graze') a.timer = range(this.rng, 8, 24);
    else if (next === 'idle') a.timer = range(this.rng, 3, 8);
    else a.timer = range(this.rng, 15, 40);
  }

  private pickCowGoal(a: Animal) {
    const zones = ['graze', 'graze', 'graze', 'grass', 'grass', 'central', 'feed', 'water'];
    const lim = FARM_HALF - 6;
    for (let tries = 0; tries < 8; tries++) {
      let gx: number, gz: number;
      if (this.rng() < a.sociability) {
        const buddy = this.cows[Math.floor(this.rng() * this.cows.length)];
        const ang = this.rng() * Math.PI * 2, rad = range(this.rng, 3, 6);
        gx = buddy.x + Math.cos(ang) * rad; gz = buddy.z + Math.sin(ang) * rad; a.intent = 'herd';
      } else {
        const zn = ZONE_BY_ID[zones[Math.floor(this.rng() * zones.length)]];
        const ang = this.rng() * Math.PI * 2;
        const rad = zn.kind === 'water' ? POND.radius + 3.5 : this.rng() * zn.r * 0.7;
        gx = zn.x + Math.cos(ang) * rad; gz = zn.z + Math.sin(ang) * rad; a.intent = 'wander';
      }
      gx = clamp(gx, -lim, lim); gz = clamp(gz, -lim, lim);
      const d = Math.hypot(gx - a.x, gz - a.z);
      if (d > 6 && d < 32 && Math.hypot(gx - POND.x, gz - POND.z) > POND.radius + 2) { a.goalX = gx; a.goalZ = gz; return; }
    }
    a.goalX = clamp(a.x + range(this.rng, -10, 10), -lim, lim); a.goalZ = clamp(a.z + range(this.rng, -10, 10), -lim, lim);
  }

  private chooseWildBehavior(a: Animal) {
    const r = this.rng();
    if (a.behavior === 'walk') {
      a.behavior = r < 0.55 ? 'idle' : r < 0.9 ? 'graze' : 'rest';
      a.timer = a.behavior === 'rest' ? range(this.rng, 15, 35) : range(this.rng, 6, 25);
      return;
    }
    if (r < 0.4) {
      a.behavior = 'walk';
      const wasApproach = a.intent === 'approach';
      a.intent = wasApproach ? 'leave' : this.rng() < 0.3 ? 'approach' : 'wander';
      this.pickWildGoal(a);
      a.timer = range(this.rng, 20, 40);
    } else {
      a.behavior = r < 0.8 ? 'idle' : 'graze';
      a.timer = range(this.rng, 6, 22);
    }
  }

  private pickWildGoal(a: Animal) {
    let gx = a.homeX + range(this.rng, -12, 12), gz = a.homeZ + range(this.rng, -12, 12);
    if (a.intent === 'approach') {
      if (Math.abs(gx) > Math.abs(gz)) gx = Math.sign(gx || 1) * range(this.rng, 58.5, 62);
      else gz = Math.sign(gz || 1) * range(this.rng, 58.5, 62);
    }
    const cheb = Math.max(Math.abs(gx), Math.abs(gz));
    if (cheb < FARM_HALF + 2.5) { gx *= (FARM_HALF + 2.5) / cheb; gz *= (FARM_HALF + 2.5) / cheb; }
    a.goalX = gx; a.goalZ = gz;
  }

  private checkPerimeter(a: Animal) {
    const cheb = Math.max(Math.abs(a.x), Math.abs(a.z));
    const near = cheb <= FARM_HALF + 7;
    if (near && !a.nearPerimeter && this.time - a.perimeterT > 30) {
      a.perimeterT = this.time;
      const side = Math.abs(a.x) > Math.abs(a.z) ? (a.x > 0 ? 'east' : 'west') : (a.z > 0 ? 'south' : 'north');
      this.pushEvent('wildlife', `Wildlife detected near perimeter: ${LABEL[a.kind]} ${a.id}, ${side} fence, ${(cheb - FARM_HALF).toFixed(1)} m from fence`, 'notice');
    }
    a.nearPerimeter = near;
  }

  /** Restore the simulated herd after a demonstration reset. */
  restoreCattle() {
    this.spawnCows();
    this.pushEvent('system', `Simulated herd restored: ${this.cows.length} cattle back in the farm`, 'info');
  }

  /** Send one selected virtual cow through the south gate. */
  sendSingleCowOut(cowId: string): boolean {
    const cow = this.cows.find((a) => a.id === cowId && !a.exiting);
    if (!cow) return false;
    cow.exiting = true;
    cow.behavior = 'walk';
    cow.intent = 'leave';
    cow.goalX = 0;
    cow.goalZ = FARM_HALF + 5;
    cow.timer = 9999;
    cow.walkSpeed = Math.max(cow.walkSpeed, 2.2);
    cow.speed = Math.max(cow.speed, 0.35);
    this.pushEvent('movement', `EXIT IN PROGRESS — Cow ${cow.id} is heading to the south farm gate.`, 'notice');
    return true;
  }

  /** Animate the herd through the south gate, then remove each cow after it exits the fence. */
  evacuateCattle() {
    this.cows.forEach((a) => {
      a.exiting = true;
      a.behavior = 'walk';
      a.intent = 'leave';
      a.goalX = range(this.rng, -2.8, 2.8);
      a.goalZ = FARM_HALF + 5;
      a.timer = 9999;
      a.walkSpeed = Math.max(a.walkSpeed, 2.2);
      a.speed = Math.max(a.speed, 0.35);
    });
    this.pushEvent('system', `Herd evacuation started: ${this.cows.length} cattle moving toward the south gate`, 'notice');
  }

  // ---------------------------------------------------------------- snapshot for the dashboard
  private lastEventsRef: SimEvent[] = [];
  private lastEventsVersion = -1;

  snapshot(): Snapshot {
    if (this.lastEventsVersion !== this.eventVersion) {
      this.lastEventsRef = this.events.slice(-60).reverse();
      this.lastEventsVersion = this.eventVersion;
    }
    const wild = this.wildlifeEnabled ? this.wildlife : [];
    return {
      time: this.time,
      eventVersion: this.eventVersion,
      events: this.lastEventsRef,
      metrics: {
        livestockTotal: this.cows.length,
        livestockMoving: this.cows.filter((c) => c.speed > 0.15).length,
        camerasOnline: 8, camerasTotal: 8,
        wildlifeTotal: wild.length,
        wildlifeMoving: wild.filter((w) => w.speed > 0.15).length,
        wildlifeNearPerimeter: wild.filter((w) => w.nearPerimeter).length,
      },
    };
  }
}
