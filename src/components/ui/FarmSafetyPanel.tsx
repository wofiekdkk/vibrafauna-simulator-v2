'use client';
import { useFarmSafety } from '@/store/farmSafety';
import { sim } from '@/sim/instance';
import { publishSnapshot } from '@/store/snapshot';

const button = 'rounded px-2 py-1.5 text-[11px] font-semibold border transition-colors';
export function FarmSafetyPanel() {
  const safety = useFarmSafety();
  const buzzer = () => {
    const next = !safety.virtualBuzzerOn;
    safety.setVirtualBuzzer(next);
    if (next) {
      const radius = 32;
      const fencePoints = [{ x: -54, z: -35 }, { x: -42, z: -53 }];
      [...sim.cows, ...sim.wildlife].forEach((a) => {
        const nearest = fencePoints.reduce((best, p) => Math.hypot(a.x-p.x, a.z-p.z) < Math.hypot(a.x-best.x, a.z-best.z) ? p : best, fencePoints[0]);
        const dx = a.x - nearest.x, dz = a.z - nearest.z, d = Math.hypot(dx, dz) || 1;
        if (d > radius) return;
        a.behavior = 'walk'; a.intent = 'leave';
        a.goalX = Math.max(-82, Math.min(82, a.x + dx / d * 20));
        a.goalZ = Math.max(-82, Math.min(82, a.z + dz / d * 20));
        a.timer = 8; a.speed = Math.max(a.speed, 0.3);
      });
      sim.pushEvent('system', 'Virtual buzzer response: nearby virtual animals are moving away from the fence zone', 'notice');
      publishSnapshot();
    }
  };
  return (
    <section className="rounded-lg border border-amber-900/70 bg-[#101822] p-3 space-y-3">
      <div className="flex items-center justify-between"><h3 className="text-[11px] uppercase tracking-wider text-slate-400">Farm safety prototype</h3><span className="text-[9px] text-amber-300">VIRTUAL CONTROL</span></div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">Tracked herd count</div><div className="text-2xl font-bold text-emerald-300">{safety.herdCount}</div></div>
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">Fence alerts</div><div className="text-2xl font-bold text-amber-300">{safety.intrusionAlerts}</div></div>
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">Entries recorded</div><div className="text-lg font-semibold text-slate-100">{safety.entries}</div></div>
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">Exits recorded</div><div className="text-lg font-semibold text-slate-100">{safety.exits}</div></div>
      </div>
      <div className="space-y-1">
        <div className="text-[10px] text-slate-400">Diagonal fence sensors · MPU6050-1 + MPU6050-2</div>
        <div className="flex gap-1"><span className="rounded bg-slate-900 px-2 py-1 text-[10px] text-sky-300">Zone A · North-west</span><span className="rounded bg-slate-900 px-2 py-1 text-[10px] text-sky-300">Zone B · West-north</span></div>
        <p className="text-[10px] leading-4 text-slate-500">Movement is reported as unclassified fence activity. The two accelerometers cannot identify cattle or prove crossing direction.</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button className={button + ' border-emerald-700 bg-emerald-900/40 text-emerald-200'} onClick={safety.recordEntry}>＋ Simulate entry</button>
        <button className={button + ' border-sky-700 bg-sky-900/40 text-sky-200'} onClick={safety.recordExit}>− Simulate exit</button>
        <button className={button + ' border-amber-700 bg-amber-900/40 text-amber-200'} onClick={safety.simulateIntrusion}>⚠ Simulate intrusion</button>
        <button className={button + ' border-slate-700 bg-slate-800 text-slate-300'} onClick={safety.resetCounts}>Reset counters</button>
      </div>
      <button onClick={buzzer} className={'w-full rounded-lg border px-3 py-3 text-sm font-bold ' + (safety.virtualBuzzerOn ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 bg-slate-900 text-slate-300')}>
        {safety.virtualBuzzerOn ? '🔊 VIRTUAL BUZZER ON · Animals move away' : '🔇 TURN VIRTUAL BUZZER ON'}
      </button>
      <p className="text-[10px] text-slate-500">Prototype only: buzzer state and animal startle response are simulated in the 3D farm. No physical buzzer is controlled.</p>
      {safety.lastAlert && <p className="rounded bg-slate-900/70 p-2 text-[10px] text-slate-300">{safety.lastAlert}</p>}
    </section>
  );
}
