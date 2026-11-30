'use client';
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUI, type TimeOfDay } from '@/store/ui';

interface Preset { dir: [number, number, number]; sun: string; sunI: number; sky: string; ground: string; hemiI: number; bg: string }
const PRESETS: Record<TimeOfDay, Preset> = {
  morning: { dir: [-0.8, 0.35, 0.5], sun: '#ffd9a8', sunI: 2.0, sky: '#bcd2e8', ground: '#5a5a3c', hemiI: 0.75, bg: '#c9d6df' },
  day: { dir: [0.4, 0.9, 0.3], sun: '#fff6e5', sunI: 2.6, sky: '#cfe3f5', ground: '#6b6a45', hemiI: 0.85, bg: '#a9cbe8' },
  evening: { dir: [0.8, 0.28, -0.4], sun: '#ff9f5a', sunI: 1.9, sky: '#a99fb8', ground: '#4b4034', hemiI: 0.65, bg: '#d9a07a' },
  night: { dir: [-0.3, 0.6, -0.4], sun: '#8aa2e6', sunI: 0.7, sky: '#3a4c80', ground: '#1c2118', hemiI: 0.6, bg: '#0b1220' },
};

/** Smoothly blends lighting toward the selected time-of-day preset. One light casts shadows. */
export function Lighting() {
  const sun = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const scene = useThree((s) => s.scene);
  const cur = useMemo(() => ({ dir: new THREE.Vector3(0.4, 0.9, 0.3), sunC: new THREE.Color(), sky: new THREE.Color(), ground: new THREE.Color(), bg: new THREE.Color('#a9cbe8'), sunI: 2.6, hemiI: 0.85 }), []);
  const tmp = useMemo(() => ({ a: new THREE.Color(), b: new THREE.Vector3() }), []);
  useMemo(() => { scene.background = cur.bg; scene.fog = new THREE.Fog(cur.bg, 160, 420); }, [scene, cur]);

  useFrame((_, dt) => {
    const p = PRESETS[useUI.getState().timeOfDay];
    const k = 1 - Math.exp(-dt * 2.5);
    cur.dir.lerp(tmp.b.set(...p.dir), k);
    cur.sunC.lerp(tmp.a.set(p.sun), k); cur.sky.lerp(tmp.a.set(p.sky), k); cur.ground.lerp(tmp.a.set(p.ground), k); cur.bg.lerp(tmp.a.set(p.bg), k);
    cur.sunI += (p.sunI - cur.sunI) * k; cur.hemiI += (p.hemiI - cur.hemiI) * k;
    const d = cur.dir.clone().normalize().multiplyScalar(130);
    sun.current.position.copy(d); sun.current.color.copy(cur.sunC); sun.current.intensity = cur.sunI;
    hemi.current.color.copy(cur.sky); hemi.current.groundColor.copy(cur.ground); hemi.current.intensity = cur.hemiI;
    (scene.fog as THREE.Fog).color.copy(cur.bg);
  });

  return (
    <>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={sun} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-75} shadow-camera-right={75} shadow-camera-top={75} shadow-camera-bottom={-75} shadow-camera-near={1} shadow-camera-far={320} shadow-bias={-0.0004} shadow-normalBias={0.05} />
    </>
  );
}
