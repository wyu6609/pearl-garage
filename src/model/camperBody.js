import * as T from 'three'
import { casting } from './trailRoof.js'

// Abode, on the standard 13-inch running gear. Dimensions and profile based
// on https://roadtoadcampers.com/rt-specs.htm and images/dims1.jpg.
// All stations are mm from the tow ball, with Y measured from the ground.
const sides = [-1, 1]
const hand = s => s > 0 ? 'Left' : 'Right'
const pearl = 0xf5f5f0, black = 0x15181c, rubber = 0x242629, graphite = 0x42474e
const zinc = 0xa7afb2, alloy = 0xd5d7d6, teal = 0x1c6c70
const half = 768.35, inside = 743
const windowX = 1774, windowY = 996
const pivot = [2697, 1548]
const halfPi = Math.PI / 2

// Each visible piece keeps a named service motion even though the dozens
// of different finishes and fasteners draw in one call in the garage.
function batch(parent, name, section, draw) {
  const mesh = casting(name, draw, 0.16, section)
  mesh.material.roughness = 0.31
  if (mesh.userData.trailPart) {
    mesh.userData.assembly = mesh.userData.trailPart
    delete mesh.userData.trailPart
  }
  parent.add(mesh)
  return mesh
}

function rounded(x, y, w, h, r) {
  const outline = new T.Shape()
  const a = (x1, y1, n) => outline.absarc(x1, y1, r, n * halfPi, (n + 1) * halfPi, false)
  const u = w / 2 - r, v = h / 2 - r
  a(x + u, y + v, 0)
  a(x - u, y + v, 1)
  a(x - u, y - v, 2)
  a(x + u, y - v, 3)
  outline.closePath()
  return outline
}

function panel(shape, thickness, hole) {
  if (hole) shape.holes.push(hole)
  return new T.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: false, curveSegments: 6,
  }).translate(0, 0, -thickness / 2)
}

function curve(a, b, c, d, count = 18) {
  return new T.CubicBezierCurve(...[a, b, c, d].map(p => new T.Vector2(...p))).getPoints(count)
}

const front = [
  ...curve([1099, 460], [1063, 580], [1041.4, 700], [1041.4, 850], 10).slice(0, -1),
  ...curve([1041.4, 850], [1041.4, 1350], [1265, 1584], [1876, 1610]),
]
const crown = curve([1876, 1610], [1976, 1614], [2182, 1614], [2292, 1610], 6)
const shoulder = curve([2292, 1610], [2449, 1604], [2597, 1580], pivot, 10)
const back = [
  ...curve(pivot, [3250, 1406], [3479.8, 1120], [3479.8, 740], 28).slice(0, -1),
  ...curve([3479.8, 740], [3479.8, 610], [3467, 551], [3454, 464], 8),
]
const roof = [...front.slice(0, -1), ...crown.slice(0, -1), ...shoulder]
const outline = [...roof, ...back.slice(1)]
const opening = (gap = 0) => rounded(1799.6, 997.8, 609.6 + 2 * gap, 863.6 + 2 * gap, 94 + gap)
const windowHole = (gap = 0) => rounded(windowX, windowY, 330 + 2 * gap, 513 + 2 * gap, 52 + gap)

