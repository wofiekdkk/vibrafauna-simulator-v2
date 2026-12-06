'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_DEFS, CAMERA_BY_ID } from '@/sim/layout';
import { heightAt } from '@/sim/terrain';
import { cameraMarkers, overlayObjects } from './registry';

const FRAME_WIDTH = 3840;
const FRAME_HEIGHT = 2160;
const CAPTURE_INTERVAL = 1;
const JPEG_QUALITY = 0.92;

export function MobileCameraFramePublisher() {
  const renderTarget = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(
      FRAME_WIDTH,
      FRAME_HEIGHT,
      {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
      },
    );

    target.texture.colorSpace = THREE.SRGBColorSpace;
    target.texture.generateMipmaps = false;
    return target;
  }, []);

  const feedCamera = useMemo(
    () => new THREE.PerspectiveCamera(60, FRAME_WIDTH / FRAME_HEIGHT, 0.1, 300),
    [],
  );

  const elapsed = useRef(0);
  const cameraIndex = useRef(0);
  const inFlight = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logTime = useRef(0);

  useEffect(() => {
    console.info('[VF-CAMERA] Publisher mounted. Cameras:', CAMERA_DEFS.map((c) => c.id).join(', '));
    return () => {
      console.info('[VF-CAMERA] Publisher unmounted.');
      renderTarget.dispose();
    };
  }, [renderTarget]);

  useFrame(({ gl, scene }, delta) => {
    elapsed.current += delta;
    logTime.current += delta;

    if (logTime.current >= 5) {
      logTime.current = 0;
      console.info('[VF-CAMERA] Capture loop alive.');
    }

    if (
      elapsed.current < CAPTURE_INTERVAL ||
      inFlight.current ||
      CAMERA_DEFS.length === 0
    ) {
      return;
    }

    elapsed.current = 0;
    inFlight.current = true;

    const cameraDef = CAMERA_DEFS[cameraIndex.current];
    cameraIndex.current = (cameraIndex.current + 1) % CAMERA_DEFS.length;

    const definition = CAMERA_BY_ID[cameraDef.id];

    if (!definition) {
      console.error('[VF-CAMERA] Missing camera definition:', cameraDef.id);
      inFlight.current = false;
      return;
    }

    const previousTarget = gl.getRenderTarget();
    const previousViewport = gl.getViewport(new THREE.Vector4());
    const previousScissor = gl.getScissor(new THREE.Vector4());
    const previousScissorTest = gl.getScissorTest();
    const previousAutoClear = gl.autoClear;
    const previousShadowAutoUpdate = gl.shadowMap.autoUpdate;
    const previousXrEnabled = gl.xr.enabled;

    const hiddenObjects: Array<{ object: THREE.Object3D; visible: boolean }> = [];
    const marker = cameraMarkers.get(definition.id);
    const markerWasVisible = marker?.visible ?? false;

    let pixels: Uint8Array | null = null;

    try {
      for (const object of overlayObjects) {
        if (object.visible) {
          hiddenObjects.push({ object, visible: object.visible });
          object.visible = false;
        }
      }

      if (marker) marker.visible = false;

      feedCamera.position.set(
        definition.x,
        heightAt(definition.x, definition.z) + definition.height,
        definition.z,
      );

      feedCamera.fov = definition.fov;
      feedCamera.aspect = FRAME_WIDTH / FRAME_HEIGHT;
      feedCamera.updateProjectionMatrix();
      feedCamera.lookAt(
        definition.targetX,
        definition.targetY,
        definition.targetZ,
      );
      feedCamera.updateMatrixWorld();

      gl.xr.enabled = false;
      gl.shadowMap.autoUpdate = false;
      gl.autoClear = true;
      gl.setRenderTarget(renderTarget);
      gl.setViewport(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
      gl.setScissorTest(false);
      gl.clear(true, true, true);
      gl.render(scene, feedCamera);

      pixels = new Uint8Array(FRAME_WIDTH * FRAME_HEIGHT * 4);
      gl.readRenderTargetPixels(
        renderTarget,
        0,
        0,
        FRAME_WIDTH,
        FRAME_HEIGHT,
        pixels,
      );

      console.info('[VF-CAMERA] WebGL capture OK:', definition.id);
    } catch (error) {
      console.error('[VF-CAMERA] WebGL capture failed:', definition.id, error);
      pixels = null;
    } finally {
      for (const item of hiddenObjects) {
        item.object.visible = item.visible;
      }

      if (marker) marker.visible = markerWasVisible;

      gl.setRenderTarget(previousTarget);
      gl.setViewport(previousViewport);
      gl.setScissor(previousScissor);
      gl.setScissorTest(previousScissorTest);
      gl.autoClear = previousAutoClear;
      gl.shadowMap.autoUpdate = previousShadowAutoUpdate;
      gl.xr.enabled = previousXrEnabled;
    }

    if (!pixels) {
      inFlight.current = false;
      return;
    }

    const canvas = canvasRef.current ?? document.createElement('canvas');
    canvasRef.current = canvas;
    canvas.width = FRAME_WIDTH;
    canvas.height = FRAME_HEIGHT;

    const context = canvas.getContext('2d');

    if (!context) {
      console.error('[VF-CAMERA] Could not create 2D canvas context.');
      inFlight.current = false;
      return;
    }

    const imageData = context.createImageData(FRAME_WIDTH, FRAME_HEIGHT);
    const rowBytes = FRAME_WIDTH * 4;

    for (let y = 0; y < FRAME_HEIGHT; y += 1) {
      const sourceStart = (FRAME_HEIGHT - 1 - y) * rowBytes;
      const destinationStart = y * rowBytes;

      imageData.data.set(
        pixels.subarray(sourceStart, sourceStart + rowBytes),
        destinationStart,
      );
    }

    context.putImageData(imageData, 0, 0);

    void (async () => {
      try {
        const blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
        });

        if (!blob) {
          console.error('[VF-CAMERA] JPEG encoding returned null:', definition.id);
          return;
        }

        console.info('[VF-CAMERA] JPEG encoded:', definition.id, blob.size, 'bytes');

        const response = await fetch(`/api/mobile/camera/${definition.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'image/jpeg' },
          body: blob,
          cache: 'no-store',
        });

        const responseBody = await response.text();

        if (!response.ok) {
          console.error('[VF-CAMERA] Upload rejected:', definition.id, response.status, responseBody);
          return;
        }

        console.info('[VF-CAMERA] Upload accepted:', definition.id, responseBody);
      } catch (error) {
        console.error('[VF-CAMERA] Encoding/upload failed:', definition.id, error);
      } finally {
        inFlight.current = false;
      }
    })();
  }, 0);

  return null;
}