import { Color } from 'three'
import { ORIGINAL_PAINT, normalizePaint } from '../paint.js'

// The sRGB picker describes the base pigment. Keep the studio highlights,
// vertex shading and panel normals in the renderer. Only change uniforms.
const pearl = new Color(ORIGINAL_PAINT)
export function makeBodyPaint(body, invalidateReflections) {
  const originals = new Map()
  body.traverse(({ material }) => {
    if (material?.name !== 'pearl-paint' || originals.has(material)) return
    originals.set(material, {
      color: material.color.clone(),
      roughness: material.roughness,
      metalness: material.metalness,
    })
  })

  // Inspection-only stampings carry their factory shading in vertex
  // colors. A shared multiplier repaints them even in a cached inspection.
  const tint = new Color()
  let chosen = ORIGINAL_PAINT
  let applied = ORIGINAL_PAINT
  let testing = false
  function apply() {
    const hex = testing ? ORIGINAL_PAINT : chosen
    if (hex === applied) return
    applied = hex
    const stock = hex === ORIGINAL_PAINT
    const pigment = new Color(hex)
    tint.setRGB(pigment.r / pearl.r, pigment.g / pearl.g, pigment.b / pearl.b)
    for (const [material, original] of originals) {
      if (original.color.equals(pearl)) {
        material.color.copy(pigment)
        material.roughness = stock ? original.roughness : 0.175
        material.metalness = stock ? original.metalness : 0.24
      } else {
        // Retain the shaded, less reflective recess below the hatch brow.
        material.color.copy(original.color).multiply(tint)
      }
    }
    invalidateReflections()
  }
  return {
    tint,
    setPaint(hex) {
      chosen = normalizePaint(hex)
      apply()
    },
    setTesting(active) {
      testing = active
      apply()
    },
  }
}
