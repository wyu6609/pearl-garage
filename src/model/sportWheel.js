import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { centerCap } from './wheelCap.js'

// Dimensions below are millimetres in the wheel frame. The spacer moves
// the complete wheel and its fasteners together at the hub.
const size = '255/25 R22'
const bead = 22 * 25.4 / 2
const crown = bead + 255 * 0.25
export const sportRadius = crown / 1000
const turn = Math.PI * 2
const polar = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z]
const spokeAngle = (i) => Math.PI / 2 + (i * turn) / 5
export const sportLugs = Array.from({ length: 5 }, (_, i) =>
  polar(0.05715, spokeAngle(i + 0.5), 0.068),
)

function lathe(profile, count = 96) {
  return new T.LatheGeometry(
    profile.map(([r, z]) => new T.Vector2(r, z)),
    count,
  ).rotateX(Math.PI / 2)
}

// Keep the same three draw calls on each hub in Park, on the road and in
// inspection. The four clones share the vertex buffers, including the type.
function part(component, name, roughness, metalness, envMapIntensity) {
  const items = []
  function add(geometry, hex) {
    geometry.deleteAttribute('uv')
    if (!geometry.index) {
      const n = geometry.attributes.position.count
      geometry.setIndex(
        new T.BufferAttribute(
          Uint16Array.from({ length: n }, (_, i) => i),
          1,
        ),
      )
    }
    const color = new T.Color(hex)
    const rgb = new Float32Array(geometry.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
    items.push(geometry)
  }
  function build() {
    const geometry = mergeGeometries(items).scale(0.001, 0.001, 0.001)
    const material = new T.MeshStandardMaterial({
      roughness,
      metalness,
      envMapIntensity,
      vertexColors: true,
      side: T.DoubleSide,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.userData.sportWheel = component
    return mesh
  }
  return { add, build }
}

function facets() {
  const xyz = [],
    indices = []
  function row(points) {
    const index = xyz.length / 3
    for (const point of points) xyz.push(...point)
    return index
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, c, d, a)
  }
  function surface(a, b, c, d) {
    const i = row([a, b, c, d])
    quad(i, i + 1, i + 2, i + 3)
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return { row, quad, surface, build }
}

function tire(add) {
  // Section from the inner bead across the sidewall lettering land to
  // the shoulder. The inner liner stays visible when the tire slides off.
  const side = [
    [crown - 21.5, 113],
    [319.5, 118],
    [318, 121],
    [316.5, 123],
    [315.5, 125],
    [314, 125],
    [313, 124],
    [312, 125.7],
    [294, 125.7],
    [293, 127.5],
    [291.5, 127.5],
    [290, 125],
    [288, 121],
    [286, 118],
    [283, 114],
    [bead, 109],
    [bead, 97],
    [283, 96],
    [293, 109],
    [303, 115],
    [315, 112],
    [crown - 23.5, 101],
    [crown - 18.5, 80],
    [crown - 16.5, 0],
  ]
  const inward = side
    .slice(0, -1)
    .reverse()
    .map(([r, z]) => [r, -z])
  add(lathe([...inward, ...side]), 0x27272a)
  add(
    lathe([
      [crown - 21.5, -113],
      [crown - 12.5, -94],
      [crown - 8.5, 0],
      [crown - 12.5, 94],
      [crown - 21.5, 113],
    ]),
    0x101113,
  )

  // Four real drainage channels. The inner and outer shoulder blocks
  // have different pitches and sweep into the grooves in opposite arcs.
  const top = facets(),
    edges = facets()
  function rib(count, phase, stations) {
    const pitch = turn / count
    for (let i = 0; i < count; i++) {
      let previous
      for (const [z, drop, skew, gap] of stations) {
        const r = crown - drop
        const angle = pitch * (i + phase + skew)
        const a = angle + gap / (2 * r),
          b = angle + pitch - gap / (2 * r)
        const row = [
          polar(r - 10, a, z * 0.968),
          polar(r, a, z),
          polar(r, b, z),
          polar(r - 10, b, z * 0.968),
        ]
        if (previous) {
          top.surface(previous[1], previous[2], row[2], row[1])
          if (gap || previous[4]) {
            edges.surface(previous[0], previous[1], row[1], row[0])
            edges.surface(previous[2], previous[3], row[3], row[2])
          }
        } else edges.surface(...row.slice().reverse())
        previous = [...row, gap]
      }
      edges.surface(...previous.slice(0, 4))
    }
  }
  rib(72, 0, [
    [-117, 23, -0.14, 3.6],
    [-112, 13, -0.13, 4.5],
    [-105, 7, -0.1, 4.8],
    [-93, 3.75, -0.03, 4.4],
    [-69, 1.75, 0.34, 2.3],
  ])
  rib(72, 0.5, [
    [-59, 1.75, 0.01, 3.5],
    [-42, 0.75, 0.32, 2.4],
    [-34, 0.4, 0.56, 0],
    [-24, 0.25, 0.56, 0],
  ])
  rib(66, 0, [
    [-13, 0.15, -0.15, 2.7],
    [-2, 0, 0.04, 1.4],
    [5, 0.05, 0.19, 0],
    [19, 0.25, 0.19, 0],
  ])
  rib(66, 0.35, [
    [30, 0.35, 0, 0],
    [42, 0.75, 0, 0],
    [49, 1.05, 0.22, 1.7],
    [61, 1.75, 0.42, 3.2],
  ])
  rib(60, 0, [
    [68, 1.75, 0.4, 1.8],
    [91, 3.75, 0.08, 3.8],
    [105, 7, -0.02, 5],
    [112, 13, -0.03, 4.8],
    [117, 23, -0.03, 3.8],
  ])
  add(top.build(), 0x333336)
  add(edges.build(), 0x1b1c1e)
  lettering(add)
}

// Narrow raised strokes on the outer sidewall, including the dark returns
// that catch light at grazing angles. No font or texture load is required.
function lettering(add) {
  const strokes = {
    C: ['6150100107185867'],
    c: ['53431304071858'],
    o: ['134354574818070413'],
    n: ['0308', '0413435458'],
    t: ['10173848', '0343'],
    i: ['1011', '1318'],
    e: ['58481807041343545606'],
    a: ['031343545818071656'],
    l: ['1018'],
    S: ['615010010314546567581807'],
    p: ['0309', '0413435456471706'],
    r: ['0308', '051343'],
    R: ['08005061635404', '3468'],
    7: ['006028'],
    2: ['01105061630868'],
    5: ['600003435465675808'],
    '/': ['0860'],
  }
  const face = facets(),
    wall = facets()
  const labelRadius = 303 // Centered on the flat 294-312 mm sidewall band.
  function word(text, angle, scale) {
    const width = (c) => (c === 'i' || c === 'l' ? 3.8 : c === 't' || c === 'r' ? 5.9 : 7.65)
    let cursor = -[...text].reduce((sum, c) => sum + width(c), 0) / 2
    for (const c of text) {
      const point = (x, y, z) =>
        polar(labelRadius + (4 - y) * scale, angle - ((cursor + x - 0.12 * y) * scale) / labelRadius, z)
      for (const path of strokes[c] ?? [])
        for (let i = 2; i < path.length; i += 2) {
          const x = +path[i - 2],
            y = +path[i - 1],
            dx = +path[i] - x,
            dy = +path[i + 1] - y
          const k = 0.79 / Math.hypot(dx, dy),
            a = k * dx,
            b = k * dy
          const ends = [
            [x - b - 0.56 * a, y + a - 0.56 * b],
            [x + dx - b + 0.56 * a, y + dy + a + 0.56 * b],
            [x + dx + b + 0.56 * a, y + dy - a + 0.56 * b],
            [x + b - 0.56 * a, y - a - 0.56 * b],
          ]
          const top = ends.map(([u, v]) => point(u, v, 127.2))
          const base = ends.map(([u, v]) => point(u, v, 125.3))
          face.surface(...top)
          for (let j = 0; j < 4; j++) {
            const next = (j + 1) % 4
            wall.surface(base[j], base[next], top[next], top[j])
          }
        }
      cursor += width(c)
    }
  }
  word('Continental', Math.PI / 2, 1.72)
  word('SportContact 7', -Math.PI / 2, 1.58)
  word(size, 0.14, 1.52)
  add(face.build(), 0x4d4d50)
  add(wall.build(), 0x141416)
}

function alloy(add) {
  const gloss = 0x202124,
    dark = 0x0f1012
  // Turned 22-inch barrel. The profile follows the bead seat so the
  // rolled lip and recessed flange retain their original thickness.
  add(
    lathe([
      [bead - 7, -113],
      [bead + 7, -113],
      [bead + 10, -110],
      [bead + 10, -105],
      [bead + 1, -98],
      [bead, -46],
      [bead - 9, -24],
      [bead - 9, 24],
      [bead, 52],
      [bead, 97],
      [bead + 9, 105],
      [bead + 10, 110],
      [bead + 8, 113],
      [bead - 4, 113],
      [bead - 6, 111],
      [bead - 6, 106],
      [bead - 8, 99],
      [bead - 13, 96],
      [bead - 21, 96],
      [bead - 26, 94],
      [bead - 27, 91],
      [bead - 27, 61],
      [bead - 19, 46],
      [bead - 22, -28],
      [bead - 11, -53],
      [bead - 9, -104],
      [bead - 7, -113],
    ]),
    gloss,
  )

  // Rounded chamfers wrap all four sides of each swept solid spoke.
  // Flared roots span the hub ring between neighboring lug pockets.
  const spokes = facets()
  for (let i = 0; i < 5; i++) {
    const a = spokeAngle(i)
    let last
    for (const [r, w, z] of [
      [69, 28, 70],
      [79, 36, 75],
      [89, 33, 79],
      [114, 31, 84],
      [166, 29, 91],
      [210, 28, 96],
      [bead - 43, 29, 97],
      [bead - 33, 34, 96],
      [bead - 24, 41, 94],
      [bead - 15, 44, 91],
    ]) {
      const xyz = (d, h) => polar(r, a + d / r, z + h)
      const points = [
        xyz(-w + 4, -28),
        xyz(-w, -25),
        xyz(-w, -6),
        xyz(-w + 1, -3),
        xyz(-w + 4, -0.7),
        xyz(0, 0),
        xyz(w - 4, -0.7),
        xyz(w - 1, -3),
        xyz(w, -6),
        xyz(w, -25),
        xyz(w - 4, -28),
      ]
      const index = spokes.row(points)
      if (last !== undefined)
        for (let j = 0; j < points.length; j++) {
          const k = (j + 1) % points.length
          spokes.quad(last + j, index + j, index + k, last + k)
        }
      last = index
    }
  }
  add(spokes.build(), gloss)
  const pad = new T.Shape().absarc(0, 0, 81, 0, turn)
  pad.holes.push(new T.Path().absarc(0, 0, 30, 0, turn, true))
  for (const [x, y] of sportLugs)
    pad.holes.push(new T.Path().absarc(x * 1000, y * 1000, 17, 0, turn, true))
  add(
    new T.ExtrudeGeometry(pad, {
      bevelEnabled: true,
      bevelThickness: 1.8,
      bevelSize: 1.4,
      bevelSegments: 3,
      curveSegments: 16,
      depth: 36.4,
    }).translate(0, 0, 31.8),
    gloss,
  )
  // Flush central cap with a polished emblem recessed inside the hub face.
  add(
    lathe([
      [0, 55],
      [28.5, 55],
      [28.5, 68.8],
      [0, 68.8],
    ]),
    dark,
  )
  add(centerCap().scale(0.965, 0.965, 0.5).translate(0, 0, 20.8), 0xc3c8d0)
  // Recessed valve stem in the shadow of the barrel lip.
  add(
    lathe(
      [
        [0, 75],
        [6, 75],
        [5, 88],
        [4.2, 90],
        [4.2, 103],
        [0, 104],
      ],
      12,
    ).translate(...polar(bead - 28, -1.51, 0)),
    dark,
  )
}

export function makeSportWheel() {
  const wheel = new T.Group()
  wheel.name = 'Continental SportContact 7'
  const casing = part('tire', wheel.name + ' · ' + size, 0.81, 0, 0.51)
  const rim = part('rim', '22-inch gloss black five-spoke alloy', 0.19, 0.46, 1.32)
  const nuts = part('lugs', 'Lug nuts', 0.24, 0.7, 1.2)
  tire(casing.add)
  alloy(rim.add)
  for (const [x, y] of sportLugs) {
    const at = (g) => g.translate(x * 1000, y * 1000, 0)
    rim.add(
      at(
        lathe(
          [
            [6.7, 30],
            [17, 30],
            [17, 45],
            [6.7, 45],
            [6.7, 30],
          ],
          20,
        ),
      ),
      0x111216,
    )
    const nut = lathe(
      [
        [0, 45],
        [13, 45],
        [13, 49],
        [12.15, 51],
        [12.15, 65],
        [10.4, 68],
        [0, 68],
      ],
      6,
    ).toNonIndexed()
    nut.computeVertexNormals()
    nuts.add(at(nut), 0x80858c)
  }
  wheel.add(casing.build(), rim.build(), nuts.build())
  return wheel
}
