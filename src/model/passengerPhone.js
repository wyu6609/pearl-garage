import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const width = 128
const postHeight = 224
const screenRows = 272
const palettes = [
  // Zenith, horizon, distant hills, shore, foreground.
  [0x509ad8, 0xffdfaa, 0x719692, 0x28585b, 0x16505e],
  [0x392e64, 0xff986b, 0x98536e, 0x302b4c, 0x272148],
  [0x198ab6, 0xc3fbf5, 0x6eb1a7, 0x167975, 0x9fddbb],
  [0x465379, 0xfce0dd, 0xc4b4c1, 0x575477, 0x303653],
  [0x558bca, 0xffcf79, 0xd98c55, 0x8c4937, 0x542326],
  [0x080d30, 0x62558b, 0x222448, 0x0c162b, 0x08152d],
  [0x8bb5e0, 0xf0f6ff, 0xdde8f4, 0x667fa1, 0x1c3955],
  [0x9186c3, 0xffcfb4, 0xc38591, 0x6f425a, 0x40243d],
  [0x215c83, 0xd0e3b3, 0x91ae82, 0x40553e, 0x193831],
  [0x69b7d5, 0xfbf7ed, 0xbed3d8, 0x4a6a7d, 0x2b6979],
]

// Draw the whole feed once. The texture wraps vertically so the screen
// can coast continuously under the stationary glass, camera and thumb.
function makeFeed() {
  const height = postHeight * palettes.length
  const data = new Uint8Array(width * height * 4).fill(255)
  let seed = 57
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function mix(a, b, amount) {
    const t = Math.max(0, Math.min(1, amount))
    const channel = (n) => ((1 - t) * ((a >> n) & 255) + t * ((b >> n) & 255)) << n
    return channel(16) | channel(8) | channel(0)
  }
  palettes.forEach(([sky, horizon, hills, shore, water], post) => {
    function pixel(x, y, rgb) {
      const i = 4 * ((height - post * postHeight - 1 - y) * width + x)
      data[i] = rgb >> 16
      data[i + 1] = rgb >> 8
      data[i + 2] = rgb
    }
    function rect(x, y, w, h, c) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixel(x + i, y + j, c)
    }
    function dot(x, y, r, c) {
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) pixel(x + i, y + j, c)
    }

    const sun = 24 + ((post * 51) % 80)
    const city = post % 2
    const level = 95 + Math.round(6 * Math.sin(post))
    for (let y = 0; y < 139; y++) {
      const ripple = (noise() - 0.5) * 0.58 * (y - level)
      for (let x = 0; x < width; x++) {
        const dx = x - sun
        const distance = dx * dx + (y - 44) ** 2
        const grain = noise()
        let c = mix(sky, horizon, y / 74)
        c = mix(c, 0xfff5d2, distance < 80 ? 1 : 110 / (distance + 210))
        if (y > 73 + 13 * Math.sin(x * 0.053 + post) + 6 * Math.sin(x * 0.16) + grain * 3) c = hills
        if (city) {
          const roof = level - 13 - Math.abs(Math.sin(Math.floor(x / 9) * 32 + post)) * 38
          if (y > roof) c = x % 3 === 1 && y % 4 === 1 && grain < 0.41 ? horizon : shore
        } else if (y > 81 + 13 * Math.cos(x * 0.041 + post) + grain * 5) c = shore
        if (y >= level) {
          c = mix(water, horizon, (0.47 * (139 - y)) / 48 + 0.1 * grain)
          if (Math.abs(dx + ripple) < 6 + grain * 7) c = mix(c, 0xffefcf, grain * 0.7)
        }
        pixel(x, y + 27, mix(c, 0xffffff, grain * 0.04))
      }
    }
    const ink = 0x252632
    dot(14, 13, 9, sky)
    dot(14, 11, 3, horizon)
    rect(10, 15, 9, 4, shore)
    rect(28, 9, 23 + post * 2, 3, ink)
    rect(28, 15, 15, 2, 0xa3a6ac)
    for (const x of [112, 116, 120]) dot(x, 12, 1, ink)
    dot(10, 176, 3, 0xed4663)
    dot(15, 176, 3, 0xed4663)
    for (let j = 0; j < 6; j++) rect(7 + j, 177 + j, 12 - 2 * j, 1, 0xed4663)
    dot(30, 178, 5, ink)
    dot(30, 178, 3, 0xffffff)
    rect(26, 181, 2, 3, ink)
    rect(113, 173, 8, 10, ink)
    rect(115, 175, 4, 7, 0xffffff)
    rect(7, 191, 23, 3, ink)
    rect(33, 191, 47 + post * 3, 3, 0x7e8087)
    rect(7, 198, 33 + post * 5, 2, 0xa4a4aa)
    rect(7, 207, 19, 2, 0xc6c7d0)
    rect(0, postHeight - 1, width, 1, 0xdbdbe1)
  })
  const texture = new T.DataTexture(data, width, height)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapT = T.RepeatWrapping
  texture.repeat.y = screenRows / height
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

