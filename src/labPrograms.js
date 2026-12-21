// Only the two impact rigs use a variable launch speed. Each other test
// has its own measured quantity and a small set of repeatable conditions.
function variant(id, name, speeds, defaultMph = speeds[0]) {
  return { id, name, speeds, defaultMph }
}

export const programs = [
  {
    id: 'rollover',
    group: 'structure',
    name: 'Rollover',
    description: 'Watch the inside wheels as Pearl reverses direction in a fishhook maneuver.',
    variants: [variant('fishhook', 'Fishhook', [35, 40, 45, 50], 50)],
  },
  {
    id: 'roof',
    group: 'structure',
    name: 'Roof strength',
    description: 'An angled press loads the roof rail through 127 mm of travel.',
    variants: [variant('press', 'Roof press', [0])],
  },
  {
    id: 'restraint',
    group: 'avoidance',
    name: 'Head restraints',
    description: 'Compare head support during the same rear impact with two headrest gaps.',
    variants: [variant('normal', 'Normal · 40 mm', [10]), variant('wide', 'Wide · 85 mm', [10])],
  },
  {
    id: 'front',
    group: 'avoidance',
    name: 'Front AEB',
    description: 'Test automatic braking against a stopped car or a crossing pedestrian dummy.',
    variants: [
      variant('vehicle', 'Vehicle', [31, 37, 43], 37),
      variant('pedestrian', 'Pedestrian', [12, 25], 25),
    ],
  },
  {
    id: 'rear',
    group: 'avoidance',
    name: 'Rear AEB',
    description: 'Reverse toward a post or crossing car to test alerts and automatic braking.',
    variants: [variant('obstacle', 'Bollard', [4]), variant('crossing', 'Cross traffic', [4])],
  },
  {
    id: 'night',
    group: 'avoidance',
    name: 'Lights & ADAS',
    description: 'Compare beams and glare, then watch lane, blind spot and collision alerts.',
    variants: [variant('low', 'Low beams', [40]), variant('high', 'High beams', [40])],
  },
]

export function programSettings(program, variant, mph) {
  const spec = programs.find((entry) => entry.id === program)
  if (!spec) return null
  const option = spec.variants.find((entry) => entry.id === variant) ?? spec.variants[0]
  return {
    program,
    variant: option.id,
    mph: option.speeds.includes(mph) ? mph : option.defaultMph,
  }
}
