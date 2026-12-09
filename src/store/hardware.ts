import { create } from 'zustand';

export interface ImuReading {
  online: boolean;
  ax: number; ay: number; az: number;
  gx: number; gy: number; gz: number;
  temperature: number;
}
interface HardwareState {
  connected: boolean;
  sensor1: ImuReading | null;
  sensor2: ImuReading | null;
  vibration: number | null;
  updatedAt: string | null;
  error: string | null;
  accelThreshold: number;
  reactionRadius: number;
  setAccelThreshold: (value: number) => void;
  setReactionRadius: (value: number) => void;
  setLive: (value: { connected: boolean; sensor1: ImuReading | null; sensor2: ImuReading | null; vibration: number | null; updatedAt: string | null; error: string | null }) => void;
}
export const useHardware = create<HardwareState>((set) => ({
  connected: false, sensor1: null, sensor2: null, vibration: null,
  updatedAt: null, error: 'Waiting for Arduino backend',
  accelThreshold: 0.16, reactionRadius: 25,
  setAccelThreshold: (value) => set({ accelThreshold: value }),
  setReactionRadius: (value) => set({ reactionRadius: value }),
  setLive: (value) => set(value),
}));
