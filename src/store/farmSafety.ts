import { create } from 'zustand';
import { sim } from '@/sim/instance';
import { publishSnapshot } from './snapshot';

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
  farmActivity: number;
  setVirtualBuzzer: (enabled: boolean) => void;
  recordEntry: () => void;
  recordExit: () => void;
  recordFenceActivity: (zone: FenceZone, detail?: string, strength?: number) => void;
  simulateIntrusion: () => void;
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
    const message = 'Simulated wildlife intrusion detected at the diagonal fence monitoring line.';
    set((s) => ({ intrusionAlerts: s.intrusionAlerts + 1, lastAlert: message, farmActivity: Math.max(s.farmActivity, 85) }));
    sim.pushEvent('wildlife', 'INTRUSION ALERT — ' + message, 'warning');
    publishSnapshot();
  },
  resetCounts: () => {
    set({ herdCount: 18, entries: 0, exits: 0, intrusionAlerts: 0, lastAlert: null, virtualBuzzerOn: false, sensorActivity: initialSensorActivity, lastSensor: null, farmActivity: 0 });
    sim.pushEvent('system', 'Whole-farm monitoring counters and activity indicators reset', 'info');
    publishSnapshot();
  },
}));
