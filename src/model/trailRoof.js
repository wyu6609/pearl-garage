import * as T from 'three'
import { makeTrailPanel } from './trailPanel.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { smoothstep } = T.MathUtils
const black = 0x101318,
  rubber = 0x181b20,
  powder = 0x282d33,
  gunmetal = 0x454c54,
  alloy = 0xb8c1cb,
  white = 0xe7eced,
  ember = 0xf47925
const halfPi = Math.PI / 2
const bars = [-115, 145, 345, 550, 778, 1005, 1240, 1552]
const deck = 1764
export const tentSeat = (deck + 16) / 1000

// Keep one draw per moving object in Park. For inspection, identify each
// rigid group in the same vertex buffer. Offsets use vehicle axes in metres,
// independent of the part's local orientation or millimetre construction.
export function casting(name, build, metallic = 0.34, section = 'trailGear') {
  const parts = []
  const pieces = []
  let count = 0
  function part(label, x, y, z) {
    pieces.push({ end: count, assembly: { section, name: label, offset: [x, y, z] } })
  }
  function add(tint, geometry, x = 0, y = 0, z = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    const rgb = new T.Color(tint).multiplyScalar(65535)
    const colors = new Uint16Array(3 * g.attributes.position.count)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3, true))
    parts.push(g)
    count += g.attributes.position.count
    pieces.at(-1).end = count
  }
  function box(tint, x, y, z, w, h, d, r = 0, pitch = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    if (pitch) g.rotateZ(pitch)
    add(tint, g, x, y, z)
  }
  function pin(tint, x, y, z, radius, length, axis = 'z', n = 8) {
    const g = new T.CylinderGeometry(radius, radius, length, n)
    if (axis === 'z') g.rotateX(halfPi)
    if (axis === 'x') g.rotateZ(halfPi)
    add(tint, g, x, y, z)
  }
  build({ add, box, pin, part })
  const geometry = mergeGeometries(parts).scale(0.001, 0.001, 0.001)
  for (const p of parts) p.dispose()
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: metallic,
      roughness: 0.42,
    }),
  )
  mesh.name = name
  if (pieces.length === 1) mesh.userData.trailPart = pieces[0].assembly
  else geometry.userData.pieces = pieces
  return mesh
}

// Cut the slots right through the side plates and traction boards.
function plate(outline, slots, thickness) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
  for (const [x, y, length, r] of slots) {
    const path = new T.Path()
    const d = length * 0.5 - r
    path.absarc(x + d, y, r, -halfPi, halfPi)
    path.absarc(x - d, y, r, halfPi, 3 * halfPi)
    shape.holes.push(path)
  }
  return new T.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 3,
  }).translate(0, 0, -thickness / 2)
}

