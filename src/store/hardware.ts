import { create } from 'zustand';

export interface ImuReading {
  online: boolean;
  ax: number; ay: number; az: number;
  gx: number; gy: number; gz: number;
  temperature: number;
}
export interface SensorPosition { x: number; z: number }
interface HardwareState {
  sensorPositions: { 'MPU6050-1': SensorPosition; 'MPU6050-2': SensorPosition };
  setSensorPosition: (sensor: 'MPU6050-1' | 'MPU6050-2', axis: 'x' | 'z', value: number) => void;
  resetSensorPositions: () => void;
  connected: boolean;
  sensor1: ImuReading | null;
  sensor2: ImuReading | null;
  vibration: number | null;
  updatedAt: string | null;
  error: string | null;
  accelThreshold: number;
  reactionRadius: number;
  startleResponseEnabled: boolean;
  setStartleResponseEnabled: (enabled: boolean) => void;
  setAccelThreshold: (value: number) => void;
  setReactionRadius: (value: number) => void;
  setLive: (value: { connected: boolean; sensor1: ImuReading | null; sensor2: ImuReading | null; vibration: number | null; updatedAt: string | null; error: string | null }) => void;
}
const DEFAULT_SENSOR_POSITIONS = { 'MPU6050-1': { x: -52, z: -52 }, 'MPU6050-2': { x: 52, z: 52 } };
export const useHardware = create<HardwareState>((set) => ({
  sensorPositions: DEFAULT_SENSOR_POSITIONS,
  setSensorPosition: (sensor, axis, value) => set((state) => ({ sensorPositions: { ...state.sensorPositions, [sensor]: { ...state.sensorPositions[sensor], [axis]: Math.max(-56, Math.min(56, value)) } } })),
  resetSensorPositions: () => set({ sensorPositions: DEFAULT_SENSOR_POSITIONS }),
  connected: false, sensor1: null, sensor2: null, vibration: null,
  updatedAt: null, error: 'Waiting for Arduino backend',
  accelThreshold: 0.16, reactionRadius: 25,
  startleResponseEnabled: true,
  setStartleResponseEnabled: (enabled) => set({ startleResponseEnabled: enabled }),
  setAccelThreshold: (value) => set({ accelThreshold: value }),
  setReactionRadius: (value) => set({ reactionRadius: value }),
  setLive: (value) => set(value),
}));