// Sweep a solid laminate over the same curves that bound the sidewalls.
// Taper the galley opening around the two stationary rear lamp pillars.
const width = y => 624 + 113 * T.MathUtils.smoothstep(y, 817, 1148)
function skin(points, left, right, thickness, inset = 0) {
  const vertices = [], faces = []
  const at = (edge, y) => typeof edge === 'function' ? edge(y) : edge
  for (let i = 0; i < points.length; i++) {
    const { x, y } = points[i]
    const tangent = points[Math.min(points.length - 1, i + 1)].clone()
      .sub(points[Math.max(i - 1, 0)]).normalize()
    const lo = at(left, y), hi = at(right, y)
    for (const [d, z] of [[inset, lo], [inset, hi], [inset + thickness, hi], [inset + thickness, lo]]) {
      vertices.push(x + d * tangent.y, y - d * tangent.x, z)
    }
    if (i) for (let j = 0; j < 4; j++) {
      const a = i * 4 + j, b = i * 4 + (j + 1) % 4
      faces.push(a - 4, b - 4, b, b, a, a - 4)
    }
  }
  const n = vertices.length / 3
  faces.push(0, 3, 2, 2, 1, 0, n - 4, n - 3, n - 2, n - 2, n - 1, n - 4)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

function roofSkin({ part, add, box, pin }) {
  part('Bonded composite roof and nose', -0.21, 0.58, 0)
  for (const points of [front, shoulder]) add(pearl, skin(points, -inside, inside, 26))
  for (const s of sides) {
    add(pearl, skin(crown, s < 0 ? -inside : 178, s < 0 ? -178 : inside, 26))
  }
  part('Insulated cabin headliner', -0.12, 0.34, 0)
  for (const points of [front, shoulder]) add(0xc6b79c, skin(points, -inside, inside, 5, 26))
  for (const s of sides) {
    add(0xc6b79c, skin(crown, s < 0 ? -inside : 178, s < 0 ? -178 : inside, 5, 26))
  }
  part('Roof vent surround', 0, 0.76, 0)
  for (const s of sides) {
    box(pearl, 2084 + s * 188, 1564, 0, 20, 102, 398)
    box(pearl, 2084, 1564, s * 188, 356, 102, 20)
    box(black, 2084 + s * 193, 1616, 0, 35, 15, 418, 3)
    box(black, 2084, 1616, s * 193, 358, 15, 35, 3)
    pin(black, 1915, 1502, s * 145, 12, 23, 'y', 12)
  }
  const face = rounded(0, 0, 405, 405, 14)
  const fan = new T.Path()
  fan.absarc(0, 0, 144, 0, 2 * Math.PI)
  add(0xe8e0ce, panel(face, 17, fan).rotateX(halfPi), 2084, 1509.5, 0)
  part('Vent fan and guard', 0, 0.88, 0)
  pin(graphite, 2084, 1563, 0, 36, 46, 'y', 18)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    add(0x65747d, new T.BoxGeometry(100, 6, 44).rotateX(0.37).translate(80, 0, 0)
      .rotateY(a), 2084, 1560, 0)
    add(graphite, new T.BoxGeometry(148, 4, 3).translate(74, 0, 0).rotateY(a), 2084, 1518, 0)
  }
  for (const r of [40, 87, 131])
    add(graphite, new T.TorusGeometry(r, 2, 4, 32).rotateX(halfPi), 2084, 1518, 0)
  part('Smoked roof vent cap', 0, 1.04, 0)
  box(graphite, 2084, 1643, 0, 379, 48, 379, 15)
  box(0x202933, 2084, 1678, 0, 410, 57, 410, 22)
  box(0x344150, 2084, 1706, 0, 358, 55, 358, 26)
}

function landscape({ add, box }, s) {
  const z = s * (half + 0.45)
  const fill = (color, points, d) => {
    const shape = new T.Shape(points.map(p => new T.Vector2(...p)))
    add(color, panel(shape, 0.5), 0, 0, z + s * d)
  }
  fill(0x51636a, [[2170, 848], [2354, 949], [2445, 911], [2584, 1041], [2768, 913],
    [2869, 975], [3217, 848]], 0)
  fill(teal, [[2234, 848], [2400, 871], [2545, 946], [2675, 909], [2788, 865],
    [2939, 906], [3177, 848]], 1)
  fill(pearl, [[2514, 975], [2584, 1041], [2678, 975], [2605, 1001], [2587, 987],
    [2568, 1004]], 2)
  for (const [y, h, color] of [[834, 10, teal], [817, 4, graphite]]) {
    box(color, 2693, y, z, 1056, h, 0.7)
    box(color, 1264, y, z, 310, h, 0.7)
  }
}