// Small screen-printed labels are physical strokes rather than billboards.
// An orbit sees the same lettering, with no font or texture request.
function print(word, width, stroke) {
  const bowl = [0, 0, 0, 10, 7, 10, 8, 9, 8, 6, 7, 5, 0, 5]
  // prettier-ignore
  const glyph = {
    P:[bowl], R:[bowl,[4,5,8,0]], I:[[4,10,4,0]], N:[[0,0,0,10,8,0,8,10]],
    S:[[8,10,1,10,0,9,0,6,1,5,7,5,8,4,8,1,7,0,0,0]], U:[[0,10,0,1,1,0,7,0,8,1,8,10]],
    T:[[0,10,8,10],[4,10,4,0]], A:[[0,0,4,10,8,0],[2,4,6,4]], L:[[0,10,0,0,8,0]],
    K:[[0,0,0,10],[0,4,8,10],[3,6,8,0]]
  }
  const vertices = []
  const scale = width / (word.length * 13 - 5)
  for (let i = 0; i < word.length; i++)
    for (const line of glyph[word[i]]) {
      for (let n = 0; n < line.length - 2; n += 2) {
        const dx = line[n + 2] - line[n],
          dy = line[n + 3] - line[n + 1]
        const r = stroke / Math.hypot(dx, dy)
        for (const [u, v] of [
          [0, -1],
          [1, -1],
          [1, 1],
          [1, 1],
          [0, 1],
          [0, -1],
        ]) {
          const x = line[n] + i * 13 + dx * u + r * ((u - 0.5) * dx - v * dy)
          const y = line[n + 1] - 5 + dy * u + r * ((u - 0.5) * dy + v * dx)
          vertices.push(x * scale - width * 0.5, y * scale, 0)
        }
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.computeVertexNormals()
  return g
}

// Stock flush rail centre lines from the XA50 roof.
const feet = [
  [145, 1689, 605],
  [550, 1702, 599],
  [1005, 1705, 597],
  [1386, 1696, 600],
]

function rackFeet({ box, part }) {
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left' : 'Right'
    for (const [i, [x, y, z]] of feet.entries()) {
      const label = side + ' rack foot ' + (i + 1)
      part(label + ' · Isolator', 0, 2.4, s * 0.3)
      box(rubber, x, y + 3, s * z, 96, 13, 57, 5)
      part(label, 0, 2.5, s * 0.3)
      box(powder, x, y + 15, s * z, 77, 15, 48, 3)
      box(powder, x, 1721, s * 618, 77, 36, 11)
    }
  }
}

function rackBolts({ pin, part }, s) {
  const side = s > 0 ? 'Left' : 'Right'
  for (const [i, [x]] of feet.entries()) {
    part(side + ' rack foot ' + (i + 1) + ' · Screws', 0, 2.5, s * 0.46)
    for (const d of [-24, 24]) pin(alloy, x + d, 1719, s * 632, 4, 4, 'z', 6)
  }
}

function rackClamps({ box, part }) {
  for (const s of [-1, 1]) {
    // Mount the awning and the locking posts to the side plates.
    for (const x of [550, 1240]) {
      const post = s > 0 ? 'Recovery board post' : 'Awning clamp'
      part(post + (x === 550 ? ' · Front' : ' · Rear'), 0, 2.89, s * 0.24)
      if (s > 0) {
        box(powder, x, 1797, 578, 35, 89, 31, 3)
        box(black, x, 1838, 592, 40, 39, 51, 3)
      } else box(powder, x, 1779, -650, 52, 75, 37, 3)
    }
  }
}

function platform({ add, box, pin, part }) {
  // The final pair straddle the shark fin. T-slots on each extrusion
  // carry the cargo straps and adjustable dish shoe.
  for (const [i, x] of bars.entries()) {
    part('Prinsu crossbar ' + (i + 1), 0, 2.85, 0)
    box(powder, x, deck - 18, 0, 46, 36, 1248, 3)
    for (const offset of [-11, 11]) box(black, x + offset, deck, 0, 6, 1, 1244)
  }
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left' : 'Right'
    part(side + ' Prinsu side rail', 0, 2.68, s * 0.3)
    const slots = []
    for (let i = 1; i < bars.length - 1; i++) {
      const x = bars[i]
      slots.push([(x + bars[i + 1]) / 2, 1744, bars[i + 1] - x - 98, 10])
    }
    add(
      black,
      plate(
        [
          [-327, 1620],
          [-311, 1611],
          [-197, 1665],
          [-30, 1690],
          [228, 1706],
          [1432, 1706],
          [1558, 1696],
          [1577, 1704],
          [1577, 1750],
          [1556, 1773],
          [-176, 1773],
          [-202, 1767],
        ],
        slots,
        7,
      ),
      0,
      0,
      s * 627,
    )
    add(white, print('PRINSU', 160, 1.16).rotateY(s > 0 ? 0 : Math.PI), 15, 1743, 631 * s)
    for (const [i, x] of bars.entries()) {
      part(side + ' crossbar bolts ' + (i + 1), 0, 2.68, s * 0.46)
      for (const delta of [-12, 12]) {
        pin(gunmetal, x + delta, 1746, s * 632, 8, 4)
        pin(black, x + delta, 1746, s * 635, 4, 3, 'z', 6)
      }
    }

    // Fairing cheeks, clamps and the light-bar swivels.
    part(side + ' fairing end plate', -0.29, 2.68, s * 0.14)
    box(powder, -258, 1698, s * 580, 197, 9, 89, 3, 0.85)
    part(side + ' flood bar pivot', -0.29, 2.8, s * 0.18)
    box(black, -214, 1726, s * 536, 84, 47, 9, 4)
    pin(gunmetal, -226, 1729, s * 533, 11, 38, 'z', 6)
    part(side + ' fairing screws', -0.29, 2.68, s * 0.34)
    for (const x of [-270, -235]) pin(alloy, x, 1702 + (x + 255) * 1.13, s * 632, 5, 6, 'z', 6)
  }
  part('Prinsu wind fairing', -0.29, 2.68, 0)
  box(powder, -288, 1657, 0, 106, 8, 1075, 3, 0.85)
  box(black, -239, 1693, 0, 38, 13, 1075, 2)
  box(rubber, -320, 1620, 0, 13, 13, 1252, 4)
}

