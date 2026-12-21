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

// Sectioned camera internals follow the optical axis. The rear camera's
// existing outer glass and housing remain together as the weather seal.
// The board layout illustrates the signal chain rather than an OEM pinout.
function imager(view, rearFacing) {
  const label = rearFacing ? 'Backup camera · ' : 'Forward camera · '
  const piece = (name, x) => view(label + name, [x, rearFacing ? 1520 : 1425, 0])
  const y = rearFacing ? -2.3 : 1
  const x = rearFacing ? -5 : 1
  const w = rearFacing ? 26 : 56
  const h = rearFacing ? 16 : 22
  const board = piece('Sensor PCB', rearFacing ? 1701 : -131)
  const solder = 0xb1babc
  const trace = 0x4e9b79
  board.block(0x195f50, [x, 0, 0], [1.2, h, w], 0.45)
  board.block(0x232732, [x + 1.2, y, 0], [1.6, 9, 10])
  board.block(0x89949a, [x + 2, y, 0], [0.5, 7.6, 8.6])
  board.block(0x222137, [x + 2.4, y, 0], [0.5, 5.8, 7.5])
  board.block(0x8266a7, [x + 2.7, y, 0], [0.2, 4.5, 6.3])
  // Ceramic packages, plated vias and edge connectors on both faces.
  const count = rearFacing ? 4 : 8
  for (let i = 0; i < count; i++) {
    const z = (i - (count - 1) / 2) * 2.5
    board.block(brass, [x - 0.66, h / 2 - 2, z], [0.16, 3.4, 1.4])
    board.block(trace, [x - 0.64, h / 2 - 5, z], [0.12, 3.6, 0.35])
  }
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      board.block(solder, [x + 0.87, 2 * i, s * 8], [0.7, 1.2, 3.4])
      board.block(0xbfa383, [x + 1, 2 * i, s * 8], [0.95, 1.25, 2])
      board.block(trace, [x + 0.68, 1.6 * i, s * 5.8], [0.18, 0.26, 1.6])
    }
    for (const t of [-1, 1]) {
      const p = [x + 0.64, (h / 2 - 2) * t, (w / 2 - 2) * s]
      board.disc(brass, p, 1.26, 0.22, 10)
      board.disc(rubber, [x + 0.8, p[1], p[2]], 0.74, 0.2, 10)
    }
    if (!rearFacing) {
      board.block(caseBlack, [x + 1.4, 0, 17 * s], [1.8, 10, 10], 0.35)
      board.block(cover, [x + 2.4, 0, 17 * s], [0.4, 6.8, 6.8])
      for (const edge of [-1, 1])
        for (let i = -3; i <= 3; i++)
          board.block(solder, [x + 0.96, 1.16 * i, s * 17 + edge * 5.6], [0.56, 0.52, 1.6])
    }
  }

  const filter = piece('Optical filter', rearFacing ? 1706 : -155)
  filter.rim(caseBlack, [x + 4, y, 0], 5.6, 4.4, 1.6)
  filter.disc(0x4a8296, [x + 4, y, 0], 4.42, 0.7, 22)

  // Hollow barrel, threaded focus bands, inner element and front retainer.
  const barrel = piece('Lens barrel', rearFacing ? 1709 : -180)
  const r = rearFacing ? 6.4 : 9.8
  const start = x + 4.8
  const length = rearFacing ? 8.2 : 10
  barrel.rim(caseBlack, [start + length / 2, y, 0], r, r - 1.45, length)
  barrel.rim(cover, [start + 0.8, y, 0], r + 1.4, r - 1.4, 1.6)
  for (let i = 0; i < 4; i++) {
    barrel.rim(i === 1 ? steel : rubber, [start + 2.7 + i * 1.32, y, 0], r + 0.6, r, 0.65)
  }
  const glass = piece('Lens element', rearFacing ? 1716 : -205)
  glass.put(
    new T.SphereGeometry(r - 1.4, 24, 12).scale(rearFacing ? 0.34 : 0.46, 1, 1),
    lens,
    [start + length, y, 0],
  )
  const retainer = piece('Lens retainer', rearFacing ? 1760 : -228)
  const face = rearFacing ? 14 : 18.6
  const radius = rearFacing ? 8.8 : 10
  retainer.rim(steel, [face, y, 0], radius, radius - 1.4, 1.6)
  retainer.rim(rubber, [face + 1, y, 0], radius - 0.2, radius - 1.5, 0.52)
  for (const s of [-1, 1])
    retainer.block(cover, [face + 1.3, y, s * (radius - 0.91)], [0.3, 1.4, 1.1])
}

