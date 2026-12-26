# Pearl rendering performance

Open [the garage](https://wyu6609.github.io/pearl-garage/?debug=1) or [the exploded model](https://wyu6609.github.io/pearl-garage/explodedview/?debug=1) with `?debug=1`. Remove the query to disable the overlay. The counter includes mirror captures, highway rendering and other extra passes. It reads Three.js once per displayed frame and updates the text twice a second. **Idle** means the viewer stopped requesting frames. Rotate the car or play the separation animation to measure motion.

## Local comparison

The reference was commit `afc98a1`. The optimized build used the Low tier. Both runs used the stock vehicle, the same camera, a fresh Chromium page at 360 by 760 CSS pixels, DPR 2, reduced motion, four reported logical cores and 3 GB reported device memory. Assets came from local production builds. Chromium used the SwiftShader software renderer. Hardware hints select a quality tier and do not reproduce a phone's GPU, memory limits or thermal behavior.

| Measurement | Reference | Optimized | Reduction |
| --- | ---: | ---: | ---: |
| Garage calls | 288 | 201 | 30.2% |
| Garage triangles | 977,416 | 839,844 | 14.1% |
| Garage WebGL buffers | 53.26 MiB | 25.44 MiB | 52.2% |
| Initial JavaScript, gzip estimate | 729 kB | 601 kB | 17.5% |
| Garage controls ready | 2.25 s | 1.51 s | 32.9% |
| Whole car exploded calls | 479 | 446 | 6.9% |
| Whole car exploded triangles | 1,266,357 | 1,266,357 | 0% |
| Direct exploded view WebGL buffers | 116.78 MiB | 39.20 MiB | 66.4% |
| First fully exploded frame on direct navigation | 3.67 s | 1.45 s | 60.3% |

Times are medians across five runs per build with the order alternated. Garage readiness used the moment the 3D canvas became keyboard accessible. Direct inspection timing used submission of the first complete separated frame because the reference briefly drew the parked car before switching modes. Counts use the main framebuffer after the view settled. The in-app overlay can report higher totals on frames that refresh mirrors. Buffer storage sums live WebGL buffer allocations, including indices, and excludes textures, framebuffers and driver overhead. Total device VRAM and iOS process memory require device profiling.

For a separate auto-spin check, I enabled rotation on the same software renderer, allowed 2.6 seconds for warmup, and counted submitted frames during three 8-second samples per build. The median rose from 1.45 to 15.17 FPS. The optimized build settled at DPR 0.90 during sustained slow frames. SwiftShader is especially sensitive to resolution and multisampling. This comparison cannot predict FPS on an Android phone or iPhone.

## What changes with the device

- The DPR ceiling is 1.5 on mobile and 2 on desktop. Each mode maintains its own timing history. Sustained slow motion reduces render resolution. A settled view returns to its pixel budget. High-DPR phones run without MSAA, so fine edges can look less smooth.
- Low and Medium reduce the resolution of secondary cameras, rain and exhaust counts, and distant detail. Close cargo views restore the detailed animals. The model keeps the original mechanical part positions, seams and face order. The stock overview uses indexed geometry and instanced wheels. Hinged details regain independent draws when panels move.
- Pearl uses painted contact shadows and environment lighting. The renderer allocates no shadow maps. Inspection keeps the original camera framing and uses rigid transforms when all vertices travel together. Parts with independent motion retain per-vertex displacements.
- The garage defers inspection, Free Drive and road scene modules until requested. Auto Drive prepares approaching districts, then drops resources that no active district uses. Each teardown protects shared attributes, materials and textures. WebGL recovery rebuilds the lighting and mirror captures.

## Regression checks

Run `node --test --test-concurrency=5` and `npm run build`. On a real phone, compare the same orientation, build and camera for each reading.

1. Start auto-spin, drag to rotate, then stop. Check frame rate during motion and DPR after stopping. Check both lamps, doors, hatch, engine, cabin and gear selector.
2. Open Explode. Select a part and scrub separation both ways. Check the guide stays attached. Return to the garage and repeat four times. The geometry and texture counts should settle after the first visit.
3. Try the Sport, Overland and Weekend Explorer presets, trailer and camper. Inspect each and switch back to the stock build.
4. Enter Auto Drive, use cabin and pedal views, pause and park. In Free Drive, enter the impact lab, switch cameras and return. Check the controls and parked car after each transition.
5. Rotate the screen, background and resume the browser, then reopen both links. Check lighting, controls and the mirror feeds after any WebGL recovery.
