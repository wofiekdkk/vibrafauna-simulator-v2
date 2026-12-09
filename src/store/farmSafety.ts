import { create } from 'zustand';
import { sim } from '@/sim/instance';
import { publishSnapshot } from './snapshot';

type FenceZone = 'MPU6050-1' | 'MPU6050-2' | 'SIMULATED';
interface FarmSafetyState {
  herdCount: number;
  entries: number;
  exits: number;
  intrusionAlerts: number;
  virtualBuzzerOn: boolean;
  lastAlert: string | null;
  setVirtualBuzzer: (enabled: boolean) => void;
  recordEntry: () => void;
  recordExit: () => void;
  recordFenceActivity: (zone: FenceZone, detail?: string) => void;
  simulateIntrusion: () => void;
  resetCounts: () => void;
}
export const useFarmSafety = create<FarmSafetyState>((set, get) => ({
  herdCount: 18,
  entries: 0,
  exits: 0,
  intrusionAlerts: 0,
  virtualBuzzerOn: false,
  lastAlert: null,
  setVirtualBuzzer: (enabled) => {
    set({ virtualBuzzerOn: enabled });
    sim.pushEvent('system', enabled ? 'VIRTUAL BUZZER ENABLED — simulated deterrent active' : 'Virtual buzzer disabled', enabled ? 'notice' : 'info');
    publishSnapshot();
  },
  recordEntry: () => {
    set((s) => ({ herdCount: s.herdCount + 1, entries: s.entries + 1, lastAlert: 'Possible animal entry recorded (prototype event)' }));
    sim.pushEvent('sensor', 'Possible animal entry recorded in virtual farm; count increased by 1 (simulated event)', 'notice');
    publishSnapshot();
  },
  recordExit: () => {
    set((s) => ({ herdCount: Math.max(0, s.herdCount - 1), exits: s.exits + 1, lastAlert: 'Possible animal exit recorded (prototype event)' }));
    sim.pushEvent('sensor', 'Possible animal exit recorded in virtual farm; count decreased by 1 (simulated event)', 'notice');
    publishSnapshot();
  },
  recordFenceActivity: (zone, detail = 'acceleration change') => {
    const message = zone + ' fence activity: ' + detail + '. Animal/person not identified by vibration sensors.';
    set((s) => ({ intrusionAlerts: s.intrusionAlerts + 1, lastAlert: message }));
    sim.pushEvent('sensor', 'FENCE ACTIVITY — ' + message, 'warning');
    publishSnapshot();
  },
  simulateIntrusion: () => {
    const message = 'Simulated wildlife intrusion detected at the diagonal fence monitoring line.';
    set((s) => ({ intrusionAlerts: s.intrusionAlerts + 1, lastAlert: message }));
    sim.pushEvent('wildlife', 'INTRUSION ALERT — ' + message, 'warning');
    publishSnapshot();
  },
  resetCounts: () => set({ herdCount: 18, entries: 0, exits: 0, intrusionAlerts: 0, lastAlert: null, virtualBuzzerOn: false }),
}));
