# Pearl rendering performance

In Park, open **Controls > Graphics**. **Auto** follows the recommended tier. Choose **Low**, **Medium** or **High** to override it. The quality and adaptive resolution choices are saved in this browser. Switching preserves the current camera and car. WebGL fixes multisampling when the canvas is created, so a change to that particular setting takes effect when the viewer next opens.

**Frame stats** toggles the overlay for this viewer. Direct links to [the garage](https://wyu6609.github.io/pearl-garage/?debug=1) and [the exploded model](https://wyu6609.github.io/pearl-garage/explodedview/?debug=1) also accept `?debug=1`. The overlay reports average milliseconds between frames, FPS, active tier, DPR, calls, triangles and resource counts. Calls include mirror and road passes. **Idle** means the viewer stopped requesting frames.

## Opening Exploded View and Animation

Park draws the car first. Once it is interactive and the tab is visible, a worker prepares the common mechanical parts. The garage starts this work during idle time after a 250 ms grace period. Audio still waits for the selected animation. A direct link keeps a single progress bar while the car and requested view load. Inside the garage the existing indicator stays hidden for transitions under 250 ms.

- High-tier desktops prepare the mechanical internals and moving rigs, then reuse the animation rigs across visits. The engine bay and stock body panels are built in small idle slices. The cache checks the current geometry and panel poses, so paint, accessory and equipment changes continue to work.
- Eligible phones and Medium desktops retain only the shared mechanical buffers, about 16 MiB. Low-tier devices, offline browsers, Data Saver and slow connections skip speculative loading.
- A disabled or stalled worker falls back to the same foreground builders. Leaving the garage, changing the graphics tier or losing the WebGL context releases prepared resources.

## Park orbit

Auto prioritizes Low for devices reporting up to 4 GB of memory or a maximum texture dimension of 4096 or less. Four or fewer logical cores also suggest Low, except on iPhones with no memory reading. A core count alone can be misleading there. High-density phones with sufficient texture support can qualify for High. These are estimates of device capability. The viewer does not identify an exact phone model.

Low is capped at DPR 1 and 850,000 pixels; Medium at DPR 1.5 and 2 million pixels. High supports up to native DPR 3 and 8 million pixels in Park, inspection and animation, including Auto on eligible devices. A constrained device explicitly set to High retains the Medium resource ceiling. Drive keeps its separate 1.5 DPR / 1.9 million pixel cap. Medium and High request native canvas MSAA on opening the viewer; the glass animation pass additionally requests 2 and 4 samples respectively, clamped to hardware support. The glass pass follows the current adaptive drawing-buffer scale and refreshes its cached locator when that scale changes.

- Adaptive resolution caps the moving image immediately on Low and Medium. It keeps the same budget across short gaps in drag, keyboard, pinch and wheel input. A settled view returns to its normal pixel budget. Disable this option for fixed resolution and full geometry.
- Low can reuse the original vertex buffers with a shorter triangle index during a distant orbit. A projection check limits the reduction to fine features. The full index remains in use for interactions, still images, mirrors, close-ups, open panels and Explode.
- Low and Medium defer new exterior reflection captures during manual camera motion. They refresh at most one visible mirror per frame afterward. The studio environment is baked and there is no shadow-map or full-screen effects pass.

### Orbit measurements

Compared with `93581ce` using local production builds and Chromium SwiftShader. Each run started in the closed stock garage with reduced motion, a 360 × 760 viewport, DPR 2, four logical cores and 3 GB reported memory. Each of three paired runs used a fresh page and replayed 72 frames of the same horizontal and vertical orbit with four pointer updates per frame. The order alternated. Values are medians across runs.

| During the orbit | Before | After |
| --- | ---: | ---: |
| FPS | 11.8 | 18.5 |
| Average frame interval | 85.0 ms | 54.0 ms |
| 95th percentile frame interval | 116.7 ms | 66.7 ms |
| Maximum calls per frame including mirrors | 330 | 201 |
| Main-pass triangles | 839,844 | 732,609 |
| First moving buffer | 540 × 496 | 324 × 297 |

The settled view returned to 540 × 496 and 839,844 triangles. The shorter index added about 0.26 MiB of WebGL buffers in the stock test. No mirror captures occurred during the drag. A separate test ending with three mirrors in view refreshed them one per frame after release. A software renderer with device hints cannot establish performance on a physical phone.

## Earlier local comparison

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

- Each mode maintains its own timing history. Low and Medium reduce resolution more aggressively, while High steps down gradually during sustained slow frames. A settled view returns to its tier-specific pixel budget. Native canvas antialiasing is requested for Medium and High, even on high-DPI phones.
- Low and Medium reduce the resolution of secondary cameras, rain and exhaust counts, and distant detail. Close cargo views restore the detailed animals. The model keeps the original mechanical part positions, seams and face order. The stock overview uses indexed geometry and instanced wheels. Hinged details regain independent draws when panels move.
- Pearl uses painted contact shadows and environment lighting. The renderer allocates no shadow maps. Inspection keeps the original camera framing and uses rigid transforms when all vertices travel together. Parts with independent motion retain per-vertex displacements.
- The garage defers Free Drive and road scene modules until requested. Auto Drive prepares approaching districts, then drops resources that no active district uses. Each teardown protects shared attributes, materials and textures. WebGL recovery rebuilds the lighting and mirror captures.

## Regression checks

Run `node --test --test-concurrency=5` and `npm run build`. On a real phone, compare the same orientation, build and camera for each reading.

1. Start auto-spin, drag to rotate, then stop. Check frame rate during motion and DPR after stopping. Check both lamps, doors, hatch, engine, cabin and gear selector.
2. Open Explode. Select a part and scrub separation both ways. Check the guide stays attached. Return to the garage and repeat four times. The geometry and texture counts should settle after the first visit.
3. Try the Sport, Overland and Weekend Explorer presets, trailer and camper. Inspect each and switch back to the stock build.
4. Enter Auto Drive, use cabin and pedal views, pause and park. In Free Drive, enter the impact lab, switch cameras and return. Check the controls and parked car after each transition.
5. Rotate the screen, background and resume the browser, then reopen both links. Check lighting, controls and the mirror feeds after any WebGL recovery.
