'use client';
import { useEffect, useState } from 'react';
import { useFarmSafety } from '@/store/farmSafety';
import { sim } from '@/sim/instance';
import { useHardware } from '@/store/hardware';
import { useSnapshot, publishSnapshot } from '@/store/snapshot';
import { useUI } from '@/store/ui';

const button = 'rounded px-2 py-1.5 text-[11px] font-semibold border transition-colors';
const zones = [
  { name: 'North', note: 'Estimated from combined fence signal' },
  { name: 'East', note: 'Estimated from combined fence signal' },
  { name: 'South', note: 'Estimated from combined fence signal' },
  { name: 'West', note: 'Sensor-side reference zone' },
];
function level(score: number) { return score >= 70 ? 'HIGH' : score >= 35 ? 'MODERATE' : score > 0 ? 'LOW' : 'QUIET'; }
export function FarmSafetyPanel() {
  const safety = useFarmSafety();
  const hardware = useHardware();
  const sensorPositions = useHardware((s) => s.sensorPositions);
  const herdCount = useSnapshot((s) => s.snap.metrics.livestockTotal);
  const [selectedCow, setSelectedCow] = useState('C01');
  useEffect(() => {
    const onCowExit = (event: Event) => {
      const detail = (event as CustomEvent<{ cowId: string }>).detail;
      if (detail?.cowId) useFarmSafety.getState().confirmCowExit(detail.cowId);
    };
    window.addEventListener('eri-cattle-exited', onCowExit);
    return () => window.removeEventListener('eri-cattle-exited', onCowExit);
  }, []);
  const availableCows = sim.cows.filter((cow) => !cow.exiting);
  const buzzer = () => {
    const next = !safety.virtualBuzzerOn;
    safety.setVirtualBuzzer(next);
    if (next) {
      if (useUI.getState().status !== 'running') useUI.getState().start();
      const radius = 48;
      const activeSensor = safety.lastIntrusionSensor ?? safety.lastSensor ?? 'MPU6050-1';
      const fencePoints = [{ id: 'MPU6050-1', ...useHardware.getState().sensorPositions['MPU6050-1'] }, { id: 'MPU6050-2', ...useHardware.getState().sensorPositions['MPU6050-2'] }];
      const origin = fencePoints.find((p) => p.id === activeSensor) ?? fencePoints[0];
      [...sim.cows, ...sim.wildlife].forEach((a) => {
        const dx = a.x - origin.x, dz = a.z - origin.z, d = Math.hypot(dx, dz) || 1;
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
  const scores = [safety.farmActivity, safety.farmActivity * 0.72, safety.farmActivity * 0.58, Math.max(safety.farmActivity, safety.sensorActivity['MPU6050-1'], safety.sensorActivity['MPU6050-2'])];
  return (
    <section className="rounded-lg border border-amber-900/70 bg-[#101822] p-3 space-y-3">
      <div className="flex items-center justify-between"><h3 className="text-[11px] uppercase tracking-wider text-slate-400">Whole-farm monitoring</h3><span className="text-[9px] text-amber-300">COMBINED PROTOTYPE</span></div>
      <div className="rounded bg-slate-900/70 p-2">
        <div className="flex items-center justify-between"><span className="text-[10px] text-slate-400">Combined farm activity index</span><b className="text-sm text-amber-200">{level(safety.farmActivity)}</b></div>
        <div className="mt-2 h-2 overflow-hidden rounded bg-slate-700"><div className="h-full rounded bg-amber-400 transition-all" style={{ width: safety.farmActivity + '%' }} /></div>
        <div className="mt-1 text-[9px] text-slate-500">Prototype activity score: {safety.farmActivity}/100 · derived from combined fence triggers, not a measured farm-wide vibration field.</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {zones.map((zone, i) => <div key={zone.name} className="rounded bg-slate-900/70 p-2">
          <div className="flex items-center justify-between"><span className="text-[11px] font-semibold text-slate-200">{zone.name} zone</span><span className={'text-[9px] ' + (scores[i] >= 70 ? 'text-amber-300' : scores[i] >= 35 ? 'text-sky-300' : 'text-emerald-300')}>{level(scores[i])}</span></div>
          <div className="mt-1 h-1.5 rounded bg-slate-700"><div className="h-full rounded bg-sky-400" style={{ width: scores[i] + '%' }} /></div>
          <div className="mt-1 text-[9px] text-slate-500">{zone.note}</div>
        </div>)}
      </div>
      <div className="rounded border border-slate-700 bg-slate-900/70 p-2 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-semibold text-slate-200">Animal startle response</div>
            <p className="text-[9px] leading-4 text-slate-500">Controls whether nearby virtual animals move away after a sensor trigger. Sensor readings and alerts continue either way.</p>
          </div>
          <button type="button" role="switch" aria-checked={hardware.startleResponseEnabled} onClick={() => useHardware.getState().setStartleResponseEnabled(!hardware.startleResponseEnabled)} className={button + ' shrink-0 ' + (hardware.startleResponseEnabled ? 'border-emerald-700 bg-emerald-900/40 text-emerald-200' : 'border-slate-600 bg-slate-800 text-slate-300')}>
            {hardware.startleResponseEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
        <div className="text-[9px] font-semibold text-slate-400">{hardware.startleResponseEnabled ? 'Enabled · nearby animals react to detected vibration' : 'Disabled · detection is logged, animals stay on their current route'}</div>
      </div>
      <div className="space-y-1">
        <div className="text-[10px] text-slate-400">Opposite-corner fence sensor inputs</div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-300">MPU6050-1</div><div className="text-xs font-semibold text-sky-300">{hardware.sensor1?.online ? 'ONLINE' : 'OFFLINE'}</div><div className="text-[9px] text-slate-500">north-west corner · activity {safety.sensorActivity['MPU6050-1']}%</div></div>
          <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-300">MPU6050-2</div><div className="text-xs font-semibold text-sky-300">{hardware.sensor2?.online ? 'ONLINE' : 'OFFLINE'}</div><div className="text-[9px] text-slate-500">south-east corner · activity {safety.sensorActivity['MPU6050-2']}%</div></div>
        </div>
        <div className="rounded border border-slate-700 bg-slate-900/70 p-2 space-y-3">
          <div className="flex items-center justify-between gap-2"><div className="text-[10px] font-semibold text-slate-200">3D sensor placement</div><button className={button + ' border-slate-600 bg-slate-800 text-slate-300'} onClick={() => useHardware.getState().resetSensorPositions()}>Reset positions</button></div>
          {(['MPU6050-1', 'MPU6050-2'] as const).map((sensor) => <div key={sensor} className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px]"><span className="font-semibold text-sky-300">{sensor}</span><span className="text-slate-400">X {sensorPositions[sensor].x} m · Z {sensorPositions[sensor].z} m</span></div>
            <label className="block text-[9px] text-slate-400">X position: {sensorPositions[sensor].x} m</label>
            <input aria-label={sensor + ' X position'} type="range" min="-56" max="56" step="1" value={sensorPositions[sensor].x} onChange={(e) => useHardware.getState().setSensorPosition(sensor, 'x', Number(e.target.value))} className="w-full accent-sky-400" />
            <label className="block text-[9px] text-slate-400">Z position: {sensorPositions[sensor].z} m</label>
            <input aria-label={sensor + ' Z position'} type="range" min="-56" max="56" step="1" value={sensorPositions[sensor].z} onChange={(e) => useHardware.getState().setSensorPosition(sensor, 'z', Number(e.target.value))} className="w-full accent-sky-400" />
          </div>)}
          <p className="text-[9px] leading-4 text-slate-500">Move the sliders to reposition the blue sensor markers in the 3D farm. X/Z are simulator map coordinates, not GPS or physical mounting measurements. SW-420 remains at its configured fixed position.</p>
        </div>
        <p className="text-[9px] leading-4 text-slate-500">The MPU6050 markers use these coordinates for 3D pulses, proximity reactions, intrusion demonstrations and buzzer response. Vibration sensors cannot identify an animal or prove entry/exit direction.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">3D simulated cattle count</div><div className="text-xl font-bold text-emerald-300">{herdCount}</div></div>
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">Fence alerts</div><div className="text-xl font-bold text-amber-300">{safety.intrusionAlerts}</div></div>
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">Entries recorded</div><div className="text-base font-semibold text-slate-100">{safety.entries}</div></div>
        <div className="rounded bg-slate-900/70 p-2"><div className="text-[10px] text-slate-500">Exits recorded</div><div className="text-base font-semibold text-slate-100">{safety.exits}</div></div>
      </div>
      <p className="text-[9px] leading-4 text-slate-500">This count tracks the virtual cattle models in the digital twin. Actual livestock counting requires camera-based object detection; MPU6050 vibration readings cannot count animals.</p>
      <div className="rounded border border-sky-900 bg-sky-950/30 p-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold text-sky-200">Physical sensor → single-cow exit demo</div>
            <div className="text-[9px] text-slate-400">{safety.physicalExitDemoArmed ? 'ARMED · waiting for actual sensor vibration' : 'Disarmed · arm before creating a vibration'}</div>
          </div>
          <span className={'rounded px-2 py-1 text-[9px] font-bold ' + (safety.physicalExitDemoArmed ? 'bg-amber-500/20 text-amber-200' : 'bg-slate-800 text-slate-400')}>{safety.physicalExitDemoArmed ? 'ARMED' : 'OFF'}</span>
        </div>
        <button className={button + ' w-full ' + (safety.physicalExitDemoArmed ? 'border-amber-500 bg-amber-900/40 text-amber-200' : 'border-sky-700 bg-sky-900/40 text-sky-200')} onClick={() => safety.armPhysicalExitDemo(!safety.physicalExitDemoArmed)} disabled={!hardware.sensor1?.online && !hardware.sensor2?.online && hardware.vibration === null}>
          {safety.physicalExitDemoArmed ? 'Cancel physical exit demo' : 'Arm physical sensor exit demo'}
        </button>
        <p className="text-[9px] leading-4 text-slate-500">Place the MPU6050 marker beside the south gate, then arm this demo. The next sensor trigger selects the nearest virtual cow inside the gate detection radius and sends it through the south gate. The CATTLE EXIT ALERT appears only after the cow crosses the virtual boundary. Vibration alone cannot identify a real cow or prove a real-world crossing.</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button className={button + ' border-amber-700 bg-amber-900/40 text-amber-200'} onClick={() => safety.simulateIntrusionAt('MPU6050-1')}>⚠ Intrusion · NW sensor</button>
        <button className={button + ' border-amber-700 bg-amber-900/40 text-amber-200'} onClick={() => safety.simulateIntrusionAt('MPU6050-2')}>⚠ Intrusion · SE sensor</button>
        <div className="col-span-2 rounded bg-slate-900/70 p-2 space-y-2">
          <div className="text-[10px] font-semibold text-slate-300">Single-cow exit demonstration</div>
          <div className="flex gap-2">
            <select aria-label="Select cow to send out" value={availableCows.some((cow) => cow.id === selectedCow) ? selectedCow : (availableCows[0]?.id ?? '')} onChange={(e) => setSelectedCow(e.target.value)} disabled={!availableCows.length} className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-100">
              {availableCows.map((cow) => <option key={cow.id} value={cow.id}>Cow {cow.id}</option>)}
            </select>
            <button className={button + ' border-rose-700 bg-rose-900/40 text-rose-200 disabled:opacity-40'} disabled={!availableCows.length} onClick={() => safety.sendSingleCowOut(availableCows.some((cow) => cow.id === selectedCow) ? selectedCow : availableCows[0].id)}>⇢ Send one cow out</button>
          </div>
          <p className="text-[9px] leading-4 text-slate-500">The selected virtual cow walks to the south gate. The simulator logs a confirmed exit alert only after it crosses the fence.</p>
        </div>
        <button className={button + ' border-rose-700 bg-rose-900/40 text-rose-200'} onClick={safety.evacuateCattle}>⇢ Remove all cattle</button>
        <button className={button + ' border-slate-700 bg-slate-800 text-slate-300'} onClick={safety.resetCounts}>Restore herd / reset</button>
      </div>
      <button onClick={buzzer} className={'w-full rounded-lg border px-3 py-3 text-sm font-bold ' + (safety.virtualBuzzerOn ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 bg-slate-900 text-slate-300')}>
        {safety.virtualBuzzerOn ? '🔊 VIRTUAL BUZZER ON · Animals move away' : '🔇 TURN VIRTUAL BUZZER ON'}
      </button>
      <p className="text-[10px] text-slate-500">Virtual buzzer demonstration: cattle and wildlife near the last intrusion/sensor corner run away in the 3D farm. No physical buzzer is connected.</p>
      {safety.lastAlert && <p className="rounded bg-slate-900/70 p-2 text-[10px] text-slate-300">{safety.lastAlert}</p>}
    </section>
  );
}
