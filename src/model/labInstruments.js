import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { frontalOffsets } from './crushPanels.js'

const black = 0x101721,
  graphite = 0x283444,
  alloy = 0xb2c0c7,
  steel = 0x617689
const amber = 0xffac16,
  red = 0xf45016,
  white = 0xf7f5df
const halfPi = Math.PI / 2
// Same order and collar colours as the floor, front seat, rear seat and
// camera leads in labLoom.
const channels = [0x97d955, 0xffb819, 0xff732b, 0x12cce8]

// Model in millimetres. Batch rigid hardware and lamps separately so that
// even with all the channels and fasteners the rig adds only six draws.
function batch(parent, material, parts, layer = 0) {
  const shapes = []
  function append(g, color, x, y, z, pitch) {
    if (pitch) g.rotateZ(pitch)
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    const c = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    shapes.push(g)
  }
  function block(color, x, y, z, w, h, d, r = 0, pitch = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    append(g, color, x, y, z, pitch)
  }
  function round(color, x, y, z, r, h, axis = 'x', pitch = 0, n = 16) {
    const g = new T.CylinderGeometry(r, r, h, n)
    if (axis === 'z') g.rotateX(halfPi)
    if (axis === 'x') g.rotateZ(-halfPi)
    append(g, color, x, y, z, pitch)
  }
  parts(block, round)
  const mesh = new T.Mesh(mergeGeometries(shapes).scale(0.001, 0.001, 0.001), material)
  mesh.name = parent.name + (material.isMeshBasicMaterial ? ' lamps' : ' housing')
  mesh.layers.set(layer)
  parent.add(mesh)
}

function cameraPod(rear, housing, lamps) {
  const pod = new T.Group()
  pod.name = rear ? 'Lab camera R' : 'Lab camera F'
  pod.userData.labSection = rear ? 1 : 0
  const layer = rear ? 3 : 2
  const side = rear ? -1 : 1
  const pitch = rear ? -0.224 : -0.32
  const c = Math.cos(pitch),
    s = Math.sin(pitch)
  pod.position.set(rear ? 0.075 : -0.6, rear ? 1.375 : 1.355, 0)
  batch(
    pod,
    housing,
    (block, round) => {
      if (rear) {
        // Cantilever from the fixed header behind the moonroof opening.
        block(graphite, 405, 234, 0, 78, 15, 94, 4)
        block(steel, 210, 219, 0, 414, 13, 28, 3)
        block(black, 2, 125, 0, 16, 202, 23, 2)
        block(steel, 59, 165, 0, 150, 11, 13, 2, Math.PI / 4)
        for (const sign of [-1, 1]) round(alloy, 405, 226, sign * 33, 6, 5, 'y', 0, 6)
      } else {
        // Clamp to the windshield side of the rear-view mirror.
        block(graphite, 42, 72, 0, 16, 31, 48, 3)
        block(steel, 24, 51, 0, 57, 13, 24, 2, 0.84)
      }
      round(black, 6, 26, 0, 11, 58, 'z')
      for (const sign of [-1, 1]) round(alloy, 6, 26, sign * 30, 6, 4, 'z', 0, 6)
      block(amber, 0, 0, 0, 65, 56, 74, 5, pitch)
      block(graphite, -29 * c, -29 * s, 0, 13, 54, 73, 4, pitch)
      block(black, 31 * c, 31 * s, 0, 7, 55, 71, 3, pitch)
      for (const sign of [-1, 1]) {
        for (let i = -2; i <= 2; i++)
          block(graphite, -i * 5 * s, i * 5 * c, sign * 37, 35, 2, 2, 0, pitch)
        for (const x of [-18, 21])
          for (const y of [-18, 18])
            round(steel, x * c - y * s, x * s + y * c, sign * 37, 2, 2, 'z', 0, 6)
      }
      // Lateral sync jack, focus collar, filter ring and recessed coated lens.
      round(steel, 0, 0, side * 41, 10, 8, 'z', 0, 6)
      round(black, 0, 0, side * 50, 7, 10, 'z')
      const ring = (color, x, r, w) => round(color, x * c, x * s, 0, r, w, 'x', pitch, 24)
      ring(steel, 38, 23, 8)
      ring(black, 51, 21, 20)
      for (let x = 45; x < 59; x += 4) ring(graphite, x, 22, 2)
      ring(amber, 62, 21, 3)
      ring(black, 72, 22, 18)
      ring(steel, 82, 22, 2)
      ring(black, 84, 20, 3)
      ring(0x165486, 86, 16, 2)
      ring(0x0c2139, 88, 11, 2)
      round(0x77caed, 89 * c - 6 * s, 89 * s + 6 * c, 5, 3, 1, 'x', pitch)
    },
    layer,
  )
  batch(
    pod,
    lamps,
    (block, round) => {
      round(0xff3a23, 34 * c - 19 * s, 34 * s + 19 * c, -27, 3, 3, 'x', pitch)
      block(0x6bffab, -35 * c, -35 * s, 0, 2, 6, 17, 0, pitch)
    },
    layer,
  )
  return pod
}

