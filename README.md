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


## Live ERI hardware mode

The dashboard now polls the ERI FastAPI backend through a same-origin Next.js rewrite (no browser CORS setup required).

1. Start the Arduino ERI backend and connect the Uno on its configured serial port (for the current setup: COM3 at 115200 baud).
2. Start this simulator with `npm run dev`.
3. Keep the backend at `http://127.0.0.1:8000`. To use another backend URL, set `ERI_BACKEND_URL` before starting Next.js.
4. The simulator polls `GET /api/sensors` twice per second. The expected response contains `connected`, `sensor1`, `sensor2`, `vibration`, and optionally `timestamp`.
5. The first three farm nodes map to MPU6050 #1, MPU6050 #2, and SW-420. Their current 3D coordinates are placeholders in `src/sim/layout.ts`; change S01, S02, and S03 x/z to the measured installation positions on your farm.

MPU6050 values are displayed in g, degrees/second, and chip temperature °C. The SW-420 is a digital threshold trigger (0/1), not a vibration-intensity or frequency meter. The two MPU6050 acceleration-magnitude deviations are used only as a visual activity indicator. FFT remains a separate signal-processing calculation and should use the backend's sampled acceleration data.

The remaining farm sensor nodes and animal-generated vibration simulation remain simulated; the first three nodes are the physical ERI devices when the backend is connected. This is a hybrid digital-twin mode, not a claim that all farm sensors are physical.


## Hardware-only sensor mode

The farm scene no longer renders or simulates virtual sensor nodes, simulated vibration propagation, or animal-generated ground ripples. The 3D farm retains the livestock/wildlife environment and all eight camera markers. The left dashboard panel shows the two physical MPU6050 modules and SW-420 connected to the ERI Arduino backend. The event feed reports SW-420 state transitions from live hardware only. Camera coverage cones and camera selection remain available.