function walls(tools) {
  const { part, add, box, pin } = tools
  for (const s of sides) {
    part(hand(s) + ' composite sidewall', 0, 0.1, s * 0.38)
    add(pearl, panel(new T.Shape(outline), half - inside, opening()), 0, 0, s * (half + inside) / 2)
    landscape(tools, s)
    box(zinc, 2277, 453, s * 759, 2354, 23, 22, 3)
    // Keep the posts with the body. The hatch moves between these seals.
    const post = s < 0 ? [-inside, y => -width(y) - 4] : [y => width(y) + 4, inside]
    add(pearl, skin(back, ...post, 23))
    add(rubber, skin(back, y => s * width(y) - 3, y => s * width(y) + 3, 24))
    part(hand(s) + ' aluminum perimeter trim', 0, 0.12, s * 0.48)
    add(zinc, skin(outline, s * 762 - 8, s * 762 + 8, 13, -2))
    for (let i = 2; i < outline.length; i += 4) {
      const p = outline[i], q = outline[i + 1]
      if (!q) continue
      const v = q.clone().sub(p).normalize()
      pin(graphite, p.x + 4 * v.y, p.y - 4 * v.x, s * 771, 2.3, 2.5)
    }
    part(hand(s) + ' cabin door seal', 0, 0.1, s * 0.57)
    add(black, panel(opening(20), 12, opening()), 0, 0, s * 773)
    add(rubber, panel(opening(14), 9, opening()), 0, 0, s * 741)
    for (const y of [712, 1000, 1288]) {
      box(black, 1482, y, s * 779, 31, 76, 13, 4)
      pin(graphite, 1490, y, s * 792, 8, 79, 'y', 16)
      for (const dy of [-25, 25]) pin(alloy, 1476, y + dy, s * 786, 2.5, 2)
    }
    part(hand(s) + ' marker surrounds', 0, 0.1, s * 0.54)
    for (const x of [1211, 3330]) box(black, x, 488, s * 771, 76, 47, 9, 4)
    part(hand(s) + ' tail lamp housing', 0.09, 0.1, s * 0.49)
    box(black, 3477, 717, s * 685, 21, 208, 92, 10)
  }
  part('Galley threshold', 0.12, -0.06, 0)
  box(alloy, 3429, 461, 0, 54, 24, 1249, 4)
  box(rubber, 3429, 475, 0, 24, 6, 1249, 2)
}

function cabinDoor(group, s) {
  const door = new T.Group()
  door.name = hand(s) + ' cabin door'
  group.add(door)
  door.position.set(1.49, 0, s * 0.792)
  const skin = batch(door, door.name + ' and latch', 'towDoor', ({ add, box, pin, part }) => {
    part(door.name, -0.21, 0, s * 0.55)
    add(black, panel(opening(-3), 34, windowHole()), 0, 0, s * 762)
    add(pearl, panel(opening(-20), 3, windowHole()), 0, 0, s * 744)
    add(graphite, panel(opening(-10), 5, opening(-17)), 0, 0, s * 779)
    for (const y of [712, 1000, 1288]) {
      box(black, 1508, y, s * 781, 34, 58, 10, 3)
      pin(zinc, 1490, y, s * 792, 4, 83, 'y', 10)
    }
    part(hand(s) + ' screened window frame', -0.21, 0, s * 0.69)
    add(graphite, panel(windowHole(22), 53, windowHole(-3)), 0, 0, s * 763)
    add(black, panel(windowHole(12), 56, windowHole()), 0, 0, s * 763)
    box(black, windowX, windowY, s * 762, 338, 24, 52, 3)
    box(zinc, windowX, windowY - 5, s * 789, 328, 2, 2)
    box(graphite, windowX, windowY, s * 734, 82, 13, 12, 4)
    part(hand(s) + ' door latch', -0.21, -0.1, s * 0.82)
    box(graphite, 2024, 997, s * 768, 93, 114, 64, 8)
    box(black, 2024, 997, s * 797, 79, 93, 10, 5)
    box(zinc, 2018, 995, s * 804, 29, 70, 12, 5)
    box(black, 2018, 995, s * 811, 21, 61, 4)
    pin(alloy, 2048, 1024, s * 803, 9, 8, 'z', 14)
    box(black, 2048, 1024, s * 808, 2, 9, 1)
    box(black, 2024, 997, s * 733, 78, 72, 12, 5)
    box(0xc85237, 2002, 1016, s * 727, 11, 22, 6, 2)
    box(zinc, 2034, 997, s * 729, 39, 47, 9, 3)
  })
  skin.material.roughness = 0.23
  const glass = batch(door, hand(s) + ' cabin glazing', 'towDoor', ({ part, add }) => {
    part(hand(s) + ' sliding window glass', -0.21, 0, s * 0.76)
    add(0x27353e, panel(windowHole(), 6), 0, 0, s * 774)
  })
  Object.assign(glass.material, { transparent: true, opacity: 0.72, roughness: 0.1, depthWrite: false })
  const aperture = new T.Mesh(new T.PlaneGeometry(0.59, 0.8), new T.MeshBasicMaterial({ visible: false }))
  aperture.name = hand(s) + ' cabin door hit area'
  aperture.position.set(1.7996, 0.9978, s * 0.753)
  aperture.rotation.y = s > 0 ? 0 : Math.PI
  group.add(aperture)
  for (const mesh of door.children) mesh.position.copy(door.position).negate()
  for (const target of [door, ...door.children, aperture]) target.userData.camperDoor = true
  return door
}

