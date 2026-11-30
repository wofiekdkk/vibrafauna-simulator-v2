'use client';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sim } from '@/sim/instance';
import { heightAt } from '@/sim/terrain';
import { CAMERA_BY_ID } from '@/sim/layout';
import { useUI } from '@/store/ui';
import { publishSnapshot } from '@/store/snapshot';
import { feedRegistry, overlayObjects, cameraMarkers } from './registry';

/**
 * The ONLY frame loops of the app.
 *  1. Driver (priority -2): advances the simulation (clamped dt * speed) when running; publishes the
 *     dashboard snapshot every 250 ms.
 *  2. Renderer (priority 1, replaces R3F auto-render): renders the main view, then, if a camera is
 *     selected, ONE extra scissor-viewport pass of the SAME scene with that camera's pose into the
 *     overlay rectangle. Single WebGL context; no render targets; no per-camera passes.
 */
export function FrameLoop() {
  const acc = useRef(0);
  const feedCam = useMemo(() => new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 400), []);

  useFrame((_, delta) => {
    const ui = useUI.getState();
    if (ui.status === 'running') sim.advance(Math.min(delta, 0.05) * ui.speed);
    acc.current += delta;
    if (acc.current >= 0.25) { acc.current = 0; publishSnapshot(); }
  }, -2);

  useFrame(({ gl, scene, camera, size }) => {
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.render(scene, camera);

    const id = useUI.getState().selectedCamera;
    const el = feedRegistry.el;
    if (!id || !el) return;
    const def = CAMERA_BY_ID[id];
    const cr = gl.domElement.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    const x = r.left - cr.left, y = cr.bottom - r.bottom, w = r.width, h = r.height;

    feedCam.position.set(def.x, heightAt(def.x, def.z) + def.height, def.z);
    feedCam.fov = def.fov; feedCam.aspect = w / h; feedCam.updateProjectionMatrix();
    feedCam.lookAt(def.targetX, def.targetY, def.targetZ);
    feedCam.updateMatrixWorld();

    const hidden: THREE.Object3D[] = [];
    overlayObjects.forEach((o) => { if (o.visible) { o.visible = false; hidden.push(o); } });
    const marker = cameraMarkers.get(id);
    const markerWasVisible = !!marker?.visible;
    if (marker) marker.visible = false;

    const prevAuto = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false; // reuse the shadow map just rendered for the main view
    gl.setViewport(x, y, w, h);
    gl.setScissor(x, y, w, h);
    gl.setScissorTest(true);
    gl.render(scene, feedCam);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.shadowMap.autoUpdate = prevAuto;

    hidden.forEach((o) => { o.visible = true; });
    if (marker && markerWasVisible) marker.visible = true;
  }, 1);

  return null;
}
