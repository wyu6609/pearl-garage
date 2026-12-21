import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { barTop, barX, boxCenter } from '../roofKit.js'
import { ease } from '../rack.js'

// Millimetres from the forward hinge. The proportions follow a 210 x 130 cm
// aluminium wedge with an 18 cm closed shell and a 145 cm open height.
const length = 2100,
  width = 1300,
  hinge = 108
const opening = 0.657,
  span = length - 36
const peak = span * Math.sin(opening),
  ridge = span * Math.cos(opening)
const origin = boxCenter - length / 2000
const black = 0x121419,
  trim = 0x242830,
  rubber = 0x0b0c0f,
  alloy = 0x848a91
const sides = [-1, 1]
const { sin, cos, PI } = Math

// Each rigid assembly shares one draw call across the powder coat, seals,
// fasteners and bare metal. Cylinders run along Y unless rotated.
function casting(parent, name, material, build) {
  const pieces = []
  build((color, geometry, x, y, z) => {
    const part = geometry.index ? geometry.toNonIndexed() : geometry
    part.translate(x, y, z)
    part.deleteAttribute('uv')
    const t = new T.Color(color)
    const colors = new Float32Array(3 * part.attributes.position.count)
    for (let i = 0; i < colors.length; i += 3) t.toArray(colors, i)
    part.setAttribute('color', new T.BufferAttribute(colors, 3))
    pieces.push(part)
  })
  const mesh = new T.Mesh(mergeGeometries(pieces), material)
  mesh.name = name
  parent.add(mesh)
  return mesh
}

const block = (x, y, z) => new T.BoxGeometry(x, y, z)
const tube = (r, h) => new T.CylinderGeometry(r, r, h, 12)
const pin = (r, h) => tube(r, h).rotateX(PI / 2)
function shell(w, d, h, r = 35, bevel = 3, hollow = false) {
  const shape = new T.Shape()
  const a = w / 2 - bevel,
    b = d / 2 - bevel
  shape.moveTo(-a + r, -b)
  shape.lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r)
  shape.lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b)
  shape.lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r)
  shape.lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b)
  if (hollow) {
    const cutout = new T.Path()
    cutout
      .moveTo(-a + 38, -b + 38)
      .lineTo(-a + 38, b - 38)
      .lineTo(a - 38, b - 38)
      .lineTo(a - 38, -b + 38)
      .closePath()
    shape.holes.push(cutout)
  }
  return new T.ExtrudeGeometry(shape, {
    depth: h - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  })
    .translate(0, 0, bevel - h / 2)
    .rotateX(-PI / 2)
}

