# Progress / verification

## Tested automatically
- `tsc --noEmit` clean; `next build` succeeds; `next start` serves HTTP 200.
- Vitest (6 tests): foot-contact plane fit within 0.15 m of terrain; vibration falloff with distance; sensor rises with nearby walking and decays to baseline; nearer sensor > farther; seeded reset restores state and clears events; cows stay in fence and wildlife outside it over a 5-minute run.

## NOT verified (no GPU/browser in build environment)
- Visual look, model proportions, gait appearance, lighting/time-of-day, camera feed alignment with overlay rectangle, click interaction, console errors in a browser, frame rate on RTX 3050.
- Pause/reset/speed UI wiring (code reviewed, engine reset tested, UI not exercised).

## Known limitations / decisions
- Single commit instead of per-stage commits (built in one pass).
- No Playwright tests; no Windows run.
- Dev: StrictMode double-mount is expected.