function frontCamera(add) {
  const view = station(add, 'wiring', [-468, 1506, 44], Math.PI)
  const camera = view('Toyota Safety Sense · Forward camera', [-95, 1425, 0])
  const shoe = view('Windshield camera mounting shoe', [-180, 1600, 0])
  const hood = view('Forward camera · Glare hood', [-122, 1386, 0])
  const tail = view('Forward camera connector', [26, 1425, 0])
  // Sloped bond rails follow the windscreen. The open front leaves the
  // lens looking down the road and the stalk clear behind the mirror.
  for (const s of [-1, 1]) {
    shoe.block(rubber, [1, 34, 34 * s], [81, 3, 10], 1, -0.46)
    shoe.block(steel, [-2, 26, 34 * s], [66, 4, 8], 0.7, -0.46)
    shoe.block(steel, [-15, 22, 34 * s], [8, 24, 4])
    shoe.block(rubber, [-15, 11, 31 * s], [11, 5, 7], 1)
    hood.block(caseBlack, [27, -6, 25 * s], [37, 16, 3], 1)
    hood.block(caseBlack, [31, 0, 25 * s], [29, 8, 3], 1, -0.29)
  }
  shoe.block(steel, [-29, 38, 0], [8, 4, 75])
  // Open-ended pocket beneath the windshield, with a rear header and
  // four standoffs directly in line with the board's plated screw holes.
  camera.block(caseBlack, [-28, 0, 0], [7, 27, 68], 3)
  camera.block(caseBlack, [-9, 12.6, 0], [40, 2, 66], 0.8)
  camera.block(lock, [-24, 0, 0], [6, 11, 26], 1)
  for (const s of [-1, 1]) {
    camera.block(caseBlack, [-9, 0, s * 32.5], [40, 26, 3], 1.3)
    for (const t of [-1, 1]) {
      camera.disc(cover, [-12, 9 * t, 26 * s], 2.1, 25)
      camera.disc(steel, [0, 9 * t, 26 * s], 1.35, 0.8)
    }
  }
  camera.block(cover, [-10, -13, 0], [42, 5, 67], 2)
  hood.block(rubber, [27, -14, 0], [37, 3, 53])
  for (let i = -3; i <= 3; i++) camera.block(steel, [-10, -16, i * 6], [22, 1, 1.8])
  imager(view, false)
  for (const s of [-1, 1]) {
    shoe.disc(zinc, [-10, 16, s * 34], 2.6, 2.4, 6)
    camera.block(cover, [9, 0, s * 29], [4, 8, 8], 1)
    camera.rim(steel, [12, 0, s * 27], 3.6, 1.8, 2)
    camera.disc(zinc, [13.4, 0, s * 27], 2.5, 1.6, 6)
  }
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
  imager(view, true)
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
    bracket.rim(rubber, [-10, 0, 21 * s], 4.6, 2.2, 1.3)
    const screw = view('Backup camera mounting screws', [1699, 1515, 0])
    screw.disc(steel, [-13, 0, 21 * s], 1.9, 10)
    screw.disc(zinc, [-8, 0, 21 * s], 3, 2.8, 6)
    screw.block(caseBlack, [-6.55, 0, 21 * s], [0.2, 0.7, 3.2])
    screw.block(caseBlack, [-6.55, 0, 21 * s], [0.2, 3.2, 0.7])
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