function housing(bar, label, offset) {
  return casting(
    label,
    ({ box, pin, part }) => {
      part(label, ...offset)
      const width = bar ? 1034 : 94
      const height = bar ? 67 : 72
      box(black, 0, 0, 0, 66, height, width, 9)
      box(gunmetal, -31, 0, 0, 8, height - 5, width - 6, 4)
      box(black, -35, 0, 0, 4, height - 10, width - 11, 2)
      for (let i = 0; i < 5; i++) box(powder, 36, (i - 2) * 10, 0, 14, 4, width - 16)
      for (const s of [-1, 1]) {
        if (!bar) {
          // Shallow top and bottom visors, with a window to the side optics
          // ahead of the pivot and horizontal cooling fins behind it.
          box(black, -6, s * 34, 0, 83, 5, 97, 2)
          box(powder, -24, 0, s * 46, 20, 61, 5, 2)
          for (const y of [-23, -12, 0, 12, 23])
            box(powder, 23, y, s * 47, 30, 3, 6, 1)
        }
        for (const h of [-1, 1])
          pin(alloy, -38, h * (height / 2 - 8), s * (width / 2 - 9), 2.5, 4, 'x', 6)
      }
    },
    0.34,
    bar ? 'trailLights' : 'trailDitch',
  )
}

// Recess each emitter inside a faceted reflector with a rolled outer lip.
// The two side banks wrap around the front corners of the pod.
function podOptics({ add, box }) {
  const profile = [[9.5, 0], [9.5, 5], [8.9, 5.7], [8.1, 5.7], [6.4, 3], [3, 0]]
    .map(([r, d]) => new T.Vector2(r, d))
  const cup = () => {
    const g = new T.LatheGeometry(profile, 12).toNonIndexed()
    g.computeVertexNormals()
    return g
  }
  for (const y of [-20, 0, 20]) {
    for (const z of [-20, 0, 20]) {
      add(alloy, cup().rotateZ(halfPi), -37, y, z)
      box(0xffedb2, -37.6, y, z, 1.2, 4.6, 4.6)
    }
    for (const s of [-1, 1]) {
      add(alloy, cup().scale(0.92, 0.55, 0.92).rotateX(s * halfPi), -24, y, s * 48.5)
      box(0xffedb2, -24, y, s * 49, 4.6, 4.6, 1.2)
    }
  }
}

function lamp(bar, side = 0) {
  const label = bar ? '40-inch LED flood bar' : side > 0 ? 'Left ditch light' : 'Right ditch light'
  const offset = bar ? [-0.29, 2.99, 0] : [-0.12, 3.1, side * 0.19]
  const shell = housing(bar, label, offset)
  // A single bank per fixture lets the full array withdraw along the
  // optical axis in inspection, without a separate draw for every cell.
  const lens = casting(
    'LED reflector cells',
    (tools) => {
      const { pin, part } = tools
      const angle = side * 0.41
      const pull = bar ? 0.14 : 0.085
      part(
        label + ' · Reflector array',
        offset[0] - pull * Math.cos(angle),
        offset[1],
        offset[2] + pull * Math.sin(angle),
      )
      if (!bar) return podOptics(tools)
      const count = 36, pitch = 28
      for (let i = 0; i < count; i++) {
        const z = (i - (count - 1) / 2) * pitch
        for (const y of [-pitch / 2, pitch / 2]) {
          pin(alloy, -38, y, z, pitch * 0.44, 3, 'x', 12)
          pin(0x657484, -40, y, z, pitch * 0.36, 2, 'x', 12)
          pin(white, -42, y, z, pitch * 0.21, 3, 'x')
        }
      }
    },
    0.61,
    bar ? 'trailLights' : 'trailDitch',
  )
  lens.material.emissive.setHex(0xd3ebff)
  if (!bar) lens.material.roughness = 0.19
  shell.add(lens)
  const glow = lightSpill(bar)
  shell.add(glow)
  return {
    shell,
    set(power) {
      lens.material.emissiveIntensity = 2.7 * power
      glow.visible = power > 0
      glow.material.uniforms.power.value = power * (bar ? 0.55 : 1)
    },
  }
}

