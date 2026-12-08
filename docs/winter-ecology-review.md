# Winter ecology — environment art review

Six original, deterministic mesh families, two intentionally different forms/poses per family, near and distance versions. All use the existing sculpt/vertex-colour/material and shadow pipeline; no external assets, downloads or texture resolution dependency. Close-up material is authored in the vertex colours and geometry; the shared scene shader supplies surface grain and lighting.

| Family | Art direction | What to inspect in the renderer |
| --- | --- | --- |
| Storm branch | Asymmetric taper, jagged exposed end grain, bark creases, branching secondary twigs and small patches of settled snow | Broken end readable; branches feel connected and do not float above the snow |
| Dead snag | Exposed roots, bowed trunk, multi-level broken branches, knot, shelf fungi and torn crown | Strong bare silhouette without becoming a spindly noise pattern |
| Young pine | Open whorls, irregular gaps, skeletal branches, individual needle sprays, root flare | Visibly young rather than a scaled-down mature spruce; snow doesn't obliterate green needles |
| Uprooted root plate | Fan of roots, earth and trapped stones, broken tapered trunk, snow on upper shelves | Root silhouette and earthen face distinguish it from boulders; trunk contacts the slope |
| Red fox | Chest and haunches, dark stockings, long muzzle, ears, small eyes and broad swept brush with pale tip | Species reads from both cameras; no detached paws, overlarge eyes or snow-like fur |
| Mountain hare | Crouched haunches, long folded feet, asymmetric ears, nose, muzzle and winter coat | Strong ears and compact posture; distinguish from fox despite size |

Placement follows biome weights and local terrain contours. Each chunk has at most one of any family; wildlife is reserved an occasional sighting slot in the visible trail shoulder rather than competing with tree placements. The first two accepted woody landmarks favor the inner shoulder, with at least nine metres of safe clearance from the art footprint, so more than just mature trees can enter the narrow Classic mobile camera. Low props and paws are seated against the rendered 2m terrain triangles, with a slope acceptance check. Fur has a separate shader material flag and guard-hair detail, so pale coats never receive snow sparkle or timber bands. The root fan keeps the same primary roots across both LODs. At most four additions per physical chunk and one animal per chunk, with clearance from existing props, creek, ice and groomed trail. Existing obstacle placements and IDs are preserved. Wildlife is deliberately static and non-colliding; wood contacts use trunk/core approximations and are kept well away from the course. Near/far models use the same major silhouettes; distance meshes reduce sampling and tiny secondary details. The far panorama continues to use its original mature pine silhouettes.

## Review

- Run `npm test`, `npm run build`, and optionally `npm run test:browser` with Playwright/Chromium installed.
- The scenic browser suite saves two deliberately composed production-renderer lineups, one in daylight and one in golden light with alternate variants, plus six enlarged isolated inspection frames (`wilds-detail-*.png`). Those close-ups intentionally magnify the assets for material and anatomy review; the gallery shows normal-scale relationships. The fixtures do not alter playable generation. Run only these cases using `WILDS_ONLY=1 node tests/scenic-smoke.mjs`.
- Open `artifacts/wilds-gallery-day.png` and `artifacts/wilds-gallery-golden.png` in the browser review artifact. Then inspect normal seeded rides in both cameras, especially forest edges in seed 1234 and the meadow around 850 m. Look for scale, silhouette, grounded contact, snow readability, and aliasing.
- Numeric geometry/placement checks do not prove art quality. The final visual judgment remains with the reviewer. The wildlife is a static scenic addition; animation, footprints, behaviors and distant wildlife are deliberately outside this pass.
