# Pearl Garage

Pearl Garage pairs an interactive 3D model of my 2022 Toyota RAV4 Hybrid SE AWD with its service history. I built it with React, Three.js, and Vite.

**[Open the garage](https://wyu6609.github.io/pearl-garage/)** · [Exploded view](https://wyu6609.github.io/pearl-garage/explodedview/) · [Service log](https://wyu6609.github.io/pearl-garage/service-log/) · [User guide](GUIDE.md)

[![Pearl’s roof, body panels, and wheels separate from the chassis and slide back into place](.github/assets/pearl-exploded.gif)](https://wyu6609.github.io/pearl-garage/explodedview/)

## Try it

- In **Exploded view**, choose **Hybrid → Battery** and drag the slider to separate the 70 cells.
- Hitch a camper for a scenic drive, or enter **Free drive** to try a simulated crash test.
- Search the **Service log** and export it as JSON. New entries and mileage edits stay in your browser.

## Run locally

Use Node.js 24 and npm.

```sh
git clone https://github.com/wyu6609/pearl-garage.git
cd pearl-garage
npm ci
npm run dev
```

Open the URL Vite prints in the terminal.

- Run the tests with `node --test`.
- Preview a production build with `npm run build` followed by `npm run preview`.

[Netlify mirror](https://pearlgarage.netlify.app/) · [Deployment notes](GUIDE.md#deployment-notes) · [Audio credits](public/audio/CREDITS.txt)