export function lightSpill(bar = false) {
  // A camera-facing quad for each patch of spill. Project its actual
  // diameter so orbit, zoom and screen resolution need no special cases.
  const patches = []
  const n = bar ? 18 : 1
  for (let i = 0; i < n; i++) {
    const quad = new T.PlaneGeometry(1, 1)
    quad.attributes.position.array.fill(0)
    quad.translate(-0.046, 0, (i - (n - 1) * 0.5) * 0.056)
    patches.push(quad)
  }
  const glow = new T.Mesh(
    mergeGeometries(patches),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { power: { value: 0 } },
      vertexShader: `
      varying vec2 offset;
      varying float facing;
      void main(){
        offset=uv-.5;
        vec4 p=modelViewMatrix*vec4(position,1.);
        facing=smoothstep(.08,.86,dot(-normalMatrix[0],normalize(-p.xyz)));
        p.xy+=offset*.39;
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec2 offset;
      varying float facing;
      uniform float power;
      void main(){
        float r=dot(offset,offset);
        float halo=.97*exp(-r*160.)+.25*exp(-r*25.);
        float streak=.23*exp(-offset.x*offset.x*20.-offset.y*offset.y*1080.);
        gl_FragColor=vec4(.67,.84,1.,power*facing*(halo+streak));
      }`,
    }),
  )
  for (const p of patches) p.dispose()
  glow.name = 'LED spill'
  glow.frustumCulled = false
  glow.renderOrder = 4
  return glow
}

function boards({ add, box, pin, part }) {
  const slots = []
  for (const x of [-450, -160, 160, 450]) for (const s of [-1, 1]) slots.push([x, s * 99, 143, 11])
  const outline = [
    [-570, -68],
    [-508, -131],
    [508, -131],
    [570, -68],
    [570, 68],
    [508, 131],
    [-508, 131],
    [-570, 68],
  ]
  // The stack is tilted 0.84 radians. Lift the outer board and its
  // twist locks along the normal, away from the inner board.
  for (const level of [-21, 0]) {
    if (level) part('Inner recovery board', 0, 3.09, 0.47)
    else part('Outer recovery board', 0, 3.28, 0.68)
    add(level ? 0x9e241a : 0xe13a24, plate(outline, slots, 15).rotateX(-halfPi), 0, level, 0)
    for (const s of [-1, 1]) box(0xb3231d, 0, level + 11, s * 122, 989, 10, 12)
  }
  // Raised diagonal bites stagger across the main channels.
  for (let i = -12; i <= 12; i++) {
    for (const s of [-1, 1]) {
      add(0xf14a2b, new T.BoxGeometry(16, 15, 69).rotateY(-s * 0.42), i * 41, 14, s * 41)
      pin(0xc82a16, i * 41, 25, s * 50, 8, 12, 'y', 6)
    }
  }
  for (const x of [-345, 345]) {
    part(x < 0 ? 'Front board lock' : 'Rear board lock', 0, 3.44, 0.86)
    pin(black, x, 9, 0, 30, 85, 'y')
    box(gunmetal, x, 52, 0, 82, 13, 17, 4)
    pin(alloy, x, 60, 0, 7, 5, 'y', 6)
  }
}

function casework({ box, pin, part }) {
  // Weatherproof clamshell, compression latches and two webbing straps.
  part('Camping case', 0.16, 3.07, -0.28)
  box(powder, 0, 85, 0, 775, 166, 394, 26)
  box(black, 0, 158, 0, 797, 28, 405, 11)
  const ribs = [-335, -280, -146, -87, 87, 146, 280, 335]
  for (const x of ribs) {
    for (const s of [-1, 1]) box(black, x, 93, s * 195, 29, 97, 18, 7)
  }
  for (const s of [-1, 1]) {
    box(black, 0, 110, s * 208, 137, 37, 19, 9)
    box(gunmetal, 0, 109, s * 218, 108, 13, 8, 4)
    for (const t of [-1, 1]) {
      box(black, t * 302, 150, s * 207, 41, 53, 16, 5)
      box(gunmetal, t * 302, 145, s * 215, 30, 34, 8, 3)
      pin(alloy, t * 302, 147, s * 220, 4, 5)
    }
    box(black, 0, 15, s * 125, 738, 30, 42)
  }
  part('Camping case lid', 0.16, 3.26, -0.28)
  box(0x333a3d, 0, 186, 0, 794, 49, 401, 15)
  for (const x of ribs) box(powder, x, 210, 0, 29, 18, 347, 8)
  for (const t of [-1, 1]) {
    part(t < 0 ? 'Front case strap' : 'Rear case strap', 0.16, 3.51, -0.28)
    for (const s of [-1, 1]) {
      box(black, t * 207, 107, s * 205, 32, 215, 8)
      box(ember, t * 207, 127, s * 211, 24, 34, 6)
    }
    box(rubber, t * 207, 212, 0, 32, 7, 415)
  }
}

