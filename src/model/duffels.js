import * as T from 'three'

const { sin, cos, PI, abs, pow } = Math
const mix = T.MathUtils.lerp
// The centre of the exposed carpet. The folded backrest and luggage
// both use this local frame so they rest on the same inclined plane.
export const foldedDeck = new T.Matrix4().makeRotationZ(-0.091).setPosition(0.725, 0.865, 0.402)

const black = 0x15191d,
  web = 0x282d30,
  trim = 0x383c3d,
  zip = 0xa5a7a3,
  ivory = 0xf8e9cd

function weave() {
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const k = (x + y * 64) * 4
      const v = 219 + ((x * 7 + y * 5) % 11) + ((x ^ y) & 2 ? 19 : 0)
      pixels.set([v, v, v, 255], k)
    }
  const map = new T.DataTexture(pixels, 64, 64)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.83,
    side: T.DoubleSide,
  })
}

function duffel(material, upper) {
  const color = new T.Color()
  const xyz = [],
    uv = [],
    colors = [],
    index = []
  // Dimensions in mm. Webbing, hardware and fabric share a single draw.
  function panel(n, m, paint, fn) {
    const base = xyz.length / 3
    color.setHex(paint)
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const [x, y, z, tone = 1] = fn(i / n, j / m)
        xyz.push(x / 1000, y / 1000, z / 1000)
        colors.push(color.r * tone, color.g * tone, color.b * tone)
        uv.push((x + z * 0.4) / 59, (y + z * 0.67) / 59)
        if (i < n && j < m) {
          const a = base + i * (m + 1) + j,
            b = a + m + 1
          index.push(a, b, a + 1, a + 1, b, b + 1)
        }
      }
  }

  const length = upper ? 212 : 245,
    height = upper ? 92 : 110,
    depth = upper ? 144 : 176
  const shell = upper ? 0xd68049 : 0x396e77
  const binding = upper ? 0x8d452c : 0x234953
  const accent = upper ? 0xffbd75 : 0xf4ac49
  const round = (x) => Math.sign(x) * pow(abs(x), 0.61)
  function fabric(x, a, lift = 0) {
    const bottom = Math.max(0, -sin(a))
    const q = x / length
    const end = Math.max(0, (abs(q) - 0.805) / 0.195)
    const r = pow(Math.max(0, 1 - end ** 2.3), 0.4)
    const webbing = Math.exp(-(((abs(q) - 0.49) / 0.092) ** 2))
    const hem = 3.5 * Math.exp(-(((abs(q) - 0.785) / 0.05) ** 2))
    const pleat = (2.0 * sin(7 * a + q * 8) + 1.4 * sin(11 * a - q * 13)) * (0.36 + abs(q))
    const bulge = (pleat - 5.5 * webbing + hem) * r + lift
    const side = round(cos(a)) * (depth * (1 - 0.12 * sin(a)) * r + bulge)
    const y = height + round(sin(a)) * (height * r + bulge * (1 - bottom ** 3))
    // Contact darkening follows the upper bag's footprint and each cinch.
    const load = upper ? 0 : Math.max(0, (y - 155) / 72) * Math.min(1, (1 - abs(q)) * 5)
    const shade =
      (0.52 + 0.48 * Math.min(1, y / 68)) *
      (1 - 0.18 * webbing) *
      (1 - 0.15 * end) *
      (1 - 0.52 * load)
    return [x, y, side, shade]
  }
  // Rounded end panels with sewn-in gussets. The boot wraps the lowermost
  // part of the canvas, maintaining a flat base under the load.
  const low = -0.44
  for (const [paint, start, end, segments] of [
    [binding, -PI - low, low, 10],
    [shell, low, PI - low, 26],
  ]) {
    panel(44, segments, paint, (u, v) => fabric(length * (2 * u - 1), mix(start, end, v)))
  }
  for (const edge of [low, PI - low]) {
    panel(40, 2, black, (u, v) => fabric(length * (2 * u - 1), edge + 0.028 * (v - 0.5), 1.7))
  }
  for (const sign of [-1, 1]) {
    panel(2, 36, binding, (u, v) => fabric(sign * (length * 0.79 + 5 * (u - 0.5)), 2 * PI * v, 3))
    // Webbing runs under the base and up both sides.
    const atWeb = (u, v, lift) =>
      fabric(sign * (length * 0.49 + 31 * (u - 0.5)), mix(-PI - 0.5, 0.5, v), lift)
    panel(7, 32, web, (u, v) => atWeb(u, v, 5))
    for (const edge of [0.1, 0.86]) panel(1, 32, trim, (u, v) => atWeb(edge + u * 0.04, v, 6))
    // Rolled grab loops at either end.
    panel(16, 3, black, (u, v) => [
      sign * (length - 9 + 22 * sin(PI * u)),
      height * 1.35 - u * height * 0.76,
      (v - 0.5) * 24,
    ])
  }
  // Lid zipper and a short, contrasting pull cord.
  panel(38, 2, black, (u, v) =>
    fabric(mix(-0.941, 0.941, u) * length, PI / 2 + 0.044 * (v - 0.5), 3.1),
  )
  panel(38, 1, zip, (u, v) => fabric(mix(-0.94, 0.94, u) * length, PI / 2 + 0.003 * (v - 0.5), 4.7))
  panel(3, 1, accent, (u, v) =>
    fabric(length * (0.68 - 0.13 * u), PI / 2 - 0.165 * u - 0.023 * v, 5.9),
  )
  for (const sign of [-1, 1]) {
    const wall = (x, y, d) => fabric(x, sign === 1 ? y : PI - y, d)
    // Box pocket with contrasting zipper, edging and embroidered badge.
    const pocket = (u, v, d) =>
      wall((u - 0.5) * length * 0.77, mix(-0.327, 0.325, v), 5 + 7 * sin(u * PI) * sin(v * PI) + d)
    panel(14, 10, binding, (u, v) => pocket(u, v, 0))
    panel(14, 8, shell, (u, v) => pocket(0.016 + 0.968 * u, 0.021 + 0.957 * v, 1))
    panel(14, 1, black, (u, v) => pocket(u, 0.767 + 0.108 * v, 3))
    panel(14, 1, zip, (u, v) => pocket(u, 0.804 + 0.024 * v, 4))
    panel(1, 1, zip, (u, v) => pocket(0.82 + u * 0.061, 0.756 + 0.123 * v, 4.5))
    panel(4, 1, accent, (u, v) => pocket(0.856 - 0.068 * u + 0.031 * v, 0.787 - 0.27 * u, 6))
    panel(6, 4, web, (u, v) => pocket(0.305 + 0.39 * u, 0.195 + 0.35 * v, 3.4))
    for (const [x, h] of [
      [0.372, 0.182],
      [0.462, 0.139],
    ]) {
      panel(6, 1, ivory, (u, v) =>
        pocket(x + 0.16 * u, 0.263 + h * (1 - abs(2 * u - 1)) + 0.043 * v, 4.4),
      )
    }
    for (const x of [-1, 1]) {
      // Double bar tack and contrasting keeper tab.
      for (const a of [0.25, 0.286])
        panel(4, 1, trim, (u, v) => wall(x * length * 0.49 + 26 * (u - 0.5), a + 0.013 * v, 7))
      panel(4, 1, accent, (u, v) => wall(x * length * 0.49 + 18 * (u - 0.5), 0.154 + 0.046 * v, 7))
    }
    // The upper grab straps arch over the lid. Tuck the lower ones
    // along the outside of the shoulders, clear of the bag on top.
    const handle = (t, s, w) => {
      const a = PI * t
      const x = -cos(a) * (length * 0.49 + w)
      if (!upper) return wall(x, 0.451 + (0.35 + w / 75) * sin(a), 9 + s)
      const [, y, z] = wall(x, 0.45, 5)
      return [x, y + (102 + w) * sin(a), z * (1 - 0.89 * sin(a) ** 2) + sign * s]
    }
    panel(32, 4, web, (u, v) => handle(u, 0, (v - 0.5) * 28))
    for (const edge of [-12, 11]) panel(32, 1, trim, (u, v) => handle(u, 1, edge + v))
    panel(12, 10, black, (u, v) =>
      handle(0.36 + 0.28 * u, 7 * cos(v * 2 * PI), 16 * sin(v * 2 * PI)),
    )
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, material)
  mesh.name = upper ? 'Rust weekender' : 'Teal gear bag'
  return mesh
}

export function makeDuffels() {
  const root = new T.Group()
  root.name = 'Road trip luggage'
  root.applyMatrix4(foldedDeck)
  const textile = weave()
  const base = duffel(textile, false),
    top = duffel(textile, true)
  top.position.set(-0.011, 0.216, -0.009)
  top.rotation.y = 0.117
  root.add(base, top)
  return root
}