function dataRecorder(housing, lamps) {
  const rack = new T.Group()
  rack.name = 'Lab data recorder'
  rack.userData.labSection = 1
  rack.position.set(1.68, 0.75, 0)
  batch(rack, housing, (block, round) => {
    // Floor plate, four isolation mounts, rails and a shock-protected case.
    block(steel, 0, 7, 0, 380, 14, 716, 6)
    for (const sign of [-1, 1])
      for (const end of [-1, 1]) {
        round(alloy, end * 172, 18, sign * 340, 9, 8, 'y', 0, 6)
        round(black, end * 132, 31, sign * 286, 25, 34, 'y')
        round(alloy, end * 132, 46, sign * 286, 26, 6, 'y')
        block(graphite, end * 151, 267, sign * 328, 32, 432, 29, 4)
      }
    block(amber, 0, 262, 0, 310, 427, 654, 14)
    block(graphite, 0, 58, 0, 341, 20, 697, 5)
    block(steel, 0, 479, 0, 341, 16, 697, 5)
    block(black, 153, 267, 0, 18, 392, 599, 5)
    for (const side of [-1, 1]) {
      // Four input plugs per bank. Their exposed faces meet the cable loom.
      block(black, 0, 360, side * 329, 268, 73, 14, 5)
      for (let i = 0; i < 4; i++) {
        const x = -110 + i * 65
        round(alloy, x, 360, side * 342, 22, 12, 'z', 0, 6)
        round(black, x, 360, side * 355, 17, 15, 'z')
        round(channels[i], x, 360, side * 366, 17, 7, 'z')
        round(graphite, x, 360, side * 377, 14, 16, 'z')
      }
      for (let y = 126; y < 290; y += 18) block(graphite, 0, y, side * 327, 171, 7, 4)
      // Tension webbing crosses the lid and hooks onto the floor plate.
      const z = side * 250
      for (const x of [-1, 1]) block(red, x * 174, 251, z, 8, 476, 39, 3)
      block(red, 0, 491, z, 356, 8, 39, 3)
      block(alloy, 180, 297, z, 13, 73, 51, 4)
      block(graphite, 186, 302, z, 6, 47, 36, 2)
      block(amber, 188, 289, z, 4, 13, 29)
      for (const y of [101, 436]) round(alloy, 174, y, side * 304, 9, 15)
      block(black, 181, 268, side * 304, 15, 341, 17, 5)
    }
    // Rear service faces with removable channel cards, heat sinks and latches.
    for (let i = 0; i < 4; i++) {
      const y = 125 + i * 92
      block(i === 3 ? steel : graphite, 164, y, 0, 11, 84, 439, 3)
      block(channels[i], 170, y, -201, 3, 65, 12)
      block(black, 170, y, 133, 4, 51, 108, 2)
      for (let k = 0; k < 6; k++) {
        const z = -167 + 41 * k
        round(alloy, 171, y, z, 15, 6)
        round(black, 175, y, z, 12, 5)
        round(steel, 178, y, z, 5, 2)
      }
      for (let k = 0; k <= i; k++) block(white, 173, y - 27, 88 + 17 * k, 3, 5, 12)
    }
    for (let z = -174; z <= 174; z += 12) block(graphite, 0, 490, z, 230, 6, 7)
  })
  batch(rack, lamps, (block, round) => {
    for (let i = 0; i < 4; i++) {
      const y = 125 + i * 92
      for (let k = 0; k < 4; k++) block(k === 3 ? amber : 0x66ffaf, 173, y, 103 + k * 19, 3, 18, 11)
      for (const side of [-1, 1]) round(0x66ffaf, -110 + i * 65, 413, side * 328, 5, 5, 'z')
    }
  })
  return rack
}

export function makeLabInstruments() {
  const root = new T.Group()
  root.name = 'Lab instrumentation'
  const housing = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.28,
  })
  const lamps = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const front = cameraPod(false, housing, lamps)
  const rack = dataRecorder(housing, lamps)
  root.add(front, cameraPod(true, housing, lamps), rack)
  return {
    root,
    update(test, reduced) {
      // Match the front mount and rear recorder leads as the shell shortens.
      const buckle = test.program || test.side ? 0 : frontalOffsets(test.crush).buckle
      front.position.x = -0.6 + 0.24 * buckle
      rack.position.set(1.68 - 0.135 * buckle, 0.75 + 0.024 * buckle, 0)
      // Use playback time so pausing and seeking reproduce the same exposure.
      const live = !reduced && test.phase !== 'ready' && test.phase !== 'result'
      lamps.color.setScalar(live ? 0.77 + 0.23 * Math.cos(7 * (test.elapsed ?? 0)) : 1)
    },
    dispose() {
      root.removeFromParent()
      root.traverse((part) => part.geometry?.dispose())
      housing.dispose()
      lamps.dispose()
    },
  }
}
