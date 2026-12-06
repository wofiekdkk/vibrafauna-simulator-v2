'use client';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sim } from '@/sim/instance';
import { groundPose } from '@/sim/terrain';
import { mulberry32, range } from '@/sim/rng';
import { useUI } from '@/store/ui';
import type { Kind } from '@/sim/engine';
import { SPECS, type QuadSpec } from './specs';

// Shared unit geometries and cached materials: every animal reuses the same GPU buffers.
const GEO = {
  sphere: new THREE.SphereGeometry(1, 16, 12),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
};
const matCache = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: string) => {
  let m = matCache.get(c);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0 }); matCache.set(c, m); }
  return m;
};

type V3 = [number, number, number];
interface PProps { g: keyof typeof GEO; c: string; p?: V3; s?: V3; r?: V3; cast?: boolean }
function P({ g, c, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], cast = false }: PProps) {
  return <mesh geometry={GEO[g]} material={mat(c)} position={p} scale={s} rotation={r} castShadow={cast} />;
}

const COATS = [
  { base: '#eceae3', patch: '#1c1a1a' }, // Holstein
  { base: '#e7e0d2', patch: '#5b3a28' }, // brown & white
  { base: '#262322', patch: '#ece9e1' }, // mostly black
];

interface Patch { pos: V3; quat: THREE.Quaternion; scale: V3 }
function makePatches(index: number, spec: QuadSpec): Patch[] {
  const rng = mulberry32(index * 9973 + 17);
  const a = spec.bodyW / 2, b = spec.bodyH / 2, c = spec.bodyL / 2;
  const out: Patch[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new THREE.Vector3(range(rng, -1, 1), range(rng, -0.1, 1), range(rng, -0.95, 0.95));
    if (d.lengthSq() < 0.05) continue;
    d.normalize();
    const pos: V3 = [d.x * a * 0.97, d.y * b * 0.97, d.z * c * 0.97];
    const n = new THREE.Vector3(pos[0] / (a * a), pos[1] / (b * b), pos[2] / (c * c)).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const s = range(rng, 0.1, 0.28);
    out.push({ pos, quat, scale: [s, s * range(rng, 0.6, 1), 0.05] });
  }
  return out;
}

const LEG_PHASE = [0, Math.PI, Math.PI, 0]; // FL, FR, BL, BR: diagonal pairs move together

