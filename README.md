# Pearl Garage

**[Play the interactive 3D tour in English](https://wyu6609.github.io/pearl-garage/animation/en/)** · [Open the garage](https://wyu6609.github.io/pearl-garage/) · [Inspect the parts](https://wyu6609.github.io/pearl-garage/explodedview/)

How does stopping at a red light help a hybrid pull away again? Follow the power through my 2022 Toyota RAV4 Hybrid SE AWD, from the pistons and planetary gears to the motor that recharges the battery as the car slows.

[![Preview of the 3D tour through Pearl’s hybrid drivetrain](public/images/pearl-tour.gif)](https://wyu6609.github.io/pearl-garage/animation/en/)

## Choose a tour

The tour runs **2 minutes and 49 seconds** across **9 chapters and 29 shots**. Choose **Animation** in the garage or open a tour below. Use **Chapters** to jump to a part, then pause and drag to see it from another angle. The interactive tour requires WebGL 2. Download an MP4 to watch offline.

| Narration | Interactive tour | Video download |
| --- | --- | --- |
| English | [Play in English](https://wyu6609.github.io/pearl-garage/animation/en/) | [English MP4](https://github.com/wyu6609/pearl-garage/releases/download/pearl-tour-v1/Pearl-RAV4-en.mp4) |
| Mandarin | [普通话](https://wyu6609.github.io/pearl-garage/animation/cmn/) | [Mandarin MP4](https://github.com/wyu6609/pearl-garage/releases/download/pearl-tour-v1/Pearl-RAV4-cmn.mp4) |
| Cantonese | [粤语](https://wyu6609.github.io/pearl-garage/animation/zh/) | [Cantonese MP4](https://github.com/wyu6609/pearl-garage/releases/download/pearl-tour-v1/Pearl-RAV4-zh.mp4) |
| Hindi | [हिन्दी](https://wyu6609.github.io/pearl-garage/animation/hi/) | [Hindi MP4](https://github.com/wyu6609/pearl-garage/releases/download/pearl-tour-v1/Pearl-RAV4-hi.mp4) |
| Bengali | [বাংলা](https://wyu6609.github.io/pearl-garage/animation/bn/) | [Bengali MP4](https://github.com/wyu6609/pearl-garage/releases/download/pearl-tour-v1/Pearl-RAV4-bn-BD.mp4) |

Press **Space** to pause or resume, **←** or **→** to skip five seconds, **S** for captions, and **M** to mute. Scroll to zoom and double-click to reset the camera.

The cutaways slow down fast-moving parts and separate assemblies for visibility. At 0:18, the exposed shaft is extended to show how the crankshaft drives the planetary carrier.

## Explore the garage

- In **[Park](https://wyu6609.github.io/pearl-garage/)**, open the hood, look around the cabin, change the paint, or fit accessories. Scenic Drive and Free Drive are temporarily hidden.
- In **[Exploded view](https://wyu6609.github.io/pearl-garage/explodedview/)**, select a part and drag the separation slider to trace it back to its mount. Try **Hybrid → Battery** to inspect all 70 cells.
- Search the **[Service log](https://wyu6609.github.io/pearl-garage/service-log/)** and export records as JSON. New entries and mileage edits stay in your browser.

## Run locally

Pearl Garage uses React, Three.js, and Vite. Use Node.js 24 and npm.

```sh
git clone https://github.com/wyu6609/pearl-garage.git
cd pearl-garage
npm ci
npm run dev
```

Open the URL Vite prints in the terminal. Run `node --test` for the test suite. To preview a production build, run `npm run build` followed by `npm run preview`.

[User guide](GUIDE.md) · [Deployment notes](GUIDE.md#deployment-notes) · [Netlify mirror](https://pearlgarage.netlify.app/) · [Audio credits](public/audio/CREDITS.txt)
