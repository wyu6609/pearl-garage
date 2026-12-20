// Distances along the westbound lanes, in metres. A compact fictional loop
// lets the driver see several interchanges on a short trip.
export const laneWidth = 3.66
export const routeLength = 6640
export const junctions = [
  { at: 1986, number: '53', name: 'Wayne', loop: true },
  { at: 2770, number: '47', name: 'Parsippany', loop: false },
  { at: 3615, number: '39', name: 'Denville', loop: true },
  { at: 4450, number: '34', name: 'Dover', loop: false },
  { at: 5190, number: '28', name: 'Lake Hopatcong', loop: false },
  { at: 6080, number: '19', name: 'Hackettstown', loop: true },
]
export const exitStart = -235,
  exitEnd = -45
export const entryStart = 45,
  entryEnd = 235

// The pavement and the moving vehicles follow the same centreline.
// On the taper, change lanes with zero lateral speed at either end.
// The bend meets the connector tangent at a 1:2 slope.
export function rampZ(s) {
  const along = Math.max(0, entryEnd - Math.abs(s))
  if (along <= 85) {
    const t = along / 85
    return -laneWidth * (1 + t ** 3 * (10 + t * (-15 + 6 * t)))
  }
  const u = (along - 85) / 105
  return -2 * laneWidth - u * u * (0.54 + 17.14 * u)
}
