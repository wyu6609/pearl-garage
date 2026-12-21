import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { rear } from './liftgate.js'
import { shape } from './surface.js'

// 2022 Hybrid SE. Safety Sense's forward camera is behind the windshield.
// The badge covers a radar unit. The SE has rear corner radars and a
// conventional reversing camera, without the optional surround-view kit.
// Dimensions in mm follow the model's hardpoints. Connector pins illustrate
// how the units separate and do not describe a service wiring diagram.
// https://www.toyota.com/content/dam/toyota/brochures/pdf/2022/rav4_ebrochure.pdf
const caseBlack = 0x262c33
const cover = 0x414851
const rubber = 0x13181e
const lens = 0x214561
const steel = 0x818d98
const zinc = 0xc0c9d2
const brass = 0xdeb15d
const lock = 0x427197

// A station's local +X points out through its sensing face. Use the same
// transform for its plate, attachment ears, case, plug and terminals.
function station(add, section, origin, yaw = 0) {
  const axis = new T.Vector3(0, 1, 0)
  const position = new T.Vector3(...origin)
  const at = (point) => new T.Vector3(...point).applyAxisAngle(axis, yaw).add(position)
  return (name, move) => {
    const offset = move.map((v) => v / 1000)
    function put(g, finish, p) {
      const metal = finish === zinc || finish === steel || finish === brass
      g.rotateY(yaw)
        .translate(...at(p).toArray())
        .scale(0.001, 0.001, 0.001)
      add(section, name, g, finish, offset, metal ? 0.55 : 0.12, finish === lens ? 0.12 : 0.38)
    }
    function block(color, p, dims, r = 0, tilt = 0) {
      const g = r ? new RoundedBoxGeometry(...dims, 1, r) : new T.BoxGeometry(...dims)
      put(g.rotateZ(tilt), color, p)
    }
    function disc(color, p, r, length, sides = 16) {
      put(new T.CylinderGeometry(r, r, length, sides).rotateZ(Math.PI / 2), color, p)
    }
    function rim(color, p, outer, inner, length) {
      const frame = new T.Shape()
      frame.absarc(0, 0, outer, 0, 2 * Math.PI)
      const hole = new T.Path()
      hole.absarc(0, 0, inner, 0, 2 * Math.PI, true)
      frame.holes.push(hole)
      const g = new T.ExtrudeGeometry(frame, {
        depth: length,
        bevelEnabled: false,
        curveSegments: 10,
      })
      put(g.translate(0, 0, -length / 2).rotateY(Math.PI / 2), color, p)
    }
    function loom(points, r) {
      const curve = new T.CatmullRomCurve3(points.map((pt) => new T.Vector3(...pt)))
      put(new T.TubeGeometry(curve, 12, r, 7), rubber, [0, 0, 0])
    }
    return { put, block, disc, rim, loom }
  }
}

// Plug enters the rear of the unit along X. The locking tab, perimeter
// gasket, recessed sockets and terminals move with the plug on removal.
function plug(part, x, y, z, count) {
  const width = count * 2.5 + 4
  part.block(caseBlack, [x - 6, y, z], [12, 9, width], 1)
  part.block(lock, [x - 8, y + 4.8, z], [8, 2.5, width / 2], 0.6)
  part.block(steel, [x - 1, y, z], [2, 10, width + 1], 0.6)
  part.block(rubber, [x, y, z], [1, 6, width - 2])
  for (let i = 0; i < count; i++)
    part.block(brass, [x + 2.2, y, z + (i - (count - 1) / 2) * 2.5], [4, 1, 1])
  part.disc(rubber, [x - 14, y, z], 4.1, 5)
}

function radar(source, label, moduleMove, bracketMove, plugMove, side = 0) {
  const housing = source(label, moduleMove)
  const mount = source(label + ' bracket', bracketMove)
  const connector = source(label + ' connector', plugMove)
  housing.block(steel, [-9, 0, 0], [8, 66, 92], 3)
  housing.block(rubber, [-4, 0, 0], [3, 68, 93], 1)
  housing.block(caseBlack, [4, 0, 0], [14, 68, 94], 4)
  housing.block(cover, [11, 0, 0], [3, 60, 85], 1)
  // Ribbed die casting and weatherproof connector on the inboard face.
  for (let i = -3; i <= 3; i++) housing.block(steel, [-15, 9, i * 9], [4, 32, 2])
  housing.block(caseBlack, [-15, -18, 0], [12, 17, 27], 2)
  plug(connector, -18, -18, 0, 6)
  if (side) {
    // Meet the left and right rear-body harness branches at the quarters.
    connector.loom(
      [
        [-34, -18, 0],
        [-57, -15, 0],
        [-97, 12, 19 * side],
        [-134, 87, 58 * side],
        [-141.46, 170, 67.93 * side],
      ],
      3.4,
    )
  }
  mount.block(steel, [-21, 25, 0], [4, 11, 117], 1)
  for (const s of [-1, 1]) {
    mount.block(steel, [-21, 0, s * 55], [4, 66, 12])
    mount.block(steel, [-28, -29, s * 55], [16, 4, 12])
    for (const t of [-1, 1]) {
      mount.disc(rubber, [-14, 24 * t, s * 54], 5, 10)
      housing.block(cover, [-6, 24 * t, s * 49], [6, 13, 21], 2)
      housing.disc(zinc, [-2, 24 * t, s * 54], 4.6, 3, 6)
    }
  }
}

