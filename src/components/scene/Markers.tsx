'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { sim } from '@/sim/instance';
import { heightAt } from '@/sim/terrain';
import { CAMERA_DEFS, SENSOR_DEFS, type CameraDef } from '@/sim/layout';
import { useUI } from '@/store/ui';
import { cameraMarkers, overlayObjects } from './registry';

function useOverlay(ref: React.RefObject<THREE.Object3D>) {
  useEffect(() => {
    const o = ref.current; if (!o) return;
    overlayObjects.add(o);
    return () => { overlayObjects.delete(o); };
  }, [ref]);
}

const pointer = (on: boolean) => { document.body.style.cursor = on ? 'pointer' : ''; };
const HIT = <meshBasicMaterial transparent opacity={0} depthWrite={false} />;

const STATUS_COLOR: Record<string, string> = { online: '#2f8f4e', active: '#ffb02e', warning: '#ff3b30', offline: '#555a60' };

function SensorMarker({ index }: { index: number }) {
  const def = SENSOR_DEFS[index];
  const y = heightAt(def.x, def.z);
  const group = useRef<THREE.Group>(null!);
  const led = useRef<THREE.MeshStandardMaterial>(null!);
  const ringGroup = useRef<THREE.Group>(null!);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null!);
  const sel = useRef<THREE.Mesh>(null!);
  useOverlay(ringGroup);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2), []);
  const showOverlays = useUI((s) => s.showOverlays);
  const select = useUI((s) => s.selectSensor);

  useFrame(() => {
    const ui = useUI.getState();
    group.current.visible = ui.showSensors;
    const s = sim.sensors[index];
    const col = STATUS_COLOR[s.status];
    led.current.color.set(col);
    led.current.emissive.set(col);
    led.current.emissiveIntensity = s.status === 'online' ? 0.15 : s.status === 'offline' ? 0 : 1.6;
    const act = s.status === 'active' || s.status === 'warning';
    ringGroup.current.visible = act && ui.showOverlays;
    if (act) {
      const k = (sim.time * 0.8 + index * 0.3) % 1;
      const r = 1 + Math.min(10, s.rms * 6) * k;
      ringGroup.current.scale.set(r, 1, r);
      ringMat.current.opacity = (1 - k) * 0.7;
      ringMat.current.color.set(col);
    }
    sel.current.visible = ui.selectedSensor === def.id;
  });

  return (
    <group ref={group} position={[def.x, y, def.z]}>
      <mesh position={[0, -0.25, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.08, 0.5, 6]} /><meshStandardMaterial color="#444" /></mesh>
      <mesh position={[0, 0.04, 0]} castShadow><cylinderGeometry args={[0.3, 0.34, 0.08, 12]} /><meshStandardMaterial color="#3a3f44" roughness={0.7} /></mesh>
      <mesh position={[0, 0.2, 0]} castShadow><boxGeometry args={[0.3, 0.22, 0.3]} /><meshStandardMaterial color="#c8741f" roughness={0.6} /></mesh>
      <mesh position={[0.1, 0.65, 0]}><cylinderGeometry args={[0.015, 0.015, 0.9, 6]} /><meshStandardMaterial color="#222" /></mesh>
      <mesh position={[0.1, 1.12, 0]}><sphereGeometry args={[0.07, 10, 8]} /><meshStandardMaterial ref={led} color="#2f8f4e" emissive="#2f8f4e" emissiveIntensity={0.15} /></mesh>
      <mesh ref={sel} position={[0, 0.05, 0]} geometry={ringGeo} scale={[1.3, 1, 1.3]}><meshBasicMaterial color="#ffffff" /></mesh>
      <mesh position={[0, 0.5, 0]} onClick={(e) => { e.stopPropagation(); select(def.id); }} onPointerOver={() => pointer(true)} onPointerOut={() => pointer(false)}>
        <sphereGeometry args={[1.1, 8, 6]} />{HIT}
      </mesh>
      <group ref={ringGroup} position={[0, 0.15, 0]} visible={false}>
        <mesh geometry={ringGeo}><meshBasicMaterial ref={ringMat} transparent opacity={0.6} depthWrite={false} side={THREE.DoubleSide} /></mesh>
      </group>
      {showOverlays && (
        <Html position={[0, 1.6, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="text-[10px] font-mono px-1 rounded bg-black/60 text-amber-300 whitespace-nowrap">{def.id}</div>
        </Html>
      )}
    </group>
  );
}

function CameraMarker({ def }: { def: CameraDef }) {
  const base = heightAt(def.x, def.z);
  const group = useRef<THREE.Group>(null!);
  const led = useRef<THREE.MeshStandardMaterial>(null!);
  const coneGroup = useRef<THREE.Group>(null!);
  useOverlay(coneGroup);
  const select = useUI((s) => s.selectCamera);
  const showOverlays = useUI((s) => s.showOverlays);
  const dx = def.targetX - def.x, dz = def.targetZ - def.z, dy = def.targetY - (base + def.height);
  const yaw = Math.atan2(dx, dz), pitch = Math.atan2(-dy, Math.hypot(dx, dz));
  const rot = useMemo(() => new THREE.Euler(pitch, yaw, 0, 'YXZ'), [pitch, yaw]);
  const coneGeo = useMemo(() => {
    const rad = def.range * Math.tan(THREE.MathUtils.degToRad(def.fov / 2));
    const g = new THREE.ConeGeometry(rad, def.range, 4, 1, true);
    g.translate(0, -def.range / 2, 0); g.rotateX(-Math.PI / 2); g.rotateZ(Math.PI / 4);
    return g;
  }, [def]);

  useEffect(() => {
    const g = group.current; cameraMarkers.set(def.id, g);
    return () => { cameraMarkers.delete(def.id); };
  }, [def.id]);

  useFrame(() => {
    const ui = useUI.getState();
    group.current.visible = ui.showCameras;
    const selected = ui.selectedCamera === def.id;
    led.current.emissiveIntensity = selected ? (Math.floor(performance.now() / 500) % 2 ? 2 : 0.3) : 0.35;
    coneGroup.current.visible = ui.showOverlays || selected;
  });

  return (
    <group ref={group} position={[def.x, base, def.z]}>
      <mesh position={[0, def.height / 2, 0]} castShadow><cylinderGeometry args={[0.07, 0.1, def.height, 8]} /><meshStandardMaterial color="#2b3440" metalness={0.4} roughness={0.5} /></mesh>
      <mesh position={[0, 0.1, 0]}><cylinderGeometry args={[0.35, 0.4, 0.2, 10]} /><meshStandardMaterial color="#2b3440" /></mesh>
      <group position={[0, def.height, 0]} rotation={rot}>
        <mesh castShadow><boxGeometry args={[0.5, 0.34, 0.8]} /><meshStandardMaterial color="#3b82c4" metalness={0.3} roughness={0.5} /></mesh>
        <mesh position={[0, 0, 0.45]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.13, 0.15, 0.14, 12]} /><meshStandardMaterial color="#0c0f14" /></mesh>
        <mesh position={[0.17, 0.2, -0.1]}><sphereGeometry args={[0.04, 8, 6]} /><meshStandardMaterial ref={led} color="#ff3030" emissive="#ff3030" emissiveIntensity={0.35} /></mesh>
        <group ref={coneGroup} position={[0, 0, 0.5]}>
          <mesh geometry={coneGeo}><meshBasicMaterial color="#4da3ff" transparent opacity={0.1} depthWrite={false} side={THREE.DoubleSide} /></mesh>
        </group>
      </group>
      <mesh position={[0, def.height, 0]} onClick={(e) => { e.stopPropagation(); select(def.id); }} onPointerOver={() => pointer(true)} onPointerOut={() => pointer(false)}>
        <sphereGeometry args={[1.5, 8, 6]} />{HIT}
      </mesh>
      {showOverlays && (
        <Html position={[0, def.height + 1.1, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="text-[10px] font-mono px-1 rounded bg-black/60 text-sky-300 whitespace-nowrap">{def.id}</div>
        </Html>
      )}
    </group>
  );
}

export function SensorMarkers() { return <>{SENSOR_DEFS.map((_, i) => <SensorMarker key={i} index={i} />)}</>; }
export function CameraMarkers() { return <>{CAMERA_DEFS.map((d) => <CameraMarker key={d.id} def={d} />)}</>; }
