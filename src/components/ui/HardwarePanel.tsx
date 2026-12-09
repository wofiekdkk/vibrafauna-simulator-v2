'use client';
import { useHardware, type ImuReading } from '@/store/hardware';

const fmt = (v: number | undefined) => v == null || !Number.isFinite(v) ? '--' : v.toFixed(3);
function ImuCard({ title, reading }: { title: string; reading: ImuReading | null }) {
  return <div className="rounded bg-slate-900/70 p-2">
    <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-200">{title}</span><span className={reading?.online ? 'text-emerald-400' : 'text-red-400'}>{reading?.online ? 'ONLINE' : 'OFFLINE'}</span></div>
    <div className="grid grid-cols-3 gap-1 text-[10px] text-slate-400">
      <span>Accel X <b className="block text-slate-200">{fmt(reading?.ax)} g</b></span>
      <span>Accel Y <b className="block text-slate-200">{fmt(reading?.ay)} g</b></span>
      <span>Accel Z <b className="block text-slate-200">{fmt(reading?.az)} g</b></span>
      <span>Gyro X <b className="block text-slate-200">{fmt(reading?.gx)} °/s</b></span>
      <span>Gyro Y <b className="block text-slate-200">{fmt(reading?.gy)} °/s</b></span>
      <span>Gyro Z <b className="block text-slate-200">{fmt(reading?.gz)} °/s</b></span>
    </div>
    <div className="mt-1 text-[10px] text-slate-400">Chip temperature: <span className="text-slate-200">{fmt(reading?.temperature)} °C</span></div>
  </div>;
}
export function HardwarePanel() {
  const h = useHardware();
  return <section className="rounded-lg border border-emerald-900/70 bg-[#101822] p-3">
    <div className="mb-2 flex items-center justify-between"><h3 className="text-[11px] uppercase tracking-wider text-slate-400">Physical hardware feed</h3><span className={h.connected ? 'rounded bg-emerald-500/20 px-1.5 text-[10px] text-emerald-300' : 'rounded bg-red-500/20 px-1.5 text-[10px] text-red-300'}>{h.connected ? 'LIVE' : 'WAITING'}</span></div>
    <div className="space-y-2"><ImuCard title="MPU6050 · Sensor 01" reading={h.sensor1}/><ImuCard title="MPU6050 · Sensor 02" reading={h.sensor2}/></div>
    <div className="mt-2 flex items-center justify-between rounded bg-slate-900/70 px-2 py-2 text-xs"><span className="text-slate-300">SW-420 vibration</span><b className={h.vibration === 1 ? 'text-amber-300' : h.vibration === 0 ? 'text-emerald-300' : 'text-slate-500'}>{h.vibration === 1 ? 'VIBRATION DETECTED' : h.vibration === 0 ? 'NO VIBRATION' : 'NO DATA'}</b></div>
    <p className="mt-2 break-words text-[10px] text-slate-500">{h.error || 'Connected to ERI FastAPI · ' + (h.updatedAt ? new Date(h.updatedAt).toLocaleTimeString() : 'receiving')}</p>
    <div className="mt-3 border-t border-slate-700 pt-3 space-y-3">
      <div>
        <div className="mb-1 flex justify-between text-[11px] text-slate-300"><label htmlFor="accel-threshold">MPU activity sensitivity</label><b className="text-sky-300">{h.accelThreshold.toFixed(2)} g</b></div>
        <input id="accel-threshold" type="range" min="0.05" max="0.60" step="0.01" value={h.accelThreshold} onChange={(e) => useHardware.getState().setAccelThreshold(Number(e.target.value))} className="w-full accent-sky-400" />
        <p className="text-[10px] text-slate-500">Lower = more sensitive; raise it if normal handling causes false triggers.</p>
      </div>
      <div>
        <div className="mb-1 flex justify-between text-[11px] text-slate-300"><label htmlFor="reaction-radius">Animal reaction radius</label><b className="text-amber-300">{h.reactionRadius} m</b></div>
        <input id="reaction-radius" type="range" min="5" max="45" step="1" value={h.reactionRadius} onChange={(e) => useHardware.getState().setReactionRadius(Number(e.target.value))} className="w-full accent-amber-400" />
      </div>
    </div>
    <p className="mt-2 text-[10px] text-slate-500">MPU temperature is sensor-chip temperature. Sensitivity is a demonstration threshold and must be calibrated with recorded field data; it is not an animal classifier.</p>
  </section>;
}
