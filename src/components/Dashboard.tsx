'use client';
import dynamic from 'next/dynamic';
import { Controls } from './ui/Controls';
import { Metrics, CameraPanel, EventFeed } from './ui/Panels';
import { CameraOverlay } from './ui/CameraOverlay';
import { HardwareBridge } from './HardwareBridge';
import { HardwarePanel } from './ui/HardwarePanel';
import { FarmSafetyPanel } from './ui/FarmSafetyPanel';
import { AnimalDeterrencePanel } from './ui/AnimalDeterrencePanel';

const FarmCanvas = dynamic(() => import('./scene/FarmCanvas'), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center text-slate-400 text-sm">Loading 3D farm…</div>,
});

export default function Dashboard() {
  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b1118] text-slate-200 overflow-hidden">
      <HardwareBridge />
      <header className="flex items-center gap-3 px-4 py-2 border-b border-slate-800 bg-[#0d141d]">
        <span className="text-emerald-400 font-semibold tracking-wide">VibraFauna</span>
        <span className="text-xs text-slate-500">AIoT farm monitoring · Live hardware + farm digital twin</span>
      </header>
      <Controls />
      <div className="flex flex-1 min-h-0">
        <aside className="w-[340px] shrink-0 overflow-y-auto p-2 space-y-2 border-r border-slate-800"><Metrics /><FarmSafetyPanel /><AnimalDeterrencePanel /><HardwarePanel /></aside>
        <main className="relative flex-1 min-w-0">
          <div className="absolute inset-0"><FarmCanvas /></div>
          <CameraOverlay />
        </main>
        <aside className="w-[320px] shrink-0 overflow-y-auto p-2 space-y-2 border-l border-slate-800"><CameraPanel /><EventFeed /></aside>
      </div>
    </div>
  );
}
