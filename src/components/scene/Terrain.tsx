'use client';
import { useMemo } from 'react';
import * as THREE from 'three';
import { heightAt, baseHeight, distToPaths } from '@/sim/terrain';
import { ZONE_BY_ID, WORLD_HALF, POND } from '@/sim/layout';

const C = {
  grassA: new THREE.Color('#566f34'), grassB: new THREE.Color('#6d8340'), dry: new THREE.Color('#8b8a55'),
  soil: new THREE.Color('#6b5740'), path: new THREE.Color('#8d7c5c'), forest: new THREE.Color('#3f5530'), mud: new THREE.Color('#5a4a38'),
};

export function Terrain() {
  const geo = useMemo(() => {
    const size = WORLD_HALF * 2, seg = 160;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const feed = ZONE_BY_ID.feed;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const n = 0.5 + 0.5 * Math.sin(x * 0.21 + Math.sin(z * 0.17) * 2) * Math.cos(z * 0.19 + 1);
      c.copy(C.grassA).lerp(C.grassB, n);
      c.lerp(C.dry, Math.max(0, Math.sin(x * 0.07 - z * 0.05) * 0.5) * 0.6);
      const cheb = Math.max(Math.abs(x), Math.abs(z));
      c.lerp(C.forest, THREE.MathUtils.smoothstep(cheb, 58, 78));
      c.lerp(C.soil, THREE.MathUtils.smoothstep(10 - Math.hypot(x - feed.x, z - feed.z), 0, 6) * 0.8);
      c.lerp(C.mud, THREE.MathUtils.smoothstep(POND.radius + 3 - Math.hypot(x - POND.x, z - POND.z), 0, 3) * 0.7);
      const dp = distToPaths(x, z);
      c.lerp(C.path, THREE.MathUtils.smoothstep(2.2 - dp, 0, 1.6) * 0.9);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  void baseHeight;
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
    </mesh>
  );
}

export function Pond() {
  return (
    <mesh position={[POND.x, POND.waterY, POND.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[POND.radius + 2, 48]} />
      <meshStandardMaterial color="#3d6f7d" roughness={0.15} metalness={0.1} transparent opacity={0.82} />
    </mesh>
  );
}
