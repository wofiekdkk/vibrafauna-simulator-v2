import { describe, it, expect } from 'vitest';
import { Simulation, falloff } from '@/sim/engine';
import { heightAt, groundPose } from '@/sim/terrain';
import { FARM_HALF } from '@/sim/layout';
import { SPECS } from '@/components/models/specs';

describe('terrain grounding', () => {
  it('plane-fit pose keeps all four foot contacts within 0.15 m of terrain', () => {
    const { legZ, legX } = SPECS.cow;
    let worst = 0;
    for (let x = -50; x <= 50; x += 7) for (let z = -50; z <= 50; z += 7) for (const h of [0, 1, 2.5, 4]) {
      const p = groundPose(x, z, h, legZ, legX);
      const s = Math.sin(h), c = Math.cos(h);
      const feet: [number, number, number][] = [[legZ, legX, 1], [legZ, -legX, 1], [-legZ, legX, 1], [-legZ, -legX, 1]];
      for (const [fz, fx] of feet) {
        const wx = x + s * fz + c * fx, wz = z + c * fz - s * fx;
        // plane height at the foot given pitch/roll
        const planeY = p.y - Math.tan(p.pitch) * fz + Math.tan(p.roll) * fx;
        worst = Math.max(worst, Math.abs(planeY - heightAt(wx, wz)));
      }
    }
    expect(worst).toBeLessThan(0.15);
  });
});

describe('sensor response', () => {
  it('falls off with distance', () => { expect(falloff(2)).toBeGreaterThan(falloff(10)); expect(falloff(10)).toBeGreaterThan(falloff(30)); });
  it('reacts to movement near a sensor, then decays to baseline', () => {
    const sim = new Simulation(1);
    const s = sim.sensors[0];
    const cow = sim.cows[0];
    sim.cows.forEach((c, i) => { if (i > 0) { c.x = 50; c.z = 50; c.behavior = 'idle'; c.timer = 1e9; } });
    cow.x = s.def.x + 3; cow.z = s.def.z; cow.behavior = 'walk'; cow.goalX = s.def.x + 3; cow.goalZ = s.def.z + 25; cow.timer = 1e9; cow.speed = 1;
    sim.wildlifeEnabled = false;
    sim.advance(3);
    const during = s.rms;
    expect(during).toBeGreaterThan(0.15);
    const far = sim.sensors[9]; // offline sensor
    expect(far.rms).toBe(0);
    cow.behavior = 'idle'; cow.timer = 1e9;
    sim.advance(20);
    expect(s.rms).toBeLessThan(0.06);
    expect(s.status).toBe('online');
  });
  it('reconnects the west perimeter sensor and can simulate another outage', () => {
    const sim = new Simulation(5);
    const west = sim.sensors.find((sensor) => sensor.def.id === 'S10')!;
    expect(west.connected).toBe(false);
    expect(west.status).toBe('offline');
    expect(sim.snapshot().metrics.sensorsOnline).toBe(9);

    expect(sim.setSensorConnection('S10', true)).toBe(true);
    expect(west.connected).toBe(true);
    expect(west.status).toBe('online');
    expect(sim.snapshot().metrics.sensorsOnline).toBe(10);
    expect(sim.readings().some((reading) => reading.sensorId === 'S10')).toBe(true);
    expect(sim.events.some((event) => event.message.includes('S10 connection restored'))).toBe(true);

    expect(sim.setSensorConnection('S10', false)).toBe(true);
    expect(west.connected).toBe(false);
    expect(west.status).toBe('offline');
    expect(sim.snapshot().metrics.sensorsOnline).toBe(9);
  });

  it('nearer sensor responds more strongly than a distant one', () => {
    const sim = new Simulation(2);
    sim.wildlifeEnabled = false;
    sim.cows.forEach((c) => { c.x = 50; c.z = 50; c.behavior = 'idle'; c.timer = 1e9; });
    const c = sim.cows[0]; const a = sim.sensors[0], b = sim.sensors[4];
    c.x = a.def.x + 2; c.z = a.def.z; c.behavior = 'walk'; c.goalX = c.x; c.goalZ = c.z - 30; c.timer = 1e9; c.speed = 1;
    sim.advance(1.5);
    expect(a.rms).toBeGreaterThan(b.rms);
  });
});

