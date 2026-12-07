'use client';

import { useEffect, useRef } from 'react';
import { sim } from '@/sim/instance';
import { CAMERA_DEFS, zoneName } from '@/sim/layout';
import { useUI } from '@/store/ui';

/**
 * Publishes the simulator feed independently of the WebGL/R3F render loop.
 * The mobile API must continue receiving safety events even if the 3D canvas
 * is still loading, temporarily loses its context, or its frame loop stalls.
 */
export function MobileFeedPublisher() {
  const inFlight = useRef(false);

  useEffect(() => {
    let mounted = true;

    const publish = async () => {
      if (!mounted || inFlight.current) return;
      inFlight.current = true;

      try {
        const ui = useUI.getState();
        // Always include explicitly-created intrusions, even if background
        // wildlife has been toggled off.
        const animals = [...sim.cows, ...sim.wildlife.filter(
          (animal) => sim.wildlifeEnabled || Boolean(animal.intrusionStage),
        )].map((animal) => ({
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

        const simulationSnapshot = sim.snapshot();
        const snapshot = {
          schemaVersion: 1,
          simulationTime: sim.time,
          simulationStatus: ui.status,
          simulationSpeed: ui.speed,
          herdThreatRadius: sim.threatRadius,
          wildlifeEnabled: sim.wildlifeEnabled,
          metrics: simulationSnapshot.metrics,
          animals,
          sensors: simulationSnapshot.sensors,
          readings: sim.readings(),
          cameras: CAMERA_DEFS,
          events: sim.events.slice(-60),
          eventVersion: sim.eventVersion,
        };

        const response = await fetch('/api/mobile/snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(snapshot),
          cache: 'no-store',
        });

        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          console.error('[VF-MOBILE] Snapshot publish rejected:', response.status, detail);
        }
      } catch (error) {
        console.error('[VF-MOBILE] Snapshot publish failed:', error);
      } finally {
        inFlight.current = false;
      }
    };

    void publish();
    const timer = window.setInterval(() => { void publish(); }, 500);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