function roll({ box, pin, part }) {
  part('Bedroll cradle', -0.04, 3.09, 0.16)
  box(black, 0, -102, 0, 480, 6, 154, 2)
  part('Bedroll', -0.04, 3.26, 0.16)
  pin(0x76694a, 0, 0, 0, 94, 416, 'x', 24)
  for (const s of [-1, 1]) {
    pin(0x5d5a41, s * 202, 0, 0, 96, 21, 'x', 24)
    pin(0x857d61, s * 216, 0, 0, 74, 12, 'x', 24)
    pin(0x554d3a, s * 222, 0, 0, 51, 3, 'x', 24)
    pin(0x746d54, s * 225, 0, 0, 42, 5, 'x', 24)
    pin(black, s * 132, 0, 0, 99, 30, 'x', 24)
    box(powder, s * 132, 98, 0, 40, 12, 44, 4)
    box(ember, s * 132, 105, 0, 23, 5, 34)
    box(black, s * 132, -83, 0, 43, 41, 136, 5)
  }
}

function awning({ box, pin, part }) {
  part('Awning', 0, 3.09, -0.58)
  box(powder, 0, 0, 0, 1770, 141, 122, 29)
  box(black, 0, -31, -59, 1756, 13, 11, 4)
  for (const s of [-1, 1]) {
    box(rubber, s * 864, 0, 0, 58, 145, 126, 19)
    for (const x of [374, 724]) box(rubber, s * x, 0, 0, 33, 145, 127, 16)
    pin(gunmetal, s * 891, 0, 0, 30, 8, 'x', 14)
  }
  box(black, 0, 0, -61, 278, 78, 9, 4)
  for (const s of [-1, 1]) {
    box(0xc1bca9, s * 27, 2, -67, 85, 9, 4, 0, -s * 0.64)
    box(0xc1bca9, s * 75, -12, -67, 63, 8, 4, 0, -s * 0.64)
  }
}

function satellite({ add, box, pin, part }) {
  part('Starlink tilt mount', -0.06, 3.08, -0.32)
  // The Mini sits on a low tilt shoe. A continuous DC lead drops
  // behind the elevation axle and turns into the crossbar channel.
  box(black, 18, -66, 0, 216, 12, 186, 4)
  box(gunmetal, 0, -45, 0, 62, 42, 106, 6)
  pin(rubber, 0, -30, 0, 17, 172)
  for (const s of [-1, 1]) pin(alloy, 0, -30, s * 91, 9, 14, 'z', 6)
  part('Starlink Mini', -0.06, 3.29, -0.32)
  box(0x879099, 0, -17, 0, 251, 23, 224, 11, 0.24)
  box(0xccd4d9, 0, 0, 0, 298.5, 29, 259, 12, 0.24)
  box(white, -4, 15, 0, 297, 9.5, 257, 4, 0.24)
  const arc = new T.Shape()
  arc.moveTo(-51, -27)
  arc.quadraticCurveTo(-7, 27, 52, 28)
  arc.quadraticCurveTo(-9, 13, -51, -27)
  add(0x526071, new T.ShapeGeometry(arc).rotateX(-halfPi).translate(0, 21.2, 0).rotateZ(0.24))
  for (const [x, z] of [
    [-24, -14],
    [11, 11],
  ])
    add(0x526071, new T.BoxGeometry(34, 0.8, 4.7).rotateY(0.62).translate(x, 20.9, z).rotateZ(0.24))
  add(0x34414e, print('STARLINK', 167, 0.78).rotateX(-halfPi).translate(0, 21.3, 60).rotateZ(0.24))
  part('Starlink power lead', 0.03, 3.21, -0.45)
  const cable = new T.CatmullRomCurve3([
    new T.Vector3(96, -4, 0),
    new T.Vector3(162, -10, 0),
    new T.Vector3(174, -49, 0),
    new T.Vector3(79, -70, 0),
  ])
  add(black, new T.TubeGeometry(cable, 14, 4, 6))
}

