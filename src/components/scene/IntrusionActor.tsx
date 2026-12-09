'use client';
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { heightAt } from '@/sim/terrain';

type SensorId = 'MPU6050-1' | 'MPU6050-2';
type IntrusionEvent = { sensorId: SensorId };
const CORNERS: Record<SensorId, { outside: [number, number]; inside: [number, number] }> = {
  'MPU6050-1': { outside: [-61, -61], inside: [-48, -48] },
  'MPU6050-2': { outside: [61, 61], inside: [48, 48] },
};

export function IntrusionActor() {
  const root = useRef<THREE.Group>(null!);
  const started = useRef<number | null>(null);
  const route = useRef(CORNERS['MPU6050-1']);
  useEffect(() => {
    const onIntrusion = (event: Event) => {
      const detail = (event as CustomEvent<IntrusionEvent>).detail;
      if (!detail?.sensorId || !CORNERS[detail.sensorId]) return;
      route.current = CORNERS[detail.sensorId];
      started.current = performance.now() / 1000;
      root.current.visible = true;
    };
    window.addEventListener('eri-intrusion-demo', onIntrusion);
    return () => window.removeEventListener('eri-intrusion-demo', onIntrusion);
  }, []);
  useFrame(() => {
    if (started.current === null) return;
    const elapsed = performance.now() / 1000 - started.current;
    const duration = 2.2;
    if (elapsed > 5.5) {
      root.current.visible = false;
      started.current = null;
      return;
    }
    const t = Math.min(1, elapsed / duration);
    const [ox, oz] = route.current.outside;
    const [ix, iz] = route.current.inside;
    const x = THREE.MathUtils.lerp(ox, ix, t);
    const z = THREE.MathUtils.lerp(oz, iz, t);
    const jump = elapsed <= duration ? Math.sin(Math.PI * t) * 3.4 : 0;
    root.current.position.set(x, heightAt(x, z) + jump, z);
    root.current.rotation.y = Math.atan2(ix - ox, iz - oz);
  });
  return <group ref={root} visible={false}>
    <mesh position={[0, 1.35, 0]} castShadow><capsuleGeometry args={[0.34, 1.2, 4, 8]} /><meshStandardMaterial color="#dc8b48" roughness={0.85} /></mesh>
    <mesh position={[0, 2.25, 0]} castShadow><sphereGeometry args={[0.3, 12, 10]} /><meshStandardMaterial color="#c98c62" roughness={0.9} /></mesh>
    <mesh position={[0, 0.55, 0.02]}><boxGeometry args={[0.72, 0.12, 0.9]} /><meshStandardMaterial color="#252b35" /></mesh>
    <mesh position={[-0.2, 0.3, 0]}><cylinderGeometry args={[0.09, 0.09, 0.55, 8]} /><meshStandardMaterial color="#252b35" /></mesh>
    <mesh position={[0.2, 0.3, 0]}><cylinderGeometry args={[0.09, 0.09, 0.55, 8]} /><meshStandardMaterial color="#252b35" /></mesh>
  </group>;
}
