'use client';
import { useEffect, useRef } from 'react';
import { useUI } from '@/store/ui';
import { useSnapshot } from '@/store/snapshot';
import { CAMERA_BY_ID, ZONE_BY_ID } from '@/sim/layout';
import { feedRegistry } from '@/components/scene/registry';
import { fmtT } from './fmt';

/** Frame + HUD around a transparent hole. The shared WebGL canvas renders the feed behind that hole. */
export function CameraOverlay() {
  const id = useUI((s) => s.selectedCamera);
  const close = useUI((s) => s.selectCamera);
  const t = useSnapshot((s) => s.snap.time);
  const hole = useRef<HTMLDivElement>(null);
  useEffect(() => {
    feedRegistry.el = id ? hole.current : null;
    return () => { feedRegistry.el = null; };
  }, [id]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') close(null); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [close]);
  if (!id) return null;
  const c = CAMERA_BY_ID[id];
  const bearing = ((Math.atan2(c.targetX - c.x, -(c.targetZ - c.z)) * 180) / Math.PI + 360) % 360;
  return (
    <div className="absolute top-3 right-3 w-[480px] max-w-[70%] rounded-lg border border-sky-500/50 bg-[#0b1118]/90 p-2 shadow-xl">
      <div className="flex items-center justify-between mb-1.5 text-xs">
        <span className="font-mono text-sky-300">{c.id} · {c.name}</span>
        <button onClick={() => close(null)} className="px-2 rounded bg-slate-700 hover:bg-slate-600 text-slate-200">✕ Close</button>
      </div>
      <div ref={hole} className="relative w-full aspect-video bg-transparent ring-1 ring-slate-600 pointer-events-none">
        <span className="absolute top-1 left-2 text-[10px] font-mono text-white drop-shadow">{c.id} {c.name.toUpperCase()}</span>
        <span className="absolute top-1 right-2 text-[10px] font-mono text-red-400 drop-shadow">● LIVE · SIMULATED</span>
        <span className="absolute bottom-1 left-2 text-[10px] font-mono text-white drop-shadow">{fmtT(t)}</span>
        <span className="absolute bottom-1 right-2 text-[10px] font-mono text-white drop-shadow">FOV {c.fov}°</span>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-x-3 text-[11px] text-slate-400">
        <span>Status <b className="text-emerald-400">online</b></span><span>Zone <b className="text-slate-200">{ZONE_BY_ID[c.zoneId].name}</b></span>
        <span>Position <b className="text-slate-200 font-mono">{c.x}, {c.z} @ {c.height} m</b></span><span>Bearing <b className="text-slate-200 font-mono">{bearing.toFixed(0)}°</b></span>
        <span className="col-span-2">Monitors <b className="text-slate-200">{c.area}</b></span>
      </div>
    </div>
  );
}