// All travel is relative to the installed pose. Derive every transform from
// the same clock so removing a partially fitted accessory retraces its path.
export function stage(parent, mesh, start, end, seat, travel, rotation = [0, 0, 0]) {
  parent.add(mesh)
  const home = new T.Vector3(...seat)
  const approach = new T.Vector3(...travel)
  const angle = mesh.rotation.clone()
  return (progress) => {
    const t = smoothstep(progress, start, end)
    mesh.visible = t > 0
    mesh.position.copy(home).addScaledVector(approach, 1 - t)
    mesh.rotation.set(
      angle.x + rotation[0] * (1 - t),
      angle.y + rotation[1] * (1 - t),
      angle.z + rotation[2] * (1 - t),
    )
    mesh.scale.setScalar(smoothstep(t, 0, 0.1))
  }
}

export function installation(root, pose) {
  let previous, powered
  function update(progress, lit) {
    if (progress === previous && lit === powered) return
    previous = progress
    powered = lit
    root.visible = progress > 0
    pose(progress, lit)
  }
  function dispose() {
    root.removeFromParent()
    root.traverse((m) => {
      m.geometry?.dispose()
      m.material?.dispose()
    })
  }
  update(0, false)
  return { root, update, dispose }
}

// Measured in the hood frame, in mm. The slotted flange rests against
// the underside, steps outboard, then folds back above the rolled seam.
// Only the small U-shaped cradle on its top face turns with the lamp.
function hoodMount(root, label, side) {
  const holes = [-1154, -1099]
  const foot = casting(
    label + ' hood mount',
    ({ add, part }) => {
      part(label + ' · Hood mount', -0.12, 2.89, side * 0.19)
      const flange = plate(
        [
          [-1174, 573], [-1167, 566], [-1092, 566], [-1061, 588],
          [-1061, 616], [-1097, 592], [-1167, 592], [-1174, 585],
        ],
        holes.map((x) => [x, 580, 20, 5]),
        4,
      )
      // The underside rises towards the nose. Follow that slope without
      // letting the toe of the plate emerge through the painted skin.
      flange.rotateX(side * halfPi).translate(1061, 0, 0).rotateZ(-0.051)
      add(black, flange, -1061, 1153, 0)
      const bend = plate(
        [
          [-1062, 1151], [-1059, 1152], [-1057, 1156], [-1057, 1191],
          [-1059, 1195], [-1062, 1196], [-1062, 1192], [-1061, 1190],
          [-1061, 1157], [-1062, 1155],
        ],
        [],
        28,
      )
      add(black, bend, 0, 0, side * 602)
      const tab = plate(
        [
          [-1145, 592], [-1139, 586], [-1086, 586], [-1062, 588],
          [-1062, 616], [-1086, 618], [-1139, 618], [-1145, 612],
        ],
        [[-1126, 602, 12, 5], [-1081, 602, 6, 2.8]],
        4,
      )
      add(black, tab.rotateX(side * halfPi), 0, 1194, 0)
    },
    0.42,
    'trailDitch',
  )
  root.add(foot)
  const bolts = holes.map((x, i) => {
    const name = label + (i ? ' · Rear hinge bolt' : ' · Front hinge bolt')
    const bolt = casting(
      name,
      ({ part, pin }) => {
        part(name, -0.12, 2.87, side * 0.125)
        pin(gunmetal, 0, 3, 0, 4, 6, 'y')
        pin(alloy, 0, -1, 0, 10, 2, 'y', 16)
        pin(alloy, 0, -5, 0, 7.5, 6, 'y', 6)
      },
      0.66,
      'trailDitch',
    )
    bolt.rotation.z = -0.051
    const y = 1151 + (-1061 - x) * 0.051
    return stage(root, bolt, 0.14 + i * 0.04, 0.21 + i * 0.04,
      [x / 1000, y / 1000, side * 0.58], [0, -0.045, 0], [0, -Math.PI * 4, 0])
  })
  return (t) => {
    // Slip the hook onto the exposed edge, never drop it through the hood.
    foot.visible = t > 0.09
    foot.position.x = 0.009 * (1 - smoothstep(t, 0.09, 0.15))
    for (const move of bolts) move(t)
  }
}

