import * as T from 'three'
import { hardware } from './interchange.js'

const length = 910
const tower = 165
const center = 5.5
const edge = 15.15
const top = 62
const steel = 0x7492a4
const rib = 0xa7bfcb
const shadow = 0x405869

// The two shafts frame both carriageways with one wide, shallow steel arch.
// Recesses down their faces carry the shadow of each plate buttress.
function portal(frame, lamps, x) {
  const { box, quad } = frame
  box(x, -9.2, center, 16, 4.3, 39.8, 0x747a79)
  box(x, -6.85, center, 13, 0.68, 38.6, 0xabb0ae)
  for (const side of [-1, 1]) {
    const z = center + side * (edge + 1.23)
    box(x, -3.74, z, 11, 6.4, 5.4, 0x9a9d99)
    box(x, 4.8, z, 8.86, 10.6, 4.15, shadow)
    box(x, 31, z, 7.2, 63, 3.45, steel)
    for (const face of [-1, 1]) {
      box(x + 3.66 * face, 36.4, z, 0.15, 52.8, 2.1, 0x607f94)
      for (const offset of [-1.49, 1.49]) {
        box(x + 3.77 * face, 36.4, z + offset, 0.38, 52.8, 0.49, rib)
        box(x + 4.53 * face, 4.75, z + offset, 0.24, 10.3, 0.54, steel)
      }
      for (let j = 1; j <= 6; j++) box(x + 3.74 * face, 10 + j * 7.1, z, 0.09, 0.095, 2.33, shadow)
      for (const a of [-2.8, -1.35, 0, 1.35, 2.8])
        box(x + a, 36.4, z + face * 1.76, 0.24, 52.8, 0.17, 0x87a6b6)
    }
    for (const h of [10.12, 55.4, 61.7]) box(x, h, z, 9.14, 0.36, 4.26, rib)
    box(x, 59.8, z, 8.42, 3.48, 4.07, steel)
    box(x, 62.64, z, 6.6, 1.16, 3.38, shadow)
    box(x, 63.28, z, 6.79, 0.14, 3.5, rib)
    lamps.box(x, 63.71, z, 0.49, 0.75, 0.49, 0xff2715)
  }
  const point = (i, face, lift = 0) => {
    const a = (i * Math.PI) / 24
    return [x + face, 50 + 6.82 * Math.sin(a) + lift, center + edge * Math.cos(a)]
  }
  for (let i = 0; i < 24; i++) {
    quad(point(i, -3), point(i + 1, -3), point(i + 1, 3), point(i, 3), shadow)
    for (const f of [-1, 1]) {
      const a = point(i, 3 * f),
        b = point(i + 1, 3 * f)
      quad(a, b, [b[0], 61, b[2]], [a[0], 61, a[2]], i % 2 ? 0x7d9aae : steel)
      quad(
        point(i, 3.08 * f),
        point(i + 1, 3.08 * f),
        point(i + 1, 3.08 * f, 0.54),
        point(i, 3.08 * f, 0.54),
        rib,
      )
    }
  }
  box(x, 61.24, center, 6.5, 0.52, 30.45, rib)
  box(x, 60.02, center, 6.26, 0.31, 30.45, shadow)
}

// Intersecting ribbons preserve a thin cable silhouette in a moving view.
function member({ quad }, x, y, u, v, z, w, color) {
  const f = (w * 0.5) / Math.hypot(u - x, v - y),
    dx = (v - y) * f,
    dy = (x - u) * f
  quad([x - dx, y - dy, z], [u - dx, v - dy, z], [u + dx, v + dy, z], [x + dx, y + dy, z], color)
  quad([x, y, z - w / 2], [x, y, z + w / 2], [u, v, z + w / 2], [u, v, z - w / 2], color)
}

function cables(frame, lamps, side) {
  const z = center + edge * side
  for (const bank of [false, true]) {
    const n = bank ? 16 : 28
    for (const sign of [-1, 1]) {
      const at = (t) =>
        -length / 2 + sign * (bank ? length / 2 - 5 - (tower - 5) * t : (length / 2 - tower) * t)
      const height = (t) =>
        bank ? 2.85 + (top - 2.85) * t * (0.62 + 0.38 * t) : 6.18 + (top - 6.18) * t * t
      for (let i = 0; i < n; i++) {
        const t = i / n,
          next = (i + 1) / n
        const x = at(t),
          y = height(t)
        for (const off of [-0.51, 0.51])
          member(frame, x, y, at(next), height(next), z + off, 0.65, steel)
        if (!bank && !i && sign === -1) continue
        member(frame, x, 0.32, x, y, z, 0.112, shadow)
        frame.box(x, y, z, 0.38, 0.85, 1.86, shadow)
        lamps.box(x, y + 0.57, z, 0.37, 0.43, 0.5, 0xfff2ca)
      }
    }
  }
  for (const end of [0, -length]) {
    const x = end === 0 ? -5 : 5 - length
    frame.box(x, -3.78, z, 10, 13.4, 4.3, 0x889397)
    frame.box(x, 3.13, z, 10, 0.48, 4.63, 0xbfc2be)
  }
}

