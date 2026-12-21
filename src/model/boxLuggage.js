import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeDuffels } from './duffels.js'

const { PI, sin, cos, abs } = Math
const tau = 2 * PI
const sides = [-1, 1]
const rubber = 0x13181c,
  web = 0x252e33,
  nickel = 0xadb6b7,
  amber = 0xf9ad38

// One draw per piece of luggage, including its fittings. The small fabric
// panels use the same weave and millimetre texture scale as the cabin bags.
function piece(material, build) {
  const parts = []
  function add(color, g, x = 0, y = 0, z = 0) {
    g.translate(x, y, z)
    const { position, uv } = g.attributes
    const tint = new T.Color(color)
    const rgb = new Float32Array(3 * position.count)
    for (let i = 0; i < position.count; i++) {
      const h = position.getY(i),
        d = position.getZ(i)
      const light = 0.25 + 0.75 * T.MathUtils.smoothstep(h, 0, 64)
      rgb[i * 3] = tint.r * light
      rgb[i * 3 + 1] = tint.g * light
      rgb[i * 3 + 2] = tint.b * light
      uv.setXY(i, (position.getX(i) + d * 0.4) / 59, (h + d * 0.67) / 59)
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    if (!g.index) g.setIndex(Array.from({ length: position.count }, (_, i) => i))
    parts.push(g)
  }
  function panel(color, n, m, sample) {
    const g = new T.PlaneGeometry(1, 1, n, m)
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++)
        g.attributes.position.setXYZ(j * (n + 1) + i, ...sample(i / n, j / m))
    g.computeVertexNormals()
    add(color, g)
  }
  build(add, panel)
  return new T.Mesh(mergeGeometries(parts), material)
}

const rounded = (w, h, d, r, n = 1) => new RoundedBoxGeometry(w, h, d, n, r)

function suitcase() {
  const shell = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.22,
    side: T.DoubleSide,
  })
  return piece(shell, (add, panel) => {
    // Champagne polycarbonate, pressed ribs and a zip all the way around.
    add(0xd3be99, rounded(354, 166, 474, 36, 4), 0, 83, 0)
    for (let i = -4; i <= 4; i++) {
      const length = 412 - 2 * i * i
      add(0xdecaa8, rounded(21, 18, length, 9, 2), i * 32, 164, 0)
    }
    for (const [color, width, h] of [
      [web, 358, 16],
      [nickel, 360, 3],
    ])
      add(color, rounded(width, 72, width + 120, 36, 3).scale(1, h / 72, 1), 0, 81, 0)

    // Twin wheels at the foot, folded carry grip at the head.
    for (const s of sides) {
      for (const y of [37, 129]) {
        add(web, rounded(43, 39, 36, 10), s * 132, y, -237)
        for (const dir of sides) {
          const x = s * 132 + 12 * dir
          add(rubber, new T.CylinderGeometry(20, 20, 13, 16).rotateZ(PI / 2), x, y, -257)
          add(nickel, new T.CylinderGeometry(10, 10, 14, 16).rotateZ(PI / 2), x, y, -257)
        }
      }
      add(web, rounded(38, 37, 19, 7), s * 77, 114, 240)
      add(nickel, rounded(16, 19, 29, 5), s * 68, 114, 254)
    }
    add(rubber, rounded(128, 27, 21, 10, 2), 0, 114, 266)
    add(web, rounded(153, 38, 20, 8), 0, 41, 237)
    add(nickel, rounded(109, 10, 7, 3), 0, 44, 248)

    // Flat woven belt wraps around the corners and clips over the ribs.
    const belt = (u, v, lift) => {
      const a = tau * u
      const round = (t) => Math.sign(t) * abs(t) ** 0.27
      return [(181 + lift) * round(cos(a)), 88 + (87 + lift) * round(sin(a)), -46 + 43 * v]
    }
    panel(0xd95227, 64, 1, (u, v) => belt(u, v, 0))
    for (const edge of [0.09, 0.85]) panel(amber, 64, 1, (u, v) => belt(u, edge + 0.06 * v, 0.6))
    add(web, rounded(69, 13, 54, 5), 38, 178, -24)
    add(rubber, rounded(35, 6, 45, 3), 40, 184, -24)
    for (const x of [13, 65]) add(nickel, new T.BoxGeometry(3, 2, 35), x, 185, -24)
  })
}

// Two compressible packing cubes fit beneath the sloping nose. Run the
// zipper and the folded grab loop over the same wrinkled surface.
function cube(fabric, side) {
  return piece(fabric, (add, panel) => {
    const paint = side > 0 ? 0x537b9c : 0x9aa871
    const trim = side > 0 ? 0x263e57 : 0x465337
    const round = (t) => Math.sign(t) * abs(t) ** 0.43
    function skin(a, b, lift = 0) {
      const r = round(cos(b))
      const x = round(cos(a)) * r
      const z = round(sin(a)) * r
      const fold = 2 * sin(9 * a + b) + 1.7 * sin(13 * a - 5 * b)
      const height = 50 + side * 2 + 9 * x
      return [
        x * (145 + fold + lift),
        height * (1 + round(sin(b))) + Math.max(0, sin(b)) * (fold * r ** 3 + lift),
        z * (129 + fold + lift),
      ]
    }
    panel(paint, 48, 18, (u, v) => skin(tau * u, PI * (v - 0.5)))
    for (const [color, a, span, lift] of [
      [trim, -0.84, 0.31, 2.2],
      [trim, 0.16, 0.33, 2.5],
      [nickel, 0.29, 0.046, 3.5],
      [trim, 0.89, 0.049, 2.2],
    ])
      panel(color, 48, 2, (u, v) => skin(tau * u, a + span * v, lift))
    panel(amber, 8, 2, (u, v) => skin(side * (1.12 - 0.22 * u + 0.09 * v), 0.35 - 0.37 * u, 6))
    const loop = (u, v, lift) =>
      skin(side * (PI / 2 + (u - 0.5) * 0.47), 0.57 + 0.31 * v, lift + 21 * sin(PI * u) - 4)
    panel(web, 24, 4, (u, v) => loop(u, v, 3))
    for (const edge of [0, 0.89]) panel(amber, 4, 2, (u, v) => loop(edge + 0.11 * u, v, 4))

    // Sewn labels follow the slope of the lids.
    const h = 100 + side * 4
    add(trim, rounded(78, 4, 32, 2).rotateZ(0.123), 0, h, 0)
    for (const [offset, color] of [
      [-9, amber],
      [0, 0xe46535],
      [9, 0xf8e9cd],
    ])
      add(color, new T.BoxGeometry(6, 1, 21).rotateZ(0.123), offset, h + 2.6 + offset * 0.124, 0)
  })
}

