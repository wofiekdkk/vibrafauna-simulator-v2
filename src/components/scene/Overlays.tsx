'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { sim } from '@/sim/instance';
import { heightAt } from '@/sim/terrain';
import { ZONES, type Zone } from '@/sim/layout';
import { useUI } from '@/store/ui';
import { overlayObjects } from './registry';

function ZoneRing({ zone }: { zone: Zone }) {
  const ref = useRef<THREE.Mesh>(null!);
  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(zone.r - 0.35, zone.r, 72).rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(zone.x + p.getX(i), zone.z + p.getZ(i)) + 0.25);
    return g;
  }, [zone]);
  useEffect(() => { const o = ref.current; overlayObjects.add(o); return () => { overlayObjects.delete(o); }; }, []);
  return (
    <>
      <mesh ref={ref} position={[zone.x, 0, zone.z]} geometry={geo}><meshBasicMaterial color={zone.color} transparent opacity={0.65} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      <Html position={[zone.x, heightAt(zone.x, zone.z) + 3, zone.z]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
        <div className="text-[10px] px-1.5 py-0.5 rounded bg-black/55 text-slate-100 whitespace-nowrap" style={{ borderLeft: `3px solid ${zone.color}` }}>{zone.name}</div>
      </Html>
    </>
  );
}

const POOL = 26;
/** Expanding ground ripples at every animal that is currently generating vibration. */
function Ripples() {
  const group = useRef<THREE.Group>(null!);
  const geo = useMemo(() => new THREE.RingGeometry(0.9, 1, 28).rotateX(-Math.PI / 2), []);
  const mats = useMemo(() => Array.from({ length: POOL }, () => new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, depthWrite: false, side: THREE.DoubleSide })), []);
  useEffect(() => { const o = group.current; overlayObjects.add(o); return () => { overlayObjects.delete(o); }; }, []);
  useFrame(() => {
    const kids = group.current.children;
    const n = Math.min(POOL, sim.sources.length);
    for (let i = 0; i < POOL; i++) {
      const m = kids[i] as THREE.Mesh;
      if (i >= n) { m.visible = false; continue; }
      const s = sim.sources[i], k = (sim.time * 1.2 + i * 0.37) % 1;
      m.visible = true;
      m.position.set(s.x, heightAt(s.x, s.z) + 0.15, s.z);
      const r = 0.6 + k * (1.5 + s.strength * 2.5);
      m.scale.set(r, 1, r);
      mats[i].opacity = (1 - k) * Math.min(0.8, 0.25 + s.strength * 0.4);
    }
  });
  return <group ref={group}>{mats.map((m, i) => <mesh key={i} geometry={geo} material={m} visible={false} />)}</group>;
}

export function Overlays() {
  const show = useUI((s) => s.showOverlays);
  if (!show) return null;
  return (<>{ZONES.map((z) => <ZoneRing key={z.id} zone={z} />)}<Ripples /></>);
}
