import * as T from 'three'
import { sideMotion, sideProfile } from '../sideMotion.js'

// A strip per tire, sampled in fixed lab coordinates. Draw only the
// segments already traversed, so a replay needs no accumulated history.
export function makeSideTracks(wheels, side, mph) {
  const positions = [],
    colors = [],
    index = []
  const hz = 72
  const width = [-0.092, -0.062, 0.011, 0.025, 0.071, 0.093]
  const weights = [0, 1, 0.83, 0.49, 1, 0]
  const segments = Math.ceil(sideProfile(mph).stopTime * hz)
  const stride = wheels.children.length * width.length
  const perStep = 6 * (width.length - 1) * wheels.children.length
  for (let tick = 0; tick <= segments; tick++) {
    const { shift, yaw, lateralSpeed } = sideMotion(tick / hz, side, mph)
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    for (const {
      position: { x, z },
    } of wheels.children) {
      const dark = T.MathUtils.smoothstep(lateralSpeed, 0.15, 4) * (0.26 - 0.082 * side * z)
      const noise = 0.84 + 0.16 * Math.sin(tick * 72.7 + x * 41 + z * 7)
      for (let i = 0; i < width.length; i++) {
        const v = positions.length / 3
        positions.push(
          c * (x + width[i]) + s * z,
          0.009,
          -side * shift + c * z - s * (x + width[i]),
        )
        colors.push(0.009, 0.011, 0.015, dark * noise * weights[i])
        if (tick && i) index.push(v - stride - 1, v - 1, v, v - stride - 1, v, v - stride)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  geometry.setIndex(index)
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
  })
  material.forceSinglePass = true
  const root = new T.Mesh(geometry, material)
  root.name = 'Lateral tire marks'
  root.layers.set(1)
  return {
    root,
    update(test) {
      const samples = T.MathUtils.clamp(Math.floor(test.impactTime * hz), 0, segments)
      geometry.setDrawRange(0, samples * perStep)
      root.position.z = side * test.shift
    },
    dispose() {
      root.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}
