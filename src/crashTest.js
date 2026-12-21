// Metres, seconds and m/s. The lab is a separate run, never a continuation
// of crash damage or velocity on the practice course.
export const labEntry = { x: -25, z: 12 }
export const labApproach = { x: labEntry.x + 11, z: labEntry.z }
export const garageWalls = [
  ...[-3.6, 3.6].map((offset) => ({
    x: labEntry.x - 4,
    z: labEntry.z + offset,
    length: 8,
    width: 0.8,
    yaw: 0,
  })),
  { x: labEntry.x - 7.75, z: labEntry.z, length: 0.5, width: 6.4, yaw: 0 },
]

export function enteringLab(car) {
  const dx = car.x - labEntry.x
  return (
    !car.parking &&
    car.speed > 0 &&
    Math.cos(car.yaw) > 0.4 &&
    dx <= 3.4 &&
    dx > -4 &&
    Math.abs(car.z - labEntry.z) <= 2.7
  )
}

export const towStart = 34
export const nose = 2.31
const velocity = 35 * 0.44704
const launchTime = (2 * (towStart - nose)) / velocity
export const contactTime = 3 + launchTime
export const maxCrush = 0.61
const pulse = (2 * maxCrush) / velocity
const finish = contactTime + 6.72

export function crushAtContact(time) {
  const t = Math.max(0, Math.min(time, pulse))
  return velocity * 0.5 * (t + (pulse * Math.sin((Math.PI * t) / pulse)) / Math.PI)
}

export function createCrashTest(run) {
  const test = { run, elapsed: 0, shot: 'auto' }
  advanceCrashTest(test, 0)
  return test
}

// Evaluate the full motion from one playhead. Playback slows on first
// contact and never advances the dummy or fragments on a different clock.
export function advanceCrashTest(test, dt) {
  test.elapsed = Math.min(finish, test.elapsed + dt)
  const t = test.elapsed - contactTime
  test.count = Math.max(0, 3 - Math.floor(test.elapsed))
  test.phase = test.count
    ? 'countdown'
    : t < 0
      ? 'launch'
      : test.elapsed < finish
        ? 'impact'
        : 'result'
  test.rate = t < 0 ? 1 : t < 3.6 ? 0.05 : t < 6 ? 0.25 : 1
  test.impactTime = t < 0 ? t : t < 3.6 ? t / 20 : t < 6 ? 0.18 + (t - 3.6) / 4 : 0.78 + (t - 6)
  if (t < 0) {
    const travel = Math.max(0, test.elapsed - 3)
    test.speed = (velocity * travel) / launchTime
    test.x = towStart - 0.5 * test.speed * travel
    test.crush = 0
    return
  }
  const time = test.impactTime
  if (time < pulse) {
    // Integrated raised-cosine speed pulse. The nose shortens exactly as
    // far as the cabin moves until the vehicle reaches zero velocity.
    const angle = (Math.PI * time) / pulse
    test.speed = velocity * 0.5 * (1 + Math.cos(angle))
    test.crush = crushAtContact(time)
    test.x = nose - test.crush
  } else {
    const u = Math.min(1, (time - pulse) / 0.68)
    test.x = nose - maxCrush + 0.35 * u * u * (3 - 2 * u)
    test.crush = Math.max(nose - test.x, maxCrush - 0.048 * (1 - Math.exp(-24 * u)))
    test.speed = (-0.35 * 6 * u * (1 - u)) / 0.68
  }
}