function casework(root, metal) {
  const clamps = []
  const catches = [185, 1235, 2015]
  casting(root, 'Aluminium platform', metal, (add) => {
    add(black, shell(length, width, 68), 1050, 68, 0)
    add(rubber, shell(2098, 1294, 10, 34, 1), 1050, 106, 0)
    add(rubber, pin(13, 1220), 19, 114, 0)
    for (const s of sides) {
      add(trim, block(1950, 34, 54), 1050, 17, 340 * s)
      add(rubber, block(2020, 9, 3), 1050, 64, 650 * s)
      add(trim, block(2020, 5, 4), 1050, 54, 650 * s)
      add(rubber, block(4, 10, 1210), 1050 + 1049 * s, 71, 0)
      add(trim, pin(15, 430), 8, hinge, s * 332)
      add(alloy, pin(7, 82), 8, hinge, s * 602)
      for (const x of [460, ...catches]) {
        add(trim, block(57, 48, 9), x, 75, s * 655)
        for (const dx of [-18, 18]) add(alloy, pin(3, 6), x + dx, 64, s * 660)
      }
      for (const bar of barX) {
        const x = (bar - origin) * 1000
        for (const dx of [-52, 52]) add(alloy, tube(3, 47), x + dx, -13, s * 340)
      }
    }
    for (const s of sides) {
      add(black, block(50, 34, 76), 1890 + s * 160, 80, 678 - s * 23)
      add(alloy, tube(8, 58).rotateZ(PI / 2), 1890 + s * 160, 84, 708 - s * 23)
    }
  })
  // Keeper plates swing under the two WingBars before tightening.
  for (const bar of barX)
    for (const side of sides) {
      const plate = casting(root, 'Bar clamp', metal, (add) => {
        add(trim, block(128, 8, 42), 52, 0, 0)
        for (const dx of [0, 104]) add(alloy, tube(6, 6), dx, -6, 0)
      })
      plate.position.set((bar - origin) * 1000 - 52, -36, 340 * side)
      clamps.push(plate)
    }
  const lid = casting(root, 'Hinged hard shell', metal, (add) => {
    add(black, shell(length, width, 69, 35, 3, true), 1050, 39, 0)
    add(0x1b1e23, shell(2050, 1240, 15, 36, 4), 1050, 73, 0)
    for (let i = -3; i <= 3; i++) add(trim, shell(1850, 44, 10, 12, 3), 1050, 80, i * 135)
    for (const s of sides) {
      add(trim, block(2020, 6, 5), 1050, 54, 649 * s)
      add(rubber, block(2020, 9, 3), 1050, 47, 650 * s)
      add(black, block(4, 9, 1210), 1050 + 1049 * s, 43, 0)
      add(black, block(2010, 17, 24), 1050, 93, 540 * s)
      add(0x40444a, block(1988, 2, 7), 1050, 102, 540 * s)
      for (const x of [100, 1050, 2000]) add(trim, block(54, 24, 36), x, 82, 540 * s)
      for (const x of [1050, ...catches]) {
        add(trim, block(48, 46, 10), x, 31, s * 655)
        add(alloy, pin(5, 10), x, 32, s * 662)
      }
      add(0xc0c4c6, block(107, 30, 4), 1490, 30, 651 * s)
      for (const dx of [-18, 12])
        for (const flip of sides)
          add(black, block(8, 24, 5).rotateZ(flip * 0.65), 1490 + dx - flip * 7, 30, s * 652)
    }
  })
  lid.position.y = hinge

  const latches = [],
    struts = []
  for (const side of sides) {
    const latch = casting(root, 'Toggle catches', metal, (add) => {
      for (const x of catches) {
        add(black, block(37, 44, 15), x, 18, 0)
        for (const dx of [-15, 15]) add(alloy, block(4, 43, 4), x + dx, 38, side * 8)
        add(alloy, block(34, 4, 6), x, 59, side * 6)
        add(0x484a50, block(34, 12, 6), x, 11, side * 9)
      }
    })
    latch.position.set(0, 81, side * 665)
    latches.push(latch)
    const piston = casting(root, 'Gas spring', metal, (add) => {
      add(alloy, tube(6, 456), 0, 228, 0)
      add(trim, pin(13, 21), 0, 0, 0)
    })
    const sleeve = casting(root, 'Gas spring sleeve', metal, (add) => {
      add(black, tube(12, 480), 0, -240, 0)
      add(trim, tube(14, 25), 0, -469, 0)
      add(trim, pin(13, 21), 0, 0, 0)
    })
    piston.position.set(460, 78, side * 674)
    struts.push({ piston, sleeve })
  }

  return (lock, release, angle) => {
    for (const plate of clamps) {
      plate.rotation.y = ((1 - lock) * PI) / 2
      plate.position.y = -35 - (1 - lock) * 14
    }
    lid.rotation.z = angle
    for (const latch of latches) latch.rotation.x = Math.sign(latch.position.z) * release * 2.74
    for (const { piston, sleeve } of struts) {
      sleeve.position.set(
        1050 * cos(angle) - 32 * sin(angle),
        hinge + 1050 * sin(angle) + 32 * cos(angle),
        piston.position.z,
      )
      sleeve.rotation.z = piston.rotation.z = Math.atan2(
        piston.position.x - sleeve.position.x,
        sleeve.position.y - piston.position.y,
      )
    }
  }
}