function bedroll(fabric) {
  return piece(fabric, (add, panel) => {
    // Cinched sleeping bag. The compression bands indent the nylon and
    // the gathers at each end close around a short length of drawcord.
    function sack(x, a, lift = 0) {
      const end = Math.max(0, (abs(x) - 182) / 48)
      const strap = Math.exp(-(((abs(x) - 128) / 23) ** 2))
      const pleat = sin(8 * a + x / 33) + sin(13 * a - x / 24)
      const r = Math.sqrt(1 - end ** 2)
      const crease = (1.2 + 4 * end) * pleat - 7 * strap + lift
      return [
        x,
        83 + sin(a) * r * (83 + crease * (1 - Math.max(0, -sin(a)) ** 3)),
        cos(a) * r * (109 + crease),
      ]
    }
    panel(0xe7a334, 48, 28, (u, v) => sack(460 * u - 230, tau * v))
    for (const s of sides) {
      panel(0xa44f1d, 2, 28, (u, v) => sack(s * (178 + 7 * u), tau * v, 4))
      panel(web, 6, 28, (u, v) => sack(s * (114 + 28 * u), tau * v, 3))
      add(rubber, rounded(36, 12, 54, 4), s * 128, 164, 0)
      add(0x555a58, rounded(25, 6, 21, 3), s * 128, 170, -2)
      add(web, new T.CylinderGeometry(13, 16, 8, 12).rotateZ(PI / 2), s * 229, 83, 0)
    }
    panel(web, 24, 2, (u, v) => [252 * u - 126, 165 + 17 * sin(PI * u), 23 * v])
    // Embroidered peaks match the badges on the two duffels.
    panel(web, 12, 8, (u, v) => sack(102 * u - 51, PI - 0.55 * v, 3))
    for (const x of [-35, -8])
      panel(0xf8e9cd, 8, 1, (u, v) =>
        sack(x + 42 * u, PI - 0.12 - 0.25 * (1 - abs(2 * u - 1)) - 0.054 * v, 5),
      )
  })
}

// Project soft contact shadows from the packed footprints, including
// their rotations. One texel covers 10 mm of the rubber liner.
function liner(bags) {
  const pixels = new Uint8Array(160 * 50 * 4).fill(255)
  for (const { geometry, scale, position, rotation } of bags) {
    geometry.computeBoundingBox()
    const half = geometry.boundingBox.getSize(new T.Vector3()).multiply(scale).multiplyScalar(0.5)
    const radius = Math.min(half.x, half.z) * 0.45
    const c = cos(rotation.y),
      s = sin(rotation.y)
    for (let i = 0; i < 160 * 50; i++) {
      const x = (i % 160) * 10 - 795 - position.x
      const z = Math.floor(i / 160) * 10 - 245 - position.z
      const dx = Math.max(0, abs(c * x - s * z) - half.x + radius)
      const dz = Math.max(0, abs(s * x + c * z) - half.z + radius)
      const d = Math.sqrt(dx * dx + dz * dz) - radius
      const light = 0.08 + 0.92 * T.MathUtils.smoothstep(d, -16, 52)
      pixels.fill(pixels[4 * i] * light, 4 * i, 4 * i + 3)
    }
  }
  const map = new T.DataTexture(pixels, 160, 50)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const geometry = rounded(1600, 5, 496, 2)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, 0.5 + position.getX(i) / 1600, 0.5 + position.getZ(i) / 500)
  const pad = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: web, map, roughness: 0.91 }))
  pad.name = 'Non-slip liner'
  pad.position.y = 19.5
  return pad
}

export function makeBoxLuggage() {
  const root = new T.Group()
  root.name = 'Roof box luggage'
  // The 5 mm liner spans both dropped ends between the PowerClick mounts.
  function pack(bag, name, x, z, yaw = 0) {
    bag.name = name
    bag.position.set(x, 22, z)
    bag.rotation.y = yaw
    root.add(bag)
  }
  // Reuse the cabin bags without their inclined-seat transform. They are
  // packed separately here, with the shorter one across the front bar.
  const [teal, rust] = makeDuffels().children
  const fabric = teal.material
  for (const side of sides)
    pack(
      cube(fabric, side),
      side > 0 ? 'Blue packing cube' : 'Sage packing cube',
      -638,
      140 * side,
      side * 0.036,
    )
  rust.scale.set(1020, 615, 990)
  pack(rust, 'Rust duffel', -300, 0, PI / 2 - 0.091)
  pack(suitcase(), 'Champagne suitcase', 74, 0, -0.021)
  teal.scale.set(965, 800, 610)
  pack(teal, 'Teal duffel', 539, 126, 0.014)
  pack(bedroll(fabric), 'Ochre sleeping bag', 538, -128, -0.022)
  root.add(liner(root.children))
  return root
}
