// Distances along the westbound lanes, in metres. A compressed regional loop
// links the waterfront, the city streets and the highway.
export const laneWidth = 3.66
export const highwayLimitMph = 60
// The new waterfront approach precedes the existing signed exit. Stations
// on the avenue stay relative to that exit, highway fixtures use lap metres.
export const approachLength = 7400
export const harborStart = 1050
export const libertyAt = 1360
export const narrowsAt = 1480
export const narrowsEnd = narrowsAt + 910
export const coneyAt = 2800
export const parkwayAt = coneyAt + 800
export const bridgeAt = 6460
export const harborEnd = bridgeAt + 365
export const downtownAt = 7120

export const cityAt = 436
export const centralAt = cityAt + 400
export const tunnelAt = centralAt + 1250
export const jerseyAt = tunnelAt + 420
export const walkAt = jerseyAt + 450
export const turnAt = walkAt + 1160
export const suburbsAt = turnAt + 1000
export const onRampAt = suburbsAt + 400
export const exitAt = 166
export const mergeAt = cityAt + onRampAt - exitAt
export const hudsonLength = suburbsAt - cityAt - 400
export const shoreAt = 18200
export const portAt = 21200
export const meadowsAt = 24200
export const palisadesAt = 27350
export const routeLength = palisadesAt + 3400 + 330

export function highwayLabel(lap) {
  if (lap < shoreAt - 110) return null
  if (lap < shoreAt + 2450) return lap < shoreAt + 1110 ? 'Sandy Hook' : 'Jersey Shore'
  if (lap < portAt) return 'NJ Turnpike'
  if (lap < portAt + 1100) return 'Port Newark'
  if (lap < portAt + 2300) return 'Newark Airport'
  if (lap < meadowsAt) return 'NJ Turnpike'
  if (lap < meadowsAt + 2450) return 'Meadowlands'
  if (lap < palisadesAt) return 'Fort Lee'
  if (lap > palisadesAt + 1340 && lap < palisadesAt + 1890) return 'G.W. Bridge overlook'
  return lap < palisadesAt + 3400 ? 'Palisades' : null
}

const extension = approachLength + hudsonLength
export const junctions = [
  { at: 490, number: '14', name: 'Newark', loop: false },
  { at: extension + 1986, number: '53', name: 'Wayne', loop: true },
  { at: extension + 2770, number: '47', name: 'Parsippany', loop: false },
  { at: extension + 3615, number: '39', name: 'Denville', loop: true },
  { at: extension + 4450, number: '34', name: 'Dover', loop: false },
  { at: extension + 5190, number: '28', name: 'Lake Hopatcong', loop: false },
  { at: extension + 6080, number: '19', name: 'Hackettstown', loop: true },
  { at: 20920, number: '13A', name: 'Newark Airport', loop: false },
  { at: 23860, number: '16W', name: 'Meadowlands', loop: true },
  { at: 27000, number: '18', name: 'Fort Lee', loop: false },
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
