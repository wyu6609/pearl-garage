import * as T from 'three'
import { casting, installation, lightSpill, stage } from './trailRoof.js'

const powder = 0x292d34, black = 0x111418, edge = 0x454b54
const zinc = 0xadb4be, red = 0xe11e25
const sides = [-1, 1]
const label = s => s > 0 ? 'Left' : 'Right'

// All stations in millimetres about the centre of the lower tube.
// Bend the centreline through tangent arcs, leaving the straight runs straight.
function tube(radius, points, rounding = 0) {
  const path = new T.CurvePath()
  let last = new T.Vector3(...points[0])
  for (let i = 1; i < points.length; i++) {
    const at = new T.Vector3(...points[i])
    if (!rounding || i === points.length - 1) {
      path.add(new T.LineCurve3(last, at))
      last = at
    } else {
      const trim = v => v.sub(at).normalize().multiplyScalar(rounding).add(at)
      const incoming = trim(last.clone()), outgoing = trim(new T.Vector3(...points[i + 1]))
      path.add(new T.LineCurve3(last, incoming))
      path.add(new T.QuadraticBezierCurve3(incoming, at, outgoing))
      last = outgoing
    }
  }
  return new T.TubeGeometry(path, rounding ? 84 : 1, radius, 16, false)
}

function frame({ add, pin, box }) {
  // The rise leaves the illuminated face of the stock plate exposed.
  add(powder, tube(27, [
    [210, 82, -854], [66, 35, -684], [0, 0, -528],
    [0, 0, 528], [66, 35, 684], [210, 82, 854],
  ], 49))
  add(powder, tube(22, [
    [0, 0, -513], [33, 270, -371], [33, 270, 371], [0, 0, 513],
  ], 66))
  for (const s of sides) {
    const end = new T.Vector3(210, 82, s * 854)
    const axis = new T.Vector3(144, 47, s * 170).normalize()
    const plug = new T.CylinderGeometry(27.8, 27.8, 9, 20)
    plug.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis))
    add(black, plug, ...end.toArray())
    // Tie each wing back to the frame through a second, lower rail.
    add(powder, tube(15, [[84, -26, s * 315], [84, -26, s * 635], [137, 58, s * 766]], 36))
    box(powder, 46, -14, s * 315, 94, 54, 13, 3)
    box(edge, 81, -14, s * 315, 15, 79, 66, 3)
    // Welded recovery eyes and gussets, each with a reinforced pin bore.
    box(powder, -20, -16, s * 425, 74, 59, 19, 8)
    pin(edge, -48, -27, s * 425, 18, 23, 'z', 16)
    for (const d of sides) box(edge, -21, -12, s * 425 + d * 11, 10, 43, 4, 1, 0.3)
    box(powder, 33, 248, s * 288, 41, 10, 90, 3)
  }
}

function skid({ add, pin }) {
  // Cut real vents into the raked plate and return the bottom flange rearward.
  const face = new T.Shape([
    [-374, 0], [374, 0], [324, -102], [306, -112],
    [-306, -112], [-324, -102],
  ].map(([x, y]) => new T.Vector2(x, y)))
  for (let i = -3; i <= 3; i++) {
    const slot = new T.Path()
    slot.absarc(i * 82 + 23, -56, 10, -Math.PI / 2, Math.PI / 2)
    slot.absarc(i * 82 - 23, -56, 10, Math.PI / 2, Math.PI * 1.5)
    face.holes.push(slot)
  }
  const plate = new T.ExtrudeGeometry(face, {
    depth: 4, bevelSize: 1, bevelThickness: 1, bevelSegments: 1, curveSegments: 2,
  })
  add(0x383d45, plate.rotateY(-Math.PI / 2).rotateZ(0.72), 4, -25, 0)
  add(powder, new T.BoxGeometry(45, 5, 612), 98, -108, 0)
  for (const s of sides) {
    pin(zinc, 11, -37, s * 319, 6.5, 12, 'x', 6)
    pin(zinc, 60, -93, s * 274, 6.5, 12, 'x', 6)
  }
}

function shackle({ add, pin }, side) {
  const bow = new T.CatmullRomCurve3([
    [0, 0, -19], [-6, -23, -20], [-12, -51, -30], [-15, -72, -24],
    [-16, -82, 0], [-15, -72, 24], [-12, -51, 30], [-6, -23, 20], [0, 0, 19],
  ].map(p => new T.Vector3(...p)))
  add(red, new T.TubeGeometry(bow, 32, 8.5, 12))
  for (const s of sides) pin(red, 0, 0, s * 19, 15, 14, 'z', 16)
  pin(black, 0, 0, 0, 9, 68, 'z', 16)
  pin(zinc, 0, 0, side * 29, 11, 5, 'z', 6)
  pin(red, 0, 0, -side * 33, 12, 12, 'z', 12)
  add(zinc, new T.TorusGeometry(8, 1.6, 6, 16), -7, 0, side * 34)
}