// Stitch an arched doorway into a panel, with continuous fabric all the
// way around the hole. Trace corresponding points on its inner and outer
// boundary along rays from inside. Include every corner of both paths.
function wall(outline, door, point, screened = false) {
  const center = door.reduce((c, p) => c.add(p), new T.Vector2()).divideScalar(door.length)
  const rays = [...outline, ...door].map((p) => p.clone().sub(center).normalize())
  for (let i = 0; i < 160; i++) rays.push(new T.Vector2(cos((i * PI) / 80), sin((i * PI) / 80)))
  rays.sort((a, b) => a.angle() - b.angle())
  rays.push(rays[0])
  function distance(path, ray) {
    let d = Infinity
    path.forEach((a, i) => {
      const edge = path[(i + 1) % path.length].clone().sub(a)
      const m = ray.cross(edge)
      if (Math.abs(m) < 1e-7) return
      const start = a.clone().sub(center)
      const t = start.cross(ray) / m
      const r = start.cross(edge) / m
      if (r > 0 && t >= -1e-6 && t <= 1.000001) d = Math.min(d, r)
    })
    return d
  }
  const pos = [],
    colors = [],
    indices = []
  for (const ray of rays) {
    const inner = distance(door, ray)
    const outer = distance(outline, ray)
    const bands = [
      [0, 0x111216],
      [6, 0x16171c],
      [9, 0x8c8f92],
      [12, 0x111316],
      [23, 0x13161b],
      [29, 0x222328],
    ]
    for (let j = 1; j <= 12; j++) bands.push([29 + ((outer - inner - 43) * j) / 12, 0x27282c])
    bands.push([outer - inner - 8, 0x12151b], [outer - inner, 0x333842])
    if (screened) bands.unshift([-inner, 0x0a0c11], [-6, 0x0c0e14])
    for (let j = 0; j < bands.length; j++) {
      const [offset, color] = bands[j]
      const x = center.x + ray.x * (inner + offset),
        y = center.y + ray.y * (inner + offset)
      const h = easedFold(x, y, offset, outer - inner)
      const n = pos.length / 3,
        k = n - bands.length
      pos.push(...point(x, y, h))
      const tint = new T.Color(color)
      tint.multiplyScalar(0.48 + 0.52 * ease(y, 5, 460)).toArray(colors, n * 3)
      if (j && k >= 0) indices.push(k - 1, k, n, k - 1, n, n - 1)
    }
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

// Small creases radiate from the stressed corners. The hems and zipper
// tape remain taut, so adjacent panels always meet at the same seams.
function easedFold(x, y, d, max) {
  const wrinkle = 7 * sin(0.023 * x + 0.033 * y) + 4 * sin(0.049 * x - 0.016 * y)
  return (wrinkle - 14) * ease(d, 22, 110) * ease(max - d, 0, 120)
}

function makeCanvas(root, metal) {
  const panels = new T.Group()
  panels.name = 'Ripstop walls'
  panels.matrixAutoUpdate = false
  root.add(panels)
  const fabric = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    side: T.DoubleSide,
  })
  const triangle = [new T.Vector2(0, 0), new T.Vector2(ridge, peak), new T.Vector2(span, 0)]
  const door = new T.Path()
  door.moveTo(1005, 70)
  door.lineTo(1730, 70).bezierCurveTo(1930, 70, 1920, 145, 1860, 315)
  door.lineTo(1660, 906).bezierCurveTo(1618, 1034, 1531, 1036, 1404, 935)
  door.lineTo(963, 585).bezierCurveTo(830, 481, 826, 400, 826, 255)
  door.quadraticCurveTo(826, 70, 1005, 70)
  const back = new T.Path()
  back.moveTo(-310, 104)
  back.lineTo(310, 104).quadraticCurveTo(472, 104, 472, 276)
  back.lineTo(472, 616).bezierCurveTo(472, 951, -472, 951, -472, 616)
  back.lineTo(-472, 276).quadraticCurveTo(-472, 104, -310, 104)
  const canvas = sides.map((s) =>
    wall(triangle, door.getPoints(16).slice(0, -1), (x, y, h) => [x, y, s * (612 + h)], s < 0),
  )
  const rake = (span - ridge) / peak
  canvas.push(
    wall(
      [
        new T.Vector2(-612, 0),
        new T.Vector2(612, 0),
        new T.Vector2(612, peak),
        new T.Vector2(-612, peak),
      ],
      back.getPoints(16).slice(0, -1),
      (z, y, h) => [span - y * rake + h, y, z],
    ),
  )
  const walls = new T.Mesh(mergeGeometries(canvas), fabric)
  walls.name = 'Side entrance and rear window'
  panels.add(walls)

  casting(panels, 'Door rolls and webbing', fabric, (add) => {
    add(0x17181a, pin(36, 772), span - 20, 61, 0)
    for (const s of sides) add(trim, pin(40, 35), span - 20, 61, 303 * s)
    add(0x1e2129, tube(31, 845).rotateZ(PI / 2), 1360, 38, 610)
    for (const x of [1060, 1660]) add(black, tube(33, 36).rotateZ(PI / 2), x, 38, 610)
    for (const s of sides) {
      const cushion = new T.SphereGeometry(1, 20, 12)
      const v = cushion.attributes.position
      for (let i = 0; i < v.array.length; i++)
        v.array[i] = Math.sign(v.array[i]) * Math.pow(Math.abs(v.array[i]), 0.55)
      cushion.computeVertexNormals()
      add(0x282a30, cushion.scale(182, 45, 228).rotateY(0.065 * s), 521, 46, 277 * s)
      add(0x97999c, block(10, 31, 8).rotateZ(-0.26), 832, 233, s * 619)
      add(0x67513a, block(6, 52, 7).rotateZ(0.32), 829, 195, s * 618)
    }
  })

  // Soft falloff into the dark corners under the lid and under the pillows.
  const bed = new T.PlaneGeometry(2040, 1224, 54, 30).rotateX(-PI / 2).translate(1044, 5, 0)
  const surface = bed.attributes.position
  const bedding = []
  for (let i = 0; i < surface.count; i++) {
    const x = surface.getX(i),
      z = Math.abs(surface.getZ(i))
    const light = ease(x, 140, 1550) * 0.5 + ease(612 - z, 0, 180) * 0.36 + 0.1
    const occlusion = ease(Math.max(Math.abs(x - 521) - 100, Math.abs(z - 277) - 140), 30, 174)
    new T.Color(0x34363a).multiplyScalar(light * (0.14 + 0.86 * occlusion)).toArray(bedding, i * 3)
  }
  bed.setAttribute('color', new T.Float32BufferAttribute(bedding, 3))
  panels.add(new T.Mesh(bed, fabric))

  const fly = new T.Group()
  fly.name = 'Rainfly'
  panels.add(fly)
  fly.position.set(ridge, peak, 0)
  const sail = new T.PlaneGeometry(730, 1260, 28, 28).rotateX(-PI / 2).translate(365, 0, 0)
  const p = sail.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / 730,
      v = p.getZ(i) / 630
    const sag = sin(u * PI) * (1 - v * v) * (17 + sin(v * 16 + u * 4) * 5 + sin(v * 38 - u * 9) * 2)
    p.setXYZ(i, 730 * u, -sag + 6 * sin(v * 10) * sin(u * PI), v * (612 + 28 * u))
  }
  sail.computeVertexNormals()
  casting(fly, 'Awning and rolled edge', fabric, (add) => {
    add(0x323338, sail, 0, 0, 0)
    add(black, pin(9, 1280), 730, 0, 0)
    for (const s of sides)
      add(
        black,
        tube(6, 730)
          .rotateZ(PI / 2)
          .rotateY(-s * 0.038),
        365,
        0,
        626 * s,
      )
  })
  const rods = casting(panels, 'Awning stays', metal, (add) => {
    for (const s of sides) add(alloy, tube(3, 1), 0, 0.5, s * 637)
  })
  rods.position.set(2072, 0, 0)
  return (angle, extend) => {
    // Map the full-size pattern onto the exact three points of the
    // moving wedge. The front stays pinned and the peak rides the lid.
    panels.visible = angle > 0
    panels.matrix.set(
      1,
      (span * cos(angle) - ridge) / peak,
      0,
      0,
      0,
      sin(angle) / sin(opening),
      0,
      hinge,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
    )
    panels.matrixWorldNeedsUpdate = true
    const pitch = Math.atan2(-peak, span - ridge) + 0.147 * ease(angle, 0, 0.083) + 0.658 * extend
    fly.rotation.z = pitch
    const dx = ridge + 730 * cos(pitch) - rods.position.x,
      dy = peak + 730 * sin(pitch)
    rods.scale.y = Math.hypot(dx, dy)
    rods.rotation.z = Math.atan2(-dx, dy)
  }
}

