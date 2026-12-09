'use client';
import { useSnapshot } from '@/store/snapshot';
import { useHardware } from '@/store/hardware';
import { useUI } from '@/store/ui';
import { CAMERA_DEFS } from '@/sim/layout';
import { fmtT, STATUS_STYLE } from './fmt';

const Card = ({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) => (
  <section className="rounded-lg border border-slate-800 bg-[#101822] p-3">
    <div className="flex items-center justify-between mb-2"><h3 className="text-[11px] uppercase tracking-wider text-slate-400">{title}</h3>{right}</div>
    {children}
  </section>
);

export function Metrics() {
  const m = useSnapshot((s) => s.snap.metrics);
  const h = useHardware((s) => s);
  const items: [string, string][] = [
    ['Livestock', `${m.livestockTotal}`], ['Moving', `${m.livestockMoving}`],
    ['MPU6050 online', `${Number(!!h.sensor1?.online) + Number(!!h.sensor2?.online)}/2`],
    ['SW-420', h.vibration === 1 ? 'VIBRATION' : h.vibration === 0 ? 'CLEAR' : 'NO DATA'],
    ['Cameras online', `${m.camerasOnline}/${m.camerasTotal}`],
    ['Wildlife moving', `${m.wildlifeMoving}/${m.wildlifeTotal}`],
    ['Near perimeter', `${m.wildlifeNearPerimeter}`],
  ];
  return (
    <Card title="Farm overview" right={<span className="text-[10px] text-emerald-300">{h.connected ? 'HARDWARE LIVE' : 'HARDWARE WAITING'}</span>}>
      <div className="grid grid-cols-2 gap-2">
        {items.map(([k, v]) => (<div key={k} className="rounded bg-slate-900/70 px-2 py-1.5"><div className="text-[10px] text-slate-500">{k}</div><div className="text-lg font-semibold text-slate-100 leading-tight">{v}</div></div>))}
      </div>
    </Card>
  );
}

export function CameraPanel() {
  const sel = useUI((s) => s.selectedCamera);
  const select = useUI((s) => s.selectCamera);
  return (
    <Card title="Cameras">
      <ul className="grid grid-cols-2 gap-1.5">
        {CAMERA_DEFS.map((c) => (
          <li key={c.id}>
            <button onClick={() => select(c.id)} className={`w-full rounded px-2 py-1.5 text-left text-xs ${c.id === sel ? 'bg-sky-700/50 ring-1 ring-sky-400' : 'bg-slate-900/60 hover:bg-slate-800'}`}>
              <div className="font-mono text-sky-300">{c.id} <span className="text-emerald-400">●</span></div>
              <div className="text-slate-300 truncate">{c.name}</div>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const DOT: Record<string, string> = { info: 'bg-slate-400', notice: 'bg-amber-400', warning: 'bg-red-500' };
export function EventFeed() {
  const events = useSnapshot((s) => s.snap.events);
  return (
    <Card title="Event feed">
      <ul className="space-y-1 max-h-[38vh] overflow-y-auto pr-1">
        {events.map((e) => (
          <li key={e.id} className="flex gap-2 text-xs rounded bg-slate-900/60 px-2 py-1">
            <span className={`mt-1 h-2 w-2 rounded-full shrink-0 ${DOT[e.severity]}`} />
            <span><span className="font-mono text-slate-500">{fmtT(e.t)} </span><span className="text-slate-200">{e.message}</span></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
