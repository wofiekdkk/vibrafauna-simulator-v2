'use client';
import { useUI, type TimeOfDay, type ToggleKey } from '@/store/ui';
import { useSnapshot } from '@/store/snapshot';
import { fmtT } from './fmt';
import type { IntrusionKind, EntryMode, EntryDirection } from '@/sim/engine';

const btn = 'px-3 py-1.5 rounded text-xs font-medium border transition-colors';
const on = 'bg-emerald-600/30 border-emerald-500 text-emerald-200';
const off = 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700';

export function Controls() {
  const ui = useUI();
  const time = useSnapshot((s) => s.snap.time);
  const toggles: [ToggleKey, string][] = [['showSensors', 'Sensors'], ['showCameras', 'Cameras'], ['showWildlife', 'Wildlife'], ['showOverlays', 'Overlays']];
  const tod: TimeOfDay[] = ['morning', 'day', 'evening', 'night'];
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2 border-b border-slate-800 bg-[#0f1620]">
      <div className="flex gap-2">
        {ui.status === 'ready' && <button className={`${btn} ${on}`} onClick={ui.start}>▶ Start</button>}
        {ui.status === 'running' && <button className={`${btn} ${off}`} onClick={ui.pause}>⏸ Pause</button>}
        {ui.status === 'paused' && <button className={`${btn} ${on}`} onClick={ui.resume}>▶ Resume</button>}
        <button className={`${btn} ${off}`} onClick={ui.reset}>⟲ Reset</button>
        <label className="flex items-center gap-1 text-xs text-slate-400">
          Animal
          <select className={`${btn} ${off}`} value={ui.intrusionKind} onChange={(e) => ui.setIntrusionKind(e.target.value as IntrusionKind)}>
            <option value="deer">Deer</option>
            <option value="fox">Fox</option>
            <option value="wild_boar">Wild boar</option>
            <option value="elephant">Elephant</option>
            <option value="lion">Lion</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-xs text-slate-400">
          Entry
          <select className={`${btn} ${off}`} value={ui.entryMode} onChange={(e) => ui.setEntryMode(e.target.value as EntryMode)}>
            <option value="jump">Jump fence</option>
            <option value="gate">Open gate</option>
            <option value="approach">Approach only</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-xs text-slate-400">
          Direction
          <select className={`${btn} ${off}`} value={ui.entryDirection} onChange={(e) => ui.setEntryDirection(e.target.value as EntryDirection)}>
            <option value="random">Random side</option>
            <option value="north">North</option>
            <option value="south">South</option>
            <option value="east">East</option>
            <option value="west">West</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          Herd threat {ui.threatRadius}m
          <input aria-label="Herd threat radius" type="range" min={10} max={40} step={1} value={ui.threatRadius} onChange={(e) => ui.setThreatRadius(Number(e.target.value))} className="w-20 accent-amber-500" />
        </label>
        <button
          className={`${btn} border-amber-500 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30`}
          onClick={ui.createIntrusion}
        >
          + Create Intrusion
        </button>
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span>S10 West Perimeter</span>
        <span className={ui.westSensorConnected ? 'text-emerald-300' : 'text-amber-300'}>
          {ui.westSensorConnected ? 'ONLINE' : 'OFFLINE'}
        </span>
        <button
          className={`${btn} ${ui.westSensorConnected ? off : on}`}
          onClick={ui.toggleWestSensor}
          aria-label={ui.westSensorConnected ? 'Disconnect S10 West Perimeter sensor' : 'Reconnect S10 West Perimeter sensor'}
        >
          {ui.westSensorConnected ? 'Simulate outage' : 'Reconnect S10'}
        </button>
      </div>
      <div className="flex items-center gap-1 text-xs text-slate-400">Speed
        {[0.5, 1, 2, 4].map((s) => <button key={s} className={`${btn} ${ui.speed === s ? on : off}`} onClick={() => ui.setSpeed(s)}>{s}×</button>)}
      </div>
      <div className="flex items-center gap-1 text-xs text-slate-400">Time
        {tod.map((t) => <button key={t} className={`${btn} capitalize ${ui.timeOfDay === t ? on : off}`} onClick={() => ui.setTimeOfDay(t)}>{t}</button>)}
      </div>
      <div className="flex items-center gap-1 text-xs text-slate-400">Show
        {toggles.map(([k, l]) => <button key={k} className={`${btn} ${ui[k] ? on : off}`} onClick={() => ui.toggle(k)}>{l}</button>)}
      </div>
      <div className="ml-auto flex items-center gap-3 text-xs font-mono">
        <span className={`px-2 py-0.5 rounded ${ui.status === 'running' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>{ui.status.toUpperCase()}</span>
        <span className="text-slate-300">{fmtT(time)}</span>
      </div>
    </div>
  );
}
