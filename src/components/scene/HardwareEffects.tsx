'use client';
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { heightAt } from '@/sim/terrain';
import { useHardware } from '@/store/hardware';

type Activity = { sensorId: string; x: number; z: number; strength: number; source: string };
type SensorNode = { id: string; x: number; z: number; color: string };
const SW420_NODE: SensorNode = { id: 'SW-420', x: 0, z: 54, color: '#fb923c' };
function Pulse({ node }: { node: SensorNode }) {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const materials = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const started = useRef(-100);
  useEffect(() => {
    const onActivity = (event: Event) => {
      const detail = (event as CustomEvent<Activity>).detail;
      if (detail?.sensorId === node.id) started.current = performance.now() / 1000;
    };
    window.addEventListener('eri-hardware-activity', onActivity);
    return () => window.removeEventListener('eri-hardware-activity', onActivity);
  }, [node.id]);
  useFrame(() => {
    const elapsed = performance.now() / 1000 - started.current;
    rings.current.forEach((ring, i) => {
      const mat = materials.current[i];
      if (!ring || !mat) return;
      const phase = (elapsed - i * 0.42) / 1.8;
      const active = phase >= 0 && phase <= 1;
      ring.visible = active;
      if (active) {
        const radius = 1.2 + phase * 10;
        ring.scale.setScalar(radius);
        mat.opacity = (1 - phase) * 0.7;
      }
    });
  });
  const y = heightAt(node.x, node.z) + 0.28;
  return <group position={[node.x, y, node.z]}>
    <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.85, 24]} /><meshBasicMaterial color={node.color} transparent opacity={0.3} depthWrite={false} /></mesh>
    {[0, 1, 2].map((i) => <mesh key={i} ref={(el) => { rings.current[i] = el; }} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[0.9, 1.08, 64]} />
      <meshBasicMaterial ref={(m) => { materials.current[i] = m; }} color={node.color} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>)}
  </group>;
}
export function HardwareEffects() {
  const positions = useHardware((s) => s.sensorPositions);
  const nodes = [
    { id: 'MPU6050-1', ...positions['MPU6050-1'], color: '#38bdf8' },
    { id: 'MPU6050-2', ...positions['MPU6050-2'], color: '#38bdf8' },
    SW420_NODE,
  ];
  return <>{nodes.map((node) => <Pulse key={node.id} node={node} />)}</>;
}
