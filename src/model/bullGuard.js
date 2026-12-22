import * as T from 'three'
import { guardTools, opacity } from './guardTools.js'
import { casting, installation, lightSpill } from './trailRoof.js'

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
    box(powder, 42, -20, s * 315, 88, 35, 11, 3)
    // Welded recovery eyes and gussets, each with a reinforced pin bore.
    box(powder, -20, -16, s * 425, 74, 59, 19, 8)
    pin(edge, -48, -27, s * 425, 18, 23, 'z', 16)
    for (const d of sides) box(edge, -21, -12, s * 425 + d * 11, 10, 43, 4, 1, 0.3)
    box(powder, 33, 248, s * 288, 41, 10, 90, 3)
  }
}

function skid({ add }) {
  // Cut real vents into the raked plate and return the bottom flange rearward.
  const face = new T.Shape([
    [-374, 0], [374, 0], [324, -102], [306, -112],
    [-306, -112], [-324, -102],
  ].map(([x, y]) => new T.Vector2(x, y)))
  for (let i = -3; i <= 3; i++) {
    const slot = new T.Path()
    slot.absarc(i * 82 + 23, -48, 10, -Math.PI / 2, Math.PI / 2)
    slot.absarc(i * 82 - 23, -48, 10, Math.PI / 2, Math.PI * 1.5)
    face.holes.push(slot)
  }
  const plate = new T.ExtrudeGeometry(face, {
    depth: 4, bevelSize: 1, bevelThickness: 1, bevelSegments: 1, curveSegments: 2,
  })
  add(0x383d45, plate.rotateY(-Math.PI / 2).rotateZ(0.35), -15, -25, 0)
  add(powder, new T.BoxGeometry(33, 5, 612), 37, -130, 0)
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

// The two longitudinal tubes pass *under* the lower valance. Stations
// below are local to the main hoop. The forward tabs land on the two
// downward studs, the aft tabs bolt directly to the lower support.
function underframe({ add, box }) {
  for (const s of sides) {
    add(powder, tube(16, [
      [0, 0, s * 315], [44, -12, s * 315],
      [44, -181, s * 315], [458, -181, s * 315],
    ], 33))
    box(edge, 44, -69, s * 315, 24, 78, 41, 4)
    // Tangent tabs hold the skid ahead of the tubes on its entire approach.
    box(powder, 15, -37, s * 315, 44, 7, 24, 2)
    box(powder, 25, -93, s * 305, 25, 7, 23, 2)
    for (const [x, z, h] of [[324, 364, -167], [458, 364, -145]]) {
      box(powder, x, h, s * 330, 44, 8, 48, 2)
      box(edge, x, (h - 181) / 2, s * 315, 33, Math.abs(h + 181), 16, 2)
      add(edge, lug(6.9, 8), x, h, s * z)
    }
  }
  add(powder, tube(13, [[390, -181, -315], [390, -181, 315]]))
}

// Extruded eyes leave a true bore for the stud or bolt shank.
function lug(radius, depth) {
  const shape = new T.Shape()
  shape.absarc(0, 0, 19, 0, Math.PI * 2)
  const hole = new T.Path()
  hole.absarc(0, 0, radius, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return new T.ExtrudeGeometry(shape, { bevelEnabled: false, depth, curveSegments: 10 })
    .translate(0, 0, -depth / 2).rotateX(-Math.PI / 2)
}

function crossbar({ add, box, pin }) {
  add(powder, tube(12, [[0, 0, -419], [0, 0, 419]]))
  for (const s of sides) {
    box(powder, 21, 7, s * 421, 62, 8, 102, 3)
    box(edge, 11, -10, s * 364, 33, 8, 43, 3)
    pin(zinc, 15, -32, s * 364, 5.7, 39, 'y', 12)
    for (let n = 0; n < 13; n++) pin(edge, 15, -50 + 1.55 * n, s * 364, 5.95, 0.55, 'y', 12)
  }
}

function bolt({ add, pin }, length, nut = false) {
  const washer = new T.Shape()
  washer.absarc(0, 0, 14, 0, Math.PI * 2)
  const hole = new T.Path()
  hole.absarc(0, 0, 6.3, 0, Math.PI * 2, true)
  washer.holes.push(hole)
  add(0x88909a, new T.ExtrudeGeometry(washer, {
    depth: 2.3, bevelEnabled: false, curveSegments: 10,
  }).rotateX(Math.PI / 2))
  if (!nut) pin(edge, 0, length / 2 - 3, 0, 5.8, length, 'y', 12)
  pin(zinc, 0, -7.5, 0, 11.1, 10, 'y', 6)
  if (nut) pin(edge, 0, -12.8, 0, 6, 2, 'y', 12)
}

const { smoothstep } = T.MathUtils
const center = [-2.414, 0.375, 0]
const frontStud = -2.09, rearSeat = -1.956

export function makeBullGuard() {
  const root = new T.Group()
  root.name = 'Bull guard'
  const motions = [], lamps = []
  function piece(name, offset, build) {
    const mesh = casting(name, tools => {
      tools.part(name, ...offset)
      build(tools)
    }, 0.31, 'trailGuard')
    root.add(mesh)
    return mesh
  }
  // Never scale a part up through its neighbours. Bring it in at full
  // size, fade only the free end of travel, and spin hardware on its axis.
  function fit(mesh, from, to, seat, travel, turns = 0) {
    const home = new T.Vector3(...seat), approach = new T.Vector3(...travel)
    motions.push(p => {
      const u = smoothstep(p, from, to)
      mesh.visible = u > 0
      mesh.position.copy(home).addScaledVector(approach, 1 - u)
      mesh.rotation.y = turns * Math.PI * 2 * (1 - u)
      opacity(mesh, smoothstep(u, 0, 0.14))
    })
  }

  // Back the two sets of holes with the factory lower support flanges.
  // These stay on the chassis while the original bolts come out.
  piece('Radiator support flanges', [-0.61, -0.08, 0], ({ box }) => {
    for (const s of sides) {
      box(edge, -2054, 240.95, s * 421, 104, 8, 108, 2)
      box(edge, -1956, 239.45, s * 364, 52, 11, 52, 2)
    }
  })
  const support = piece('Radiator support crossbar', [-1.35, -0.12, 0], crossbar)
  fit(support, 0.214, 0.266, [-2.105, 0.226, 0], [0, -0.166, 0])
  const guard = piece('Tubular bumper guard', [-2.27, 0.035, 0], tools => {
    frame(tools)
    underframe(tools)
  })
  motions.push(p => {
    // Roll in low. Raise the leading hoop clear of the Sport lip BEFORE
    // moving aft. The final 52 mm is strictly vertical onto the studs.
    const raise = smoothstep(p, 0.392, 0.455)
    const align = smoothstep(p, 0.452, 0.49)
    const seat = smoothstep(p, 0.49, 0.53)
    guard.visible = p > 0.328
    opacity(guard, smoothstep(p, 0.328, 0.356))
    guard.position.set(center[0] - 0.197 * (1 - align) - 0.44 * (1 - smoothstep(p, 0.33, 0.397)),
      center[1] - 0.224 * (1 - raise) - 0.052 * (1 - seat), 0)
  })
  for (const s of sides) {
    const side = label(s)
    const pair = piece(side + ' crossbar bolts', [-1.35, -0.27, s * 0.1], ({ pin }) => {
      for (const z of [-28, 28]) {
        pin(edge, 0, 3, z, 5, 18, 'y', 10)
        pin(zinc, 0, -2, z, 12, 3, 'y', 12)
        pin(zinc, 0, -8, z, 9, 10, 'y', 6)
      }
    })
    fit(pair, 0.258, 0.296, [-2.07, 0.229, s * 0.428], [0, -0.097, 0])
    for (const rear of [true, false]) {
      const mesh = piece(side + (rear ? ' rear support bolt' : ' front washer and nut'),
        [rear ? -1.49 : -1.67, -0.36, s * 0.12], tools => bolt(tools, 21, !rear))
      const start = rear ? 0.53 : 0.58
      const torque = rear ? 0.63 : 0.66
      motions.push(p => {
        const thread = smoothstep(p, start, start + 0.046)
        const last = smoothstep(p, torque, torque + 0.024)
        mesh.visible = thread > 0
        opacity(mesh, smoothstep(thread, 0, 0.13))
        mesh.position.set(rear ? rearSeat : frontStud,
          (rear ? 0.226 : 0.204) - 0.092 * (1 - thread) - 0.004 * (1 - last), s * 0.364)
        mesh.rotation.y = Math.PI * (thread * 4 + last)
      })
    }
    const tab = piece(side + ' fender liner tab', [-1.68, 0.16, s * 0.37], ({box, pin}) => {
      box(powder, 0, 0, 0, 232, 6, 25, 3, -0.35)
      pin(zinc, -95, 31, 0, 7, 16, 'y', 6)
      pin(black, 99, -29, 0, 8, 19, 'y', 10)
      pin(zinc, 99, -42, 0, 8, 9, 'y', 6)
    })
    fit(tab, 0.691, 0.736, [-2.15, 0.393, s * 0.790], [0, -0.069, s * 0.079])
    const eye = piece(side + ' red bow shackle', [-2.52, -0.16, s * 0.155],
      tools => shackle(tools, s))
    fit(eye, 0.812, 0.855, [-2.462, 0.348, s * 0.425], [-0.136, -0.055, 0])
    const housing = piece(side + ' guard lamp', [-2.48, 0.18, s * 0.11], pod)
    const lens = piece(side + ' guard LED array', [-2.62, 0.18, s * 0.11], optics)
    lens.material.emissive.setHex(0xd3ebff)
    lens.material.roughness = 0.16
    const glow = lightSpill()
    housing.add(lens, glow)
    lamps.push({ lens, glow })
    fit(housing, 0.854, 0.916, [-2.381, 0.542, s * 0.288], [-0.235, -0.053, 0])
  }
  fit(piece('Vented skid plate', [-2.24, -0.24, 0], skid),
    0.734, 0.794, center, [-0.194, -0.053, 0])
  for (const s of sides) for (const upper of [true, false]) {
    const screw = piece(label(s) + (upper ? ' upper' : ' lower') + ' skid screw',
      [-2.38, -0.31, s * 0.084], ({pin}) => {
        pin(edge, 7, 0, 0, 3.5, 16, 'x')
        pin(zinc, -2, 0, 0, 6.5, 6, 'x', 6)
      })
    fit(screw, 0.788, 0.816, [upper ? -2.429 : -2.409, upper ? 0.338 : 0.282,
      s * (upper ? 0.315 : 0.305)], [-0.075, 0, 0])
  }
  let tools, rideHeight
  const rig = installation(root, (progress, lit) => {
    for (const move of motions) move(progress)
    if (progress > 0 && progress < 0.735) {
      tools ??= guardTools(root)
      tools.update(progress, guard.position, rideHeight)
    } else if (tools) tools.root.visible = false
    const power = lit ? smoothstep(progress, 0.955, 0.99) : 0
    for (const { lens, glow } of lamps) {
      lens.material.emissiveIntensity = 2.4 * power
      glow.visible = power > 0
      glow.material.uniforms.power.value = power * 0.83
    }
  })
  return { ...rig, update(p, lit, lift = 0) {
    rideHeight = lift
    rig.update(p, lit)
  } }
}
