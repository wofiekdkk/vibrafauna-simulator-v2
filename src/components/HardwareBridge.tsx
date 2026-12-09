'use client';
import { useEffect } from 'react';
import { sim } from '@/sim/instance';
import { publishSnapshot } from '@/store/snapshot';
import { useHardware, type ImuReading } from '@/store/hardware';

const API = process.env.NEXT_PUBLIC_ERI_API_URL || 'http://127.0.0.1:8000';
const magnitude = (r: ImuReading) => Math.sqrt(r.ax*r.ax + r.ay*r.ay + r.az*r.az);
const validImu = (v: any): v is ImuReading => !!v && typeof v === 'object'
  && ['ax','ay','az','gx','gy','gz','temperature'].every((k) => Number.isFinite(Number(v[k])));

function applySensor(index: number, name: string, online: boolean, rms: number, peak: number, active: boolean) {
  const s = sim.sensors[index];
  if (!s) return;
  const wasActive = s.status === 'active' || s.status === 'warning';
  s.connected = online;
  s.rms = online ? rms : 0;
  s.peak = online ? peak : 0;
  s.status = !online ? 'offline' : active ? (rms >= 0.25 ? 'warning' : 'active') : 'online';
  s.sampleT = sim.time;
  s.history.push(online ? rms : 0);
  if (s.history.length > 60) s.history.shift();
  if (active && !wasActive) {
    s.lastEventT = sim.time;
    s.lastSource = 'Physical sensor';
    s.lastDist = 0;
    sim.pushEvent('sensor', name + ' detected a live hardware vibration', rms >= 0.25 ? 'warning' : 'notice');
  } else if (!active && wasActive) {
    sim.pushEvent('sensor', name + ' returned to baseline', 'info');
  }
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
        setLive({ connected, sensor1: a, sensor2: b, vibration, updatedAt: data.timestamp ?? new Date().toISOString(), error: connected ? null : 'Arduino or one or more sensors are offline', setLive });
        // The first three farm nodes are bound to the physical hardware: MPU6050 #1, MPU6050 #2, SW-420.
        const dev1 = a ? Math.abs(magnitude(a) - 1) : 0;
        const dev2 = b ? Math.abs(magnitude(b) - 1) : 0;
        applySensor(0, 'MPU6050 #1', !!a?.online, dev1, dev1, dev1 >= 0.08);
        applySensor(1, 'MPU6050 #2', !!b?.online, dev2, dev2, dev2 >= 0.08);
        applySensor(2, 'SW-420', vibration !== null, vibration ? 1 : 0, vibration ? 1 : 0, vibration === 1);
        publishSnapshot();
      } catch (error) {
        if (stopped) return;
        setLive({ connected: false, sensor1: null, sensor2: null, vibration: null, updatedAt: null, error: error instanceof Error ? error.message : 'Cannot reach ERI backend', setLive });
        [0,1,2].forEach((i) => applySensor(i, 'Hardware sensor', false, 0, 0, false));
        publishSnapshot();
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [setLive]);
  return null;
}
