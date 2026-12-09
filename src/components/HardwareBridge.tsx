'use client';
import { useEffect } from 'react';
import { sim } from '@/sim/instance';
import { publishSnapshot } from '@/store/snapshot';
import { useHardware, type ImuReading } from '@/store/hardware';

const API = '/eri-api';
const validImu = (v: any): v is ImuReading => !!v && typeof v === 'object'
  && ['ax','ay','az','gx','gy','gz','temperature'].every((k) => Number.isFinite(Number(v[k])));

let previousVibration: number | null = null;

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
        // Only real SW-420 transitions create vibration events; no virtual sensor events are generated.
        if (vibration !== null && previousVibration !== null && vibration !== previousVibration) {
          sim.pushEvent('sensor', vibration === 1 ? 'Physical SW-420 detected vibration' : 'Physical SW-420 returned to baseline', vibration === 1 ? 'warning' : 'info');
          publishSnapshot();
        }
        if (vibration !== null) previousVibration = vibration;
      } catch (error) {
        if (stopped) return;
        setLive({ connected: false, sensor1: null, sensor2: null, vibration: null, updatedAt: null, error: error instanceof Error ? error.message : 'Cannot reach ERI backend' });
        previousVibration = null;
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [setLive]);
  return null;
}
