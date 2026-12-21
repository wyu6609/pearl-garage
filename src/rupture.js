// Deliberately exaggerated failure case for the highest lab settings.
// Thresholds are animation parameters, not measured material properties.
export const dummyReleaseTime = 0.38

export function ruptureAt({ mph, side, program }) {
  if (program || !(mph > 130)) return Infinity
  return (side ? 0.092 : 0.108) * (150 / mph)
}