function ditchPod(root, side) {
  const pod = lamp(false, side)
  const label = pod.shell.name
  const swivel = new T.Group()
  swivel.name = label + ' swivel'
  const mount = hoodMount(root, label, side)
  const yaw = side * 0.41
  swivel.position.set(-1.126, 1.253, side * 0.602)
  root.add(swivel)
  const bracket = casting(
    label + ' bracket',
    ({ box, pin, part }) => {
      part(label + ' · Bracket', -0.12, 2.94, side * 0.19)
      for (const s of [-1, 1]) box(black, -1, 28, s * 51, 18, 58, 4, 2)
      box(black, 0, 0, 0, 28, 6, 106, 2)
      pin(powder, 0, -6, 0, 12, 8, 'y', 16)
    },
    0.34,
    'trailDitch',
  )
  const bolt = casting(
    label + ' base bolt',
    ({ part, pin }) => {
      part(label + ' · Base bolt', -0.12, 3.035, side * 0.19)
      pin(gunmetal, 0, -10, 0, 4, 20, 'y')
      pin(gunmetal, 0, -20, 0, 7, 5, 'y', 6)
      pin(alloy, 0, 0, 0, 10, 2, 'y', 16)
      pin(gunmetal, 0, 4, 0, 7, 6, 'y', 6)
    },
    0.62,
    'trailDitch',
  )
  const motions = [
    stage(swivel, bracket, 0.36, 0.46, [0, -0.047, 0], [-0.06, 0.16, side * 0.09]),
    stage(swivel, bolt, 0.45, 0.55, [0, -0.044, 0], [0, 0.11, 0], [0, Math.PI * 4, 0]),
    stage(swivel, pod.shell, 0.54, 0.7, [-0.005, 0, 0], [-0.035, 0.15, 0], [0, 0, -0.15]),
  ]
  for (const s of [-1, 1]) {
    const name = label + (s === side ? ' · Outer pivot' : ' · Inner pivot')
    const pin = casting(
      name,
      ({ part, pin }) => {
        part(name, -0.12 + s * 0.09 * Math.sin(yaw), 3.1, side * 0.19 + s * 0.09 * Math.cos(yaw))
        pin(alloy, 0, 0, -s * 7, 4, 12)
        pin(gunmetal, 0, 0, 0, 8, 8, 'z', 6)
      },
      0.55,
      'trailDitch',
    )
    motions.push(
      stage(
        swivel,
        pin,
        0.68,
        0.79,
        [-0.001, 0, s * 0.054],
        [0, 0, s * 0.1],
        [0, 0, -s * Math.PI * 3],
      ),
    )
  }
  return (progress, power) => {
    const t = progress - (side > 0 ? 0 : 0.05)
    mount(t)
    for (const move of motions) move(t)
    swivel.rotation.y = yaw * smoothstep(t, 0.74, 0.87)
    pod.set(power)
  }
}

export function makeDitchLights() {
  const root = new T.Group()
  root.name = 'Ditch lights'
  const left = ditchPod(root, 1)
  const right = ditchPod(root, -1)
  return installation(root, (progress, lit) => {
    const power = lit ? smoothstep(progress, 0.92, 1) : 0
    left(progress, power)
    right(progress, power)
  })
}

// The camp and tent payloads use the same feet, extrusions and fairing.
function baseRack(root) {
  const flood = lamp(true)

  // Keep each moving batch centred above the vehicle during its approach.
  function rackPart(name, build, start, end, seat, travel, rotation) {
    const mesh = casting(name, build, 0.34, 'trailRoof')
    mesh.geometry.translate(-seat[0], -seat[1], -seat[2])
    return stage(root, mesh, start, end, seat, travel, rotation)
  }
  const motions = [
    rackPart('Prinsu feet', rackFeet, 0, 0.14, [0.76, 1.715, 0], [0, 0.24, 0]),
    rackPart(
      'Prinsu platform',
      platform,
      0.08,
      0.33,
      [0.625, 1.725, 0],
      [0.14, 0.46, 0],
      [0, 0, 0.12],
    ),
    ...[1, -1].map((side) =>
      rackPart(
        (side > 0 ? 'Left' : 'Right') + ' rack bolts',
        (tools) => rackBolts(tools, side),
        0.3,
        0.44,
        [0.76, 1.719, side * 0.632],
        [0, 0, side * 0.16],
      ),
    ),
    stage(root, flood.shell, 0.39, 0.6, [-0.223, 1.731, 0], [-0.29, 0.23, 0], [0, 0, -0.23]),
  ]
  return { flood, motions, rackPart }
}