describe('scripted wildlife intrusions', () => {
  it('supports a south-gate entry without a fence jump', () => {
    const sim = new Simulation(11);
    const id = sim.createIntrusion('wild_boar', 'gate');
    sim.advance(20);
    const intruder = sim.wildlife.find((a) => a.id === id)!;
    expect(intruder.kind).toBe('wild_boar');
    expect(intruder.intrusionStage).toBe('inside');
    expect(intruder.z).toBeLessThan(44.5);
    expect(intruder.speed).toBeGreaterThan(0.2);
    expect(sim.events.some((e) => e.message.includes('GATE ENTRY'))).toBe(true);
  });

  it('routes elephants through the open gate when jump is selected', () => {
    const sim = new Simulation(15);
    const id = sim.createIntrusion('elephant', 'jump');
    sim.advance(20);
    const intruder = sim.wildlife.find((a) => a.id === id)!;
    expect(intruder.intrusionMode).toBe('gate');
    expect(sim.events.some((e) => e.message.includes('GATE ENTRY'))).toBe(true);
  });

  it.each(['north', 'east', 'west'] as const)('supports a %s-side fence crossing and continues into the pasture', (side) => {
    const sim = new Simulation(31);
    const id = sim.createIntrusion('wild_boar', 'jump', side);
    sim.advance(22);
    const intruder = sim.wildlife.find((a) => a.id === id)!;
    expect(intruder.intrusionDirection).toBe(side);
    expect(intruder.intrusionStage).toBe('inside');
    expect(Math.max(Math.abs(intruder.x), Math.abs(intruder.z))).toBeLessThan(FARM_HALF);
    expect(intruder.speed).toBeGreaterThan(0.2);
    expect(sim.events.some((e) => e.message.includes(`crossed the ${side} fence`))).toBe(true);
  });

  it('chooses a valid perimeter when random direction is requested', () => {
    const sim = new Simulation(44);
    const id = sim.createIntrusion('deer', 'jump', 'random');
    const intruder = sim.wildlife.find((a) => a.id === id)!;
    expect(['north', 'south', 'east', 'west']).toContain(intruder.intrusionDirection);
  });

  it('stops at the perimeter for approach-only events', () => {
    const sim = new Simulation(12);
    const id = sim.createIntrusion('fox', 'approach');
    sim.advance(8);
    const intruder = sim.wildlife.find((a) => a.id === id)!;
    expect(intruder.intrusionStage).toBe('perimeter');
    expect(intruder.z).toBeCloseTo(58.5, 1);
    expect(sim.events.some((e) => e.message.includes('did not enter'))).toBe(true);
  });

  it('confirms a fence jump and emits a camera event', () => {
    const sim = new Simulation(13);
    const id = sim.createIntrusion('deer', 'jump');
    sim.advance(12);
    const intruder = sim.wildlife.find((a) => a.id === id)!;
    expect(intruder.intrusionStage).toBe('inside');
    expect(sim.events.some((e) => e.message.includes('INTRUSION CONFIRMED'))).toBe(true);
    expect(sim.events.some((e) => e.type === 'camera')).toBe(true);
  });

  it('triggers cattle flight response inside the configured threat radius', () => {
    const sim = new Simulation(14);
    const id = sim.createIntrusion('lion', 'jump');
    const intruder = sim.wildlife.find((animal) => animal.id === id)!;
    // Isolate the herd-response rule from the perimeter-entry animation:
    // place the lion just inside the farm, close to the first cow.
    intruder.x = 12;
    intruder.z = 48;
    intruder.intrusionStage = 'inside';
    intruder.intrusionElapsed = 0;
    sim.cows.forEach((cow, i) => {
      cow.x = i === 0 ? 12 : 42 + i * 0.1;
      cow.z = i === 0 ? 50 : 42;
      cow.behavior = 'idle';
      cow.timer = 9999;
      cow.speed = 0;
    });
    sim.advance(0.05);
    const cow = sim.cows[0];
    expect(sim.wildlife.some((a) => a.id === id)).toBe(true);
    expect(cow.panicTimer).toBeGreaterThan(0);
    expect(cow.behavior).toBe('walk');
    expect(sim.events.some((e) => e.message.includes('HERD PANIC'))).toBe(true);
  });

  it('propagates the flight response through neighbouring cattle', () => {
    const sim = new Simulation(19);
    sim.createIntrusion('lion', 'jump');
    sim.threatRadius = 22;
    sim.cows.forEach((cow, i) => {
      cow.x = i === 0 ? 12 : i === 1 ? 22 : i === 2 ? 32 : -40 - i;
      cow.z = i < 3 ? 50 : -40;
      cow.behavior = 'idle';
      cow.intent = 'wander';
      cow.timer = 9999;
      cow.speed = 0;
    });
    sim.advance(0.05);
    expect(sim.cows[0].panicTimer).toBeGreaterThan(0);
    expect(sim.cows[1].panicTimer).toBeGreaterThan(0);
    expect(sim.cows[2].panicTimer).toBeGreaterThan(0);
    expect(sim.cows[2].intent).toBe('herd');

    const before = sim.cows.slice(0, 3).map((cow) => ({ x: cow.x, z: cow.z }));
    sim.advance(2.5);
    sim.cows.slice(0, 3).forEach((cow, i) => {
      expect(Math.hypot(cow.x - before[i].x, cow.z - before[i].z)).toBeGreaterThan(0.5);
    });
  });

  it('gradually recovers cattle after the threat leaves the radius', () => {
    const sim = new Simulation(16);
    const id = sim.createIntrusion('fox', 'jump');
    sim.cows.forEach((cow, i) => {
      cow.x = i === 0 ? 12 : 42 + i * 0.1;
      cow.z = i === 0 ? 50 : 42;
      cow.behavior = 'idle';
      cow.timer = 9999;
      cow.speed = 0;
    });
    sim.advance(0.05);
    const cow = sim.cows[0];
    expect(cow.panicTimer).toBeGreaterThan(0);
    const intruder = sim.wildlife.find((a) => a.id === id)!;
    intruder.x = 80;
    intruder.z = 80;
    intruder.intrusionStage = 'perimeter';
    sim.advance(8);
    expect(cow.panicTimer).toBe(0);
    expect(sim.events.some((e) => e.message.includes('Herd settling'))).toBe(true);
  });
});

describe('reset and bounds', () => {
  it('reset restores the seeded initial state and clears events', () => {
    const sim = new Simulation(7);
    const before = sim.cows.map((c) => [c.x, c.z]);
    sim.advance(30);
    sim.reset();
    expect(sim.cows.map((c) => [c.x, c.z])).toEqual(before);
    expect(sim.time).toBe(0);
    expect(sim.events.length).toBe(1);
    expect(sim.sensors.every((s) => s.rms < 0.05)).toBe(true);
  });
  it('cows stay inside the fence over a long run', () => {
    const sim = new Simulation(3);
    for (let i = 0; i < 6000; i++) sim.advance(0.05);
    expect(sim.cows.every((c) => Math.abs(c.x) < FARM_HALF && Math.abs(c.z) < FARM_HALF)).toBe(true);
    expect(sim.wildlife.every((w) => Math.max(Math.abs(w.x), Math.abs(w.z)) >= FARM_HALF + 2)).toBe(true);
    expect(sim.events.length).toBeGreaterThan(3);
  });
});
