// The camera cuts follow Pearl's 169-second narration. Each shot has its own
// viewing angles (degrees from the nose, positive toward the driver's side).
export const duration = 169
export const chapters = [
  [0, 'Inside Pearl'], [18, 'Power split'], [38, 'Electric drive'],
  [57, 'All-wheel drive'], [77, 'Suspension'], [95, 'Steering'],
  [112, 'Friction braking'], [130, 'Regenerative braking'], [149, 'City driving'],
]

const ramps = (time, start, length) => {
  const x = Math.max(0, Math.min(1, (time - start) / length))
  return x * x * (3 - 2 * x)
}
const close = (distance, length, delay = 0) => t => distance * (1 - ramps(t, delay, length))
function shot(start, view, title, why, yaw, endYaw, pitch, endPitch, spread = () => 0) {
  return { start, view, title, why, yaw, endYaw, pitch, endPitch, spread }
}
export const shots = [
  shot(0, 'car', 'Inside the RAV4 Hybrid', 'The body lifts away to reveal the engine, electric motors and battery beneath the cabin.',
    36, 76, 10, 25, t => ramps(t, 4.1, 6.1)),
  shot(11.3, 'engine', '2.5 L engine', 'Connecting rods turn the pistons’ up-and-down motion into rotation at the crankshaft.',
    -42, 13, 10, 16, close(.29, 3.2)),
  shot(18, 'shaft', 'Transmission input shaft', 'The splined shaft carries torque from the crankshaft to the planetary carrier.',
    6, 37, 12, 12, t => ramps(t, 0, 2.8)),
  shot(20.8, 'split', 'Power split device', 'The crankshaft turns the carrier. Four planet gears orbit the central sun gear.',
    37, 86, 12, 6, close(.18, 3.4)),
  shot(24.5, 'split', 'Sun gear', 'The sun gear connects to MG1, the smaller of the two front motor-generators.',
    86, 110, 6, 10),
  shot(29.5, 'transaxle', 'Electronic CVT', 'Changing MG1 speed lets the engine change speed while the car holds a steady pace.',
    -35, -77, 21, 17, close(.42, 6, 1)),
  shot(38, 'battery', 'Traction battery', 'The 70 lithium-ion cells under the rear seat store energy for the next launch.',
    -29, 14, 39, 49, close(.62, 5)),
  shot(44, 'ev', 'High-voltage cables', 'The orange cables carry direct current from the pack to the front inverter.',
    57, 72, 37, 32),
  shot(47.1, 'inverter', 'Inverter', 'Power electronics convert the battery’s direct current into alternating current for the motor.',
    40, 83, 44, 32, close(.55, 4)),
  shot(51.5, 'motor', 'Traction motor · MG2', 'A rotating magnetic field turns the rotor and can launch Pearl without starting the engine.',
    47, 77, 24, 14, close(.78, 4)),
  shot(57, 'pedal', 'Accelerator pedal', 'A sensor reads pedal travel so the hybrid controller knows how much torque to request.',
    136, 153, 13, 18),
  shot(59.75, 'awd', 'Hybrid drive', 'The engine and front motor can supply torque together when you ask for more power.',
    78, 64, 34, 42),
  shot(64, 'awd', 'Electronic AWD', 'An electrical connection replaces the long driveshaft between the front and rear axles.',
    64, 91, 42, 69),
  shot(70, 'rearDrive', 'Rear electric drive', 'A separate motor turns the rear wheels through reduction gears when extra traction helps.',
    45, 102, 24, 16, close(.48, 6)),
  shot(77, 'chassis', 'Chassis', 'The suspension lets each wheel move over bumps while keeping the body steadier.',
    119, 76, 28, 22),
  shot(81.5, 'front', 'Front suspension', 'A coil spring surrounds each MacPherson strut. The damper controls the rebound.',
    17, 51, 13, 19, t => .12 * ramps(t, 0, 4)),
  shot(86.5, 'rear', 'Rear suspension', 'Separate springs and dampers leave room for the rear motor between the suspension links.',
    160, 116, 19, 14, t => .16 * ramps(t, 0, 4) * (1 - ramps(t, 5, 3))),
  shot(95, 'steering', 'Steering column', 'Turning the steering wheel sends rotation down the shaft toward the steering rack.',
    -154, -172, 17, 22),
  shot(100, 'steering', 'Universal joints', 'The joints transmit rotation through bends in the column to the pinion gear.',
    -172, -198, 22, 30),
  shot(108, 'steering', 'Rack and pinion', 'The pinion moves the rack sideways. Tie rods turn the front hubs together.',
    -198, -209, 30, 18),
  shot(112, 'hydraulic', 'Brake pedal', 'A travel sensor tells the brake controller how much you want to slow down.',
    137, 112, 23, 33),
  shot(118, 'hydraulic', 'Brake control', 'The controller blends motor resistance with hydraulic braking to meet the request.',
    138, 167, 32, 25, t => .13 * ramps(t, 0, 4)),
  shot(123, 'disc', 'Disc brake', 'Hydraulic pressure squeezes the pads against the spinning disc, turning motion into heat.',
    60, 80, 13, 7, close(.64, 3.2)),
  shot(127, 'generator', 'Motor as generator', 'The wheels can drive MG2 instead, converting some of their motion into electricity.',
    63, 85, 27, 15, t => .45 * ramps(t, 0, 3)),
  shot(130, 'regen', 'Regenerative braking', 'Green pulses trace energy from MG2 through the inverter and back into the battery.',
    89, 58, 44, 32),
  shot(143.5, 'car', 'Pulling away', 'Stored energy powers the motor as the car starts moving again.',
    72, 36, 22, 12, close(1, 4.4)),
  shot(149, 'disc', 'Friction and heat', 'A conventional disc brake sheds energy as heat each time the pads grip the rotor.',
    55, 86, 20, 9, close(.4, 3.5)),
  shot(154, 'regen', 'Recovering energy', 'Frequent city stops give the hybrid more chances to recharge before the next start.',
    73, 52, 32, 39),
  shot(159.5, 'car', 'City fuel economy', '2022 EPA city estimates · 41 mpg for the Hybrid SE and 27 mpg for the gas AWD XLE.',
    58, 31, 13, 16),
]

export function shotAt(seconds) {
  const index = shots.findLastIndex(s => s.start <= seconds)
  const cue = shots[Math.max(0, index)]
  const end = shots[index + 1]?.start ?? duration
  const elapsed = seconds - cue.start
  const t = Math.max(0, Math.min(1, elapsed / (end - cue.start)))
  return {
    cue, index, chapter: chapters.findLastIndex(([start]) => seconds >= start),
    yaw: cue.yaw + (cue.endYaw - cue.yaw) * t,
    pitch: cue.pitch + (cue.endPitch - cue.pitch) * t,
    spread: cue.spread(elapsed),
  }
}

export function parseCaptions(srt) {
  function timestamp(time) {
    const [h, m, s] = time.replace(',', '.').split(':').map(Number)
    return h * 3600 + m * 60 + s
  }
  return srt.trim().replace(/\r/g, '').split(/\n\s*\n/).map(block => {
    const [, timing, ...lines] = block.split('\n')
    const [start, end] = timing.split(' --> ').map(timestamp)
    return { start, end, text: lines.join(' ') }
  })
}