export function Quadruped({ kind, index }: { kind: Kind; index: number }) {
  const spec = SPECS[kind];
  const coat = kind === 'cow' ? COATS[index % 3] : null;
  const base = coat?.base ?? spec.color;
  const patches = useMemo(() => (coat ? makePatches(index, spec) : []), [coat, index, spec]);
  const antlers = kind === 'deer' && index % 2 === 0;

  const root = useRef<THREE.Group>(null!);
  const bodyRoot = useRef<THREE.Group>(null!);
  const neck = useRef<THREE.Group>(null!);
  const tail = useRef<THREE.Group>(null!);
  const legs = useRef<(THREE.Group | null)[]>([null, null, null, null]);

  useFrame(() => {
    const a = (kind === 'cow' ? sim.cows : sim.wildlife)[index];
    if (!a) return;
    if (kind !== 'cow') {
      const vis = useUI.getState().showWildlife;
      root.current.visible = vis;
      if (!vis) return;
    }
    const pose = groundPose(a.x, a.z, a.heading, spec.legZ, spec.legX);
    root.current.position.set(a.x, pose.y + (a.jumpHeight ?? 0), a.z);
    root.current.rotation.set(pose.pitch, a.heading, pose.roll, 'YXZ');

    const walk = Math.min(1, a.speed / 1.0);
    bodyRoot.current.position.y = 0.025 * walk * Math.sin(a.phase * 2) - a.lie * spec.legLen * 0.7;
    for (let i = 0; i < 4; i++) {
      const L = legs.current[i];
      if (!L) continue;
      L.rotation.x = Math.sin(a.phase + LEG_PHASE[i]) * spec.swing * walk;
      L.scale.y = 1 - 0.68 * a.lie;
    }
    const t = sim.time;
    neck.current.rotation.x = spec.neckBase + (spec.grazeReach - spec.neckBase) * a.headDown + 0.04 * Math.sin(a.phase) * walk + 0.03 * Math.sin(t * 1.3 + index);
    neck.current.rotation.y = 0.14 * Math.sin(t * 0.5 + index * 2) * (1 - a.headDown);
    if (spec.tail === 'hang') { tail.current.rotation.x = 0.15 * Math.sin(t * 1.7 + index); tail.current.rotation.z = 0.25 * Math.sin(t * 2.3 + index * 1.3); }
    else if (spec.tail === 'bushy') tail.current.rotation.y = 0.25 * Math.sin(t * 1.4 + index * 2) + 0.15 * Math.sin(a.phase) * walk;
  });

  const { bodyL, bodyH, bodyW, legLen, legR, legX, legZ, neckL, neckR, headL, headW, headH, earL, tailL } = spec;
  const bodyY = legLen + bodyH * 0.38;
  const legPos: V3[] = [[legX, legLen * 0.98, legZ], [-legX, legLen * 0.98, legZ], [legX, legLen * 0.98, -legZ], [-legX, legLen * 0.98, -legZ]];
  const earSphere = kind === 'cow' || kind === 'elephant';

  return (
    <group ref={root}>
      <group ref={bodyRoot}>
        <group position={[0, bodyY, 0]}>
          <P g="sphere" c={base} s={[bodyW / 2, bodyH / 2, bodyL / 2]} cast />
          {patches.map((pt, i) => (
            <mesh key={i} geometry={GEO.sphere} material={mat(coat!.patch)} position={pt.pos} quaternion={pt.quat} scale={pt.scale} />
          ))}
          {spec.udder && <P g="sphere" c="#e8b4aa" p={[0, -bodyH * 0.48, -bodyL * 0.25]} s={[0.12, 0.09, 0.14]} />}
        </group>

        <group ref={neck} position={[0, legLen + bodyH * 0.62, bodyL * 0.4]}>
          <P g="cyl" c={base} p={[0, 0, neckL / 2]} s={[neckR, neckL, neckR]} r={[Math.PI / 2, 0, 0]} cast />
          <group position={[0, -headH * 0.05, neckL + headL * 0.35]}>
            {kind === 'lion' && <P g="sphere" c="#80502b" p={[0, 0, -headL * 0.16]} s={[headW * 0.82, headH * 0.92, headL * 0.78]} cast />}
            <P g="sphere" c={base} s={[headW / 2, headH / 2, headL / 2]} cast />
            <P g="sphere" c={spec.muzzle} p={[0, -headH * 0.15, headL * 0.42]} s={[headW * 0.42, headH * 0.38, headL * 0.25]} />
            {kind === 'elephant' && <><P g="cyl" c="#77766f" p={[0, -headH * 0.55, headL * 0.48]} s={[0.11, headL * 0.82, 0.11]} r={[0.85, 0, 0]} /><P g="cone" c="#e7dfc8" p={[headW * 0.48, -headH * 0.28, headL * 0.25]} s={[0.08, 0.42, 0.08]} r={[0, 0, -0.3]} /><P g="cone" c="#e7dfc8" p={[-headW * 0.48, -headH * 0.28, headL * 0.25]} s={[0.08, 0.42, 0.08]} r={[0, 0, 0.3]} /></>}
            {kind === 'wild_boar' && <><P g="cone" c="#e8d9b8" p={[headW * 0.43, -headH * 0.05, headL * 0.32]} s={[0.07, 0.22, 0.07]} r={[0, 0, -0.55]} /><P g="cone" c="#e8d9b8" p={[-headW * 0.43, -headH * 0.05, headL * 0.32]} s={[0.07, 0.22, 0.07]} r={[0, 0, 0.55]} /></>}
            {[1, -1].map((s) => (
              <group key={s}>
                <P g="sphere" c="#111111" p={[s * headW * 0.45, headH * 0.12, headL * 0.1]} s={[headW * 0.07, headW * 0.07, headW * 0.07]} />
                {earSphere
                  ? <P g="sphere" c={base} p={[s * headW * 0.6, headH * 0.3, -headL * 0.2]} s={[earL * 0.5, earL * 0.1, earL * 0.28]} r={[0, 0, s * 0.5]} />
                  : <P g="cone" c={spec.color} p={[s * headW * 0.5, headH * 0.55, -headL * 0.2]} s={[earL * 0.32, earL, earL * 0.12]} r={[0, 0, -s * 0.3]} />}
                {antlers && (
                  <group position={[s * headW * 0.3, headH * 0.5, -headL * 0.2]} rotation={[-0.3, 0, -s * 0.45]}>
                    <P g="cyl" c="#d8c9a6" p={[0, 0.15, 0]} s={[0.012, 0.3, 0.012]} />
                    <P g="cyl" c="#d8c9a6" p={[-s * 0.03, 0.22, 0.02]} s={[0.01, 0.12, 0.01]} r={[0, 0, s * 0.6]} />
                  </group>
                )}
              </group>
            ))}
          </group>
        </group>

        <group ref={tail} position={[0, legLen + bodyH * (spec.tail === 'short' ? 0.5 : 0.6), -bodyL * 0.48]}>
          {spec.tail === 'hang' && (<><P g="cyl" c={base} p={[0, -tailL / 2, 0]} s={[0.03, tailL, 0.03]} /><P g="sphere" c={spec.tailTip} p={[0, -tailL, 0]} s={[0.06, 0.12, 0.06]} /></>)}
          {spec.tail === 'short' && <P g="sphere" c={spec.tailTip} p={[0, 0.04, 0]} s={[0.06, 0.1, 0.05]} />}
          {spec.tail === 'bushy' && (<><P g="sphere" c={base} p={[0, 0, -tailL / 2]} s={[0.07, 0.07, tailL / 2]} cast /><P g="sphere" c={spec.tailTip} p={[0, 0, -tailL + 0.02]} s={[0.06, 0.06, 0.09]} /></>)}
        </group>

        {legPos.map((p, i) => (
          <group key={i} ref={(el) => { legs.current[i] = el; }} position={p}>
            <P g="cyl" c={base} p={[0, -legLen * 0.46, 0]} s={[legR * 1.15, legLen * 0.92, legR * 1.15]} cast />
            <P g="box" c={spec.hoof} p={[0, -legLen * 0.95, legR * 0.3]} s={[legR * 2.2, legLen * 0.07 + 0.02, legR * 2.6]} />
          </group>
        ))}
      </group>
    </group>
  );
}
