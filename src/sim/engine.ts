/**
 * VibraFauna simulation engine. Pure TypeScript (no React / Three.js).
 * Owns animals, wildlife, vibration sources, sensor responses and the event log.
 * Rendering reads this state directly each frame; the dashboard gets throttled snapshots.
 */
import { mulberry32, range, type Rng } from './rng';
import { FARM_HALF, POND, ZONE_BY_ID, SENSOR_DEFS, type SensorDef, zoneName } from './layout';

export type Kind = 'cow' | 'deer' | 'fox' | 'wild_boar' | 'elephant' | 'lion';
export type IntrusionKind = Exclude<Kind, 'cow'>;
export type EntryMode = 'jump' | 'gate' | 'approach';
export type EntryDirection = 'random' | 'north' | 'south' | 'east' | 'west';
export type Behavior = 'idle' | 'walk' | 'graze' | 'rest';
export type Intent = 'wander' | 'approach' | 'leave' | 'herd';

export interface Animal {
  id: string; kind: Kind; index: number;
  x: number; z: number; heading: number; speed: number; angVel: number;
  behavior: Behavior; intent: Intent; timer: number;
  goalX: number; goalZ: number;
  phase: number; headDown: number; lie: number;
  walkSpeed: number; sociability: number; homeX: number; homeZ: number;
  lastEventT: number; nearPerimeter: boolean; perimeterT: number;
  intrusionStage?: 'approach' | 'jump' | 'inside' | 'perimeter';
  intrusionMode?: EntryMode;
  intrusionDirection?: Exclude<EntryDirection, 'random'>;
  intrusionElapsed?: number;
  intrusionGoalTimer?: number;
  jumpHeight?: number;
  panicTimer?: number;
}

/** A ground vibration produced by a moving animal this step. */
export interface Source { animalId: string; kind: Kind; x: number; z: number; strength: number }

export type SensorStatus = 'online' | 'active' | 'warning' | 'offline';
export interface SensorState {
  def: SensorDef; connected: boolean; status: SensorStatus;
  rms2: number; rms: number; peak: number; phase: number;
  lastEventT: number | null; lastSource: string | null; lastDist: number;
  domSource: string | null; domDist: number; domAmp: number;
  history: number[]; sampleT: number;
}

export type EventType = 'movement' | 'sensor' | 'wildlife' | 'camera' | 'system' | 'intrusion';
export type Severity = 'info' | 'notice' | 'warning';
export interface SimEvent { id: number; t: number; type: EventType; severity: Severity; message: string }

/** Shape of a reading, kept identical for simulated and (future) ESP32 hardware sources. */
export interface SensorReading { sensorId: string; t: number; rms: number; peak: number; simulated: boolean }

export interface SensorSnapshot {
  id: string; name: string; role: string; zoneName: string; x: number; z: number;
  status: SensorStatus; connected: boolean; rms: number; peak: number;
  lastEventT: number | null; lastSource: string | null; lastDist: number; history: number[];
}
export interface Metrics {
  livestockTotal: number; livestockMoving: number; activeVibrationEvents: number;
  sensorsTotal: number; sensorsOnline: number; sensorsActive: number;
  camerasOnline: number; camerasTotal: number;
  wildlifeTotal: number; wildlifeMoving: number; wildlifeNearPerimeter: number;
}
export interface Snapshot { time: number; metrics: Metrics; sensors: SensorSnapshot[]; events: SimEvent[]; eventVersion: number }

const MASS: Record<Kind, number> = { cow: 1, deer: 0.35, fox: 0.08, wild_boar: 0.55, elephant: 3.8, lion: 0.9 };
const LABEL: Record<Kind, string> = { cow: 'Cow', deer: 'Deer', fox: 'Fox', wild_boar: 'Wild boar', elephant: 'Elephant', lion: 'Lion' };
export const SENSOR_ACTIVE_ON = 0.15;
export const SENSOR_ACTIVE_OFF = 0.09;
export const SENSOR_WARNING = 0.9;
export const VIB_FALLOFF_M = 5; // distance at which amplitude halves: 1/(1+(d/5)^2)
const HISTORY_LEN = 60;
const MAX_EVENTS = 120;

