import { describe, it, expect } from 'vitest';
import { Simulation } from '@/sim/engine';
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

describe('hardware-only sensor architecture', () => {
  it('does not create virtual farm sensors or simulated vibration events', () => {
    const sim = new Simulation(1);
    const snapshot = sim.snapshot();
    expect('sensors' in snapshot).toBe(false);
    expect('activeVibrationEvents' in snapshot.metrics).toBe(false);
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
  });
  it('cows stay inside the fence over a long run', () => {
    const sim = new Simulation(3);
    for (let i = 0; i < 6000; i++) sim.advance(0.05);
    expect(sim.cows.every((c) => Math.abs(c.x) < FARM_HALF && Math.abs(c.z) < FARM_HALF)).toBe(true);
    expect(sim.wildlife.every((w) => Math.max(Math.abs(w.x), Math.abs(w.z)) >= FARM_HALF + 2)).toBe(true);
    expect(sim.events.length).toBeGreaterThan(3);
  });
});
