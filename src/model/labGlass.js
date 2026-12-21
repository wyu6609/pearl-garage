import * as T from 'three'
import { severeImpact } from '../sideMotion.js'

// Hairline cracks branch out from the compressed lower seam. The sheet
// stays on the car and follows the same folds as the laminated windscreen.
function fractureMap(side, severity) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  let seed = 23817
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const jitter = () => random() - 0.5
  function trace(x, y, angle, length, width, branch) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    let fork
    for (let i = 0; i < length; i += 12) {
      const a = angle + jitter() * 0.68
      x += 12 * Math.cos(a)
      y += 12 * Math.sin(a)
      ctx.lineTo(x, y)
      if (branch && i < length * 0.58 && random() < 0.21)
        fork = [x, y, a + (random() < 0.5 ? 0.68 : -0.73)]
    }
    ctx.lineWidth = width + 1.6
    ctx.strokeStyle = '#16212c6a'
    ctx.stroke()
    ctx.lineWidth = width
    ctx.strokeStyle = '#e2f4ffdf'
    ctx.stroke()
    if (fork) trace(...fork, length * 0.34, width * 0.64, false)
  }
  function fan(x, y, size) {
    const haze = ctx.createRadialGradient(x, y, 0, x, y, size * 0.6)
    haze.addColorStop(0, '#e6f6fff2')
    haze.addColorStop(0.21, '#c3daee73')
    haze.addColorStop(1, '#a2c1dc00')
    ctx.fillStyle = haze
    ctx.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 27; i++)
      trace(
        x,
        y,
        ((i + jitter()) * Math.PI * 2) / 27,
        size * (0.22 + random()),
        1 + random() * 1.65,
        true,
      )
    for (let i = 0; i < 72; i++) {
      const a = random() * Math.PI * 2
      const r = random() * size * 0.41
      trace(x + r * Math.cos(a), y + r * Math.sin(a), a + 1.8, r * 0.43, 1, false)
    }
  }
  fan(side ? 512 + 448 * side : 247, 422, 164 + severity * 247)
  if (!side) fan(803, 389, 145 + severity * 177)
  if (severity > 0.42) fan(side ? 512 + 352 * side : 462, 68, 196 * severity)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Add the overlay only after the impact meshes are prepared. Use UVs from
// the undeformed glass so the crack pattern cannot slide as the pillars fold.
export function labGlass(parts, side, mph, makeMap = fractureMap) {
  const pane = parts.find((part) => part.material?.name === 'windshield')
  const threshold = side ? 68 : 32
  if (!pane || mph <= threshold) return
  const geometry = pane.geometry.clone()
  const p = geometry.attributes.position
  const uv = new T.BufferAttribute(new Float32Array(2 * p.count), 2)
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, (p.getZ(i) - min.z) / (max.z - min.z), (p.getY(i) - min.y) / (max.y - min.y))
  geometry.setAttribute('uv', uv)
  const map = makeMap(side, severeImpact(mph))
  const material = new T.MeshBasicMaterial({
    map,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  material.forceSinglePass = true
  const cracks = new T.Mesh(geometry, material)
  cracks.name = 'Windscreen fractures'
  cracks.renderOrder = pane.renderOrder + 1
  cracks.morphTargetInfluences = pane.morphTargetInfluences
  cracks.visible = false
  pane.add(cracks)
  const strength = 0.82 * T.MathUtils.smoothstep(mph, threshold, threshold + 49)
  return {
    update(test) {
      const shift = side ? test.intrusion : test.crush
      const onset = side ? 0.28 : 0.42
      material.opacity = strength * T.MathUtils.smoothstep(shift, onset, onset + 0.18)
      cracks.visible = material.opacity > 0
    },
    dispose() {
      cracks.removeFromParent()
      map.dispose()
      material.dispose()
      geometry.dispose()
    },
  }
}
