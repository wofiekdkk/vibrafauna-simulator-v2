# VibraFauna Simulator V2

Next.js 14 · React 18 · Three.js · React Three Fiber · drei · Zustand · Tailwind CSS.

## Run on Windows / PowerShell

```powershell
npm install
npm run dev
```

Open http://localhost:3000.

## Current hardware-connected architecture

- The 3D farm retains livestock and wildlife visualization, terrain, zones, and all eight camera markers.
- Virtual sensor nodes, virtual sensor readings, simulated vibration propagation, and animal-generated vibration ripples have been removed.
- The dashboard reads two physical MPU6050 modules and one physical SW-420 through the ERI FastAPI backend.
- SW-420 state transitions from the real hardware are shown in the event feed.
- Camera selection, camera coverage overlays, and camera feeds remain available.
- The remaining livestock and wildlife movement is still a visual farm simulation; it is not a live camera-based animal detection result.

## Connect the ERI hardware

1. Connect the Arduino Uno to the PC and ensure the ERI firmware is running.
2. Start the ERI FastAPI backend and connect the Arduino on COM3 at 115200 baud.
3. Keep the backend available at `http://127.0.0.1:8000`.
4. Start the simulator using `npm run dev`.
5. The frontend polls `GET /api/sensors` twice per second through the same-origin `/eri-api` proxy.

The expected API response contains `connected`, `sensor1`, `sensor2`, `vibration`, and optionally `timestamp`.

## Sensor interpretation

- MPU6050 acceleration is displayed in g; gyroscope readings are displayed in degrees/second.
- MPU6050 temperature is the sensor-chip temperature, not ambient farm temperature.
- SW-420 is a digital threshold detector with output 0/1. It does not measure vibration intensity or frequency.
- FFT analysis must use the sampled MPU6050 acceleration signal from the backend; the SW-420 digital state is not an FFT input.
- Hardware status shows WAITING/OFFLINE when the backend or physical sensors are unavailable. No virtual sensor values are substituted.

## Project checks

```powershell
npm run typecheck
npm test
npm run build
```


## Live physical-triggered 3D actions

When the ERI backend reports a meaningful change in either MPU6050 acceleration vector (at least 0.16 g between dashboard polls), or when the SW-420 changes to its tested active-HIGH state, the 3D farm displays expanding rings at that sensor's configured map position. Nearby virtual animals are given a short flee/startle movement goal and the simulator records a hardware-triggered event. The simulation auto-starts when a hardware event needs to animate animals.

These animal reactions are a visual demonstration of the hardware trigger, not proof that the sensor identified an animal or classified the source. The three sensor coordinates in `src/components/HardwareBridge.tsx` and `src/components/scene/HardwareEffects.tsx` are demonstration placeholders; update both copies to the actual installed positions. The 0.16 g trigger is an initial demonstration threshold and must be calibrated against recorded baseline and test data before field use.
