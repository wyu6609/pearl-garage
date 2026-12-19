# Pearl Garage

[Open the dashboard](https://wyu6609.github.io/pearl-garage/)

A personal maintenance log for Pearl, a 2022 Toyota RAV4 Hybrid SE AWD. Built with React and Vite.

The [service log](https://wyu6609.github.io/pearl-garage/#maintenance) supports search, filtering by service, shop and year, and sorting by any visible column. Select a row for the work performed, available charges and record notes. On phones, expand the row to see amounts.

## Develop and publish

Run `npm ci` and `npm run dev` to develop locally. Use `npm run build` to regenerate the static site in `docs/`. Commit the updated source and the generated `docs/` files together. GitHub Pages serves the `/docs` folder on `main`.

## Records and privacy

Historical entries come from service documents and owner records. Each entry indicates whether the visit or work is confirmed, estimated, or inferred. The next-service date uses the recorded mileage, a 5,000-mile interval and an editable annual driving estimate. The dashboard does not book appointments or connect to a vehicle.

The repository and published history are public. Keep personal identifiers, original invoices and private links out of source files. Mileage edits and added services stay in the current browser on this device. A new service with a higher odometer reading on or after the last reading date also updates the local odometer. Use **Export** in the service log to keep a JSON backup.

The vehicle image was supplied by the owner. Workshop images are illustrations. This independent project is unaffiliated with Toyota.
