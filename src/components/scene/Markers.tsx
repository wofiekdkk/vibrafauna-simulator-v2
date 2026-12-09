'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { heightAt } from '@/sim/terrain';
import { CAMERA_DEFS, type CameraDef } from '@/sim/layout';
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

export function CameraMarkers() { return <>{CAMERA_DEFS.map((d) => <CameraMarker key={d.id} def={d} />)}</>; }