function pod({ box, pin }) {
  box(black, 2, 0, 0, 69, 66, 127, 8)
  for (let z = -50; z <= 50; z += 10) box(edge, 38, 0, z, 15, 51, 4)
  box(powder, -29, 0, 0, 20, 64, 130, 7)
  box(black, -39, 0, 0, 5, 52, 115, 4)
  box(edge, 0, 70, 0, 33, 5, 90, 2)
  pin(zinc, 0, 80, 0, 7, 21, 'y', 6)
  for (const s of sides) {
    box(powder, 0, 35, 67 * s, 28, 76, 5, 2)
    box(powder, 0, 70, 54 * s, 28, 5, 25)
    pin(zinc, 0, 3, s * 71, 8, 8, 'z', 6)
    for (const d of sides) pin(zinc, -39, 23 * d, 60 * s, 2.6, 3, 'x', 6)
  }
}
function optics({ pin }) {
  for (const y of [-11.5, 11.5]) {
    for (let i = -2; i <= 2; i++) {
      pin(0x748596, -41, y, i * 22, 10.5, 2, 'x', 12)
      pin(0xc6d2df, -42, y, i * 22, 8, 2, 'x', 12)
      pin(0xf5f5e7, -43, y, i * 22, 4, 1.5, 'x', 8)
    }
  }
}

export function makeBullGuard() {
  const root = new T.Group()
  root.name = 'Bull guard'
  const motions = [], lamps = []
  const center = [-2.414, 0.375, 0]
  function piece(name, offset, build) {
    return casting(name, tools => {
      tools.part(name, ...offset)
      build(tools)
    }, 0.31, 'trailGuard')
  }
  function fit(mesh, from, to, seat, travel, tilt) {
    motions.push(stage(root, mesh, from, to, seat, travel, tilt))
  }
  for (const s of sides) {
    const mount = piece(label(s) + ' guard bracket', [-1.88, 0.03, s * 0.22], ({ box, pin }) => {
      // Rails land inboard of the Sport splitter stays.
      box(powder, 159, -18, 0, 130, 45, 36, 4)
      box(edge, 95, -14, 0, 12, 79, 66, 3)
      box(powder, 216, -19, 0, 16, 72, 58, 3)
      for (const y of [-41, 7]) pin(zinc, 206, y, 0, 7, 7, 'x', 6)
    })
    fit(mount, 0, 0.18, [center[0], center[1], s * 0.315], [-0.23, -0.078, 0])
  }
  fit(piece('Tubular bumper guard', [-2.27, 0.035, 0], frame),
    0.15, 0.46, center, [-0.48, -0.07, 0], [0, 0, 0.09])
  for (const s of sides) {
    const hardware = piece(label(s) + ' flange bolts', [-2.13, -0.06, s * 0.28], ({ pin }) => {
      for (const z of [-22, 22]) for (const y of [-38, 10]) {
        pin(black, 87, y, z, 4.5, 44, 'x', 12)
        pin(zinc, 72, y, z, 9, 4, 'x', 12)
        pin(edge, 66, y, z, 8, 10, 'x', 6)
        pin(zinc, 103, y, z, 8, 6, 'x', 6)
      }
    })
    fit(hardware, 0.42, 0.54, [center[0], center[1], s * 0.315], [-0.16, 0, 0])
    const eye = piece(label(s) + ' red bow shackle', [-2.52, -0.16, s * 0.155],
      tools => shackle(tools, s))
    fit(eye, 0.58, 0.75, [-2.462, 0.348, s * 0.425], [-0.21, -0.055, s * 0.05], [0, 0, -0.7])
    const housing = piece(label(s) + ' guard lamp', [-2.48, 0.18, s * 0.11], pod)
    const lens = piece(label(s) + ' guard LED array', [-2.62, 0.18, s * 0.11], optics)
    lens.material.emissive.setHex(0xd3ebff)
    lens.material.roughness = 0.16
    const glow = lightSpill()
    housing.add(lens, glow)
    lamps.push({ lens, glow })
    fit(housing, 0.7, 0.89, [-2.381, 0.542, s * 0.288], [-0.25, -0.04, 0], [0, 0, -0.15])
  }
  fit(piece('Vented skid plate', [-2.24, -0.24, 0], skid),
    0.48, 0.65, center, [-0.16, -0.102, 0], [0, 0, -0.22])
  return installation(root, (progress, lit) => {
    for (const move of motions) move(progress)
    const power = lit ? T.MathUtils.smoothstep(progress, 0.91, 1) : 0
    for (const { lens, glow } of lamps) {
      lens.material.emissiveIntensity = 2.4 * power
      glow.visible = power > 0
      glow.material.uniforms.power.value = power * 0.83
    }
  })
}
