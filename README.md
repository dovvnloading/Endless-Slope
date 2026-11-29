# Endless Slope

An endless ski and snowboard game set among quiet alpine peaks, built with native WebGL 2. Pick a line, carve through the trees, and see how far the mountain takes you.

**[Play Endless Slope](https://dovvnloading.github.io/Endless-Slope/)**

No account, installation, runtime libraries, or remote assets are required. Use a current browser with WebGL 2 enabled. Settings and personal records stay on your device.

## How to play

Choose **Snowboard** for wide, flowing lines or **Skis** for quicker turns, then select a descent:

- **Begin descent:** ride for distance and style, collect trail markers, and avoid trees and rocks.
- **Zen descent:** explore the mountain without ending the run on a collision.
- **Daily mountain:** ride the same seeded mountain for the UTC day and improve your personal daily record. Records are local; there is no online leaderboard.

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Carve | A / D or left / right arrows | Hold left / right, or drag across the slope | Left stick |
| Tuck | W or up arrow | Tuck button | Right trigger |
| Brake | S or down arrow | Brake button | Left trigger |
| Jump | Space | Jump button | South button |
| Pause | Escape or pause button | Pause button | Start / Menu button |
| Photo Studio | P or camera button | Camera button | Camera button on screen |

Pause to resume, restart, end and save your run, or return to base camp. Preferences let you change mountain view, visual fidelity, light, weather, optical effects, sound, music and effects volume, and motion. The game lowers its internal resolution by itself when frames run long and restores it when they settle; lower visual fidelity if your device still struggles to keep the descent smooth.

Choose **How to play** at base camp or while paused, or press **H** during a descent. Each run begins in a cleared starter lane to give you a moment to find the controls. Braking slows the ride; it does not stop the downhill motion.

### A little room to recover

Endless and Daily descents begin with **three chances**. A collision uses one chance and slows your rider, with **2.6 seconds of protection** to find your line again. Keep your distance, score, and collected markers. Ride **300 clean metres** to restore one missing chance. The small meter beneath your distance shows your chances and recovery progress. A collision with your last chance ends the run; **Zen** remains an unlimited ride.

### A wider mountain

**Classic** is the default view, preserving the original overhead composition. Existing saved camera settings from earlier releases return to Classic once on upgrade; all other preferences and records are preserved. **Alpine** is an optional low perspective with distant mountains and sky, available in Preferences or Photo Studio. Both views use the same controls and collision rules. Reduced motion disables speed framing and softens drifting accents; neither camera rolls or bobs with jumps.

The five regions now have distinct terrain: sheltered pine trails, broad powder meadows, level frozen lakes in the glacial basin, exposed granite shoulders, and quiet cabin clearings. The protected central riding line stays gentle as the surrounding land rises. The panorama extends beyond the playable slope without adding collision obstacles or growing the simulation window.

### Light, snow, and the lens

Left to its own rhythm, the mountain moves through a full day as you descend. The first lap of the five regions runs from a golden morning through clear alpine light, a glacial afternoon and highland flurries to an amber sunset. The second runs from dusk in the pines through moonlit meadows and an aurora over the glacial basin to a rose dawn and first light. The sun stays low, as it does in an alpine winter, so shadows are long and blue and the snow glitters.

Open Preferences to stay in one moment instead: alpine day, golden hour, blue hour, or **moonlit night**. Pair it with automatic regional weather, clear air, light flurries, or **snowfall**. Night keeps the slope readable with cool ambient moonlight, a softly lit rider, and warm windows and trail lanterns. These are visual choices: terrain, handling, collision rules, and the daily seed stay the same.

Lens character controls optical bloom, warm halation, subtle flare, soft focus at the edge of the frame, and the film treatment. Optical effects also include light shafts through valley mist and ambient shading where trunks and boulders meet the snow; switch them off for a cleaner view. Reduced motion softens moving visual accents and limits drifting particles. Snowfall is layered and bounded by the selected graphics quality.

### Sound and score

Endless Slope has an original instrumental score and a full layer of recorded sound. Base camp has a calm piano and strings theme. Endless and Daily descents alternate between two flowing downtempo pieces, and Zen has its own beatless ambient piece. Pieces crossfade when you change mode and loop seamlessly on long runs. Pausing softens the music instead of stopping it.

On the slope, wind and air rush build with speed and tuck. Your edge sounds different on packed snow, fresh powder, and ice. Jumps, landings, spins, close calls, trail markers, stumbles, braking, new regions, and photographs each have their own sounds. Consecutive trail markers climb a small scale. Most sounds have several takes, so they vary from one moment to the next.

Choose **Sound** in Preferences to switch everything on or off, then set **Music** and **Effects** volumes separately. The sound button at the top of the screen mutes everything. Browsers start audio only after you interact with the page, so the score begins on your first tap, click, or key press.

## Photo Studio and shared mountains

Open Photo Studio during a run or from the pause menu. The simulation stops while you compose a photograph. Choose an Alpine or Classic composition, adjust framing, exposure, regional palette, time of day, weather, and lens character, drag to pan, then save a PNG without the interface. Photo choices are temporary; leaving the studio restores your riding conditions.

Share a particular world with a URL such as [this seeded mountain](https://dovvnloading.github.io/Endless-Slope/?seed=1234). Seeds are integers from 1 through 2147483646. Daily Mountain always uses its daily seed instead.

The **Share this mountain** action on the results screen copies a link to the same terrain. It shares the seed, not your local records.

## Offline play and updates

After a successful online visit, the service worker caches the complete app, including its terrain worker and about 10 MB of music and sound, for later offline visits. Offline play requires HTTPS or localhost and a browser that supports service workers. Downloaded photographs and records remain on your device.

Each release uses a separate, complete cache. Installation fetches fresh files instead of reusing older HTTP-cache responses. Existing tabs keep their current revision until closed. Close all Endless Slope tabs and reopen the game to activate an available update. The footer displays the build version; the deployed `release.json` identifies its source commit.

## Run locally

Node.js 22 or later is required for development tooling; the published game needs only a browser.

```sh
npm start
```

Open http://localhost:4173. The development server binds to `127.0.0.1` and serves only runtime files. For intentional testing on your own LAN, run `HOST=0.0.0.0 npm start`.

```sh
npm test
npm run build
```

The build creates a clean `dist/` containing the browser app, assets, license, `.nojekyll`, and `release.json`. It checks relative module references, manifest icons, and the complete versioned offline shell before replacing a previous successful build. Repository internals, development tools, tests, dependencies, and screenshot artifacts are excluded.

## Optional browser verification

Run these checks only when a targeted browser or visual review is needed. They are not part of the normal merge or deployment gate.

For the same staged build and repository subpath used by GitHub Pages:

```sh
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
npm run build
STATIC_DIRECTORY=dist BASE_URL_PATH=/Endless-Slope/ npm run test:browser
```

The browser tests exercise the shipped files under `/Endless-Slope/` and save screenshots in `artifacts/`. The scenic suite renders fixed shots across all five regions, both cameras, lighting and snowfall, frozen photo roundtrips, mobile layouts, and the world edges. It also checks foreground geometry coverage from the actual depth buffer. Chromium runs with software WebGL in CI. This checks browser behavior and rendering correctness; it does not establish real-device frame rates or coverage of every graphics driver.

The upgrade test exercises a release transition with a deliberately fresh HTTP cache. It checks that the old open client keeps its coherent shell while the new offline cache receives current files, and that saved data survives activation.

## Publishing to GitHub Pages

The repository's established Pages address is **https://dovvnloading.github.io/Endless-Slope/**.

The **Verify and publish** workflow runs only Node tests, JavaScript syntax checks, and a production build on pull requests targeting `main` and pushes to `main`. Only a passing `main` revision deploys. The same build job uploads `dist/` for Pages, and main deployments are serialized. Feature-branch pushes do not trigger a duplicate run. No browser installation, screenshot generation, or live-site browser check blocks a normal merge or deployment. The **Optional browser review** workflow is manually dispatched when a deep visual or browser check is wanted; it never deploys or gates normal changes. The live smoke script remains available for explicit troubleshooting.

For each runtime release:

1. Update `package.json`, the displayed build version, and the service worker cache name together.
2. Include every new runtime module and asset in the service worker's complete shell.
3. Review the change and pass verification before merging to `main`.
4. Wait for the Pages job to complete, then check the live app and `release.json` against the deployed commit.

The workflow uses the existing Pages settings and respects environment protection rules. GitHub's references: [custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) and [publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Architecture and scope

- `src/world.js`: seeded chunk generation, heightfield and surface model, fixed-step movement, collisions, and tracks.
- `src/renderer.js`: WebGL 2 renderer. Scene-referred lighting with exposure keyed to the snow, multisampled high-range targets with an eight-bit fallback, two stable shadow cascades with contact-hardening penumbrae, instanced sprites, and adaptive resolution.
- `src/shaders.js`: snow, ice, granite and canopy shading, the analytic sky with its far ranges, stars and aurora, and the optical passes.
- `src/post.js`: ambient obscurance, light shafts, bloom, the filmic develop, and the final antialias and sharpen.
- `src/weather.js`: the ten moods of the mountain's day, explicit light and weather, and their continuous blend.
- `src/camera.js`: steady Alpine perspective and Classic orthographic views, responsive framing, and frozen photo composition.
- `src/landscape.js`: seeded mountain ranges, stitched distant terrain, and lightweight forest silhouettes.
- `src/chunk-stream.js` and `src/terrain.worker.js`: bounded terrain prefetch in a module worker with a deterministic synchronous fallback.
- `src/audio.js`: Web Audio mixer, crossfading music decks, speed- and surface-driven ambience loops, and varied one-shot sounds.
- `src/app.js`: input, game states, sound scenes, persistence, and interface integration.
- `assets/audio/`: the score (`music/`) and sound effects (`sfx/`), encoded as MP3.
- `tools/build.mjs`: allowlisted static packaging and release provenance.
- `styles.css`: responsive alpine interface.

The living mountain includes five blended regions, procedural conifers, clearings, selectable weather and time of day, terrain-space snow tracks, powder spray, layered snowfall, cabin smoke, articulated riders, air tricks, and near-miss scoring. Refuge cabins have glowing windows, frosted sills, shutters, stacked firewood, roof snow, and icicles. Trail lanterns, signs, and small cairns add detail without adding collision hazards. Terrain, snow, lighting, and movement are stylized real-time approximations. Snow tracks do not simulate full snow volumes.

**0.7.0 — Alpenglow** rebuilds how the mountain is lit and drawn. Light is computed in a high dynamic range and developed through a filmic curve, with multisample antialiasing and a sharper internal resolution. Shadows are soft where they fall far from a tree and crisp at its trunk. Snow has wind-drifted relief, crystals that glitter at every distance, carved tracks, and cyan in its penumbrae; ice is glacial turquoise with fractures and frost; granite breaks into real outcrops. Pines are stars of needle-fringed boughs under snow, and the far forest matches them. The sky gains far ranges with alpenglow, sunlit cloud, a Milky Way and an aurora, and automatic light now follows a whole day into night and back. Powder, smoke, snowfall, glints and lamp halos are lit sprites. The interface is frosted alpine paper. Rendering stays deterministic in Photo Studio, and the offline shell includes the new optical module.

**0.6.0 — Alpine Sound** adds an original score for base camp, the descent, and Zen, plus recorded wind, edge, and impact sounds that follow your speed, the snow surface, and every jump, landing, and marker. Preferences have separate music and effects volume. The offline shell now includes the audio, and the service worker answers byte-range requests so music streams offline.

**0.5.1** ensures a new offline release fetches current files instead of copying an older revision from the browser's HTTP cache. It preserves open descents and saved data while the new shell waits to activate.

**0.5.0 — Into the Alps** added the Alpine panorama, world-anchored mountain ranges, a sky that follows the light and weather, open powder meadows, level glacial lakes, exposed granite, and temporary camera choices in Photo Studio. Distant geometry joins the physical slope at every boundary vertex, with bounded worker prefetch and a deterministic fallback. The release updates the complete offline shell.

**0.4.0 — Alpine Reverie** introduced sculpted spruce and granite, pitched cabin roofs, contoured equipment, snow relief and ice highlights, softer shadows, and smoother rendering. **0.3.0 — Into the Wilderness** added richer atmosphere and a more forgiving ride. Future work can build on this landscape with richer carving animation and personal ghosts.

## License

Source is licensed under **AGPL-3.0**; see [LICENSE](LICENSE). No third-party art assets are bundled. The music was composed for this project with Suno, and the sound effects were generated for it with ElevenLabs.