function lights(group, door) {
  function lamp(parent, name, emission, draw) {
    const { material } = batch(parent, name, parent === door ? 'towDoor' : 'towBox', draw)
    material.emissive.setHex(emission)
    material.roughness = 0.22
    return material
  }
  const tail = sides.map(s => {
    const name = hand(s) + ' stop and turn'
    return lamp(group, name, 0xff0713, ({ add, pin, part }) => {
      part(name, 0.19, 0.1, s * 0.49)
      add(0xa1090e, panel(rounded(0, 0, 76, 188, 37), 17).rotateY(halfPi), 3493, 717, s * 685)
      for (let i = -3; i <= 3; i++) for (const dz of [-17, 0, 17]) {
        pin(0xe32822, 3502, 717 + i * 23, s * 685 + dz, 7, 4, 'x', 12)
      }
    })
  })
  function marker(x, name, color) {
    return lamp(group, name, color, ({ part, box, pin }) => {
      for (const s of sides) {
        part(hand(s) + ' ' + name, 0, 0.1, s * 0.61)
        box(color, x, 488, s * 778, 67, 38, 8, 3)
        for (let dx = -21; dx <= 21; dx += 14) pin(0xffb89d, x + dx, 488, s * 782, 4, 2)
      }
    })
  }
  const amber = marker(1211, 'amber marker', 0xea6704)
  const red = marker(3330, 'red marker', 0xe31b1e)
  const plate = lamp(door, 'License plate lamp', 0xfff5e0, ({ part, box }) => {
    part('License plate lamp', 0.45, 0.09, 0.09)
    box(pearl, 3505, 727, 399, 19, 7, 113, 2)
  })
  return ({ running = 0, left = 0, right = 0 }) => {
    tail[0].emissiveIntensity = 0.26 * running + 3.8 * right
    tail[1].emissiveIntensity = 0.26 * running + 3.8 * left
    red.emissiveIntensity = amber.emissiveIntensity = 0.86 * running
    plate.emissiveIntensity = running
  }
}

function hatch({ add, box, pin, part }) {
  part('Galley hatch', 0.18, 0.23, 0)
  add(pearl, skin(back, y => -width(y) + 3, y => width(y) - 3, 27))
  pin(zinc, ...pivot, 0, 10, 1480, 'z', 16)
  // Perimeter seal, hinge knuckles and interior gas spring clevises.
  for (const s of sides) {
    add(black, skin(back, y => s * (width(y) - 16) - 9, y => s * (width(y) - 16) + 9, 9, 26))
    box(graphite, 3340, 1120, s * 711, 22, 60, 24, 5, 0.45)
    for (let i = 0; i < 9; i++) pin(black, ...pivot, s * (45 + i * 82), 11, 46, 'z', 12)
  }
  box(zinc, 3443, 471, 0, 31, 17, 1240, 3)
  part('Locking hatch handle', 0.39, 0, 0)
  box(rubber, 3469, 556, 0, 28, 47, 111, 6)
  pin(zinc, 3490, 556, 0, 19, 34, 'x', 18)
  box(alloy, 3509, 556, 0, 18, 18, 126, 8)
  pin(graphite, 3518, 556, 0, 8, 4, 'x', 16)
  part('License plate bracket', 0.35, 0.01, 0.08)
  box(black, 3485, 628, 399, 22, 169, 321, 5)
  box(graphite, 3498, 735, 399, 46, 16, 130, 5)
  for (const s of sides) pin(zinc, 3498, 705, 399 + s * 133, 4, 6, 'x')
  // Small geometric mountain badge in the colour of the side graphics.
  part('Abode enamel badge', 0.31, 0.02, -0.1)
  box(black, 3483, 617, -403, 14, 100, 186, 8)
  const relief = new T.Shape([[-77, -29], [-27, 31], [2, 2], [28, 19], [76, -29]]
    .map(p => new T.Vector2(...p)))
  add(teal, panel(relief, 2).rotateY(halfPi), 3491, 617, -403)
  box(pearl, 3492, 580, -403, 2, 4, 153)
  pin(0xf6bb51, 3492, 636, -463, 12, 3, 'x', 16)
}

