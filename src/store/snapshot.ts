import { create } from 'zustand';
import { sim } from '@/sim/instance';
import type { Snapshot } from '@/sim/engine';

/** Dashboard snapshot. Published at ~4 Hz by the frame loop, never per animation frame. */
export const useSnapshot = create<{ snap: Snapshot }>(() => ({ snap: sim.snapshot() }));
export const publishSnapshot = () => useSnapshot.setState({ snap: sim.snapshot() });