const WILD_HOMES = [
  { x: -6, z: -70 }, { x: 8, z: -74 }, { x: 70, z: -8 }, { x: 72, z: 6 },
  { x: -70, z: 12 }, { x: -72, z: 26 }, { x: 62, z: -56 }, { x: -60, z: 60 },
];
const WILD_KINDS: Kind[] = ['deer', 'deer', 'deer', 'fox', 'deer', 'fox', 'deer', 'fox'];
export const COW_COUNT = 18;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const falloff = (d: number) => 1 / (1 + (d / VIB_FALLOFF_M) ** 2);

interface MotionCfg { accel: number; decel: number; turnMax: number; sepRadius: number; boundary: (a: Animal) => [number, number] }

export class Simulation {
  time = 0;
  seed: number;
  rng: Rng;
  cows: Animal[] = [];
  wildlife: Animal[] = [];
  sensors: SensorState[] = [];
  sources: Source[] = [];
  events: SimEvent[] = [];
  eventVersion = 0;
  wildlifeEnabled = true;
  threatRadius = 22;
  private nextEventId = 1;
  private nextIntrusionId = 1;
  private sampleClock = 0;

  constructor(seed = 1337) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.reset(seed, false);
  }

  /** Rebuild the whole world from the seed. Clears events, timers and sensor decay state. */
  reset(seed = this.seed, announce = true) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.time = 0;
    this.sampleClock = 0;
    this.nextEventId = 1;
    this.nextIntrusionId = 1;
    this.events = [];
    this.sources = [];
    this.spawnCows();
    this.spawnWildlife();
    this.sensors = SENSOR_DEFS.map((def, i) => ({
      def, connected: !def.offline, status: def.offline ? 'offline' : 'online',
      rms2: 0.0004, rms: 0.02, peak: 0.02, phase: i * 1.7,
      lastEventT: null, lastSource: null, lastDist: 0, domSource: null, domDist: 0, domAmp: 0,
      history: new Array(HISTORY_LEN).fill(0.02), sampleT: 0,
    }));
    this.eventVersion++;
    this.pushEvent('system', announce ? 'Simulation reset to initial state' : `Simulation initialised (seed ${seed}, simulated sensors)`, 'info');
  }

  /** Toggle a simulated sensor connection without changing its configured default. */
  setSensorConnection(sensorId: string, connected: boolean): boolean {
    const sensor = this.sensors.find((item) => item.def.id === sensorId);
    if (!sensor || sensor.connected === connected) return false;
    sensor.connected = connected;
    sensor.status = connected ? 'online' : 'offline';
    sensor.rms = connected ? 0.02 : 0;
    sensor.rms2 = connected ? 0.0004 : 0;
    sensor.peak = connected ? 0.02 : 0;
    sensor.domSource = null;
    sensor.domDist = 0;
    sensor.domAmp = 0;
    sensor.history = new Array(HISTORY_LEN).fill(connected ? 0.02 : 0);
    this.pushEvent('system', connected ? `Sensor ${sensorId} connection restored` : `Sensor ${sensorId} manually disconnected for fault simulation`, connected ? 'info' : 'warning');
    return true;
  }

  pushEvent(type: EventType, message: string, severity: Severity = 'info') {
    this.events.push({ id: this.nextEventId++, t: this.time, type, severity, message });
    if (this.events.length > MAX_EVENTS) this.events.shift();
    this.eventVersion++;
  }

  /** Create a wildlife event from any perimeter. The only physical gate is on the south fence. */
  createIntrusion(kind: IntrusionKind = 'deer', mode: EntryMode = 'jump', requestedDirection: EntryDirection = 'south'): string {
    const sides: Exclude<EntryDirection, 'random'>[] = ['north', 'south', 'east', 'west'];
    const direction = requestedDirection === 'random' ? sides[Math.floor(this.rng() * sides.length)] : requestedDirection;
    // Elephants use the open gate when entering from the south; elsewhere they use a non-jump approach.
    let selectedMode: EntryMode = kind === 'elephant' && mode === 'jump' ? (direction === 'south' ? 'gate' : 'approach') : mode;
    if (selectedMode === 'gate' && direction !== 'south') selectedMode = 'jump';
    const offset = selectedMode === 'gate' ? 0 : range(this.rng, -22, 22);
    const start = direction === 'south' ? [offset, 70] : direction === 'north' ? [offset, -70] : direction === 'east' ? [70, offset] : [-70, offset];
    const a = this.newAnimal(kind, this.wildlife.length, `IN-${String(this.nextIntrusionId++).padStart(3, '0')}`, start[0], start[1], start[0], start[1]);
    a.behavior = 'walk'; a.intent = 'approach';
    a.heading = direction === 'south' ? Math.PI : direction === 'north' ? 0 : direction === 'east' ? -Math.PI / 2 : Math.PI / 2;
    a.walkSpeed = kind === 'elephant' ? 1.8 : kind === 'lion' ? 3.2 : kind === 'wild_boar' ? 2.8 : kind === 'deer' ? 2.4 : 2.0;
    a.timer = 9999; a.intrusionStage = 'approach'; a.intrusionMode = selectedMode;
    a.intrusionDirection = direction; a.intrusionElapsed = 0; a.intrusionGoalTimer = 0;
    a.jumpHeight = 0; a.headDown = 0; a.lie = 0;
    this.wildlife.push(a);
    this.pushEvent('intrusion', `Intrusion simulation started: ${LABEL[kind]} ${a.id} approaching from the ${direction} using ${selectedMode === 'approach' ? 'perimeter approach' : selectedMode === 'gate' ? 'open gate' : 'fence crossing'}`, 'warning');
    return a.id;
  }

  // ---------------------------------------------------------------- spawning
  private newAnimal(kind: Kind, index: number, id: string, x: number, z: number, homeX: number, homeZ: number): Animal {
    const r = this.rng;
    const speedBase = kind === 'cow' ? range(r, 0.85, 1.2) : kind === 'elephant' ? range(r, 0.65, 0.95) : kind === 'lion' ? range(r, 1.8, 2.3) : kind === 'wild_boar' ? range(r, 1.3, 1.8) : kind === 'deer' ? range(r, 1.2, 1.7) : range(r, 1.3, 1.8);
    return {
      id, kind, index, x, z, heading: r() * Math.PI * 2, speed: 0, angVel: 0,
      behavior: 'idle', intent: 'wander', timer: range(r, 0.5, 8),
      goalX: x, goalZ: z, phase: r() * Math.PI * 2, headDown: 0, lie: 0,
      walkSpeed: speedBase, sociability: range(r, 0.3, 0.9), homeX, homeZ,
      lastEventT: -999, nearPerimeter: false, perimeterT: -999,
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
      // Evaluate fence proximity immediately: wildlife can spawn inside the alert radius.
      // Without this first check, no edge-crossing occurs and the mobile app never receives an event.
      this.checkPerimeter(a);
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
      const directThreat = this.nearestIntruder(a);
      // Fear propagates through nearby herd members after the first animals react.
      const herdAlarm = this.cows.reduce<{ animal: Animal; distance: number } | null>((best, other) => {
        if (other === a || (other.panicTimer ?? 0) <= 0) return best;
        const distance = Math.hypot(other.x - a.x, other.z - a.z);
        return distance <= 11 && (!best || distance < best.distance) ? { animal: other, distance } : best;
      }, null);
      const threat = directThreat && directThreat.distance <= this.threatRadius ? directThreat : herdAlarm;
      if (threat && (threat.animal.kind === 'cow' ? threat.distance <= 11 : threat.distance <= this.threatRadius)) {
        const newlyScared = (a.panicTimer ?? 0) <= 0 || a.intent !== 'herd';
        if (newlyScared) this.pushEvent('wildlife', `HERD PANIC: Cow ${a.id} reacting to ${LABEL[threat.animal.kind]} ${threat.animal.id}`, 'warning');
        a.panicTimer = 7;
        // Choose an escape vector once, then let the animal travel toward it instead of
        // recomputing the destination every simulation frame (which caused aimless shuffling).
        if (newlyScared || Math.hypot(a.goalX - a.x, a.goalZ - a.z) < 3.5) {
          const away = Math.atan2(a.x - threat.animal.x, a.z - threat.animal.z);
          // Stable per-cow lateral variation makes the herd fan out instead of
          // following identical escape lanes. Keep it deterministic for reproducible tests.
          const spread = Math.sin((a.index + 1) * 12.9898) * 0.72;
          const heading = away + spread;
          const distance = 17 + ((a.index * 7) % 6) * 1.8;
          a.goalX = clamp(a.x + Math.sin(heading) * distance, -FARM_HALF + 8, FARM_HALF - 8);
          a.goalZ = clamp(a.z + Math.cos(heading) * distance, -FARM_HALF + 8, FARM_HALF - 8);
        }
        a.behavior = 'walk';
        a.intent = 'herd';
        a.headDown = 0;
        a.lie = 0;
        a.timer = 7;
      } else if ((a.panicTimer ?? 0) > 0) {
        a.panicTimer = Math.max(0, (a.panicTimer ?? 0) - dt);
        if (a.panicTimer === 0) {
          this.pushEvent('wildlife', `Herd settling: Cow ${a.id} has left panic state`, 'notice');
          a.timer = 0;
        }
      }
      if ((a.panicTimer ?? 0) <= 0) {
        a.timer -= dt;
        if (a.timer <= 0) this.chooseCowBehavior(a);
      }
      const panicMotion: MotionCfg = (a.panicTimer ?? 0) > 0
        ? { ...cowCfg, accel: 2.1, decel: 1.5, turnMax: 1.35, sepRadius: 5.2 }
        : cowCfg;
      this.move(a, dt, this.cows, panicMotion);
    }
    for (const a of this.wildlife) {
      if (a.intrusionStage) {
        this.advanceIntrusion(a, dt);
        continue;
      }
      if (!this.wildlifeEnabled) { a.speed = 0; continue; }
      a.timer -= dt;
      if (a.timer <= 0) this.chooseWildBehavior(a);
      this.move(a, dt, this.wildlife, wildCfg);
      this.checkPerimeter(a);
    }

    // 1. each moving animal generates a vibration source at its location
    this.sources.length = 0;
    const emit = (a: Animal) => {
      if (a.speed < 0.15) return;
      const step = 0.8 + 0.2 * Math.abs(Math.sin(a.phase)); // footfall modulation
      this.sources.push({ animalId: a.id, kind: a.kind, x: a.x, z: a.z, strength: a.speed * MASS[a.kind] * step });
    };
    this.cows.forEach(emit);
    this.wildlife
      .filter((a) => this.wildlifeEnabled || !!a.intrusionStage)
      .forEach(emit);

    // 2-4. propagate to sensors by distance, update smoothed RMS
    this.updateSensors(dt);
  }

  private advanceIntrusion(a: Animal, dt: number) {
    a.headDown = 0;
    a.lie = 0;
    const mode = a.intrusionMode ?? 'jump';
    if (a.intrusionStage === 'perimeter') { a.speed = 0; a.behavior = 'idle'; return; }

    if (a.intrusionStage === 'approach') {
      const direction = a.intrusionDirection ?? 'south';
      const targetX = direction === 'south' || direction === 'north' ? (mode === 'gate' ? 0 : a.x) : direction === 'east' ? 58.5 : -58.5;
      const targetZ = direction === 'south' ? 58.5 : direction === 'north' ? -58.5 : a.z;
      const dx = targetX - a.x, dz = targetZ - a.z;
      const distance = Math.hypot(dx, dz);
      const step = Math.min(distance, a.walkSpeed * dt);
      if (distance > 1e-5) {
        a.x += (dx / distance) * step;
        a.z += (dz / distance) * step;
        a.heading = Math.atan2(dx, dz);
      }
      a.speed = dt > 0 ? step / dt : 0;
      a.phase += a.speed * Math.PI * 2 * dt;
      if (distance <= step + 1e-5) {
        a.x = targetX; a.z = targetZ;
        if (mode === 'approach') {
          a.intrusionStage = 'perimeter';
          this.pushEvent('intrusion', `PERIMETER ALERT: ${LABEL[a.kind]} ${a.id} reached the ${direction} fence but did not enter`, 'warning');
          this.pushEvent('camera', `Camera perimeter monitoring flagged ${LABEL[a.kind]} ${a.id} at the ${direction} boundary; approach only`, 'notice');
        } else if (mode === 'gate') {
          a.intrusionStage = 'inside';
          a.intrusionElapsed = 0;
          this.pushEvent('intrusion', `GATE ENTRY: ${LABEL[a.kind]} ${a.id} is entering through the south gate`, 'warning');
          this.pushEvent('camera', `Camera CAM06 flagged movement at the south gate: ${a.id}`, 'notice');
        } else {
          a.intrusionStage = 'jump';
          a.intrusionElapsed = 0;
          this.pushEvent('intrusion', `${LABEL[a.kind]} ${a.id} reached the ${direction} fence and began crossing`, 'warning');
          this.pushEvent('camera', `Perimeter camera flagged an intrusion at the ${direction} fence: ${a.id}`, 'notice');
        }
      }
      return;
    }

    if (a.intrusionStage === 'jump') {
      const duration = a.kind === 'elephant' ? 3.0 : 1.15;
      a.intrusionElapsed = (a.intrusionElapsed ?? 0) + dt;
      const progress = clamp(a.intrusionElapsed / duration, 0, 1);
      const axis = a.intrusionDirection === 'east' || a.intrusionDirection === 'west' ? 'x' : 'z';
      const sign = a.intrusionDirection === 'south' || a.intrusionDirection === 'east' ? -1 : 1;
      const start = axis === 'z' ? (sign < 0 ? 58.5 : -58.5) : (sign < 0 ? 58.5 : -58.5);
      const end = start + sign * 8;
      if (axis === 'z') a.z = start + (end - start) * progress; else a.x = start + (end - start) * progress;
      a.jumpHeight = a.kind === 'elephant' ? 0 : Math.sin(progress * Math.PI) * (a.kind === 'deer' ? 2.2 : a.kind === 'lion' ? 1.8 : a.kind === 'wild_boar' ? 0.9 : 1.4);
      a.speed = 8 / duration; a.phase += a.speed * Math.PI * 2 * dt;
      if (progress >= 1) {
        if (axis === 'z') a.z = end; else a.x = end;
        a.jumpHeight = 0; a.intrusionStage = 'inside'; a.intrusionElapsed = 0; a.intrusionGoalTimer = 0;
        this.pushEvent('intrusion', `INTRUSION CONFIRMED: ${LABEL[a.kind]} ${a.id} crossed the ${a.intrusionDirection ?? 'south'} fence and entered the farm`, 'warning');
      }
      return;
    }

    // Once through the gate/fence, keep navigating through the pasture and investigate the herd.
    a.intrusionElapsed = (a.intrusionElapsed ?? 0) + dt;
    a.jumpHeight = 0;
    const herd = this.cows.reduce((acc, cow) => ({ x: acc.x + cow.x / this.cows.length, z: acc.z + cow.z / this.cows.length }), { x: 0, z: 0 });
    const dxHerd = herd.x - a.x, dzHerd = herd.z - a.z;
    const distanceToHerd = Math.hypot(dxHerd, dzHerd);
    a.intrusionGoalTimer = (a.intrusionGoalTimer ?? 0) - dt;
    if (a.intrusionGoalTimer <= 0 || Math.hypot(a.goalX - a.x, a.goalZ - a.z) < 4) {
      const nearest = this.cows.reduce((best, cow) => Math.hypot(cow.x - a.x, cow.z - a.z) < Math.hypot(best.x - a.x, best.z - a.z) ? cow : best, this.cows[0]);
      const angle = Math.atan2(nearest.x - a.x, nearest.z - a.z) + range(this.rng, -0.9, 0.9);
      const radius = distanceToHerd > 13 ? range(this.rng, 5, 10) : range(this.rng, 10, 18);
      a.goalX = clamp(nearest.x - Math.sin(angle) * radius, -FARM_HALF + 7, FARM_HALF - 7);
      a.goalZ = clamp(nearest.z - Math.cos(angle) * radius, -FARM_HALF + 7, FARM_HALF - 7);
      a.intrusionGoalTimer = range(this.rng, 5, 9);
    }
    let vx = a.goalX - a.x, vz = a.goalZ - a.z;
    const d = Math.hypot(vx, vz) || 1; vx /= d; vz /= d;
    const pondDx = a.x - POND.x, pondDz = a.z - POND.z, pondD = Math.hypot(pondDx, pondDz);
    if (pondD < POND.radius + 4 && pondD > 0.001) { vx += (pondDx / pondD) * 2; vz += (pondDz / pondD) * 2; }
    const edge = FARM_HALF - 5;
    if (a.x > edge) vx -= (a.x - edge) * 0.18; else if (a.x < -edge) vx += (-edge - a.x) * 0.18;
    if (a.z > edge) vz -= (a.z - edge) * 0.18; else if (a.z < -edge) vz += (-edge - a.z) * 0.18;
    const desiredHeading = Math.atan2(vx, vz);
    const turn = wrap(desiredHeading - a.heading);
    a.heading = wrap(a.heading + clamp(turn, -1.15 * dt, 1.15 * dt));
    const targetSpeed = a.kind === 'elephant' ? 1.25 : a.kind === 'lion' ? 2.5 : a.kind === 'wild_boar' ? 2.25 : a.kind === 'deer' ? 2.0 : 1.55;
    a.speed += clamp(targetSpeed - a.speed, -1.4 * dt, 0.9 * dt);
    a.x += Math.sin(a.heading) * a.speed * dt;
    a.z += Math.cos(a.heading) * a.speed * dt;
    a.x = clamp(a.x, -edge, edge); a.z = clamp(a.z, -edge, edge);
    a.phase += a.speed * Math.PI * 2 * dt;
    a.behavior = 'walk'; a.intent = 'approach';
  }

  private nearestIntruder(cow: Animal): { animal: Animal; distance: number } | null {
    let nearest: { animal: Animal; distance: number } | null = null;
    for (const animal of this.wildlife) {
      if (!animal.intrusionStage || animal.intrusionStage === 'perimeter' ) continue;
      const distance = Math.hypot(animal.x - cow.x, animal.z - cow.z);
      if (!nearest || distance < nearest.distance) nearest = { animal, distance };
    }
    return nearest;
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
      desired = a.walkSpeed * ((a.kind === 'cow' && (a.panicTimer ?? 0) > 0) ? 2.6 : 1) * Math.max(0.2, Math.cos(Math.min(Math.abs(diff), Math.PI / 2))) * (dist < 4 ? clamp(dist / 4, 0.35, 1) : 1);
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
      const B = FARM_HALF - 2.5; a.x = clamp(a.x, -B, B); a.z = clamp(a.z, -B, B);
    } else this.clampWild(a);
  }

  private cowBoundary(a: Animal): [number, number] {
    const lim = FARM_HALF - 10; let bx = 0, bz = 0;
    if (a.x > lim) bx = -(a.x - lim) / 8; else if (a.x < -lim) bx = (-lim - a.x) / 8;
    if (a.z > lim) bz = -(a.z - lim) / 8; else if (a.z < -lim) bz = (-lim - a.z) / 8;
    return [bx, bz];
  }

  private wildBoundary(a: Animal): [number, number] {
    const cheb = Math.max(Math.abs(a.x), Math.abs(a.z));
    if (cheb < FARM_HALF + 3.5) { const m = Math.hypot(a.x, a.z) || 1; return [(a.x / m) * 1.5, (a.z / m) * 1.5]; }
    if (cheb > 88) { const m = Math.hypot(a.x, a.z) || 1; return [(-a.x / m) * 1.5, (-a.z / m) * 1.5]; }
    return [0, 0];
  }

  private clampWild(a: Animal) {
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

  // ---------------------------------------------------------------- sensors
  private updateSensors(dt: number) {
    this.sampleClock += dt;
    const sampleNow = this.sampleClock >= 0.25;
    if (sampleNow) this.sampleClock -= 0.25;
    for (const s of this.sensors) {
      if (!s.connected) { s.rms = 0; s.rms2 = 0; s.peak = 0; s.status = 'offline'; if (sampleNow) { s.history.push(0); s.history.shift(); } continue; }
      let amp = 0.02 + 0.012 * (0.5 + 0.5 * Math.sin(this.time * 2.1 + s.phase)) + 0.008 * this.rng();
      let domAmp = 0; s.domSource = null; s.domDist = 0; s.domAmp = 0;
      for (const src of this.sources) {
        const d = Math.hypot(src.x - s.def.x, src.z - s.def.z);
        if (d > 45) continue;
        const c = src.strength * falloff(d);
        amp += c;
        if (c > domAmp) { domAmp = c; s.domSource = src.animalId; s.domDist = d; }
      }
      s.domAmp = domAmp;
      const a2 = amp * amp;
      const k = 1 - Math.exp(-dt / (a2 > s.rms2 ? 0.35 : 1.6)); // fast attack, slow decay back to baseline
      s.rms2 += (a2 - s.rms2) * k;
      s.rms = Math.sqrt(s.rms2);
      s.peak = amp > s.peak ? amp : Math.max(amp, s.peak - dt * 0.4);

      const wasActive = s.status === 'active' || s.status === 'warning';
      const wasWarn = s.status === 'warning';
      let st: SensorStatus = 'online';
      if (s.rms > SENSOR_WARNING) st = 'warning';
      else if (s.rms > (wasActive ? SENSOR_ACTIVE_OFF : SENSOR_ACTIVE_ON)) st = 'active';
      const isActive = st !== 'online';
      if (!wasActive && isActive && s.domSource) {
        s.lastEventT = this.time; s.lastSource = s.domSource; s.lastDist = s.domDist;
        this.pushEvent('sensor', `Sensor ${s.def.id} vibration event (simulated RMS ${s.rms.toFixed(2)} mm/s), source ${s.domSource} at ${s.domDist.toFixed(1)} m`, 'notice');
      }
      if (st === 'warning' && !wasWarn) {
        this.pushEvent('sensor', `Sensor ${s.def.id} high vibration (simulated RMS ${s.rms.toFixed(2)} mm/s) near ${zoneName(s.def.x, s.def.z)}`, 'warning');
      }
      if (wasActive && !isActive) this.pushEvent('sensor', `Sensor ${s.def.id} returned to idle (baseline)`, 'info');
      s.status = st;
      if (sampleNow) { s.history.push(s.rms); s.history.shift(); }
    }
  }

  /** Readings in the exact shape a future ESP32 source would deliver. */
  readings(): SensorReading[] {
    return this.sensors.filter((s) => s.connected).map((s) => ({ sensorId: s.def.id, t: this.time, rms: s.rms, peak: s.peak, simulated: true }));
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
        activeVibrationEvents: this.sources.filter((s) => s.strength > 0.1).length,
        sensorsTotal: this.sensors.length,
        sensorsOnline: this.sensors.filter((s) => s.connected).length,
        sensorsActive: this.sensors.filter((s) => s.status === 'active' || s.status === 'warning').length,
        // Virtual camera viewpoints are not physical/streaming devices.
        camerasOnline: 0, camerasTotal: 8,
        wildlifeTotal: wild.length,
        wildlifeMoving: wild.filter((w) => w.speed > 0.15).length,
        wildlifeNearPerimeter: wild.filter((w) => w.nearPerimeter).length,
      },
      sensors: this.sensors.map((s) => ({
        id: s.def.id, name: s.def.name, role: s.def.role, zoneName: ZONE_BY_ID[s.def.zoneId].name,
        x: s.def.x, z: s.def.z, status: s.status, connected: s.connected, rms: s.rms, peak: s.peak,
        lastEventT: s.lastEventT, lastSource: s.lastSource, lastDist: s.lastDist, history: s.history.slice(),
      })),
    };
  }
}
