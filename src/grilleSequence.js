import { ease } from './rack.js'

// A shared clock keeps each spring tab, connector latch and sound aligned
// even when the sequence reverses with a connector still in hand.
export const snapAt = i => 0.128 + 0.049 * i
export const plugAt = i => 0.538 + 0.058 * i
export const grilleHood = p => ease(p, 0.005, 0.106) * (1 - ease(p, 0.863, 0.967))

const face = [0.08, 0.092, -2.24, 0.874, 0, 0.93, 0.4, 1]
const bay = [0.055, 1.18, -2.075, 1.041, 0, 1.31, 0.67, 1]
// Look straight down through the service gap between the fascia and
// radiator support while the two pairs of plugs latch together.
const plugs = z => [0.012, 1.535, -2.116, 0.957, z, 0.45, 0.227, 1]
const power = [0.23, 1.305, -1.999, 0.973, 0.46, 0.429, 0.311, 1]
const start = 0.62, seconds = 6.9
const at = p => start + p * seconds
const four = [0, 1, 2, 3]

export const grilleTrack = {
  start, seconds, duration: at(1) + 0.73, angle: 0.29,
  shots: [
    [start, [0.26, 0.23, -2.01, 1.08, 0, 2.03, 1.33, 1]],
    [at(0.105), face], [at(0.28), face],
    [at(0.375), bay], [at(0.459), bay],
    [at(0.522), plugs(-0.235)], [at(0.596), plugs(-0.235)],
    [at(0.65), plugs(0.235)], [at(0.718), plugs(0.235)],
    [at(0.772), power], [at(0.813), power],
    [at(0.867), bay], [at(0.964), face], [at(1.013), face],
  ],
  cues: [
    [at(0.018), 'lock'],
    ...four.map(i => [at(snapAt(i)), 'clip']),
    [at(0.342), 'clip'],
    ...four.map(i => [at(plugAt(i)), 'lock']),
    [at(0.78), 'clip'], [at(0.809), 'clip'],
    [at(0.864), 'clip'], [at(0.956), 'lock'], [at(0.97), 'power'],
  ],
}

export function grilleCaption(p, installing, lit) {
  if (p < 0.068) return installing ? 'Opening the hood' : 'Closing the hood'
  if (p < 0.286) return installing ? 'Clipping in four amber LEDs' : 'Removing the LEDs and leads'
  if (p < 0.4) return installing ? 'Unclipping the grille cover' : 'Refitting the grille cover'
  if (p < 0.485) return installing ? 'Routing the Y-harness' : 'Lifting out the Y-harness'
  if (p < 0.725) {
    const plug = four.find(i => p < plugAt(i) + 0.005) ?? 3
    return (installing ? 'Connecting' : 'Unplugging') + ' lamp ' + (plug + 1) + ' of 4'
  }
  if (p < 0.817) return installing ? 'Connecting parking light leads' : 'Disconnecting parking light leads'
  if (p < 0.87) return installing ? 'Refitting the grille cover' : 'Unclipping the grille cover'
  if (p < 0.961) return installing ? 'Closing the hood' : 'Opening the hood'
  if (!lit) return 'Grille lights off'
  return installing ? 'Amber grille lights on' : 'Switching off the grille lights'
}
