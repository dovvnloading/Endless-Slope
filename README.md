# Endless Slope

A living alpine diorama — an endless, top-down ski and snowboard game. Built with native WebGL 2 and modern browser APIs.

## Run locally

```sh
npm start
```

Open http://localhost:4173. Node.js 22+ is required only for the development server. No runtime libraries or remote assets are required.

```sh
npm test
```

## Controls

- A/D or arrow keys: carve
- W / up: tuck
- S / down: brake
- Space: jump
- Esc: pause
- Touch: drag to steer; use the on-screen action buttons
- Gamepad: left stick to steer, triggers to brake/tuck, south button to jump

Endless, Zen and Daily Mountain modes, ski and snowboard equipment, local records, graphics settings and seeded terrain are part of the vertical slice.

## Architecture

- `src/world.js`: deterministic chunk generation, heightfield, surface model, fixed-step physics, collision, tracks.
- `src/renderer.js`: native WebGL 2, orthographic camera, voxel geometry, directional shadows, pixel render target, particles, wind animation, shadow-aware atmospheric scattering, optical composite.
- `src/app.js`: input, game loop, audio and interface integration.
- `styles.css`: responsive alpine design system.

## Scope

This is a first playable vertical slice, not a finished AAA release. Lighting, terrain, physical movement and procedural assets are stylized approximations. Future work includes authored environment assets, higher-fidelity snow displacement and volumetric scattering, replay/leaderboard infrastructure, comprehensive device profiling and expanded content.

Source: AGPL-3.0. See LICENSE. No third-party art assets are bundled.

## Browser verification

GitHub Actions runs deterministic simulation tests, JavaScript syntax checks and a Chromium WebGL smoke test (including screenshot artifacts). For a local browser check, install Playwright with `npm install --no-save --package-lock=false playwright@1.56.1`, run `npx playwright install chromium`, then `node tests/browser-smoke.mjs`. The browser test uses software WebGL, so it is a correctness check, not an FPS benchmark.

## Build 0.2 — the living mountain

The second vertical slice adds branch-level greedy-meshed conifer geometry, a new terrain material field, scenic clearings, five blended regions, weather-dependent sun and atmospheric conditions, a multi-pass optical compositor with depth-aware contact occlusion and peripheral focus, a terrain-space snow-track texture, layered powder spray, drifting snowfall and cabin smoke, articulated rider poses, air tricks and near-miss scoring. These are real-time stylized approximations, not physically simulated snow volumes or path-traced lighting.

Terrain geometry and deterministic object batches are now prepared in a dedicated module Web Worker. The main thread keeps a bounded lookahead cache and uses a synchronous deterministic fallback if the worker is unavailable or late. Terrain meshes share exact edge samples between chunks.


## Daily mountain, photo studio and offline play

- Daily Mountain uses a versioned UTC date seed, with a personal daily record stored on the device. There is no online leaderboard yet.
- Press **P** or the camera button during a run, or open Photo Studio from pause. Change zoom, exposure, weather and framing, then save an interface-free PNG. Photo Studio does not advance the run.
- Share a specific world with `?seed=1234` (use an integer between 1 and 2147483646). Daily Mountain ignores the shared seed.
- On HTTPS or localhost, the service worker caches the static game and its worker for subsequent offline visits. A first online visit is required.

## Local development and release updates

The development server binds to `127.0.0.1` by default and serves only runtime assets. Set `HOST=0.0.0.0 npm start` explicitly when testing on your own LAN. Use a static web host for deployment rather than the development server.

The offline shell uses a complete versioned cache. Bump the cache name in `sw.js` whenever changing runtime assets for a release, and deploy all files together. Existing tabs keep their old revision until closed; a new version activates when those tabs are closed. Do not use network-first per-module caching, which can mix incompatible versions.