// Both gas springs have a fixed-length barrel and a sliding piston rod.
// The rotating hatch defines one ball joint. The other stays on the wall.
function spring(group, s) {
  const base = new T.Vector3(2.899, 1.343, s * 0.707)
  const top = new T.Vector3(3.34, 1.12, base.z)
  const axis = new T.Vector3(0, 0, 1)
  const direction = new T.Vector3()
  const name = hand(s) + ' hatch strut'
  const barrel = batch(group, name, 'towDoor', ({ pin, part }) => {
    part(name, -0.07, 0.08, s * 0.28)
    pin(black, 0, 224, 0, 12, 412, 'y', 12)
    pin(zinc, 0, 434, 0, 11, 9, 'y')
    pin(black, 0, 14, 0, 9, 27, 'y')
    pin(black, 0, 0, 0, 14, 22, 'z', 14)
    pin(zinc, 0, 0, s * 13, 7, 56)
  })
  barrel.position.copy(base)
  const rod = batch(group, name + ' piston', 'towDoor', ({ pin, part }) => {
    part(name + ' piston', 0.29, 0, s * 0.28)
    pin(alloy, 0, -213, 0, 5.6, 408, 'y', 10)
    pin(black, 0, 0, 0, 14, 21, 'z', 14)
    pin(zinc, 0, 0, 0, 7, 26)
  })
  return hinge => {
    rod.position.copy(top).sub(hinge.position).applyAxisAngle(axis, hinge.rotation.z).add(hinge.position)
    direction.subVectors(rod.position, base)
    rod.rotation.z = barrel.rotation.z = Math.atan2(-direction.x, direction.y)
  }
}

export function makeCamperBody(plateMaterial) {
  const group = new T.Group(), door = new T.Group()
  group.name = 'Abode teardrop shell'
  door.name = 'Galley liftgate'
  door.position.set(pivot[0] / 1000, pivot[1] / 1000, 0)
  group.add(door)
  const floor = batch(group, 'Composite floor', 'towBox', ({ part, box }) => {
    part('Composite floor', 0, -0.1, 0)
    box(0xd6d8d5, 2276.5, 446.5, 0, 2355, 27, inside * 2, 4)
  })
  floor.userData.assembly.deck = true
  batch(group, 'Teardrop sidewalls', 'towBox', walls)
  batch(group, 'Cabin roof', 'towBox', roofSkin)
  batch(door, 'Composite hatch and fittings', 'towDoor', hatch)
  const light = lights(group, door)
  const plate = new T.Mesh(new T.PlaneGeometry(0.3048, 0.142), plateMaterial)
  plate.name = 'Trailer license plate'
  plate.userData.plate = true
  plate.userData.assembly = { section: 'towDoor', name: plate.name, offset: [0.52, 0, 0.12] }
  plate.position.set(3.498, 0.628, 0.399)
  plate.rotation.y = halfPi
  door.add(plate)
  for (const mesh of door.children) {
    mesh.position.sub(door.position)
    if (mesh !== plate) mesh.userData.trailerDoor = true
  }
  const aperture = new T.Mesh(new T.PlaneGeometry(1.236, 0.85), new T.MeshBasicMaterial({ visible: false }))
  aperture.name = 'Galley hatch hit area'
  aperture.rotation.y = halfPi
  aperture.position.set(3.456, 0.91, 0)
  group.add(aperture)
  aperture.userData.trailerDoor = door.userData.trailerDoor = true
  const cabin = sides.map(s => cabinDoor(group, s))
  const struts = sides.map(s => spring(group, s))
  function update(open, signals = {}, cabinOpen = 0) {
    door.rotation.z = 1.17 * open
    for (const move of struts) move(door)
    for (const [i, panel] of cabin.entries()) panel.rotation.y = -sides[i] * 1.87 * cabinOpen
    light(signals)
  }
  update(0)
  return { group, door, aperture, plate, update }
}
