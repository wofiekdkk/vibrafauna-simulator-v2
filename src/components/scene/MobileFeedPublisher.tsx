'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { sim } from '@/sim/instance';
import { CAMERA_DEFS, zoneName } from '@/sim/layout';
import { useUI } from '@/store/ui';

export function MobileFeedPublisher() {
  const elapsed = useRef(0);
  const inFlight = useRef(false);

  useFrame((_, delta) => {
    elapsed.current += delta;

    if (elapsed.current < 0.5 || inFlight.current) return;

    elapsed.current = 0;
    inFlight.current = true;

    const ui = useUI.getState();

    const animals = [...sim.cows, ...(sim.wildlifeEnabled ? sim.wildlife : [])]
      .map((animal) => ({
        id: animal.id,
        kind: animal.kind,
        x: animal.x,
        z: animal.z,
        heading: animal.heading,
        speed: animal.speed,
        behavior: animal.behavior,
        intent: animal.intent,
        nearPerimeter: animal.nearPerimeter,
        intrusionStage: animal.intrusionStage ?? null,
        intrusionMode: animal.intrusionMode ?? null,
        intrusionDirection: animal.intrusionDirection ?? null,
        jumpHeight: animal.jumpHeight ?? 0,
        panicTimer: animal.panicTimer ?? 0,
        zoneName: zoneName(animal.x, animal.z),
      }));

    const snapshot = {
      schemaVersion: 1,
      simulationTime: sim.time,
      simulationStatus: ui.status,
      simulationSpeed: ui.speed,
      herdThreatRadius: sim.threatRadius,
      wildlifeEnabled: sim.wildlifeEnabled,
      metrics: sim.snapshot().metrics,
      animals,
      sensors: sim.snapshot().sensors,
      readings: sim.readings(),
      cameras: CAMERA_DEFS,
      events: sim.events.slice(-60),
      eventVersion: sim.eventVersion,
    };

    void fetch('/api/mobile/snapshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
      cache: 'no-store',
    })
      .catch(() => undefined)
      .finally(() => {
        inFlight.current = false;
      });
  });

  return null;
}


