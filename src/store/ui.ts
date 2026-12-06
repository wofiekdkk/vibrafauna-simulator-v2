import { create } from 'zustand';
import { sim } from '@/sim/instance';
import type { IntrusionKind, EntryMode, EntryDirection } from '@/sim/engine';
import { CAMERA_BY_ID } from '@/sim/layout';
import { publishSnapshot } from './snapshot';

export type Status = 'ready' | 'running' | 'paused';
export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
export type ToggleKey = 'showSensors' | 'showCameras' | 'showWildlife' | 'showOverlays';

interface UIState {
  status: Status; speed: number; timeOfDay: TimeOfDay;
  showSensors: boolean; showCameras: boolean; showWildlife: boolean; showOverlays: boolean;
  selectedSensor: string | null; selectedCamera: string | null;
  intrusionKind: IntrusionKind; entryMode: EntryMode; entryDirection: EntryDirection; threatRadius: number; westSensorConnected: boolean;
  setIntrusionKind: (kind: IntrusionKind) => void; setEntryMode: (mode: EntryMode) => void; setEntryDirection: (direction: EntryDirection) => void; setThreatRadius: (radius: number) => void;
  toggleWestSensor: () => void;
  start: () => void; pause: () => void; resume: () => void; reset: () => void;
  createIntrusion: () => void;
  setSpeed: (s: number) => void; setTimeOfDay: (t: TimeOfDay) => void;
  toggle: (k: ToggleKey) => void;
  selectSensor: (id: string | null) => void; selectCamera: (id: string | null) => void;
}

/** UI/control state only. Simulation state lives in the engine, not here. */
export const useUI = create<UIState>((set, get) => ({
  status: 'ready', speed: 1, timeOfDay: 'day',
  showSensors: true, showCameras: true, showWildlife: true, showOverlays: true,
  selectedSensor: null, selectedCamera: null,
  intrusionKind: 'deer', entryMode: 'jump', entryDirection: 'random', threatRadius: 22, westSensorConnected: false,
  setIntrusionKind: (intrusionKind) => set((state) => ({ intrusionKind, entryMode: intrusionKind === 'elephant' && state.entryMode === 'jump' ? 'gate' : state.entryMode })),
  setEntryMode: (entryMode) => set({ entryMode }),
  setEntryDirection: (entryDirection) => set({ entryDirection }),
  setThreatRadius: (threatRadius) => { sim.threatRadius = threatRadius; set({ threatRadius }); },
  toggleWestSensor: () => {
    const connected = !get().westSensorConnected;
    sim.setSensorConnection('S10', connected);
    set({ westSensorConnected: connected });
    publishSnapshot();
  },
  start: () => { set({ status: 'running' }); sim.pushEvent('system', 'Simulation started'); publishSnapshot(); },
  pause: () => { if (get().status !== 'running') return; set({ status: 'paused' }); sim.pushEvent('system', 'Simulation paused'); publishSnapshot(); },
  resume: () => { if (get().status !== 'paused') return; set({ status: 'running' }); sim.pushEvent('system', 'Simulation resumed'); publishSnapshot(); },
  reset: () => { sim.reset(); set({ status: 'ready', selectedSensor: null, westSensorConnected: false }); publishSnapshot(); },
  createIntrusion: () => {
    sim.wildlifeEnabled = true;
    sim.createIntrusion(get().intrusionKind, get().entryMode, get().entryDirection);
    set({ status: 'running', showWildlife: true });
    publishSnapshot();
  },
  setSpeed: (speed) => set({ speed }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  toggle: (k) => {
    const v = !get()[k];
    set({ [k]: v } as Partial<UIState>);
    if (k === 'showWildlife') { sim.wildlifeEnabled = v; sim.pushEvent('system', v ? 'Wildlife simulation enabled' : 'Wildlife simulation disabled'); publishSnapshot(); }
  },
  selectSensor: (id) => set({ selectedSensor: id }),
  selectCamera: (id) => {
    const prev = get().selectedCamera;
    if (id === prev) return;
    set({ selectedCamera: id });
    if (id) sim.pushEvent('camera', `Camera monitoring activated: ${id} ${CAMERA_BY_ID[id].name}`, 'info');
    else if (prev) sim.pushEvent('camera', `Camera monitoring closed: ${prev}`, 'info');
    publishSnapshot();
  },
}));
