import * as T from 'three'
import { casting } from './trailRoof.js'

// Road Toad Abode, 13-inch wheel / two-shelf layout.
// https://roadtoadcampers.com/rt-specs.htm (dimensions A-F and CT)
// All stations in mm from the hitch ball. Keep a 48 mm channel at either
// side of the worktop for the two gas struts when the hatch is down.
const ivory = 0xf3f0e7, black = 0x21252b, steel = 0xb8c2c7, brass = 0xc49349
const birch = 0xe3b075, sage = 0x486857, clay = 0xb85234, linen = 0xf2e3cb
const { sin, cos, PI } = Math
const sides = [-1, 1]
const counter = 36.25 * 25.4

function tube(add, color, radius, points, closed = false) {
  const path = new T.CatmullRomCurve3(points.map(v => new T.Vector3(...v)), closed)
  add(color, new T.TubeGeometry(path, Math.max(points.length, 12), radius, 6, closed))
}

// Form a single closed, softly crowned surface, including the seam at the
// perimeter. The corners tuck in as the fabric rises towards the middle.
function cushion({ add }, color, x, y, z, depth, width, rise, quilt = false) {
  const m = quilt ? 24 : 14, n = quilt ? 28 : 18
  const points = [], indices = [], seam = []
  for (const side of [1, -1]) {
    const start = points.length / 3
    for (let i = 0; i <= m; i++) {
      const u = i / m, a = u * 2 - 1
      for (let j = 0; j <= n; j++) {
        const v = j / n, b = v * 2 - 1
        const profile = (1 - a ** 6) * (1 - b ** 6)
        const p = x + a * depth * 0.5 * (1 - 0.035 * b ** 10)
        const r = z + b * width * 0.5 * (1 - 0.045 * a ** 10)
        const edge = y + (quilt ? 3 : 5) * sin(9 * a + b) * cos(6 * b)
        const folds = quilt
          ? 0.48 + 0.52 * (sin(u * 6 * PI) ** 2 + sin(v * 7 * PI) ** 2) * 0.5
          : 1 + 0.05 * cos(22 * b + 5 * a) * a ** 2 + 0.04 * sin(26 * a + b) * b ** 2
        // Flatten the underside of the quilt against the mattress.
        const h = quilt && side < 0
          ? T.MathUtils.lerp(edge, 591, profile ** 0.23)
          : edge + side * rise * profile ** (quilt ? 0.22 : 0.45) * folds
        points.push(p, h, r)
        if (side > 0) {
          if (i === 0) seam[j] = [p, edge, r]
          else if (j === n) seam[n + i] = [p, edge, r]
          else if (i === m) seam[n + m + n - j] = [p, edge, r]
          else if (j === 0) seam[2 * (m + n) - i] = [p, edge, r]
        }
        if (i && j) {
          const k = start + i * (n + 1) + j
          const tri = [k - n - 2, k - n - 1, k, k - n - 2, k, k - 1]
          indices.push(...(side > 0 ? tri : tri.reverse()))
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  add(color, g)
  tube(add, quilt ? 0x335042 : 0xcabfac, 3, seam, true)
}

function bedding(tools) {
  const { part, box, add } = tools
  part('Queen foam mattress', 0, -0.23, 0)
  box(0xb5b09e, 2102, 524, 0, 1952, 128, 1452, 36)
  box(ivory, 2102, 566, 0, 1954, 50, 1454, 24)
  for (const s of sides) {
    part(s > 0 ? 'Left linen pillow' : 'Right linen pillow', -0.1, 0.23, 0.23 * s)
    cushion(tools, linen, 1370, 666, 360 * s, 469, 661, 79)
  }
  part('Channel-stitched quilt', 0.02, 0.06, 0)
  cushion(tools, sage, 2338, 626, 0, 1440, 1450, 38, true)

  // The throw follows the quilt across the bed and turns down over both
  // sides. Narrow selvedges and cotton fringe stand proud of the weave.
  part('Woven striped throw', -0.06, 0.35, 0)
  function band(x, length, shift, color) {
    const g = new T.BoxGeometry(length, 11, 1460, 1, 1, 24)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = x + p.getX(i), b = p.getZ(i)
      const drape = Math.max(0, (Math.abs(b) - 625) / 105)
      p.setXYZ(i, a + 6 * sin(b / 94), p.getY(i) + 668 + shift +
        2 * sin(b / 55) - 55 * drape ** 4, b)
    }
    g.computeVertexNormals()
    add(color, g)
  }
  band(1868, 279, 0, 0xcc8b40)
  for (const s of sides) {
    for (const [gap, width, color] of [[77, 5, linen], [94, 16, ivory], [112, 7, clay]])
      band(1868 + gap * s, width, 2, color)
    for (let i = 0; i < 14; i++)
      box(linen, 1734 + 20 * i, 604 + i % 3, 730 * s, 8, 29, 5)
  }
}

// The two rows of open bins step back to leave space for the sleeper's feet.
function cubbies({ add, box, part }, y, x, height, upper) {
  part(upper ? 'Upper storage shelf' : 'Footwell storage shelf', 0.24, upper ? 0.47 : 0.12, 0)
  const length = 2773 - x
  box(0xd9dbd6, x + length / 2, y + 6, 0, length, 12, 1472)
  box(0xd9dbd6, x + length / 2, y + height - 6, 0, length, 12, 1472)
  for (const z of [-730, -243, 243, 730])
    box(0xc2c5bc, x + length / 2, y + height / 2, z, length, height - 24, 12)
  const shape = new T.Shape()
  shape.moveTo(-736, 0)
  shape.lineTo(736, 0)
  shape.lineTo(736, height)
  shape.lineTo(-736, height)
  shape.closePath()
  for (const z of [-486, 0, 486]) {
    const opening = new T.Path()
    for (const [i, dx] of [139, -139, -139, 139].entries()) {
      opening.absarc(z + dx, i < 2 ? height - 90 : 92, 55, i * PI / 2, (i + 1) * PI / 2)
    }
    shape.holes.push(opening)
  }
  const g = new T.ExtrudeGeometry(shape, {
    depth: 12, bevelSize: 1, bevelThickness: 1, bevelSegments: 1, curveSegments: 5,
  })
  add(ivory, g.rotateY(-PI / 2), x, y, 0)
  for (const z of [-486, 0, 486]) {
    box(0x63625f, 2768, y + height / 2, z, 6, height - 24, 470)
    box(brass, x + 4, y + 58, z, 6, 8, 418, 2)
  }
}

function cabin(tools) {
  const { part, box, add, pin } = tools
  cubbies(tools, 920, 2548, 228, false)
  cubbies(tools, 1150, 2430, 304, true)
  for (const s of sides) {
    const z = s * 475
    part(s > 0 ? 'Left reading lamp' : 'Right reading lamp', -0.19, 0.42, s * 0.28)
    pin(black, 1077, 930, z, 44, 16, 'x', 20)
    pin(brass, 1086, 930, z, 31, 8, 'x', 20)
    pin(black, 1092, 912, z, 6, 6, 'x')
    tube(add, black, 8, [[1087, 936, z], [1141, 964, z], [1230, 1016, z], [1270, 990, z]])
    const cone = new T.CylinderGeometry(22, 46, 64, 24).rotateZ(0.45)
    add(brass, cone, 1283, 962, z)
    add(0xffe39c, new T.CylinderGeometry(41, 41, 4, 24).rotateZ(0.45), 1298, 932, z)

    // A rolled fleece and its two retaining straps sit inside each open bin.
    part(s > 0 ? 'Left fleece roll' : 'Right fleece roll', -0.78, 0.51, s * 0.43)
    pin(s > 0 ? clay : sage, 2546, 1246, 486 * s, 84, 408, 'z', 24)
    for (const dz of [-129, 129]) pin(0xd9b47b, 2546, 1246, 486 * s + dz, 86, 27, 'z', 24)
  }
  part('Trail guides', -0.78, 0.46, 0)
  for (let i = 0; i < 5; i++) {
    const z = -108 + 37 * i, height = 145 + i % 3 * 10
    box([clay, brass, sage, 0x4d7480, 0xa54a35][i], 2654, 1162 + height / 2, z, 198, height, 33, 3)
    for (const dy of [20, 39, height - 18]) box(linen, 2554, 1162 + dy, z, 2, 4, 27)
  }
}

function galley({ part, box, pin }) {
  // Partial bulkhead: the mattress runs beneath the forward end of the
  // worktop. Behind the footwell is the separate 12-inch-deep luggage bay.
  part('Galley bulkhead', 0.38, 0.28, 0)
  box(ivory, 2780, (1454 + counter) / 2, 0, 16, 1454 - counter, 1474)
  box(0xcfcbc1, 2780, 1443, 0, 23, 23, 1475, 4)
  // Follow the curve up to the hatch pivot and seal the top shelf from
  // the kitchen. The cap stays fixed when the hatch is lifted.
  box(0xe6e6df, 2731, 1481, 0, 120, 13, 1476, 3, -0.6)
  part('Footwell partition', 0.3, -0.24, 0)
  box(0xd9dcd8, 3090, 675, 0, 20, 430, 1472)
  box(0xc4c3bb, 3235, 503, 0, 270, 13, 1472)
  box(black, 3235, 511, 0, 269, 3, 1472)
  part('Galley countertop', 0.4, 0.04, 0)
  box(ivory, 3065, counter - 19, 0, 610, 38, 1476, 6)
  box(steel, 3367, counter - 18, 0, 8, 33, 1475, 2)
  box(0x848887, 3371, counter - 26, 0, 2, 3, 1467)
  for (const s of sides) {
    box(0xb2b4ae, 3062, counter - 44, 725 * s, 598, 13, 23)
    for (const z of [180, 540, 715]) pin(0x777d81, 3373, counter - 13, z * s, 3, 3, 'x')
  }
}

function luggage({ part, add, box, pin }) {
  part('Insulated picnic cooler', 0.78, -0.16, 0.32)
  box(black, 3233, 537, 357, 238, 49, 505, 15)
  box(0xb62022, 3233, 660, 357, 250, 240, 525, 23)
  box(steel, 3233, 776, 357, 253, 11, 528, 5)
  box(0xd3332e, 3233, 808, 357, 250, 59, 525, 23)
  box(steel, 3360, 778, 357, 10, 58, 44, 3)
  box(black, 3367, 764, 357, 6, 27, 29, 3)
  box(steel, 3367, 789, 357, 13, 27, 36, 2)
  for (const s of sides) {
    const z = 357 + s * 265
    box(steel, 3233, 724, z, 115, 49, 10, 3)
    tube(add, steel, 7, [[3182, 728, z], [3181, 684, z + s * 24],
      [3285, 684, z + s * 24], [3284, 728, z]])
    pin(black, 3233, 679, z + s * 27, 10, 70, 'x', 12)
  }
  // A soft-sided gear tote with bound seams and twin carry loops.
  part('Canvas gear tote', 0.78, -0.14, -0.34)
  box(0x31545c, 3228, 646, -345, 228, 267, 555, 24)
  box(black, 3228, 775, -345, 231, 25, 559, 11)
  box(0x487980, 3228, 791, -345, 230, 22, 557, 10)
  for (const dz of [-152, 152]) {
    box(0xc99864, 3342, 655, -345 + dz, 7, 238, 41, 2)
    box(0x85663f, 3348, 709, -345 + dz, 7, 42, 45, 2)
    pin(brass, 3353, 709, -345 + dz, 5, 5, 'x')
  }
  tube(add, 0xbc8756, 12, [[3345, 774, -497], [3328, 822, -430], [3328, 822, -260], [3345, 774, -193]])
  box(0xd7ae72, 3344, 669, -345, 6, 55, 96, 3)
  box(0x946133, 3348, 671, -345, 3, 28, 64, 2)
}

function stove({ part, box, pin, add }) {
  const x = 3056, y = counter
  part('Two-burner camp stove', 0.61, 0.29, 0.28)
  box(0x385a47, x, y + 39, 332, 334, 63, 569, 14)
  box(0xabb8ad, x, y + 71, 332, 319, 12, 552, 6)
  for (const s of sides) {
    const z = 332 + 136 * s
    for (const j of sides) pin(black, x + 125 * j, y + 6, 332 + 234 * s, 12, 12, 'y')
    pin(black, x + 169, y + 40, z, 26, 9, 'x', 20)
    pin(0xd0d4d3, x + 177, y + 40, z, 17, 12, 'x', 16)
    box(black, x + 183, y + 46, z, 4, 12, 4)
    pin(0x697773, x, y + 78, z, 93, 6, 'y', 32)
    pin(black, x, y + 83, z, 59, 9, 'y', 24)
    pin(steel, x, y + 89, z, 45, 9, 'y', 24)
    pin(black, x, y + 95, z, 39, 5, 'y', 24)
    add(black, new T.TorusGeometry(103, 5, 5, 32).rotateX(PI / 2), x, y + 97, z)
    for (let n = 0; n < 4; n++) {
      const rod = new T.BoxGeometry(70, 21, 6).translate(77, 0, 0)
      add(black, rod.rotateY(n * PI / 2), x, y + 96, z)
    }
  }
  box(brass, x + 168, y + 40, 332, 6, 20, 82, 3)

  // Octagonal moka pot on the left grate, with a raised pour lip and
  // thermoset handle. All rings share the same eight-sided profile.
  part('Stovetop espresso maker', 0.68, 0.6, 0.47)
  const h = y + 107, z = 468
  const ring = (lo, hi, start, end, c = steel) =>
    add(c, new T.CylinderGeometry(hi, lo, end - start, 8), x, h + (start + end) / 2, z)
  ring(59, 43, 0, 86)
  ring(45, 44, 86, 98, black)
  ring(44, 64, 98, 182)
  ring(65, 65, 182, 189, black)
  ring(66, 14, 189, 203)
  ring(13, 20, 203, 224, black)
  pin(brass, x + 49, h + 57, z, 6, 8, 'x')
  tube(add, black, 12, [[x, h + 167, z + 48], [x, h + 177, z + 101],
    [x, h + 97, z + 113], [x, h + 59, z + 81]])
  add(steel, new T.CylinderGeometry(20, 9, 58, 5).rotateX(-0.74), x, h + 163, z - 61)
}

function pantry({ part, box, pin, add }) {
  const y = counter
  part('Spice rack', 0.47, 0.52, -0.22)
  box(birch, 2850, y + 134, -351, 124, 16, 530, 4)
  for (const s of sides) box(birch, 2850, y + 178, -351 + s * 256, 124, 82, 15, 4)
  pin(brass, 2905, y + 186, -351, 6, 509, 'z', 12)
  for (let i = 0; i < 5; i++) {
    const z = -351 + (i - 2) * 96
    part('Spice tin ' + (i + 1), 0.47, 0.7 + i % 2 * 0.11, -0.22 + (i - 2) * 0.082)
    pin([clay, 0x415455, sage, 0xcd942e, 0x944c41][i], 2848, y + 196, z, 39, 108, 'y', 16)
    pin(linen, 2848, y + 209, z, 40, 41, 'y', 16)
    pin(brass, 2848, y + 254, z, 41, 12, 'y', 16)
    pin(black, 2888, y + 211, z, 9, 3, 'x', 6)
  }
  part('Maple serving board', 0.68, 0.2, -0.22)
  box(birch, 3109, y + 11, -344, 269, 22, 500, 10)
  for (const s of sides) box(0x895d38, 3109, y + 11, -344 + s * 190, 269, 22.5, 12)
  for (const s of sides) {
    const z = -344 + 99 * s
    part(s > 0 ? 'Pine enamel mug' : 'Rust enamel mug', 0.76, 0.34, -0.22 + s * 0.17)
    const profile = [[0, 0], [48, 0], [52, 6], [54, 98], [49, 98], [47, 9], [0, 9]]
    const paint = s > 0 ? sage : clay
    const cup = new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 20)
    add(paint, cup, 3109, y + 22, z)
    pin(linen, 3109, y + 31, z, 47, 3, 'y', 20)
    add(ivory, new T.TorusGeometry(52, 4, 6, 20).rotateX(PI / 2), 3109, y + 120, z)
    tube(add, paint, 8, [[3109, y + 101, z + 51 * s], [3109, y + 100, z + 88 * s],
      [3109, y + 63, z + 87 * s], [3109, y + 44, z + 50 * s]])
  }
}

export function makeCamperInterior() {
  const group = new T.Group()
  group.name = 'Abode cabin and galley'
  // Batch stationary finishes. The assembly boundaries retained by casting
  // let Exploded View still pick and separate each article independently.
  function fit(name, build, metallic, roughness, section) {
    const mesh = casting(name, build, metallic, section)
    mesh.material.roughness = roughness
    group.add(mesh)
  }
  fit('Camper bedding', bedding, 0, 0.92, 'towCargo')
  fit('Cabin fittings', cabin, 0.11, 0.52, 'towCargo')
  fit('Galley cabinetry', galley, 0.09, 0.48, 'towGalley')
  fit('Galley luggage', luggage, 0.04, 0.59, 'towGalley')
  fit('Cookware', stove, 0.52, 0.31, 'towGalley')
  fit('Tea service', pantry, 0.08, 0.39, 'towGalley')
  return group
}
