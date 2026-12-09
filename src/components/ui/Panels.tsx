'use client';
import { useSnapshot } from '@/store/snapshot';
import { useHardware } from '@/store/hardware';
import { useUI } from '@/store/ui';
import { CAMERA_DEFS } from '@/sim/layout';
import { SENSOR_ACTIVE_ON, SENSOR_WARNING } from '@/sim/engine';
import { fmtT, STATUS_STYLE } from './fmt';

const Card = ({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) => (
  <section className="rounded-lg border border-slate-800 bg-[#101822] p-3">
    <div className="flex items-center justify-between mb-2"><h3 className="text-[11px] uppercase tracking-wider text-slate-400">{title}</h3>{right}</div>
    {children}
  </section>
);

export function Metrics() {
  const m = useSnapshot((s) => s.snap.metrics);
  const status = useUI((s) => s.status);
  const items: [string, string][] = [
    ['Livestock', `${m.livestockTotal}`], ['Moving', `${m.livestockMoving}`],
    ['Vibration events', `${m.activeVibrationEvents}`], ['Sensors online', `${m.sensorsOnline}/${m.sensorsTotal}`],
    ['Sensors active', `${m.sensorsActive}`], ['Cameras online', `${m.camerasOnline}/${m.camerasTotal}`],
    ['Wildlife moving', `${m.wildlifeMoving}/${m.wildlifeTotal}`], ['Near perimeter', `${m.wildlifeNearPerimeter}`],
  ];
  return (
    <Card title="Overview" right={<span className="text-[10px] text-slate-500">sim: {status}</span>}>
      <div className="grid grid-cols-2 gap-2">
        {items.map(([k, v]) => (<div key={k} className="rounded bg-slate-900/70 px-2 py-1.5"><div className="text-[10px] text-slate-500">{k}</div><div className="text-lg font-semibold text-slate-100 leading-tight">{v}</div></div>))}
      </div>
    </Card>
  );
}

function Spark({ data }: { data: number[] }) {
  const max = Math.max(1.2, ...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 200},${50 - (v / max) * 48}`).join(' ');
  const ty = (v: number) => 50 - (v / max) * 48;
  return (
    <svg viewBox="0 0 200 52" className="w-full h-16 bg-slate-900/70 rounded">
      <line x1="0" x2="200" y1={ty(SENSOR_ACTIVE_ON)} y2={ty(SENSOR_ACTIVE_ON)} stroke="#f59e0b" strokeDasharray="3 3" strokeWidth="0.6" />
      <line x1="0" x2="200" y1={ty(SENSOR_WARNING)} y2={ty(SENSOR_WARNING)} stroke="#ef4444" strokeDasharray="3 3" strokeWidth="0.6" />
      <polyline points={pts} fill="none" stroke="#34d399" strokeWidth="1.5" />
    </svg>
  );
}

export function SensorPanel() {
  const sensors = useSnapshot((s) => s.snap.sensors);
  const live = useHardware((s) => s.connected);
  const t = useSnapshot((s) => s.snap.time);
  const sel = useUI((s) => s.selectedSensor);
  const select = useUI((s) => s.selectSensor);
  const cur = sensors.find((s) => s.id === sel);
  return (
    <Card title="Farm sensor network" right={<span className="text-[10px] px-1.5 rounded bg-emerald-500/20 text-emerald-300">{live ? "HARDWARE LINKED" : "SIMULATOR / OFFLINE"}</span>}>
      <ul className="space-y-1 max-h-60 overflow-y-auto pr-1">
        {sensors.map((s) => (
          <li key={s.id}>
            <button onClick={() => select(s.id === sel ? null : s.id)} className={`w-full flex items-center justify-between rounded px-2 py-1 text-left text-xs ${s.id === sel ? 'bg-slate-700' : 'bg-slate-900/60 hover:bg-slate-800'}`}>
              <span className="font-mono text-slate-200">{s.id} <span className="font-sans text-slate-400">{s.name}</span></span>
              <span className="flex items-center gap-2"><span className="font-mono text-slate-300">{s.connected ? s.rms.toFixed(2) : '--'}</span><span className={`px-1.5 rounded text-[10px] ${STATUS_STYLE[s.status]}`}>{s.status}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {cur && (
        <div className="mt-3 space-y-2 text-xs">
          <div className="text-slate-200 font-medium">{cur.id} · {cur.name}</div>
          <Spark data={cur.history} />
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-slate-400">
            <span>{cur.id === 'S01' || cur.id === 'S02' ? 'Accel deviation' : cur.id === 'S03' ? 'Digital output' : 'RMS'}</span><span className="text-slate-200 font-mono">{cur.id === 'S03' ? (cur.connected ? (cur.rms > 0 ? 'HIGH (1)' : 'LOW (0)') : '--') : cur.rms.toFixed(3) + (cur.id === 'S01' || cur.id === 'S02' ? ' g' : ' mm/s (sim)')}</span>
            <span>{cur.id === 'S01' || cur.id === 'S02' ? 'Peak deviation' : cur.id === 'S03' ? 'Input type' : 'Peak'}</span><span className="text-slate-200 font-mono">{cur.id === 'S03' ? 'Digital' : cur.peak.toFixed(3) + (cur.id === 'S01' || cur.id === 'S02' ? ' g' : ' mm/s (sim)')}</span>
            <span>Link</span><span className="text-slate-200">{cur.connected ? 'connected' : 'disconnected (simulated fault)'}</span>
            <span>Zone</span><span className="text-slate-200">{cur.zoneName}</span>
            <span>Position</span><span className="text-slate-200 font-mono">{cur.x}, {cur.z}</span>
            <span>Last event</span><span className="text-slate-200">{cur.lastEventT == null ? 'none yet' : `${fmtT(cur.lastEventT)} ${cur.lastSource ?? ''} @ ${cur.lastDist.toFixed(1)} m`}</span>
            <span>Now</span><span className="text-slate-200 font-mono">{fmtT(t)}</span>
          </div>
        </div>
      )}
      <p className="mt-2 text-[10px] text-slate-500">First three map nodes are bound to MPU6050 #1, MPU6050 #2 and SW-420 when the ERI backend is connected. Remaining nodes retain simulator-generated values.</p>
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
