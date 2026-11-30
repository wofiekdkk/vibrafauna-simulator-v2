# VibraFauna Simulator V2

Next.js 14 · React 18 · three 0.166.1 · R3F 8 · drei 9 · Zustand 4 · Tailwind 3 (all versions pinned).

## Run (Windows / PowerShell)
```
npm install
npm run dev      # http://localhost:3000
npm run build
npm test         # engine unit tests
```

## Architecture
- `src/sim/` pure TypeScript engine (no React/Three): layout, terrain height, animals, wildlife, vibration sources, sensor response, event log, seeded RNG.
- `src/sim/instance.ts` one shared `Simulation` used by the main view, camera feeds and dashboard.
- `src/components/scene/FrameLoop.tsx` the only frame loops: sim driver (dt clamped, x speed, paused-aware, 250 ms snapshot) and a renderer that draws the main view plus ONE scissor-viewport pass for the selected camera. Single WebGL context.
- `src/store/` Zustand: `ui` (controls/selection), `snapshot` (throttled dashboard data). Nothing is written per frame.
- `src/components/models/` procedural cow, deer, fox (shared geometry/materials).
- Sensors are simulated and labelled so. `Simulation.readings()` returns `{sensorId,t,rms,peak,simulated}`, the shape intended for ESP32 data.

## Design notes
- Vibration: each moving animal emits strength = speed x mass x footfall; sensor amplitude = sum strength / (1+(d/5)^2); RMS has fast attack (0.35 s), slow decay (1.6 s) back to baseline.
- Sensor S10 is intentionally offline (simulated connectivity fault) to exercise the offline state.
- Toggle Wildlife also disables wildlife simulation. Toggle Sensors/Cameras hide the markers only.
- Camera feeds render at display rate (no 15-20 fps cap) but reuse the main pass shadow map and skip overlays.
