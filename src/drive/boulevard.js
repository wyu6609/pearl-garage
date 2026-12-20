import * as T from 'three'
import { hardware } from './interchange.js'
import {
  avenueZ,
  cityAt,
  exitAt,
  heading,
  mergeAt,
  onRampAt,
  suburbsAt,
  turnAt,
  turns,
  tourStation,
  tourZ,
} from './tour.js'
import { ease } from '../rack.js'

const white = 0xeceadd
const yellow = 0xf5c249
const crossings = [
  50,
  150,
  250,
  350,
  turnAt - cityAt + 50,
  suburbsAt - cityAt + 100,
  suburbsAt - cityAt + 300,
]

// One continuous pavement ribbon. The auxiliary lane widens to meet the
// avenue before the first storefront, then narrows beyond the last lawn.
function section(start, end, grain) {
  const { quad, box, build } = hardware()
  function frame(s) {
    const center = tourZ(s)
    const angle = heading(s)
    const u = Math.min(s - exitAt, mergeAt - s)
    const open = ease(u, 201, 270)
    const edge = (lateral, y) => [
      -s + lateral * Math.sin(angle),
      y,
      center + lateral * Math.cos(angle),
    ]
    const narrow = ease(s, turnAt + 85, turnAt + 200) * (1 - ease(s, turnAt + 800, turnAt + 915))
    return {
      edge,
      right: -3.1 - 2.4 * open,
      left: 3.1 + 9.7 * open - 7.3 * narrow,
      u,
      open,
      narrow,
    }
  }
  let a = frame(start)
  for (let s = start + 2; s <= end; s += 2) {
    const b = frame(s)
    function stripe(z, width, color) {
      const l = z - width / 2,
        h = z + width / 2
      quad(a.edge(l, 0.006), b.edge(l, 0.006), b.edge(h, 0.006), a.edge(h, 0.006), color)
    }
    function edge(key, side) {
      const l = a[key] - side * 0.38,
        r = b[key] - side * 0.38
      if (b.open === 1 || (side === 1 && b.u < 118)) return
      const h = 0.68 * (1 - ease(b.u, 187, 205))
      if (h < 0.02) return
      quad(a.edge(l, 0.42), b.edge(r, 0.42), b.edge(r, h), a.edge(l, h), 0x8e959a)
      quad(
        a.edge(l, h),
        b.edge(r, h),
        b.edge(r + 0.12 * side, h),
        a.edge(l + 0.12 * side, h),
        0xbfc5c9,
      )
      if (s % 4 === 0) {
        const [x, y, z] = b.edge(r + 0.05 * side, h * 0.5)
        box(x, y, z, 0.13, h, 0.12, 0x7b8082)
        if (s % 16 === 0) box(x, h + 0.03, z, 0.085, 0.14, 0.09, 0xffeeac)
      }
    }
    quad(
      a.edge(a.right, -0.008),
      b.edge(b.right, -0.008),
      b.edge(b.left, -0.008),
      a.edge(a.left, -0.008),
      0x595c61,
    )
    const corner = turns.some(({ at }) => Math.abs(s - 1 - turnAt - at) < 17)
    if (b.narrow && !corner) {
      quad(
        a.edge(-8.6, 0.013),
        b.edge(-8.6, 0.013),
        b.edge(a.right, 0.013),
        a.edge(a.right, 0.013),
        0xb3b1a9,
      )
      quad(
        a.edge(a.left, 0.013),
        b.edge(b.left, 0.013),
        b.edge(13.05, 0.013),
        a.edge(13.05, 0.013),
        0xb3b1a9,
      )
    }
    const junction = corner || crossings.some((x) => Math.abs(s - 1 - cityAt - x) < 11)
    if (!junction) {
      if (b.open < 0.5 || s % 10 < 4) {
        if (b.u > 48) stripe(-1.83, 0.13, white)
        if (b.u > 73) stripe(1.83, 0.13, white)
      }
      if (b.open > 0.34 && !b.narrow) {
        for (const z of [5.39, 5.59]) stripe(z, 0.095, yellow)
      }
      if (b.open > 0.78 && !b.narrow && s % 10 < 4) stripe(9.15, 0.13, white)
      if (b.open > 0.97) {
        stripe(-5.25, 0.11, white)
        if (!b.narrow) stripe(12.57, 0.11, white)
        if (b.narrow === 1) stripe(5.25, 0.11, white)
      }
      if (b.u < 76 && s % 4 === 0) {
        box(-s, 0.009, -5.49, 1.65, 0.007, 0.155, white)
      }
    }
    edge('right', -1)
    edge('left', 1)
    a = b
  }
  for (const at of crossings) {
    const s = at + cityAt
    if (s <= start || s > end) continue
    for (const side of [-1, 1]) {
      for (let i = 0; i < 20; i++)
        box(
          -s + side * (at < 400 ? 8.5 : 7.5),
          0.001,
          avenueZ - 4.92 + i * 0.9,
          2.6,
          0.008,
          0.43,
          white,
        )
      box(
        -s + side * 10.8,
        0.002,
        avenueZ + (side === 1 ? 0 : 9.15),
        0.34,
        0.008,
        side === 1 ? 10.8 : 7.1,
        white,
      )
    }
  }
  const mesh = build()
  // Keep fine asphalt grain through the ramp and in the headlight cones.
  const position = mesh.geometry.getAttribute('position')
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[2 * i] = position.getX(i) / 9
    uv[2 * i + 1] = position.getZ(i) / 9
  }
  mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  mesh.material.map = grain
  return mesh
}

