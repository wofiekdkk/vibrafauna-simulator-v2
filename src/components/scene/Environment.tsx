'use client';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { heightAt, distToPaths } from '@/sim/terrain';
import { FARM_HALF, ZONE_BY_ID, POND } from '@/sim/layout';
import { mulberry32, range } from '@/sim/rng';
import { useUI } from '@/store/ui';

interface InstProps { geometry: THREE.BufferGeometry; material: THREE.Material; matrices: THREE.Matrix4[]; colors?: THREE.Color[]; cast?: boolean }
function Instanced({ geometry, material, matrices, colors, cast = false }: InstProps) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = ref.current;
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    colors?.forEach((c, i) => m.setColorAt(i, c));
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [matrices, colors]);
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow={cast} receiveShadow />;
}

const M = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

function Fence() {
  const { posts, rails } = useMemo(() => {
    const posts: THREE.Matrix4[] = [], rails: THREE.Matrix4[] = [];
    const H = FARM_HALF, step = 4;
    const pts: [number, number][][] = [];
    const side = (f: (t: number) => [number, number]) => {
      const arr: [number, number][] = [];
      for (let t = -H; t <= H + 0.01; t += step) arr.push(f(t));
      pts.push(arr);
    };
    side((t) => [t, -H]); side((t) => [H, t]); side((t) => [-t, H]); side((t) => [-H, -t]);
    const up = new THREE.Vector3(1, 0, 0);
    for (const arr of pts) {
      arr.forEach(([x, z]) => posts.push(M(x, heightAt(x, z) + 0.55, z, 0.12, 1.3, 0.12)));
      for (let i = 0; i < arr.length - 1; i++) {
        const [ax, az] = arr[i], [bx, bz] = arr[i + 1];
        if (az === H && bz === H && ax <= 4 && bx >= -4) continue; // gate gap on the south side
        for (const hh of [0.5, 1.0]) {
          const a = new THREE.Vector3(ax, heightAt(ax, az) + hh, az), b = new THREE.Vector3(bx, heightAt(bx, bz) + hh, bz);
          const dir = b.clone().sub(a), len = dir.length();
          const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
          rails.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(len, 0.08, 0.05)));
        }
      }
    }
    return { posts, rails };
  }, []);
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a6244', roughness: 0.9 }), []);
  return (<><Instanced geometry={box} material={wood} matrices={posts} cast /><Instanced geometry={box} material={wood} matrices={rails} /></>);
}


