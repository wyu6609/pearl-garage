// Distances along the westbound lanes, in metres. A compact fictional loop
// lets the driver see several interchanges on a short trip.
export const laneWidth = 3.66
export const highwayLimitMph = 60
// The new waterfront approach precedes the existing signed exit. Stations
// on the avenue stay relative to that exit, highway fixtures use lap metres.
export const approachLength = 2800
export const hudsonLength = 920
export const routeLength = 6640 + approachLength + hudsonLength
export const harborStart = 1050
export const libertyAt = 1360
export const bridgeAt = 1860
export const harborEnd = 2225
export const downtownAt = 2520
const extension = approachLength + hudsonLength
export const junctions = [
  { at: 490, number: '14', name: 'Newark', loop: false },
  { at: extension + 1986, number: '53', name: 'Wayne', loop: true },
  { at: extension + 2770, number: '47', name: 'Parsippany', loop: false },
  { at: extension + 3615, number: '39', name: 'Denville', loop: true },
  { at: extension + 4450, number: '34', name: 'Dover', loop: false },
  { at: extension + 5190, number: '28', name: 'Lake Hopatcong', loop: false },
  { at: extension + 6080, number: '19', name: 'Hackettstown', loop: true },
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
