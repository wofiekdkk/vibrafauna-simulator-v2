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
