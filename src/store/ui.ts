import { create } from 'zustand';
import { sim } from '@/sim/instance';
import { CAMERA_BY_ID } from '@/sim/layout';
import { publishSnapshot } from './snapshot';

export type Status = 'ready' | 'running' | 'paused';
export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
export type ToggleKey = 'showCameras' | 'showWildlife' | 'showOverlays';

interface UIState {
  status: Status; speed: number; timeOfDay: TimeOfDay;
  showCameras: boolean; showWildlife: boolean; showOverlays: boolean;
  selectedCamera: string | null;
  perimeterLights: boolean; setPerimeterLights: (active: boolean) => void;
  start: () => void; pause: () => void; resume: () => void; reset: () => void;
  setSpeed: (s: number) => void; setTimeOfDay: (t: TimeOfDay) => void;
  toggle: (k: ToggleKey) => void;
  selectCamera: (id: string | null) => void;
}

/** UI/control state only. Simulation state lives in the engine, not here. */
export const useUI = create<UIState>((set, get) => ({
  status: 'ready', speed: 1, timeOfDay: 'day',
  showCameras: true, showWildlife: true, showOverlays: true,
  selectedCamera: null, perimeterLights: false,
  setPerimeterLights: (active) => set({ perimeterLights: active }),
  start: () => { set({ status: 'running' }); sim.pushEvent('system', 'Simulation started'); publishSnapshot(); },
  pause: () => { if (get().status !== 'running') return; set({ status: 'paused' }); sim.pushEvent('system', 'Simulation paused'); publishSnapshot(); },
  resume: () => { if (get().status !== 'paused') return; set({ status: 'running' }); sim.pushEvent('system', 'Simulation resumed'); publishSnapshot(); },
  reset: () => { sim.reset(); set({ status: 'ready' }); publishSnapshot(); },
  setSpeed: (speed) => set({ speed }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  toggle: (k) => {
    const v = !get()[k];
    set({ [k]: v } as Partial<UIState>);
    if (k === 'showWildlife') { sim.wildlifeEnabled = v; sim.pushEvent('system', v ? 'Wildlife simulation enabled' : 'Wildlife simulation disabled'); publishSnapshot(); }
  },
  selectCamera: (id) => {
    const prev = get().selectedCamera;
    if (id === prev) return;
    set({ selectedCamera: id });
    if (id) sim.pushEvent('camera', `Camera monitoring activated: ${id} ${CAMERA_BY_ID[id].name}`, 'info');
    else if (prev) sim.pushEvent('camera', `Camera monitoring closed: ${prev}`, 'info');
    publishSnapshot();
  },
}));