// Dimensions in mm. Four low-profile feet bridge the crossbar T-slots
// and the longitudinal rails under the tent. The top of each shoe is
// 16 mm above the extrusion, clearing the 1773 mm side plates.
const supports = [bars[0], bars[6]]
function tentMounts({ box, pin, part }) {
  for (const x of supports) for (const s of [-1, 1]) {
    const z = 340 * s
    const label = (s > 0 ? 'Left' : 'Right') + (x < 0 ? ' front' : ' rear')
    part(label + ' Prinsu tent mount', 0, 2.98, 0)
    box(black, x, deck + 4, z, 44, 8, 112, 2)
    box(powder, x, deck + 12, z, 44, 8, 70, 2)
    for (const d of [-1, 1]) {
      box(black, x, deck + 24, z + d * 31, 44, 24, 7, 2)
      for (const dx of [-11, 11]) {
        pin(gunmetal, x + dx, deck + 9, z + d * 45, 7, 2, 'y', 12)
        pin(alloy, x + dx, deck + 12, z + d * 45, 5, 4, 'y', 6)
      }
    }
  }
}
function tentLocks({ pin, part }, s) {
  for (const x of supports) {
    const label = (s > 0 ? 'Left' : 'Right') + (x < 0 ? ' front' : ' rear')
    part(label + ' tent locking bolts', 0, 3.14, s * 0.14)
    for (const dx of [-11, 11]) {
      pin(gunmetal, x + dx, deck + 26, s * 340, 3.5, 70)
      pin(alloy, x + dx, deck + 26, s * 376, 7, 2, 'z', 12)
      pin(black, x + dx, deck + 26, s * 380, 5, 6, 'z', 6)
    }
  }
}

export function makeTentRack() {
  const root = new T.Group()
  root.name = 'Prinsu tent rack'
  const { motions, rackPart, flood } = baseRack(root)
  const mounts = rackPart('Prinsu tent mounts', tentMounts, 1.87, 2.56,
    [0.5625, 1.78, 0], [0, 0.165, 0])
  const locks = [-1, 1].map(s => rackPart('Tent locking bolts',
    tools => tentLocks(tools, s), 4.08, 4.65, [0.5625, 1.79, s * 0.34], [0, 0, s * 0.14]))
  return installation(root, (time, lit) => {
    for (const move of motions) move(time * 0.6 / 2.56)
    mounts(time)
    for (const lock of locks) lock(time)
    flood.set(lit ? smoothstep(time, 4.4, 4.65) : 0)
  })
}

export function makeTrailRoof() {
  const root = new T.Group()
  root.name = 'Prinsu rack and gear'
  const panel = makeTrailPanel()
  root.add(panel.root)
  const { motions, rackPart, flood } = baseRack(root)
  const pair = casting('Recovery boards', boards, 0.1)
  pair.rotation.x = 0.84
  const camp = casting('Camping case', casework, 0.12)
  const bed = casting('Bedroll', roll, 0.06)
  const shade = casting('Awning', awning, 0.13)
  const dish = casting('Starlink Mini', satellite)
  motions.push(
    rackPart('Prinsu clamps', rackClamps, 0.33, 0.44, [0.895, 1.8, 0], [0, 0.16, 0]),
    stage(root, shade, 0.45, 0.61, [0.639, 1.824, -0.693], [0, 0.23, -0.31]),
    stage(root, camp, 0.49, 0.71, [0.857, 1.765, 0.115], [0, 0.46, 0]),
    stage(root, bed, 0.54, 0.75, [0.127, 1.867, 0.314], [0, 0.46, 0]),
    stage(root, dish, 0.58, 0.8, [0.075, 1.837, -0.054], [0, 0.46, 0]),
    stage(root, pair, 0.61, 0.9, [0.895, 1.865, 0.622], [0, 0.23, 0.32]),
  )
  return installation(root, (progress, lit) => {
    for (const move of motions) move(progress)
    panel.update(progress)
    flood.set(lit ? smoothstep(progress, 0.94, 1) : 0)
  })
}
