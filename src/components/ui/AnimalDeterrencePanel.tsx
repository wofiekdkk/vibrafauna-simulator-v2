'use client';

import { useEffect, useRef, useState } from 'react';
import { sim } from '@/sim/instance';
import { publishSnapshot } from '@/store/snapshot';
import { useUI } from '@/store/ui';

type Intruder = 'Wild boar' | 'Deer' | 'Monkey';
type EntryMode = 'enter-leave' | 'deep-entry';
const species: { name: Intruder; note: string; icon: string }[] = [
  { name: 'Wild boar', note: 'Ground-level perimeter activity', icon: '🐗' },
  { name: 'Deer', note: 'Fast-moving perimeter approach', icon: '🦌' },
  { name: 'Monkey', note: 'Climbing / canopy-side activity', icon: '🐒' },
];
const action = 'rounded-md border px-2.5 py-2 text-[11px] font-semibold transition-colors disabled:opacity-40';
const onStyle = 'border-emerald-500 bg-emerald-500/15 text-emerald-200';
const offStyle = 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800';

export function AnimalDeterrencePanel() {
  const [selected, setSelected] = useState<Intruder>('Wild boar');
  const [buzzer, setBuzzer] = useState(false);
  const [lights, setLights] = useState(false);
  const [nightAuto, setNightAuto] = useState(true);
  const [entryMode, setEntryMode] = useState<EntryMode>('enter-leave');
  const [autoBuzzer, setAutoBuzzer] = useState(true);
  const [lastAction, setLastAction] = useState('No intrusion scenario triggered yet');
  const [intrusions, setIntrusions] = useState(0);
  const audioRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const timeOfDay = useUI((s) => s.timeOfDay);
  const setPerimeterLights = useUI((s) => s.setPerimeterLights);
  const isNight = timeOfDay === 'night';

  useEffect(() => {
    if (!buzzer && !lights) return;
    const timer = window.setTimeout(() => {
      setBuzzer(false);
      setLights(false);
      setPerimeterLights(false);
      setLastAction('Virtual deterrent cycle ended automatically');
      sim.pushEvent('system', 'Virtual deterrent cycle ended automatically (simulation only)', 'info');
      publishSnapshot();
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [buzzer, lights, setPerimeterLights]);

  const startAudibleBuzzer = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = audioRef.current ?? new AudioContextClass();
      audioRef.current = context;
      void context.resume();
      stopAudibleBuzzer();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const pulse = context.createOscillator();
      oscillator.type = 'square';
      oscillator.frequency.value = 880;
      gain.gain.value = 0.07;
      pulse.type = 'square';
      pulse.frequency.value = 2.5;
      pulse.connect(gain.gain);
      oscillator.connect(gain);
      gain.connect(context.destination);
      pulse.start();
      oscillator.start();
      oscillatorRef.current = oscillator;
      gainRef.current = gain;
    } catch (error) {
      console.warn('Could not start browser buzzer audio:', error);
    }
  };

  const stopAudibleBuzzer = () => {
    try { oscillatorRef.current?.stop(); } catch {}
    oscillatorRef.current = null;
    gainRef.current?.disconnect();
    gainRef.current = null;
  };

  useEffect(() => {
    if (!buzzer) stopAudibleBuzzer();
  }, [buzzer]);

  useEffect(() => () => {
    stopAudibleBuzzer();
    void audioRef.current?.close();
  }, []);

  useEffect(() => {
    const handleHardwareIntrusion = (event: Event) => {
      const detail = (event as CustomEvent<{ sensorId?: string }>).detail;
      const sensorPosition = detail?.sensorId === 'MPU6050-1' ? { x: -52, z: -52 } : { x: 52, z: 52 };
      const animal = [...sim.wildlife].sort((a, b) =>
        Math.hypot(a.x - sensorPosition.x, a.z - sensorPosition.z) -
        Math.hypot(b.x - sensorPosition.x, b.z - sensorPosition.z)
      )[0];
      if (animal) {
        animal.intrusionStage = entryMode === 'deep-entry' ? 'deep' : 'enter';
        animal.behavior = 'walk';
        animal.intent = 'approach';
        if (entryMode === 'deep-entry') {
          animal.goalX = Math.max(-38, Math.min(38, animal.x * 0.25));
          animal.goalZ = Math.max(-38, Math.min(38, animal.z * 0.25));
        } else {
          animal.goalX = Math.sign(sensorPosition.x) * 52;
          animal.goalZ = Math.sign(sensorPosition.z) * 52;
        }
        animal.timer = 24;
        animal.speed = Math.max(animal.speed, animal.walkSpeed * 0.9);
      }
      setLights(true);
      setPerimeterLights(true);
      if (autoBuzzer) {
        setBuzzer(true);
        startAudibleBuzzer();
      }
      setLastAction('Hardware intrusion alert near ' + (detail?.sensorId ?? 'fence sensor') + '. ' + (autoBuzzer ? 'Buzzer and four corner lights activated.' : 'Four corner lights activated; buzzer remains manual.'));
    };
    window.addEventListener('eri-intrusion-demo', handleHardwareIntrusion);
    return () => window.removeEventListener('eri-intrusion-demo', handleHardwareIntrusion);
  }, [autoBuzzer, entryMode, setPerimeterLights]);

  const triggerIntrusion = () => {
    const now = new Date().toLocaleTimeString();
    // Drive one intruder per button press so the selected scenario is clear
    // and the simulation does not create a confusing multi-animal rush.
    const animal = [...sim.wildlife]
      .filter((candidate) => !candidate.intrusionStage)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    if (animal) {
      animal.behavior = 'walk';
      animal.intrusionStage = entryMode === 'deep-entry' ? 'deep' : 'enter';
      if (entryMode === 'deep-entry') {
        animal.intent = 'approach';
        animal.goalX = Math.max(-38, Math.min(38, animal.x * 0.25));
        animal.goalZ = Math.max(-38, Math.min(38, animal.z * 0.25));
      } else {
        animal.intent = 'approach';
        if (Math.abs(animal.x) > Math.abs(animal.z)) {
          animal.goalX = Math.sign(animal.x || 1) * 52;
          animal.goalZ = Math.max(-52, Math.min(52, animal.z));
        } else {
          animal.goalX = Math.max(-52, Math.min(52, animal.x));
          animal.goalZ = Math.sign(animal.z || 1) * 52;
        }
      }
      animal.timer = 24;
      animal.speed = Math.max(animal.speed, animal.walkSpeed * 0.9);
    }
    const movementLabel = entryMode === 'deep-entry' ? 'jumped the fence and moved deeper into the farm' : 'jumped the fence, entered the farm, and is leaving';
    const message = 'INTRUSION ALERT — SIMULATED ' + selected.toUpperCase() + ' — ' + selected.toLowerCase() + ' ' + movementLabel + '. Scenario: ' + (entryMode === 'deep-entry' ? 'deep entry' : 'enter and leave').toUpperCase() + '. This is a simulation, not a confirmed sensor identification.';
    sim.pushEvent('wildlife', message, 'warning');
    if (useUI.getState().status !== 'running') useUI.getState().start();
    setIntrusions((v) => v + 1);
    if (autoBuzzer) {
      setBuzzer(true);
      startAudibleBuzzer();
    }
    setLights(true);
    setPerimeterLights(true);
    setLastAction('INTRUSION ALERT — SIMULATED ' + selected.toUpperCase() + ' — ' + movementLabel + '. ' + (autoBuzzer ? 'Buzzer and corner lights activated.' : 'Corner lights activated; buzzer is set to manual activation.') + ' (' + now + ')');
    publishSnapshot();
  };

  const activateBuzzer = () => {
    setBuzzer(true);
    startAudibleBuzzer();
    setLastAction('Virtual buzzer active for up to 8 seconds. No physical buzzer output is connected.');
    sim.pushEvent('system', 'VIRTUAL BUZZER activated for a short simulated deterrent cycle; no physical output connected', 'notice');
    publishSnapshot();
  };

  const activateLights = () => {
    if (nightAuto && !isNight) {
      setLastAction('Night-only mode is enabled. Set simulation time to Night to activate virtual lights.');
      return;
    }
    setLights(true);
    setPerimeterLights(true);
    setLastAction('Four 3D fence-corner beacons active for up to 8 seconds. No physical light output is connected.');
    sim.pushEvent('system', 'VIRTUAL PERIMETER LIGHTS activated for a short simulated cycle; no physical output connected', 'notice');
    publishSnapshot();
  };

  const stopAll = () => {
    setBuzzer(false);
    stopAudibleBuzzer();
    setLights(false);
    setPerimeterLights(false);
    setLastAction('Emergency stop: all virtual deterrent effects switched off.');
    sim.pushEvent('system', 'EMERGENCY STOP — virtual buzzer and lights switched off', 'warning');
    publishSnapshot();
  };

  return (
    <>
    <section className="rounded-lg border border-cyan-900/70 bg-[#101822] p-3 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] uppercase tracking-wider text-slate-300">Animal intrusion & deterrence</h3>
        <span className="rounded bg-cyan-500/10 px-1.5 py-1 text-[9px] text-cyan-300">SIMULATOR</span>
      </div>
      <div>
        <div className="mb-2 text-[10px] text-slate-500">Choose a wildlife scenario</div>
        <div className="grid grid-cols-3 gap-1.5">
          {species.map((animal) => (
            <button key={animal.name} onClick={() => setSelected(animal.name)} className={'rounded-md border p-2 text-center ' + (selected === animal.name ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-700 bg-slate-900/70')}>
              <span className="block text-xl">{animal.icon}</span>
              <span className="mt-1 block text-[10px] font-semibold text-slate-200">{animal.name}</span>
            </button>
          ))}
        </div>
        <p className="mt-1 text-[9px] text-slate-500">{species.find((s) => s.name === selected)?.note}. One simulated intruder moves per trigger. Scenario selection changes the demo label only; it does not identify or change the 3D animal species.</p>
      </div>
      <div className="space-y-1.5 rounded bg-slate-900/70 p-2">
        <div className="text-[9px] uppercase text-slate-500">Intruder movement</div>
        <label className="flex items-center gap-2 text-[10px] text-slate-300">
          <input type="radio" name="entryMode" checked={entryMode === 'enter-leave'} onChange={() => setEntryMode('enter-leave')} className="accent-cyan-400" />
          Enter farm and leave
        </label>
        <label className="flex items-center gap-2 text-[10px] text-slate-300">
          <input type="radio" name="entryMode" checked={entryMode === 'deep-entry'} onChange={() => setEntryMode('deep-entry')} className="accent-cyan-400" />
          Enter deeper into the farm
        </label>
      </div>
      <button onClick={triggerIntrusion} className={action + ' w-full border-amber-600 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'}>
        ⚠ Trigger {selected} intrusion scenario
      </button>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded bg-slate-900/70 p-2">
          <div className="text-[9px] uppercase text-slate-500">Scenario events</div>
          <div className="text-xl font-bold text-amber-200">{intrusions}</div>
        </div>
        <div className="rounded bg-slate-900/70 p-2">
          <div className="text-[9px] uppercase text-slate-500">Virtual response</div>
          <div className="text-sm font-semibold text-slate-200">{buzzer || lights ? 'ACTIVE' : 'STANDBY'}</div>
        </div>
      </div>
      <div className="space-y-2">
        <label className="flex items-center justify-between rounded bg-slate-900/70 p-2 text-[10px] text-slate-300">
          <span>Automatically run buzzer on intrusion</span>
          <input type="checkbox" checked={autoBuzzer} onChange={(e) => setAutoBuzzer(e.target.checked)} className="accent-cyan-400" />
        </label>
        <div className="flex items-center justify-between">
          <div><div className="text-xs font-semibold text-slate-200">🔊 Buzzer</div><div className="text-[9px] text-slate-500">Audible browser buzzer · 8-second auto-off</div></div>
          <button onClick={activateBuzzer} className={action + ' ' + (buzzer ? onStyle : offStyle)}>{buzzer ? 'ACTIVE' : 'Activate'}</button>
        </div>
        <div className="flex items-center justify-between">
          <div><div className="text-xs font-semibold text-slate-200">💡 Perimeter lights</div><div className="text-[9px] text-slate-500">4 flashing beacons mounted at the 3D fence corners · 8-second auto-off</div></div>
          <button onClick={activateLights} className={action + ' ' + (lights ? onStyle : offStyle)}>{lights ? 'ACTIVE' : 'Activate'}</button>
        </div>
        <label className="flex items-center justify-between rounded bg-slate-900/70 p-2 text-[10px] text-slate-300">
          <span>Night-only light activation</span>
          <input type="checkbox" checked={nightAuto} onChange={(e) => setNightAuto(e.target.checked)} className="accent-cyan-400" />
        </label>
        <div className="flex items-center justify-between text-[9px] text-slate-500">
          <span>Simulation time: {timeOfDay.toUpperCase()}</span>
          <span>{isNight ? 'Night mode available' : 'Night mode inactive'}</span>
        </div>
      </div>
      {(buzzer || lights) && <div className="rounded border border-emerald-800 bg-emerald-950/30 p-2 text-[10px] text-emerald-200">Virtual deterrent cycle running. It will switch off automatically after 8 seconds.</div>}
      <button onClick={stopAll} className={action + ' w-full border-rose-700 bg-rose-950/40 text-rose-200 hover:bg-rose-900/50'}>■ Emergency stop · all effects off</button>
      <div className="rounded bg-slate-900/70 p-2">
        <div className="mb-1 text-[9px] uppercase tracking-wider text-slate-500">Latest response</div>
        <p className="text-[10px] leading-4 text-slate-300">{lastAction}</p>
      </div>
      <p className="text-[9px] leading-4 text-slate-500">Browser demo: buzzer audio plays through this device's speakers (browser sound must be enabled); four corner-mounted beacons flash and cast light into the 3D farm scene. These are not physical farm outputs. Real hardware still needs a backend command and properly rated driver circuit. MPU6050 + SW-420 cannot identify or count wildlife.</p>
    </section>
    </>
  );
}
