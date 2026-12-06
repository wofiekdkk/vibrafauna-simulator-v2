'use client';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { COW_COUNT } from '@/sim/engine';
import { useSnapshot } from '@/store/snapshot';
import { sim } from '@/sim/instance';
import { Quadruped } from '@/components/models/Quadruped';
import { Terrain, Pond } from './Terrain';
import { Environment } from './Environment';
import { Lighting } from './Lighting';
import { FrameLoop } from './FrameLoop';
import { MobileFeedPublisher } from './MobileFeedPublisher';
import { MobileCameraFramePublisher } from './MobileCameraFramePublisher';
import { SensorMarkers, CameraMarkers } from './Markers';
import { Overlays } from './Overlays';

const COWS = Array.from({ length: COW_COUNT }, (_, i) => i);

export default function FarmCanvas() {
  const wildlifeCount = useSnapshot((s) => s.snap.metrics.wildlifeTotal);
  const WILD = Array.from({ length: wildlifeCount }, (_, i) => i);

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [78, 62, 96], fov: 45, near: 0.5, far: 600 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.shadowMap.type = THREE.PCFSoftShadowMap; }}
    >
      <FrameLoop />
      <MobileFeedPublisher />
      <MobileCameraFramePublisher />
      <Lighting />
      <Terrain />
      <Pond />
      <Environment />
      {COWS.map((i) => <Quadruped key={`c${i}`} kind="cow" index={i} />)}
      {WILD.map((i) => <Quadruped key={`w${i}`} kind={sim.wildlife[i]?.kind ?? (i === 3 || i === 5 || i === 7 ? 'fox' : 'deer')} index={i} />)}
      <SensorMarkers />
      <CameraMarkers />
      <Overlays />
      <OrbitControls enableDamping dampingFactor={0.08} minDistance={12} maxDistance={170} maxPolarAngle={Math.PI * 0.48} target={[0, 0, 0]} />
    </Canvas>
  );
}


