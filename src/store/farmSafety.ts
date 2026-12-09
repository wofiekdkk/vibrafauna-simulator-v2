import { create } from 'zustand';
import { sim } from '@/sim/instance';
import { publishSnapshot } from './snapshot';
import { useUI } from './ui';

type FenceSensor = 'MPU6050-1' | 'MPU6050-2';
type FenceZone = FenceSensor | 'SIMULATED';
interface FarmSafetyState {
  herdCount: number;
  entries: number;
  exits: number;
  intrusionAlerts: number;
  virtualBuzzerOn: boolean;
  lastAlert: string | null;
  sensorActivity: Record<FenceSensor, number>;
  lastSensor: FenceSensor | null;
  lastIntrusionSensor: FenceSensor | null;
  farmActivity: number;
  setVirtualBuzzer: (enabled: boolean) => void;
  recordEntry: () => void;
  recordExit: () => void;
  recordFenceActivity: (zone: FenceZone, detail?: string, strength?: number) => void;
  simulateIntrusion: () => void;
  simulateIntrusionAt: (sensor: FenceSensor) => void;
  evacuateCattle: () => void;
  sendSingleCowOut: (cowId: string) => void;
  confirmCowExit: (cowId: string) => void;
  resetCounts: () => void;
}
const initialSensorActivity: Record<FenceSensor, number> = { 'MPU6050-1': 0, 'MPU6050-2': 0 };
export const useFarmSafety = create<FarmSafetyState>((set) => ({
  herdCount: 18,
  entries: 0,
  exits: 0,
  intrusionAlerts: 0,
  virtualBuzzerOn: false,
  lastAlert: null,
  sensorActivity: initialSensorActivity,
  lastSensor: null,
  lastIntrusionSensor: null,
  farmActivity: 0,
  setVirtualBuzzer: (enabled) => {
    set({ virtualBuzzerOn: enabled });
    sim.pushEvent('system', enabled ? 'VIRTUAL BUZZER ENABLED — simulated deterrent active' : 'Virtual buzzer disabled', enabled ? 'notice' : 'info');
    publishSnapshot();
  },
  recordEntry: () => {
    set((s) => ({ herdCount: s.herdCount + 1, entries: s.entries + 1, lastAlert: 'Possible animal entry recorded (simulated prototype event)' }));
    sim.pushEvent('sensor', 'Possible animal entry recorded in virtual farm; count increased by 1 (simulated event)', 'notice');
    publishSnapshot();
  },
  recordExit: () => {
    set((s) => ({ herdCount: Math.max(0, s.herdCount - 1), exits: s.exits + 1, lastAlert: 'Possible animal exit recorded (simulated prototype event)' }));
    sim.pushEvent('sensor', 'Possible animal exit recorded in virtual farm; count decreased by 1 (simulated event)', 'notice');
    publishSnapshot();
  },
  recordFenceActivity: (zone, detail = 'acceleration change', strength = 0) => {
    if (zone === 'SIMULATED') return;
    const message = zone + ' fence activity: ' + detail + '. Animal/person not identified by vibration sensors.';
    set((s) => ({
      intrusionAlerts: s.intrusionAlerts + 1,
      lastAlert: message,
      sensorActivity: { ...s.sensorActivity, [zone]: Math.min(100, Math.max(s.sensorActivity[zone], Math.round(35 + strength * 35))) },
      lastSensor: zone,
      farmActivity: Math.min(100, Math.max(20, Math.round(35 + strength * 35))),
    }));
    sim.pushEvent('sensor', 'WHOLE-FARM ACTIVITY — combined monitoring updated from ' + message, 'warning');
    publishSnapshot();
  },
  simulateIntrusion: () => {
    const sensor = useFarmSafety.getState().lastSensor ?? 'MPU6050-1';
    useFarmSafety.getState().simulateIntrusionAt(sensor);
  },
  simulateIntrusionAt: (sensor) => {
    const sensorPosition = sensor === 'MPU6050-1' ? { x: -52, z: -52 } : { x: 52, z: 52 };
    const nearestAnimal = [...sim.wildlife].sort((a, b) =>
      Math.hypot(a.x - sensorPosition.x, a.z - sensorPosition.z) -
      Math.hypot(b.x - sensorPosition.x, b.z - sensorPosition.z)
    )[0];
    const animalName = nearestAnimal ? nearestAnimal.kind.toUpperCase() : 'WILDLIFE ANIMAL';
    if (nearestAnimal) {
      nearestAnimal.intrusionStage = 'enter';
      nearestAnimal.behavior = 'walk';
      nearestAnimal.intent = 'approach';
      nearestAnimal.goalX = Math.sign(sensorPosition.x) * 52;
      nearestAnimal.goalZ = Math.sign(sensorPosition.z) * 52;
      nearestAnimal.timer = 24;
      nearestAnimal.speed = Math.max(nearestAnimal.speed, nearestAnimal.walkSpeed * 0.9);
    }
    const message = `SIMULATED INTRUSION — ${animalName} jumped the fence near ${sensor} (${sensor === 'MPU6050-1' ? 'north-west' : 'south-east'} corner).`;
    set((s) => ({ intrusionAlerts: s.intrusionAlerts + 1, lastAlert: message, lastSensor: sensor, lastIntrusionSensor: sensor, farmActivity: Math.max(s.farmActivity, 92), sensorActivity: { ...s.sensorActivity, [sensor]: 100 } }));
    if (useUI.getState().status !== 'running') useUI.getState().start();
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('eri-intrusion-demo', { detail: { sensorId: sensor } }));
    sim.pushEvent('wildlife', 'INTRUSION ALERT — ' + message, 'warning');
    publishSnapshot();
  },
  sendSingleCowOut: (cowId) => {
    const started = sim.sendSingleCowOut(cowId);
    if (!started) {
      set({ lastAlert: `Cow ${cowId} is unavailable or already leaving.` });
      return;
    }
    if (useUI.getState().status !== 'running') useUI.getState().start();
    set({ lastAlert: `Exit started: Cow ${cowId} is walking toward the south gate. Alert will be recorded when it crosses the fence.` });
    publishSnapshot();
  },
  confirmCowExit: (cowId) => {
    set((s) => ({ exits: s.exits + 1, lastAlert: `CATTLE EXIT ALERT — Cow ${cowId} has left the farm through the south gate.` }));
    publishSnapshot();
  },
  evacuateCattle: () => {
    const count = sim.cows.length;
    if (!count) return;
    sim.evacuateCattle();
    if (useUI.getState().status !== 'running') useUI.getState().start();
    set((s) => ({ exits: s.exits + count, lastAlert: `Herd evacuation started: ${count} cattle heading to the south gate.` }));
    publishSnapshot();
  },
  resetCounts: () => {
    sim.restoreCattle();
    set({ herdCount: 18, entries: 0, exits: 0, intrusionAlerts: 0, lastAlert: null, virtualBuzzerOn: false, sensorActivity: initialSensorActivity, lastSensor: null, lastIntrusionSensor: null, farmActivity: 0 });
    sim.pushEvent('system', 'Whole-farm monitoring counters and activity indicators reset', 'info');
    publishSnapshot();
  },
}));