function PerimeterCornerLights() {
  const active = useUI((state) => state.perimeterLights);
  const corners: [number, number][] = [
    [-FARM_HALF, -FARM_HALF],
    [FARM_HALF, -FARM_HALF],
    [FARM_HALF, FARM_HALF],
    [-FARM_HALF, FARM_HALF],
  ];
  return (
    <group>
      {corners.map(([x, z], index) => (
        <group key={index} position={[x, heightAt(x, z), z]}>
          <mesh position={[0, 1.55, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.13, 3.1, 8]} />
            <meshStandardMaterial color="#303b45" metalness={0.75} roughness={0.35} />
          </mesh>
          <mesh position={[0, 3.18, 0]}>
            <sphereGeometry args={[0.27, 16, 12]} />
            <meshStandardMaterial
              color={active ? "#ffb52e" : "#4b5158"}
              emissive={active ? "#ff9d00" : "#000000"}
              emissiveIntensity={active ? 3.2 : 0}
              roughness={0.25}
            />
          </mesh>
          {active && (
            <>
              <pointLight position={[0, 3.25, 0]} color="#ffb52e" intensity={16} distance={24} decay={2} />
              <mesh position={[0, 3.18, 0]}>
                <sphereGeometry args={[0.48, 16, 12]} />
                <meshBasicMaterial color="#ffbd45" transparent opacity={0.18} depthWrite={false} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
}

function Trees() {
  const data = useMemo(() => {
    const r = mulberry32(2024);
    const avoid = [[0, -64], [65, -4], [-65, 16], [-6, -70], [8, -74], [70, -8], [72, 6], [-70, 12], [-72, 26], [62, -56], [-60, 60]];
    const trunk: THREE.Matrix4[] = [], f1: THREE.Matrix4[] = [], f2: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
    const add = (x: number, z: number) => {
      const s = range(r, 0.8, 1.5), y = heightAt(x, z), ry = r() * 6;
      trunk.push(M(x, y + 1 * s, z, 0.32 * s, 2 * s, 0.32 * s, ry));
      f1.push(M(x, y + 3.1 * s, z, 1.9 * s, 3.6 * s, 1.9 * s, ry));
      f2.push(M(x, y + 5 * s, z, 1.3 * s, 3 * s, 1.3 * s, ry));
      cols.push(new THREE.Color().setHSL(range(r, 0.27, 0.35), range(r, 0.3, 0.45), range(r, 0.2, 0.3)));
    };
    let n = 0;
    while (n < 130) {
      const x = range(r, -96, 96), z = range(r, -96, 96);
      const cheb = Math.max(Math.abs(x), Math.abs(z));
      if (cheb < FARM_HALF + 7 || avoid.some(([ax, az]) => Math.hypot(x - ax, z - az) < 11)) continue;
      add(x, z); n++;
    }
    [[-50, -50], [48, -52], [50, 46], [-52, 44], [-10, -8], [44, 6], [-36, 8], [8, 40]].forEach(([x, z]) => add(x + range(r, -2, 2), z + range(r, -2, 2)));
    return { trunk, f1, f2, cols };
  }, []);
  const cyl = useMemo(() => new THREE.CylinderGeometry(1, 1.25, 1, 7), []);
  const cone = useMemo(() => new THREE.ConeGeometry(1, 1, 8), []);
  const bark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5a4630', roughness: 1 }), []);
  const leaf = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), []);
  return (<><Instanced geometry={cyl} material={bark} matrices={data.trunk} cast /><Instanced geometry={cone} material={leaf} matrices={data.f1} colors={data.cols} cast /><Instanced geometry={cone} material={leaf} matrices={data.f2} colors={data.cols} cast /></>);
}

function Grass() {
  const data = useMemo(() => {
    const r = mulberry32(77), m: THREE.Matrix4[] = [], c: THREE.Color[] = [];
    while (m.length < 2600) {
      const x = range(r, -FARM_HALF + 1, FARM_HALF - 1), z = range(r, -FARM_HALF + 1, FARM_HALF - 1);
      if (distToPaths(x, z) < 2.4 || Math.hypot(x - POND.x, z - POND.z) < POND.radius + 1) continue;
      const s = range(r, 0.6, 1.3);
      m.push(M(x, heightAt(x, z) + 0.2 * s, z, 0.1 * s, 0.5 * s, 0.1 * s, r() * 6));
      c.push(new THREE.Color().setHSL(range(r, 0.2, 0.28), range(r, 0.35, 0.5), range(r, 0.28, 0.4)));
    }
    return { m, c };
  }, []);
  const g = useMemo(() => new THREE.ConeGeometry(1, 1, 4), []);
  const mt = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), []);
  return <Instanced geometry={g} material={mt} matrices={data.m} colors={data.c} />;
}

function Rocks() {
  const m = useMemo(() => {
    const r = mulberry32(5), out: THREE.Matrix4[] = [];
    while (out.length < 36) {
      const x = range(r, -FARM_HALF + 2, FARM_HALF - 2), z = range(r, -FARM_HALF + 2, FARM_HALF - 2);
      if (Math.hypot(x - POND.x, z - POND.z) < POND.radius - 1 || distToPaths(x, z) < 2) continue;
      const s = range(r, 0.25, 0.8);
      out.push(M(x, heightAt(x, z) + 0.1 * s, z, s * 1.2, s * 0.7, s, r() * 6));
    }
    return out;
  }, []);
  const g = useMemo(() => new THREE.IcosahedronGeometry(1, 0), []);
  const mt = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7d7b74', roughness: 1, flatShading: true }), []);
  return <Instanced geometry={g} material={mt} matrices={m} cast />;
}

function Structures() {
  const roof = useMemo(() => {
    const s = new THREE.Shape(); s.moveTo(-5.4, 0); s.lineTo(5.4, 0); s.lineTo(0, 3); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 12, bevelEnabled: false }); g.translate(0, 0, -6); return g;
  }, []);
  const feed = ZONE_BY_ID.feed;
  const by = heightAt(42, -46);
  const troughs: [number, number, number][] = [[feed.x - 4, feed.z, 0.3], [feed.x, feed.z + 3, 0], [feed.x + 4, feed.z - 1, -0.2]];
  const bales: [number, number][] = [[feed.x - 6, feed.z - 6], [feed.x - 4.2, feed.z - 6.5], [feed.x + 6, feed.z + 5], [feed.x + 7.4, feed.z + 4], [feed.x - 1, feed.z - 7]];
  return (
    <group>
      <group position={[42, by, -46]} rotation={[0, 0.35, 0]}>
        <mesh position={[0, 2.2, 0]} castShadow receiveShadow><boxGeometry args={[10, 4.6, 12]} /><meshStandardMaterial color="#8a3b2e" roughness={0.9} /></mesh>
        <mesh position={[0, 4.5, 0]} geometry={roof} castShadow><meshStandardMaterial color="#4a4a4e" roughness={0.8} /></mesh>
        <mesh position={[0, 1.5, 6.02]}><boxGeometry args={[3, 3, 0.1]} /><meshStandardMaterial color="#5a3a24" /></mesh>
      </group>
      {troughs.map(([x, z, ry], i) => (
        <mesh key={i} position={[x, heightAt(x, z) + 0.35, z]} rotation={[0, ry, 0]} castShadow receiveShadow>
          <boxGeometry args={[3, 0.6, 0.8]} /><meshStandardMaterial color="#6e5334" roughness={0.9} />
        </mesh>
      ))}
      {bales.map(([x, z], i) => (
        <mesh key={i} position={[x, heightAt(x, z) + 0.55, z]} rotation={[0, i, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.6, 0.6, 1.1, 14]} /><meshStandardMaterial color="#c9a95c" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

export function Environment() {
  return (<><Fence /><PerimeterCornerLights /><Trees /><Grass /><Rocks /><Structures /></>);
}