function frontCamera(add) {
  const view = station(add, 'wiring', [-468, 1506, 44], Math.PI)
  const camera = view('Toyota Safety Sense · Forward camera', [-95, 1425, 0])
  const shoe = view('Windshield camera mounting shoe', [-180, 1600, 0])
  const tail = view('Forward camera connector', [26, 1425, 0])
  // Sloped bond rails follow the windscreen. The open front leaves the
  // lens looking down the road and the stalk clear behind the mirror.
  for (const s of [-1, 1]) {
    shoe.block(rubber, [1, 34, 34 * s], [81, 3, 10], 1, -0.46)
    shoe.block(steel, [-2, 26, 34 * s], [66, 4, 8], 0.7, -0.46)
    shoe.block(steel, [-15, 22, 34 * s], [8, 24, 4])
    shoe.block(rubber, [-15, 11, 31 * s], [11, 5, 7], 1)
    camera.block(caseBlack, [27, -6, 25 * s], [37, 16, 3], 1)
    camera.block(caseBlack, [31, 0, 25 * s], [29, 8, 3], 1, -0.29)
  }
  shoe.block(steel, [-29, 38, 0], [8, 4, 75])
  camera.block(caseBlack, [-10, 0, 0], [43, 27, 68], 4)
  camera.block(cover, [-10, -13, 0], [42, 5, 67], 2)
  camera.block(rubber, [27, -14, 0], [37, 3, 53])
  for (let i = -3; i <= 3; i++) camera.block(steel, [-10, -16, i * 6], [22, 1, 1.8])
  camera.disc(rubber, [14, 1, 0], 12, 11)
  camera.rim(steel, [19, 1, 0], 10, 7.7, 3)
  camera.put(new T.SphereGeometry(8, 16, 8).scale(0.46, 1, 1), lens, [18, 1, 0])
  plug(tail, -29, 0, 0, 8)
  tail.loom(
    [
      [-45, 0, 0],
      [-57, 0, 0],
      [-67, 9, 0],
      [-78, 8, 44],
    ],
    3,
  )
}

function rearCamera(add) {
  // Reuse the housing and optical glass already attached to gateCamera in
  // pearlRear. Add the bezel in the same selection and the hardware behind
  // it, terminating at the existing grommet in liftgate.js.
  const center = (d) => shape(rear(1.095, 0.077) + d, 1.095, 0.077).map((v) => v * 1000)
  const view = station(add, 'liftgate', center(0.073))
  const camera = view('Backup camera', [1740, 1520, 0])
  camera.rim(cover, [11.7, -2.3, 0], 9, 7.3, 4)
  camera.rim(rubber, [13.9, -2.3, 0], 8.7, 7.5, 1)
  const bracket = view('Backup camera mounting bracket', [1670, 1515, 0])
  const aperture = new T.Shape()
  aperture.moveTo(-26.5, -11)
  aperture.lineTo(26.5, -11)
  aperture.lineTo(26.5, 11)
  aperture.lineTo(-26.5, 11)
  const window = new T.Path()
  window.moveTo(-9, -6)
  window.lineTo(-9, 7)
  window.lineTo(9, 7)
  window.lineTo(9, -6)
  aperture.holes.push(window)
  const plate = new T.ExtrudeGeometry(aperture, { depth: 3, bevelEnabled: false })
  bracket.put(plate.rotateY(Math.PI / 2), steel, [-13.5, 0, 0])
  for (const s of [-1, 1]) {
    bracket.block(caseBlack, [-3, 0, 16.5 * s], [17, 15, 2])
    bracket.disc(zinc, [-9, 0, 21 * s], 3, 3, 6)
  }
  const tail = view('Backup camera connector', [1580, 1490, 0])
  plug(tail, -12, 0, 0, 4)
  tail.loom(
    [
      [-28, 0, 0],
      [-37, -2, 0],
      [-49, -3, 0],
      [-62, 0, 0],
    ],
    2.9,
  )
}

export function addDriverAssist(add) {
  frontCamera(add)
  rearCamera(add)
  radar(
    station(add, 'frontBumper', [-2149, 910, 0], Math.PI),
    'Millimeter-wave radar',
    [-1540, 741, 0],
    [-1250, 772, 0],
    [-1120, 800, 0],
  )
  for (const side of [-1, 1]) {
    const label = side > 0 ? 'Left' : 'Right'
    radar(
      station(add, 'rearBumper', [2065, 633, side * 769], -side * 0.84),
      label + ' · Blind spot radar',
      [620, 740, side * 186],
      [430, 735, side * 94],
      [335, 704, side * 21],
      side,
    )
  }
}