// One atlas for both sign faces. Sign backs and lane gantries share steel.
function signs(frame) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.textAlign = 'center'
  const p = [],
    uv = [],
    indices = []
  for (const [i, s, caption, title] of [
    [0, 44, 'VERRAZZANO-NARROWS BRIDGE', 'Brooklyn'],
    [1, 852, 'BELT PARKWAY', 'Coney Island'],
  ]) {
    ctx.fillStyle = '#086349'
    ctx.fillRect(0, i * 256, 1024, 256)
    ctx.strokeStyle = ctx.fillStyle = '#f6fff9'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.roundRect(9, i * 256 + 9, 1006, 238, 17)
    ctx.stroke()
    ctx.font = 'bold 43px sans-serif'
    ctx.fillText(caption, 512, i * 256 + 68, 948)
    ctx.font = 'bold 97px sans-serif'
    ctx.fillText(title, 512, i * 256 + 168, 940)
    ctx.lineWidth = 11
    for (const x of [201, 512, 823]) {
      const y = i * 256 + 223
      ctx.beginPath()
      ctx.moveTo(x - 21, y - 20)
      ctx.lineTo(x, y)
      ctx.lineTo(x + 21, y - 20)
      ctx.moveTo(x, y)
      ctx.lineTo(x, y - 42)
      ctx.stroke()
    }
    for (const z of [-7.72, 6.33]) {
      frame.box(-s, 3.15, z, 0.28, 6.3, 0.28, steel)
      frame.box(-s, 0.92, z, 0.68, 1.84, 0.61, shadow)
    }
    for (const y of [5.87, 6.38]) frame.box(-s, y, -0.695, 0.28, 0.2, 14.5, rib)
    frame.box(-s, 7.12, 0, 0.25, 2.94, 11.6, shadow)
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      p.push(-s + 0.14, 5.695 + v * 2.85, 5.7 - u * 11.4)
      uv.push(u, 0.5 * (1 - i + v))
    }
    const b = i * 4
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.Mesh(geometry, new T.MeshBasicMaterial({ map, toneMapped: false }))
}

export function makeNarrows() {
  const group = new T.Group()
  group.name = 'Verrazzano-Narrows Bridge'
  const frame = hardware(),
    lamps = hardware()
  for (const s of [tower, length - tower]) portal(frame, lamps, -s)
  // Two open decks with a triangulated steel web between the road slabs.
  for (const y of [-0.36, -5.63]) frame.box(-length / 2, y, center, length, 0.65, 29.6, shadow)
  for (const side of [-1, 1]) {
    cables(frame, lamps, side)
    const z = center + side * 14.76
    for (const y of [-5.32, -0.41, 0.28, 1.04])
      frame.box(-length / 2, y, z, length, 0.18, 0.32, steel)
    for (let x = -length; x < 0; x += 7) {
      member(frame, x, -5.28, x + 3.5, -0.41, z, 0.25, steel)
      member(frame, x + 3.5, -0.41, x + 7, -5.28, z, 0.25, steel)
      frame.box(x + 3.5, -2.13, z, 0.17, 6.5, 0.16, rib)
    }
    for (let x = -21; x > -length; x -= 35) {
      const pole = center + side * 14.03
      frame.box(x, 4, pole, 0.13, 8, 0.13, shadow)
      frame.box(x, 7.99, pole - side * 1.21, 0.12, 0.13, 2.55, steel)
      frame.box(x, 7.87, pole - side * 2.35, 0.48, 0.19, 1.03, shadow)
      lamps.box(x, 7.75, pole - side * 2.35, 0.39, 0.08, 0.9, 0xffdfae)
    }
  }
  const panels = signs(frame),
    structure = frame.build(),
    lighting = lamps.build()
  group.add(structure, lighting, panels)
  const dusk = new T.Color(0xffd1a8)
  const midnight = new T.Color(0x566f91)
  function update(localDistance, { night = 0, twilight = 0, cloud = 0, rain = 0 }) {
    structure.material.color
      .setHex(0xffffff)
      .lerp(dusk, twilight * (1 - cloud))
      .lerp(midnight, night)
      .multiplyScalar(1 - 0.34 * cloud - 0.06 * rain)
    panels.material.color.setScalar(1 - 0.25 * night - 0.16 * cloud)
    lighting.material.color.setScalar(0.59 + 0.42 * twilight + 1.1 * night)
  }
  return { group, update }
}