export function makeBoulevard(parent, surface) {
  const group = new T.Group()
  parent.add(group)
  const grain = surface(384, 384, (c, w, h) => {
    const pixels = c.createImageData(w, h)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const g = 201 + 54 * Math.random()
      pixels.data.set([g, g, g, 255], i)
    }
    c.putImageData(pixels, 0, 0)
  })
  const spans = []
  for (let s = exitAt; s < mergeAt; s += 210) spans.push(s)
  spans.push(mergeAt)
  {
    // Side streets carry the outer four lanes away before the turn lanes.
    const street = hardware()
    for (const z of [-33.5, 37.15]) {
      street.box(-turnAt - 50, -0.039, avenueZ + z, 14, 0.05, 56, 0x4e5157)
    }
    group.add(street.build())
  }
  const strips = spans.slice(1).map((end, i) => {
    const mesh = section(spans[i], end, grain)
    group.add(mesh)
    return mesh
  })
  const batch = hardware()
  function sign(s, z, title, small, overhead = false) {
    const board = surface(640, 300, (c, w, h) => {
      c.fillStyle = '#096449'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = c.fillStyle = '#fffff4'
      c.lineWidth = 7
      c.beginPath()
      c.roundRect(10, 10, w - 20, h - 20, 15)
      c.stroke()
      c.textAlign = 'center'
      c.font = 'bold 56px sans-serif'
      c.fillText(small, 320, 82, 566)
      c.font = 'bold 87px sans-serif'
      c.fillText(title, 320, 185, 565)
      c.lineWidth = 14
      c.beginPath()
      const dir = overhead ? 1 : 0
      c.moveTo(320 - 28 * dir, 259)
      c.lineTo(320 + 28 * dir, 209)
      c.lineTo(289 + 18 * dir, 237 - 28 * dir)
      c.moveTo(320 + 28 * dir, 209)
      c.lineTo(351 - 3 * dir, 237 + 11 * dir)
      c.stroke()
    })
    const w = overhead ? 7.6 : 3.5,
      y = overhead ? 7.6 : 2.85
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, (w * 300) / 640),
      new T.MeshBasicMaterial({ map: board, toneMapped: false }),
    )
    mesh.rotation.y = Math.PI / 2
    mesh.position.set(-s + 0.09, y, z)
    group.add(mesh)
    batch.box(-s, y, z, 0.14, (w * 300) / 640 + 0.04, w + 0.04, 0x6e797e)
    if (overhead) {
      batch.box(-s, 3.82, -9.1, 0.25, 7.64, 0.25, 0x949fa4)
      for (const h of [7, 8]) batch.box(-s, h, -5.3, 0.21, 0.19, 7.75, 0xa9b2b5)
    } else for (const dz of [-1, 1]) batch.box(-s, 1.46, z + dz, 0.11, 2.92, 0.11, 0x8f969a)
  }
  sign(148, -4.6, 'New York', 'EXIT 1', true)
  sign(238, -12.7, 'Midtown', 'New York')
  sign(cityAt - 12, avenueZ - 8.3, 'Midtown', 'Manhattan')
  sign(suburbsAt + 8, avenueZ - 8.5, 'Westfield', 'Borough of')
  sign(onRampAt - 18, avenueZ - 8.3, 'I-80 WEST', 'To Interstate')
  sign(mergeAt + 68, -10.8, 'I-80 WEST', 'Through traffic')
  group.add(batch.build())
  return (distance) => {
    const s = tourStation(distance)
    group.position.x = s
    group.visible = s > -166 && s < mergeAt + 370
    for (let i = 0; i < strips.length; i++)
      strips[i].visible = s > spans[i] - 280 && s < spans[i + 1] + 280
  }
}
