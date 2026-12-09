'use client';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { COW_COUNT } from '@/sim/engine';
import { Quadruped } from '@/components/models/Quadruped';
import { Terrain, Pond } from './Terrain';
import { Environment } from './Environment';
import { Lighting } from './Lighting';
import { FrameLoop } from './FrameLoop';
import { CameraMarkers } from './Markers';
import { HardwareEffects } from './HardwareEffects';
import { IntrusionActor } from './IntrusionActor';
import { Overlays } from './Overlays';

const COWS = Array.from({ length: COW_COUNT }, (_, i) => i);
const WILD = Array.from({ length: 8 }, (_, i) => i);

export default function FarmCanvas() {
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [78, 62, 96], fov: 45, near: 0.5, far: 600 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.shadowMap.type = THREE.PCFSoftShadowMap; }}
    >
      <FrameLoop />
      <Lighting />
      <Terrain />
      <Pond />
      <Environment />
      {COWS.map((i) => <Quadruped key={`c${i}`} kind="cow" index={i} />)}
      {WILD.map((i) => <Quadruped key={`w${i}`} kind={i === 3 || i === 5 || i === 7 ? 'fox' : 'deer'} index={i} />)}
      <CameraMarkers />
      <HardwareEffects />
      <IntrusionActor />
      <Overlays />
      <OrbitControls enableDamping dampingFactor={0.08} minDistance={12} maxDistance={170} maxPolarAngle={Math.PI * 0.48} target={[0, 0, 0]} />
    </Canvas>
  );
}