// Stored on its back inside the shell. Pull it through the side door,
// seat the hooks, swing the bundle down and only then extend each tube.
function makeLadder(root, metal) {
  const ladder = new T.Group()
  ladder.name = 'Telescoping ladder'
  root.add(ladder)
  const yaw = 0.142,
    tubeLength = 277
  const sections = []
  for (let i = 0; i < 8; i++) {
    const section = casting(ladder, 'Ladder section ' + (i + 1), metal, (add) => {
      const r = 12 + 1.4 * i
      for (const s of sides) {
        add(0x292c31, tube(r, tubeLength), 160 * s, -tubeLength / 2, 0)
        add(black, tube(r + 5, 33), 160 * s, -16, 0)
        add(0x515357, tube(r + 2, 4), 160 * s, -34, 0)
        add(0xabadaf, block(23, 9, 5), 124 * s, -15, 19)
        if (i === 7) add(rubber, tube(29, 57), 160 * s, 26 - tubeLength, 0)
      }
      add(0x191c20, block(306, 24, 36), 0, -15, 0)
      for (const z of [-12, 0, 12]) add(0x53575d, block(264, 3, 3), 0, -2, z)
    })
    sections.push(section)
  }
  const feet = casting(ladder, 'Rubber feet', metal, (add) => {
    for (const s of sides) add(rubber, shell(66, 60, 26, 12, 4), 160 * s, 13, 0)
  })
  // Soft footprints only come into contact in the last centimetres.
  const shadow = new T.PlaneGeometry(560, 190, 32, 12).rotateX(-PI / 2)
  const points = shadow.attributes.position,
    rgba = []
  for (let i = 0; i < points.count; i++) {
    const dx = (Math.abs(points.getX(i)) - 160) / 109,
      dz = points.getZ(i) / 92
    rgba.push(0.005, 0.006, 0.008, 0.52 * ease(1 - Math.hypot(dx, dz)))
  }
  shadow.setAttribute('color', new T.Float32BufferAttribute(rgba, 4))
  const contact = new T.Mesh(
    shadow,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  contact.layers.set(1)
  feet.add(contact)
  return (t, rideHeight) => {
    ladder.visible = t > 0.095
    // Preserve the footprint as the roof moves on the suspension.
    const height = (barTop + rideHeight) * 1000 + 84
    const lean = Math.atan2(852, height),
      reach = Math.hypot(height, 852)
    const pull = ease(t, 0.43, 0.63),
      hook = ease(t, 0.6, 0.74)
    const swing = ease(t, 0.67, 0.82)
    ladder.position.set(
      1410 + 480 * hook,
      141 + 118 * ease(t, 0.32, 0.475) - 175 * hook,
      -125 + 851 * pull - 18 * hook,
    )
    feet.rotation.x = lean * swing
    ladder.rotation.set(-PI / 2 + swing * (PI / 2 - lean), yaw * hook, 0, 'YXZ')
    let distance = 0
    for (let i = 1; i < sections.length; i++) {
      const start = 0.76 + i * 0.019
      distance += 39 + ((reach - tubeLength - 25) / 7 - 39) * ease(t, start, start + 0.106)
      sections[i].position.y = -distance
    }
    feet.position.y = -distance - tubeLength - 25
    const above = (reach + feet.position.y) * cos(lean)
    contact.visible = above < 65
    contact.position.y = contact.visible ? 1 - above : 0
    contact.scale.setScalar(contact.visible ? 1 : 0)
    contact.material.opacity = 1 - ease(above, 0, 65)
  }
}

export function makeRoofTent() {
  const root = new T.Group()
  root.name = 'Wedge roof tent'
  root.position.set(origin, barTop, 0)
  root.scale.setScalar(0.001)
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.39, metalness: 0.38 })
  const frame = casework(root, metal),
    canvas = makeCanvas(root, metal),
    ladder = makeLadder(root, metal)
  function pose(drop, lock, deploy = 0, rideHeight = 0) {
    root.visible = drop > 0
    root.position.y = barTop + 0.5 * (1 - drop)
    root.rotation.z = 0.034 * (1 - drop)
    const alpha = ease(drop, 0, 0.135)
    metal.transparent = alpha < 1
    metal.depthWrite = alpha === 1
    metal.opacity = alpha
    const t = lock === 1 ? deploy : 0
    const angle = opening * ease(t, 0.095, 0.61)
    frame(lock, ease(t, 0, 0.105), angle)
    canvas(angle, ease(t, 0.45, 0.715))
    ladder(t, rideHeight)
  }
  pose(0, 0)
  return { root, pose }
}
