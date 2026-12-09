'use client';
import { useEffect } from 'react';
import { sim } from '@/sim/instance';
import { publishSnapshot } from '@/store/snapshot';
import { useUI } from '@/store/ui';
import { useHardware, type ImuReading } from '@/store/hardware';
import { useFarmSafety } from '@/store/farmSafety';

const API = '/eri-api';
const validImu = (v: any): v is ImuReading => !!v && typeof v === 'object'
  && ['ax','ay','az','gx','gy','gz','temperature'].every((k) => Number.isFinite(Number(v[k])));

let previousVibration: number | null = null;
const previousAccel = new Map<string, [number, number, number]>();
const lastTrigger = new Map<string, number>();
const SW420_POSITION = { x: 0, z: 54 };
type HardwareSensorId = 'MPU6050-1' | 'MPU6050-2' | 'SW-420';
function triggerFarmReaction(sensorId: HardwareSensorId, strength: number, source: string) {
  const now = Date.now();
  if (now - (lastTrigger.get(sensorId) ?? 0) < 1800) return;
  lastTrigger.set(sensorId, now);
  if (sensorId !== 'SW-420') useFarmSafety.getState().recordFenceActivity(sensorId, source, strength);
  // Only start a single-cow demo when the operator explicitly arms it.
  // The physical sensor supplies a vibration trigger, not proof of a real cow exit.
  useFarmSafety.getState().triggerPhysicalExit(sensorId);
  const positions = useHardware.getState().sensorPositions;
  const pos = sensorId === 'SW-420' ? SW420_POSITION : positions[sensorId];
  window.dispatchEvent(new CustomEvent('eri-hardware-activity', { detail: { sensorId, x: pos.x, z: pos.z, strength, source } }));
  const startleEnabled = useHardware.getState().startleResponseEnabled;
  const radius = useHardware.getState().reactionRadius;
  const nearby = [...sim.cows.filter((animal) => !animal.exiting), ...sim.wildlife].filter((animal) => Math.hypot(animal.x - pos.x, animal.z - pos.z) <= radius);
  if (startleEnabled) {
    nearby.forEach((animal) => {
      const dx = animal.x - pos.x, dz = animal.z - pos.z;
      const length = Math.hypot(dx, dz) || 1;
      animal.behavior = 'walk';
      animal.intent = 'leave';
      animal.goalX = Math.max(-82, Math.min(82, animal.x + (dx / length) * 12));
      animal.goalZ = Math.max(-82, Math.min(82, animal.z + (dz / length) * 12));
      animal.timer = 6;
      animal.speed = Math.max(animal.speed, 0.25);
    });
  }
  const ui = useUI.getState();
  if (ui.status !== 'running') ui.start();
  const eventMessage = startleEnabled
    ? sensorId + ' detected ' + source + '; ' + nearby.length + ' nearby animal(s) showing simulated startle response'
    : sensorId + ' detected ' + source + '; startle response is OFF, no animal movement triggered';
  sim.pushEvent('sensor', eventMessage, 'warning');
  publishSnapshot();
}

export function HardwareBridge() {
  const setLive = useHardware((s) => s.setLive);
  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      try {
        const response = await fetch(API + '/api/sensors', { cache: 'no-store' });
        if (!response.ok) throw new Error('Backend returned HTTP ' + response.status);
        const data = await response.json();
        if (stopped) return;
        const a = validImu(data.sensor1) ? data.sensor1 : null;
        const b = validImu(data.sensor2) ? data.sensor2 : null;
        const connected = data.connected === true && !!a?.online && !!b?.online;
        const vibration = Number.isFinite(Number(data.vibration)) ? Number(data.vibration) : null;
        setLive({ connected, sensor1: a, sensor2: b, vibration, updatedAt: data.timestamp ?? new Date().toISOString(), error: connected ? null : 'Arduino or one or more sensors are offline' });
        if (connected && a && b) {
          const readings = [{ id: 'MPU6050-1', reading: a }, { id: 'MPU6050-2', reading: b }] as const;
          readings.forEach(({ id, reading }) => {
            const current: [number, number, number] = [reading.ax, reading.ay, reading.az];
            const previous = previousAccel.get(id);
            if (previous) {
              const delta = Math.hypot(current[0] - previous[0], current[1] - previous[1], current[2] - previous[2]);
              if (delta >= useHardware.getState().accelThreshold) triggerFarmReaction(id, delta, 'acceleration change');
            }
            previousAccel.set(id, current);
          });
        }
        if (vibration === 1 && previousVibration !== 1) triggerFarmReaction('SW-420', 1, 'digital vibration trigger');
        if (vibration !== null) previousVibration = vibration;
      } catch (error) {
        if (stopped) return;
        setLive({ connected: false, sensor1: null, sensor2: null, vibration: null, updatedAt: null, error: error instanceof Error ? error.message : 'Cannot reach ERI backend' });
        previousVibration = null;
        previousAccel.clear();
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [setLive]);
  return null;
}
