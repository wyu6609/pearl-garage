import * as T from 'three'
import { hardware } from './interchange.js'

// A repeating curtain wall. Alpha stores the occupied offices so the same
// windows switch on at dusk without a second texture or transparent draw.
function offices(random, stone) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  const rect = (color, ...args) => {
    c.fillStyle = color
    c.fillRect(...args)
  }
  rect(stone ? '#f6f4ec' : '#99afbc', 0, 0, 512, 512)
  for (let row = 0; row < 16; row++) {
    const y = row * 32
    const vacant = random() < 0.33
    rect(stone ? '#c5b5a5' : '#57718a', 0, y, 512, 2)
    for (let col = 0; col < 16; col++) {
      const x = col * 32 + (stone ? 8 : 1)
      const w = stone ? 16 : 29
      const h = stone ? 21 : 27
      const top = y + (stone ? 5 : 3)
      const light = !vacant && random() < 0.43
      if (light) c.clearRect(x, top, w, h)
      const shade = 185 + Math.floor(random() * 58)
      c.globalAlpha = light ? 0.38 : 1
      rect(stone ? '#47566a' : 'rgb(' + [shade - 12, shade, shade + 9] + ')', x, top, w, h)
      c.globalAlpha = 1
      if (random() < 0.38) rect('#53627277', x, top, w, random() * 11)
      rect(stone ? '#15191e' : '#8090a1', x, top, 1, h)
      rect(stone ? '#252932' : '#879eae', x, top + h * 0.58, w, 1)
      rect('#ffffff88', x, top + h, w, 1)
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({
    map,
    vertexColors: true,
    toneMapped: false,
    side: T.DoubleSide,
  })
  // The perimeter seams and parapets sit just in front of their glazing.
  material.polygonOffset = true
  material.polygonOffsetFactor = 1
  material.polygonOffsetUnits = 1
  const dusk = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dusk = dusk
    shader.fragmentShader =
      'uniform float dusk;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float lit = (1.0 - sampledDiffuseColor.a) * dusk;
        diffuseColor.rgb += lit * vec3(1.0, .75, .44);`,
      )
  }
  const vertices = [],
    uv = [],
    colors = [],
    indices = []
  // Identical vertex positions along the eight sloping seams keep the
  // tapered glass watertight. Individual faces reflect different sky tones.
  function face(points, texels, tint, contrast = 1) {
    const i = vertices.length / 3
    const color = new T.Color(tint).multiplyScalar(contrast)
    for (let j = 0; j < points.length; j++) {
      vertices.push(...points[j])
      uv.push(...texels[j])
      const shade = 0.66 + Math.min(0.71, points[j][1] / 100)
      colors.push(color.r * shade, color.g * shade, color.b * shade)
    }
    indices.push(i, i + 1, i + 2)
    if (points.length === 4) indices.push(i, i + 2, i + 3)
  }
  function build() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    return new T.Mesh(geometry, material)
  }
  return { face, build, material, dusk }
}

// The square base turns into an octagon halfway up and finishes as a
// diamond at the parapet. Long triangular reflections trace that rotation.
function freedomTower({ box, quad }, lights, glass) {
  const radius = 6.65
  const corner = (i, y, r) => {
    const a = Math.PI * (i / 2 - 0.18)
    return [r * Math.cos(a), y, -55 + r * Math.sin(a)]
  }
  const base = (i) => corner(i, 11.2, radius * Math.SQRT2)
  const top = (i) => corner(i + 0.5, 82.5, radius)
  for (let i = 0; i < 4; i++) {
    const a = base(i),
      b = base(i + 1),
      c = top(i),
      d = top(i + 1)
    const foot = ([x, , z]) => [x, 0, z]
    glass.face(
      [foot(a), foot(b), b, a],
      [
        [0, 0],
        [2, 0],
        [2, 0.5],
        [0, 0.5],
      ],
      0xccdce1,
    )
    glass.face(
      [a, b, c],
      [
        [0, 0],
        [2, 0],
        [1, 5.75],
      ],
      0xbce3fa,
      i % 2 ? 0.84 : 1.13,
    )
    glass.face(
      [c, d, b],
      [
        [0, 5.75],
        [1.5, 5.75],
        [0.75, 0],
      ],
      0x4980a9,
      i % 2 ? 1.15 : 0.91,
    )
    const inset = (u, v) => u.map((p, j) => p + (v[j] - p) * 0.021)
    quad(a, inset(a, b), c, inset(c, top(i - 1)), 0xe1eff6)
    quad(b, inset(b, a), c, inset(c, d), 0xd2e4ec)
    const raised = ([x, y, z]) => [x, y + 0.58, z]
    lights.quad(c, d, raised(d), raised(c), 0xc2e7ff)
  }
  box(0, 83.24, -55, 5, 1.4, 5, 0x8597a4)
  for (let i = 0; i < 3; i++) box(0, 84 + i * 0.69, -55, 6.3, 0.26, 6.3, 0xe5ecf0)
  for (const [y, h, w] of [
    [88.8, 8.8, 1.2],
    [97, 8, 0.73],
    [103, 5, 0.37],
  ])
    box(0, y, -55, w, h, w, 0xe2e7e7)
  for (let y = 87; y < 101; y += 2.2) box(0, y, -55, 1.38, 0.22, 1.38, 0x6b7a83)
  lights.box(0, 105.6, -55, 0.54, 0.73, 0.54, 0xff4929)
}

// White ribs fan out from the Oculus skylight at the foot of the tower.
function oculus({ box, quad }) {
  box(50, 0.54, -37, 50, 1.08, 13, 0xd5d5cd)
  for (const side of [-1, 1]) {
    for (let i = -24; i <= 24; i++) {
      const s = i / 24
      const height = 3.5 + 5 * (1 - s * s)
      const inner = [50 + i * 0.88, 1, -37 + side * 5.8]
      const roof = [50 + i, height, -37 + side * 0.85]
      const wing = [50 + i * 1.52, height + 7.8 + 1.8 * s, -37 + side * 12]
      const shift = ([x, y, z], dx) => [x + dx, y, z]
      quad(shift(inner, 0.46), shift(inner, 0.87), shift(roof, 1), shift(roof, 0.38), 0x6b8796)
      quad(inner, shift(inner, 0.46), shift(roof, 0.38), roof, 0xf8f9ff)
      quad(roof, shift(roof, 0.39), shift(wing, 0.12), wing, 0xf4f7fa)
    }
  }
}

export function makeDowntown() {
  const group = new T.Group()
  group.name = 'Lower Manhattan'
  let seed = 1776
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const trim = hardware(),
    lights = hardware()
  const { box } = trim
  const glass = offices(random, false),
    masonry = offices(random, true)
  const blues = [0x658ba1, 0x97adbc, 0x78a1b4, 0xa9c2cc, 0x677e95]
  const browns = [0xc09571, 0xb99385, 0x937462, 0xe2d1b7, 0xb4b4ab]
  function block(x, y, z, w, h, depth, stone, color) {
    const corners = [
      [-w, depth],
      [w, depth],
      [w, -depth],
      [-w, -depth],
    ].map(([a, b]) => [x + a / 2, y, z + b / 2])
    const wall = stone ? masonry : glass
    const rise = ([u, , v]) => [u, y + h, v]
    const rows = Math.max(1, Math.round(h / (stone ? 2.5 : 1.65))) / 16
    for (let i = 0; i < 4; i++) {
      const a = corners[i],
        b = corners[(i + 1) % 4]
      const cols = Math.round((i % 2 ? depth : w) / (stone ? 1.75 : 1.1)) / 16
      wall.face(
        [a, b, rise(b), rise(a)],
        [
          [0, 0],
          [cols, 0],
          [cols, rows],
          [0, rows],
        ],
        color,
        i % 2 ? 0.71 : 1,
      )
    }
    box(x, y + h, z, w + 0.29, 0.39, depth + 0.29, stone ? 0xc6bba5 : 0x8397a4)
  }
  freedomTower(trim, lights, glass)
  oculus(trim)
  for (const side of [-1, 1]) {
    // A low plaza on the right preserves the sight line from the bridge.
    for (let row = 0; row < 3; row++) {
      for (let x = -318; x <= 255; x += 32) {
        if (side < 0 && row < 2 && x > -30) continue
        const z = side * (36 + 36 * row + random() * 5) + 5.5
        const stone = random() < (row ? 0.33 : 0.79)
        const w = 19 + random() * 10
        const h = 9 + (row ? 15 : 4) + random() * (row ? 36 : 13)
        const color = (stone ? browns : blues)[Math.floor(random() * 5)]
        block(x, 0, z, w, h, 21, stone, color)
        if (stone || random() < 0.53) {
          block(x, h, z, w * 0.73, 6, 15, stone, color)
          box(x, h + 7.8, z, w * 0.5, 3.6, 9, 0x8a827b)
        } else {
          box(x, h + 1, z, 9, 2, 7, 0x7b828a)
          box(x, h + 4.5, z, 0.22, 6, 0.22, 0xa3a8ad)
          lights.box(x, h + 7.65, z, 0.3, 0.37, 0.3, 0xff4631)
        }
      }
    }
    const edge = side < 0 ? -14 : 25
    box(-35, 0, edge + side * 63, 610, 0.16, 126, 0x9b9c97)
    box(-35, 0.14, edge + side, 610, 0.28, 2, 0xccc6b8)
    for (let x = -328; x <= 262; x += 18) {
      const z = edge + side
      box(x, 2.47, z, 0.085, 4.6, 0.085, 0x344453)
      lights.box(x, 4.85, z, 0.39, 0.26, 0.39, 0xffe1a1)
      box(x, 5.03, z, 0.48, 0.08, 0.48, 0x314050)
      box(x + 5, 0.37, z, 6.7, 0.58, 1.26, 0x827d72)
      box(x + 5, 0.87, z, 6.3, 0.54, 1.06, 0x455a3a)
      if (random() < 0.5) {
        const cab = z + side * 3.25
        box(x, 0.63, cab, 4.4, 0.82, 1.83, 0xffbd20)
        box(x + 0.26, 1.3, cab, 2.6, 0.58, 1.68, 0x314250)
        box(x + 0.26, 1.64, cab, 2.64, 0.1, 1.72, 0xffba19)
        lights.box(x + 0.33, 1.79, cab, 0.78, 0.22, 0.48, 0xffeeb4)
        for (const dx of [-1.37, 1.37]) box(x + dx, 0.4, cab, 0.58, 0.57, 1.9, 0x27272a)
      }
    }
  }
  // Reflecting pools and clipped green beds lead from the waterfront
  // to the white transit hall, leaving the glass tower visible behind.
  for (const x of [124, 184]) {
    box(x, 0.23, -46, 43, 0.4, 43, 0x5b6362)
    box(x, 0.47, -46, 40, 0.12, 40, 0x467285)
    box(x, 0.57, -46, 17, 0.13, 17, 0x243944)
    for (let dx = -20; dx <= 20; dx += 4) {
      for (const side of [-1, 1]) {
        box(x + dx, 0.55, -46 + side * 21, 3.9, 0.3, 0.56, 0xc4bbb0)
        box(x + side * 21, 0.55, -46 + dx, 0.56, 0.3, 3.9, 0xc4bbb0)
      }
    }
    for (const side of [-1, 1]) {
      box(x + side * 25, 0.42, -46, 4, 0.74, 45, 0x56734f)
      for (let z = -65; z <= -27; z += 9) {
        const trunk = x + side * 25
        box(trunk, 1.79, z, 0.23, 2.4, 0.23, 0x645a4b)
        box(trunk, 3.63, z, 3.5, 2.1, 3.56, 0x547545)
        box(trunk, 4.8, z, 2.6, 0.86, 2.8, 0x688750)
      }
    }
  }
  const solid = trim.build(),
    bulbs = lights.build()
  group.add(solid, bulbs, glass.build(), masonry.build())
  const nightTint = new T.Color(0x4a6180),
    sun = new T.Color(0xffcca0)
  function update({ night = 0, twilight = 0, cloud = 0, rain = 0 }) {
    const color = solid.material.color
      .setHex(0xffffff)
      .lerp(sun, twilight * (1 - cloud))
      .lerp(nightTint, night)
      .multiplyScalar(1 - 0.28 * cloud - 0.13 * rain)
    glass.material.color.copy(color)
    masonry.material.color.copy(color)
    glass.dusk.value = masonry.dusk.value = Math.max(night, twilight * 0.62)
    bulbs.material.color.setScalar(0.45 + 1.2 * glass.dusk.value)
  }
  return { group, update }
}
