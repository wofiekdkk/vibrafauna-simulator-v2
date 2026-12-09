'use client';

import { useEffect, useRef, useState } from 'react';
import { sim } from '@/sim/instance';
import { publishSnapshot } from '@/store/snapshot';
import { useUI } from '@/store/ui';

type Intruder = 'Wild boar' | 'Deer' | 'Monkey';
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
  const [lastAction, setLastAction] = useState('No intrusion scenario triggered yet');
  const [intrusions, setIntrusions] = useState(0);
  const audioRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const timeOfDay = useUI((s) => s.timeOfDay);
  const isNight = timeOfDay === 'night';

  useEffect(() => {
    if (!buzzer && !lights) return;
    const timer = window.setTimeout(() => {
      setBuzzer(false);
      setLights(false);
      setLastAction('Virtual deterrent cycle ended automatically');
      sim.pushEvent('system', 'Virtual deterrent cycle ended automatically (simulation only)', 'info');
      publishSnapshot();
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [buzzer, lights]);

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

  const triggerIntrusion = () => {
    const now = new Date().toLocaleTimeString();
    const nearby = [...sim.wildlife]
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
      .slice(0, 2);
    nearby.forEach((animal) => {
      const dx = animal.x, dz = animal.z;
      const length = Math.hypot(dx, dz) || 1;
      animal.behavior = 'walk';
      animal.intent = 'leave';
      animal.goalX = Math.max(-88, Math.min(88, animal.x + dx / length * 24));
      animal.goalZ = Math.max(-88, Math.min(88, animal.z + dz / length * 24));
      animal.timer = 12;
      animal.speed = Math.max(animal.speed, animal.walkSpeed * 0.9);
    });
    const message = 'SIMULATED ' + selected.toUpperCase() + ' INTRUSION scenario triggered. Sensor/camera confirmation is not implied.';
    sim.pushEvent('wildlife', message, 'warning');
    if (useUI.getState().status !== 'running') useUI.getState().start();
    setIntrusions((v) => v + 1);
    setBuzzer(true);
    setLights(true);
    startAudibleBuzzer();
    setLastAction(selected + ' scenario triggered at ' + now + '. Nearby 3D wildlife models were instructed to move outward.');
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
    setLastAction('Virtual perimeter lights active for up to 8 seconds. No physical light output is connected.');
    sim.pushEvent('system', 'VIRTUAL PERIMETER LIGHTS activated for a short simulated cycle; no physical output connected', 'notice');
    publishSnapshot();
  };

  const stopAll = () => {
    setBuzzer(false);
    stopAudibleBuzzer();
    setLights(false);
    setLastAction('Emergency stop: all virtual deterrent effects switched off.');
    sim.pushEvent('system', 'EMERGENCY STOP — virtual buzzer and lights switched off', 'warning');
    publishSnapshot();
  };

  return (
    <>
    {lights && <div aria-label="Flashing virtual perimeter lights" className="pointer-events-none fixed inset-2 z-[9999] rounded-xl border-[6px] border-amber-300 animate-pulse shadow-[0_0_18px_8px_rgba(251,191,36,0.85),inset_0_0_18px_6px_rgba(251,191,36,0.55)]" />}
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
        <p className="mt-1 text-[9px] text-slate-500">{species.find((s) => s.name === selected)?.note}. Scenario selection is a demonstration label, not AI identification.</p>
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
        <div className="flex items-center justify-between">
          <div><div className="text-xs font-semibold text-slate-200">🔊 Buzzer</div><div className="text-[9px] text-slate-500">Audible browser buzzer · 8-second auto-off</div></div>
          <button onClick={activateBuzzer} className={action + ' ' + (buzzer ? onStyle : offStyle)}>{buzzer ? 'ACTIVE' : 'Activate'}</button>
        </div>
        <div className="flex items-center justify-between">
          <div><div className="text-xs font-semibold text-slate-200">💡 Perimeter lights</div><div className="text-[9px] text-slate-500">Visible flashing perimeter overlay · 8-second auto-off</div></div>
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
      <p className="text-[9px] leading-4 text-slate-500">Browser demo: buzzer audio plays through this device's speakers (browser sound must be enabled); flashing perimeter overlay is visible on screen. These are not physical farm outputs. Real hardware still needs a backend command and properly rated driver circuit. MPU6050 + SW-420 cannot identify or count wildlife.</p>
    </section>
    </>
  );
}
