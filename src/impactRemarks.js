// Decoder offsets and durations in seconds within audio/remarks-impact.mp3.
export const impactTrack = 'impact'
const quips = {
  car: [
    [0.08, 2.50, 'Well, there goes my good driver discount.'],
    [2.66, 3.09, 'Please tell me the deductible is simulated, too.'],
    [5.83, 3.82, 'Four witnesses, and all they can tell the adjuster is “meow.”'],
    [9.73, 3.82, 'Oh, good. I was worried my insurance was getting too cheap.'],
  ],
  cone: [
    [13.63, 2.40, 'Tell insurance the cone moved first.'],
    [16.11, 2.01, 'Do I leave a note on the cone?'],
    [18.20, 2.88, 'In my defense, it was only bright orange.'],
    [21.16, 2.48, 'That cone just filed a whiplash claim.'],
  ],
}

// Rotate the two sets independently so a cone can't advance the car lines.
const next = { cone: 0, car: 0 }
export function impactRemark(kind, start) {
  const key = kind === 'cone' ? 'cone' : 'car'
  const [offset, duration, text] = quips[key][next[key]]
  next[key] = (next[key] + 1) % quips[key].length
  return {
    track: impactTrack,
    speaker: 'Driver',
    pan: 0,
    text,
    offset,
    duration,
    start,
    until: start + Math.max(2.7, duration + 0.4),
  }
}
