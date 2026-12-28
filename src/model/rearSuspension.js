import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Pearl's XA50 has separate rear springs and dampers. The lower spring pan
// sits inboard of the damper eye, leaving space for the electric axle.
// Same millimetre hard points as the articulated suspension in the film.
export function addRearSuspension(add, side) {
  const blue = 0x0079ef,
    rubber = 0x1b2026,
    iron = 0x59616b,
    zinc = 0xb8c1cc
  const up = new T.Vector3(0, 1, 0)
  const point = (x, y, z) => new T.Vector3(x, y, z * side)
  const spring = point(1490, 317, 493)
  const eye = point(1487, 339, 621)
  const top = point(1525, 764, 596)
  const axis = top.clone().sub(eye).normalize()
  function emit(name, color, geometry, move) {
    add(
      'suspension',
      name,
      geometry.scale(0.001, 0.001, 0.001),
      color,
      [move[0] * 0.001, move[1] * 0.001, side * move[2] * 0.001],
      color === rubber ? 0.04 : color === zinc ? 0.72 : 0.33,
      color === rubber ? 0.68 : 0.32,
    )
  }
  function rod(name, color, a, b, r, move, sides = 18) {
    const dir = b.clone().sub(a)
    const g = new T.CylinderGeometry(r, r, dir.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()))
    emit(name, color, g.translate(...a.clone().lerp(b, 0.5).toArray()), move)
  }
  function sleeve(name, color, center, direction, profile, move) {
    const g = new T.LatheGeometry(
      [...profile, profile[0]].map((p) => new T.Vector2(...p)),
      24,
    )
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, direction))
    emit(name, color, g.translate(...center.toArray()), move)
  }
  const wire = Array.from({ length: 121 }, (_, i) => {
    const t = i / 120,
      a = t * 11 * Math.PI,
      r = 61 - 9 * (2 * t - 1) ** 8
    return spring
      .clone()
      .add(point(r * Math.cos(a), 265 * (t - 0.07 * Math.sin(t * 2 * Math.PI)), r * Math.sin(a)))
  })
  emit(
    'Rear SE coil spring',
    blue,
    new T.TubeGeometry(new T.CatmullRomCurve3(wire), 120, 8.4, 9),
    [130, -290, 935],
  )
  for (const sign of [-1, 1]) {
    const seat = spring.clone().addScaledVector(up, sign < 0 ? 0 : 265)
    const outward = new T.Vector3(0, sign, 0)
    sleeve(
      'Rubber spring isolator',
      rubber,
      seat,
      outward,
      [
        [37, 5],
        [68, 5],
        [72, 9],
        [72, 17],
        [37, 17],
      ],
      [130, -290 + 35 * sign, 935],
    )
    sleeve(
      'Rear spring seat',
      iron,
      seat,
      outward,
      [
        [32, 17],
        [70, 17],
        [77, 12],
        [73, 24],
        [60, 33],
        [32, 33],
      ],
      [130, -290 + 70 * sign, 935],
    )
  }
  // Dished pressing joins the lower link at both ends, with the original
  // drain hole below the coil and two smaller access holes on its flanks.
  const outline = [
    [1425, 267],
    [1491, 267],
    [1570, 444],
    [1573, 528],
    [1519, 623],
    [1403, 675],
    [1355, 662],
    [1406, 540],
    [1408, 438],
  ]
  const pan = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z * side)))
  for (const [x, z, r] of [
    [1490, 493, 37],
    [1467, 359, 18],
    [1423, 609, 14],
  ]) {
    pan.holes.push(new T.Path().absarc(x, -z * side, r, 0, Math.PI * 2, true))
  }
  emit(
    'Rear spring pan',
    iron,
    new T.ExtrudeGeometry(pan, { depth: 19, curveSegments: 12, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, 265, 0),
    [36, -637, 682],
  )
  const along = (d) => eye.clone().addScaledVector(axis, d)
  const shock = (name, color, profile, offset = 0) =>
    sleeve(name, color, eye, axis, profile, [335, -255 + offset, 1020])
  shock('Gas damper', blue, [
    [8, 21],
    [18, 21],
    [26, 36],
    [26, 218],
    [27, 224],
    [24, 234],
    [10, 234],
    [10, 32],
    [8, 29],
  ])
  shock('Damper collar', iron, [
    [10, 232],
    [25, 232],
    [26, 235],
    [24, 242],
    [14, 245],
    [10, 245],
  ])
  rod('Damper piston rod', zinc, along(164), along(454), 9.8, [335, -204, 1020])
  shock(
    'Damper bump stop',
    0xcdaf80,
    [
      [10, 348],
      [17, 348],
      [20, 365],
      [17, 372],
      [22, 379],
      [23, 411],
      [10, 411],
    ],
    92,
  )
  shock(
    'Dust cover',
    rubber,
    [
      [28, 252],
      [32, 252],
      [33, 260],
      [30, 265],
      [30, 398],
      [33, 407],
      [33, 416],
      [12, 416],
      [12, 411],
      [27, 405],
    ],
    74,
  )
  emit(
    'Upper shock mount',
    iron,
    new T.BoxGeometry(154, 15, 46).translate(...top.toArray()),
    [335, -114, 1020],
  )
  for (const dx of [-58, 58]) {
    const p = top.clone().add(point(dx, 0, 0))
    rod(
      'Upper shock mount bolt',
      zinc,
      p.clone().add(point(0, -16, 0)),
      p.clone().add(point(0, 22, 0)),
      6,
      [335, -76, 1020],
    )
    rod(
      'Upper shock mount head',
      zinc,
      p.clone().add(point(0, -18, 0)),
      p.clone().add(point(0, -8, 0)),
      11,
      [335, -76, 1020],
      6,
    )
  }
  shock(
    'Damper bushing',
    rubber,
    [
      [10, 415],
      [21, 415],
      [21, 434],
      [30, 435],
      [30, 443],
      [24, 450],
      [10, 450],
    ],
    186,
  )
  rod('Shock retaining washer', zinc, along(450), along(454), 24, [335, -48, 1020])
  rod('Shock retaining nut', zinc, along(454), along(465), 13, [335, -31, 1020], 6)
  const lateral = point(0, 0, 1)
  sleeve(
    'Lower shock mount',
    blue,
    eye,
    lateral,
    [
      [20, -17],
      [24, -17],
      [25, -15],
      [25, 15],
      [24, 17],
      [20, 17],
    ],
    [335, -255, 1020],
  )
  sleeve(
    'Lower shock bushing',
    rubber,
    eye,
    lateral,
    [
      [7, -20],
      [20, -20],
      [20, 20],
      [7, 20],
    ],
    [335, -255, 1020],
  )
  const pin = point(1487, 339, 660)
  rod('Lower shock pin', zinc, point(1487, 339, 574), pin, 7, [0, -532, 806])
  rod('Lower shock boss', iron, point(1382, 352, 673), pin, 19, [0, -532, 806])
  rod('Lower shock web', iron, point(1382, 301, 669), pin, 13, [0, -532, 806])
}

// One draw per rear corner in Park and Drive. The inspection view uses the
// same parts with their individual fasteners and separation vectors above.
export function rearSuspension(side) {
  const pieces = []
  addRearSuspension((section, name, geometry, color) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.translate(-1.345, -0.364, -0.805 * side)
    if (side < 0) g.rotateY(Math.PI)
    const tint = new T.Color(color)
    const rgb = new Uint8Array(g.attributes.position.count * 3)
    const bytes = tint.toArray().map((v) => Math.round(v * 255))
    for (let i = 0; i < rgb.length; i += 3) rgb.set(bytes, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
    pieces.push(g)
  }, side)
  const mesh = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.34,
      roughness: 0.34,
    }),
  )
  mesh.name = 'Rear SE coil spring and damper'
  mesh.userData.rearSuspension = true
  return mesh
}
