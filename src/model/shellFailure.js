import * as T from 'three'
import { ruptureAt } from '../rupture.js'

// Post-pulse motion relative to the already deformed, sliding chassis. A
// short peel precedes release. The impulse bleeds off under sliding friction,
// with independent angular travel and a landing on the torn end of each sill.
export function separation(test) {
  const age = test.impactTime - ruptureAt(test)
  if (!(age > 0)) return 0
  const peel = T.MathUtils.smoothstep(age, 0, 0.14)
  const energy = (test.mph ** 2 - 130 ** 2) / (150 ** 2 - 130 ** 2)
  if (test.mph < 145) return 0.08 * energy * peel
  const travel = Math.min(1, age / 0.72)
  return (0.5 + 0.1 * (test.mph - 145)) * travel * (2 - travel)
}

export function sectionMatrix(test, rear) {
  const { side } = test
  const f = separation(test)
  if (!f) return new T.Matrix4()
  const t = test.impactTime - ruptureAt(test)
  const axle = rear ? (side ? 1.345 : 1.225) : side ? -1.345 : -0.215
  const x = side ? (rear ? 1.42 : -1.03) : rear ? 2.16 : 0.075
  const z = side ? side * (rear ? 0.44 : -0.56) : rear ? 0.89 : -0.31
  const yaw = side ? side * (rear ? 0.49 : -0.63) : rear ? -0.39 : 0.105
  const pitch = rear ? 0.214 : side ? -0.115 : -0.19
  const landed = T.MathUtils.smoothstep(t, 0.05, 0.36)
  const rebound = Math.max(0, t - 0.36)
  const settle = landed - 0.29 * Math.abs(Math.sin(22 * rebound)) * Math.exp(-9 * rebound)
  // Rotate about the surviving axle, keeping tire height fixed as the
  // unsupported end pitches down. The small airborne kick obeys gravity.
  const kick = Math.max(0, t * ((rear ? 1.57 : 1.08) - 4.905 * t))
  const transform = new T.Matrix4().makeRotationFromEuler(
    new T.Euler(0, yaw * f, pitch * f * settle, 'YXZ'),
  )
  const pivot = new T.Vector3(axle, 0.36, 0).applyMatrix4(transform)
  transform.setPosition(axle + x * f - pivot.x, 0.36 + kick * f - pivot.y, z * f - pivot.z)
  return transform
}