// Rounded slab outlines in millimetres. The display faces local +Z.
function outline(w, h, r) {
  const x = w / 2,
    y = h / 2
  const shape = new T.Shape()
  shape.moveTo(x - r, -y)
  shape.absarc(x - r, -y + r, r, -Math.PI / 2, 0)
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2)
  shape.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI)
  shape.absarc(-x + r, -y + r, r, Math.PI, 1.5 * Math.PI)
  return shape
}

// One draw for the satin case, controls, raised lenses and glass surround.
function handset() {
  const parts = []
  function add(tint, geometry) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry
    part.deleteAttribute('uv')
    const color = new T.Color(tint)
    const rgb = new Float32Array(3 * part.attributes.position.count)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    part.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(part)
  }
  function slab(color, x, y, z, w, h, r, depth, bevel) {
    const part = new T.ExtrudeGeometry(outline(w, h, r), {
      depth,
      bevelEnabled: !!bevel,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      curveSegments: 3,
    })
    add(color, part.translate(x, y, z))
  }
  function disk(color, x, y, z, radius, depth) {
    add(
      color,
      new T.CylinderGeometry(radius, radius, depth, 20).rotateX(Math.PI / 2).translate(x, y, z),
    )
  }
  const glass = 0x0a0c12,
    trim = 0xabc1b7
  slab(0x91ab9f, 0, 0, -3.3, 74, 154, 11, 6.6, 1.2)
  slab(glass, 0, 0, 4, 73, 153, 11, 0.6, 0.24)
  slab(glass, 0, 67.7, 5, 20, 5, 2.4, 0.28, 0)
  disk(0x243151, 6.9, 67.7, 5.32, 1.5, 0.15)
  slab(glass, 0, -70.2, 5, 25, 1.2, 0.55, 0.3, 0)
  for (const [x, y, h] of [
    [38, 14, 21],
    [-38, 30, 11],
    [-38, 13, 11],
  ])
    add(trim, new T.BoxGeometry(1.6, h, 3.8).translate(x, y, 0))
  slab(trim, 14, 53, -6, 37, 38, 9, 1.5, 0.53)
  for (const [x, y] of [
    [22, 62],
    [22, 44],
    [6.4, 53],
  ]) {
    disk(0x495050, x, y, -6.97, 8.35, 1.5)
    disk(0xd1d6d1, x, y, -7.76, 7.97, 0.34)
    disk(glass, x, y, -7.99, 7.42, 0.31)
    disk(0x202a40, x, y, -8.2, 4.35, 0.25)
    disk(0x0b1022, x, y, -8.36, 2.9, 0.15)
    disk(0x7996ba, x + 1.8, y + 2.7, -8.45, 1, 0.16)
  }
  disk(0xfff0cf, 6.4, 65.5, -6.65, 3.1, 0.6)
  disk(0x282932, 6.4, 40.5, -6.65, 2.8, 0.6)
  const geometry = mergeGeometries(parts)
  return new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.31,
      metalness: 0.28,
    }),
  )
}

// The palm is diagonal behind the upright display, with the wrist below it.
export const phoneRoll = 0.86
export function makePassengerPhone(wrist) {
  const phone = new T.Group()
  phone.name = 'Passenger phone'
  phone.position.set(0.02, -0.103, -0.03)
  phone.quaternion.set(0.5, -0.5, 0.5, -0.5)
  phone.rotateZ(-phoneRoll)
  phone.scale.setScalar(0.001)
  phone.visible = false
  wrist.add(phone)

  const feed = makeFeed()
  const panel = new T.ShapeGeometry(outline(69, 147, 9), 5)
  const { position, uv } = panel.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / 69 + 0.5, position.getY(i) / 147 + 0.5)
  const screen = new T.Mesh(panel, new T.MeshBasicMaterial({ map: feed, toneMapped: false }))
  screen.position.z = 5.02
  phone.add(handset(), screen)

  return (visible, feedOffset = 0) => {
    phone.visible = visible
    feed.offset.y = 1 - feed.repeat.y * (1 + feedOffset)
  }
}
