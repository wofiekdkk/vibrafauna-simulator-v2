import type { Object3D } from 'three';
/** DOM element whose rectangle receives the selected camera's feed (set by CameraOverlay). */
export const feedRegistry: { el: HTMLElement | null } = { el: null };
/** 3D helper objects (rings, frustums, ripples) hidden while a camera feed is rendered. */
export const overlayObjects = new Set<Object3D>();
/** Camera marker groups by id, so a feed can hide its own housing. */
export const cameraMarkers = new Map<string, Object3D>();
