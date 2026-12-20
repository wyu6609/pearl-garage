import * as T from 'three'
import { hardware } from './interchange.js'

const iron = 0x273843
const stone = 0xbeb9ad
const brick = 0x9e5140
const slate = 0x364453
const cream = 0xe6d7b6
const tau = 2 * Math.PI

function texture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Text, punched masonry openings and the curtain wall share one draw per block.
function signs() {
  return texture(1536, 1024, (c) => {
    for (let i = 0; i < 6; i++) {
      c.save()
      c.translate((i % 3) * 512, Math.floor(i / 3) * 512)
      c.fillStyle = ['#6a889e', '#934733', '#145047', '#195f46', '#345367', '#fff5dc'][i]
      c.fillRect(0, 0, 512, 512)
      function label(text, y, size) {
        c.textAlign = 'center'
        c.fillStyle = '#fff6dc'
        c.font = 'bold ' + size + 'px sans-serif'
        c.fillText(text, 256, y, 467)
      }
      if (i === 0) {
        for (let k = 0; k < 8; k++) {
          for (let j = 0; j < 6; j++) {
            c.fillStyle = ['#476273', '#65859a', '#3a5568', '#638696', '#739bae'][
              (k * 7 + j * 17 + k * j) % 5
            ]
            c.fillRect(j * 85.33, k * 64, 83, 57)
            c.fillStyle = '#c3dae7'
            c.fillRect(j * 85.33, k * 64, 2, 58)
            c.fillStyle = '#344657'
            c.fillRect(0, k * 64 + 56, 512, 6)
          }
        }
      } else if (i === 1) {
        c.fillStyle = '#b36c54'
        for (let j = 0; j < 64; j++) {
          c.fillRect(0, j * 8, 512, 1)
          for (let k = 0; k < 26; k++) c.fillRect(k * 20 + (j % 2) * 10, j * 8, 1, 8)
        }
        for (const y of [215, 485])
          for (const x of [84, 256, 428]) {
            c.lineWidth = 12
            c.strokeStyle = '#dec5a2'
            c.fillStyle = '#253b46'
            c.beginPath()
            c.moveTo(x - 55, y)
            c.arc(x, y - 113, 55, Math.PI, tau)
            c.lineTo(x + 55, y)
            c.closePath()
            c.fill()
            c.stroke()
            c.fillStyle = '#78919c'
            for (let j = -1; j <= 1; j++)
              for (let k = 0; k < 3; k++) c.fillRect(x - 13 + j * 30, y - 39 - k * 31, 26, 26)
          }
        for (const y of [232, 498]) {
          c.fillStyle = '#d3b795'
          c.fillRect(0, y, 512, 12)
        }
      } else if (i === 5) {
        c.fillStyle = '#132f3b'
        for (let j = 0; j < 12; j++) {
          c.fillRect(249, 18, 14, 46)
          c.translate(256, 256)
          c.rotate(tau / 12)
          c.translate(-256, -256)
        }
        c.fillRect(248, 78, 16, 189)
        c.translate(256, 256)
        c.rotate(-1.2)
        c.fillRect(-11, -140, 22, 146)
      } else {
        c.strokeStyle = '#efeee1'
        c.lineWidth = 9
        c.strokeRect(13, 13, 486, 486)
        if (i === 2) {
          label('EXCHANGE', 207, 106)
          label('PLACE', 366, 130)
        }
        if (i === 3) {
          label('NEW JERSEY', 130, 59)
          label('Liberty', 278, 105)
          label('State Park', 401, 93)
        }
        if (i === 4) {
          label('NY WATERWAY', 181, 66)
          label('FERRY', 329, 118)
          label('LANDING', 434, 63)
        }
      }
      c.restore()
    }
  })
}

function cards(map, cols, rows, trees = false) {
  const coords = [],
    uv = [],
    ids = []
  function face(x, y, z, w, h, angle, id) {
    const i = coords.length / 3
    const c = Math.cos(angle) * w * 0.5,
      s = Math.sin(angle) * w * 0.5
    const u = id % cols,
      v = rows - 1 - Math.floor(id / cols)
    for (const [a, b] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      coords.push(x + a * c, y + h * b, z - a * s)
      uv.push((u + (a < 0 ? 0.006 : 0.994)) / cols, (v + 0.006 + 0.988 * b) / rows)
    }
    ids.push(i, i + 1, i + 2, i + 2, i + 3, i)
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(ids)
    return new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        map,
        side: T.DoubleSide,
        alphaTest: trees ? 0.39 : 0,
        toneMapped: false,
      }),
    )
  }
  return { face, build }
}

// An octagonal, open-framed dial with the original 50-foot span. Two
// independent hands follow the same local clock as the dashboard.
function waterfrontClock() {
  const group = new T.Group()
  group.name = 'Colgate Clock'
  group.position.set(-200, 10.45, -21)
  group.rotation.y = 0.98
  const frame = hardware(),
    neon = hardware()
  const point = (angle, r, z) => [Math.sin(angle) * r, Math.cos(angle) * r, z]
  function rim(batch, n, r, thick, z, color, offset = 0) {
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n + offset,
        b = a + tau / n
      batch.quad(
        point(a, r, z),
        point(b, r, z),
        point(b, r - thick, z),
        point(a, r - thick, z),
        color,
      )
    }
  }
  for (let i = -5; i <= 5; i++) {
    const h = 7.53 - Math.max(0, Math.abs(i) * 1.42 - 3.15)
    frame.box(i * 1.42, 0, 0, 0.13, 2 * h, 0.14, iron)
    frame.box(0, i * 1.42, 0.03, 2 * h, 0.11, 0.13, iron)
  }
  for (const x of [-5, 0, 5]) frame.box(x, -7.2, -0.4, 0.52, 6.42, 0.65, iron)
  frame.box(0, -9.93, 0, 16.6, 1, 2.76, stone)
  rim(frame, 8, 8.3, 0.55, 0.18, iron, Math.PI / 8)
  rim(neon, 8, 8.12, 0.14, 0.21, 0xff3327, Math.PI / 8)
  rim(frame, 72, 7.19, 0.31, 0.25, 0xfff5d9)
  rim(frame, 72, 6.89, 0.18, 0.26, iron)
  rim(neon, 72, 7.12, 0.1, 0.29, 0xff463b)
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60,
      b = i % 5 === 0 ? 0.035 : 0.013
    const h = i % 5 === 0 ? 5.3 : 6.17
    frame.quad(
      point(a - b, 6.72, 0.24),
      point(a + b, 6.72, 0.24),
      point(a + b, h, 0.24),
      point(a - b, h, 0.24),
      iron,
    )
    neon.quad(
      point(a - b * 0.6, 6.65, 0.28),
      point(a + b * 0.6, 6.65, 0.28),
      point(a + b * 0.6, h + 0.12, 0.28),
      point(a - b * 0.6, h + 0.12, 0.28),
      0xfffaf0,
    )
  }
  function hand(size, z) {
    const batch = hardware()
    batch.box(0, (size - 1) / 2, z, 0.6, size + 1, 0.12, iron)
    batch.box(0, (size - 1) / 2, z + 0.09, 0.4, size + 0.88, 0.08, 0xff221b)
    return batch.build()
  }
  const hours = hand(4.06, 0.47),
    minutes = hand(5.96, 0.73)
  neon.box(0, 0, 0.92, 0.82, 0.82, 0.15, 0xf8f3c9)
  const base = frame.build()
  const plate = texture(512, 108, (c) => {
    c.fillStyle = '#d22125'
    c.fillRect(0, 0, 512, 108)
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.font = 'bold italic 97px sans-serif'
    c.fillText('Colgate', 256, 84, 455)
  })
  const label = new T.Mesh(
    new T.PlaneGeometry(7.9, 1.66),
    new T.MeshBasicMaterial({ map: plate, toneMapped: false }),
  )
  label.position.set(0, -8.55, 0.72)
  group.add(base, neon.build(), hours, minutes, label)
  return {
    group,
    update(hour, tint) {
      base.material.color.copy(tint)
      hours.rotation.z = (-tau * hour) / 12
      minutes.rotation.z = -tau * (hour % 1)
    },
  }
}

function terminal(b, cards) {
  // Central Railroad of New Jersey head house. Step the three projecting
  // pavilions forward from the longer glazed connecting wings.
  const x = -825
  function roof(cx, cz, w, d, y, rise) {
    const a = [cx - w * 0.36, y + rise, cz],
      end = [cx + w * 0.36, y + rise, cz]
    for (const side of [1, -1]) {
      const edge = cz + (side * d) / 2
      b.quad([cx - w / 2, y, edge], [cx + w / 2, y, edge], end, a, side > 0 ? slate : iron)
      const tx = cx + (side * w) / 2
      b.quad(
        [tx, y, cz - d / 2],
        [tx, y, cz + d / 2],
        [cx + side * w * 0.36, y + rise, cz + 0.01],
        [cx + side * w * 0.36, y + rise, cz - 0.01],
        0x495467,
      )
    }
  }
  for (const i of [-2, -1, 0, 1, 2]) {
    const cx = x + i * 18,
      w = i % 2 ? 14 : 22
    const h = i === 0 ? 16 : i % 2 ? 10.7 : 13
    const z = i === 0 ? -23 : i % 2 ? -27 : -24
    b.box(cx, h / 2, z - 7, w, h, 14, brick)
    b.box(cx, 0.55, z - 7, w + 0.4, 1.1, 14.35, stone)
    b.box(cx, h, z - 7, w + 0.58, 0.46, 14.58, cream)
    for (let j = 0; j < 2; j++) {
      cards.face(cx + (j - 0.5) * w * 0.49, 1, z + 0.03, w * 0.489, h - 1, 0, 1)
      b.box(cx + (j - 0.5) * w, h / 2, z, 0.52, h, 1, brick)
    }
    if (i % 2 === 0)
      for (const dir of [-1, 1])
        cards.face(cx + dir * (w / 2 + 0.04), 1, z - 7, 13, h - 1, (dir * Math.PI) / 2, 1)
    roof(cx, z - 7, w + 1, 15, h + 0.17, i % 2 ? 4 : 6.8)
    for (let k = -1; k <= 1; k++) {
      b.box(cx + k * w * 0.29, h + 1.4, z - 2, 1.8, 2.6, 2.3, cream)
      b.box(cx + k * w * 0.29, h + 1.3, z - 0.81, 1.21, 1.75, 0.13, iron)
      roof(cx + k * w * 0.29, z - 2, 2, 2.6, h + 2.68, 0.9)
    }
  }
  b.box(x, 17, -26, 8.5, 22, 8.5, brick)
  for (const y of [20.9, 27.55, 28.26]) b.box(x, y, -26, 9, 0.42, 9, cream)
  const point = (a, r) => [r * Math.cos(a), r * Math.sin(a)]
  for (const a of [0, Math.PI / 2, -Math.PI / 2]) {
    const [ux, uz] = point(a, 1)
    for (let i = 0; i < 48; i++) {
      const dial = (k, r) => {
        const [u, y] = point((tau * k) / 48, r)
        return [x + 4.33 * uz + ux * u, 24.3 + y, -26 + 4.33 * ux - uz * u]
      }
      b.quad(dial(i, 2.68), dial(i + 1, 2.68), dial(i + 1, 2.23), dial(i, 2.23), 0x332e26)
    }
    cards.face(x + 4.29 * uz, 22.07, -26 + 4.29 * ux, 4.46, 4.46, a, 5)
  }
  for (const k of [-1, 1]) {
    const roofEdge = (sign, h, r) => [x + sign * r, h, -26 + k * r]
    for (const swap of [false, true]) {
      const p = (sign, h, r) => {
        const t = roofEdge(sign, h, r)
        return swap ? [x + k * r, h, -26 + sign * r] : t
      }
      b.quad(
        p(-1, 28.42, 5),
        p(1, 28.42, 5),
        p(1, 36, 1.24),
        p(-1, 36, 1.24),
        swap ? 0x536877 : slate,
      )
      b.quad(p(-1, 37.88, 1.76), p(1, 37.88, 1.76), p(1, 42, 0.12), p(-1, 42, 0.12), 0x4d6065)
    }
  }
  b.box(x, 37, -26, 2.6, 2, 2.6, 0x2a3743)
  b.box(x, 38, -26, 3.5, 0.32, 3.5, cream)
  b.box(x, 43, -26, 0.14, 2.3, 0.14, 0xffd98e)
  b.box(x, 4.66, -20, 63, 0.34, 5.8, 0x395953)
  for (let i = -5; i <= 5; i++) b.box(x + i * 6, 2.35, -17.5, 0.15, 4.61, 0.15, iron)
}

// Both crossings share one catamaran mesh, including its wake.
function waterTaxi() {
  const b = hardware()
  b.box(0, 0.64, 0, 20, 1.06, 6.4, 0x193f61)
  b.box(0, 1.21, 0, 20.1, 0.35, 6.5, 0xf1cf59)
  b.box(-0.7, 2.4, 0, 16.2, 2.4, 5.84, 0xf8faf7)
  b.box(-0.7, 2.78, 0, 16.28, 1.09, 5.9, 0x163144)
  for (let i = -7; i <= 7; i += 2) b.box(i, 2.78, 0, 0.16, 1.13, 6, cream)
  b.box(4.84, 4.1, 0, 5.56, 1.21, 4.43, 0x294459)
  b.box(4.84, 4.76, 0, 6, 0.23, 4.9, 0xfff9d9)
  b.box(4.84, 5.6, 0, 0.12, 2.3, 0.12, iron)
  for (const k of [-1, 1]) {
    b.quad([-3, 0, k * 2.9], [-11, 0, k * 3.4], [-31, 0, k * 8], [-24, 0, k * 7.6], 0xb2d9df)
    b.quad(
      [9, 1.3, k * 3.2],
      [11.8, 1.3, k * 0.8],
      [10.4, 0.02, k * 0.8],
      [9, 0.02, k * 3.2],
      0x2c526b,
    )
  }
  return b.build()
}

// Two streams on the greenway, with articulated legs and bicycle frames.
// Pose only the section around Pearl. The shared trip clock keeps each
// rider in the same place when the camera switches or the drive pauses.
function promenade() {
  const bodies = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshLambertMaterial(),
    620,
  )
  bodies.frustumCulled = false
  const wheels = new T.InstancedMesh(
    new T.TorusGeometry(0.31, 0.027, 4, 14),
    new T.MeshBasicMaterial({ color: 0x20242a }),
    34,
  )
  wheels.frustumCulled = false
  const t = new T.Object3D(),
    tint = new T.Color()
  const clothes = [0x1c495f, 0xef9c48, 0xa83c40, 0x267467, 0xdfc5ae, 0x484956]
  function limb(color, x, y, z, w, h, d, angle = 0) {
    t.position.set(x, 0.18 + y, z)
    t.rotation.z = angle
    t.scale.set(w, h, d)
    t.updateMatrix()
    bodies.setMatrixAt(bodies.count, t.matrix)
    bodies.setColorAt(bodies.count++, tint.setHex(color))
  }
  function update(s, time) {
    bodies.count = wheels.count = 0
    for (let i = 0; i < 68; i++) {
      const ride = i % 3 === 0
      const d = i % 2 ? 1 : -1
      const speed = ride ? 4.3 : 1.44
      const x = -T.MathUtils.euclideanModulo((i * 1160) / 68 + 754 - d * time * speed, 1160)
      if (Math.abs(x + s) > 113 || x > -1 || x < -1159) continue
      const z = (ride ? -8.7 : -12.6) + d * 0.62
      const u = (ride ? 4.2 : 6.1) * time + i
      const shirt = clothes[i % 6]
      if (ride) {
        for (const shift of [-0.54, 0.54])
          wheels.setMatrixAt(wheels.count++, t.matrix.makeTranslation(x + shift, 0.51, z))
        limb(0x2e3b40, x, 0.74, z, 0.58, 0.05, 0.06)
        for (const dx of [-1, 1])
          limb(0xde5c2b, x + 0.28 * dx, 0.55, z, 0.045, 0.381, 0.045, dx * 0.92)
        limb(iron, x + 0.43 * d, 0.71, z, 0.047, 0.4, 0.046, 0.2 * d)
      }
      const hip = ride ? 0.91 : 0.85
      limb(
        shirt,
        x + (ride ? 0.135 * d : 0),
        hip + 0.26,
        z,
        0.19,
        0.37,
        0.247,
        ride ? -0.49 * d : 0,
      )
      limb(0xc58c6d, x + (ride ? 0.33 * d : 0.05 * d), hip + 0.68, z, 0.13, 0.16, 0.135)
      limb(ride ? 0xf1e6be : 0x493630, x + (ride ? 0.33 * d : 0), hip + 0.76, z, 0.15, 0.12, 0.16)
      for (const k of [-1, 1]) {
        const leg = k * Math.sin(u)
        const elbow = ride ? 0.25 : -leg * 0.38
        limb(
          shirt,
          x + d * (ride ? 0.332 : elbow / 2),
          hip + 0.243,
          z + 0.21 * k,
          0.077,
          0.33,
          0.084,
          d * (ride ? 0.56 : elbow * 1.65),
        )
        if (!ride)
          limb(0x334150, x + d * 0.18 * leg, 0.42, z + k * 0.1, 0.108, 0.458, 0.115, d * leg * 0.42)
        else {
          const ax = x + d * 0.33 + k * 0.093 * Math.sin(u),
            ay = 0.59 + k * 0.173 * Math.cos(u)
          limb(
            0x2f3445,
            (x + ax) / 2,
            (hip + ay) / 2,
            z + k * 0.135,
            0.102,
            0.255,
            0.105,
            Math.atan2(ax - x, hip - ay),
          )
          limb(0x313748, ax - d * 0.11, ay - 0.145, z + k * 0.135, 0.085, 0.237, 0.095, -0.64 * d)
        }
      }
    }
    bodies.instanceMatrix.needsUpdate = true
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true
    wheels.instanceMatrix.needsUpdate = true
  }
  return { bodies, wheels, update }
}

export function makeHudsonWalk(nursery) {
  const group = new T.Group()
  group.name = 'Hudson River Waterfront Walkway'
  const map = signs()
  const clock = waterfrontClock()
  const boat = waterTaxi()
  const outbound = boat.clone()
  const path = promenade()
  group.add(clock.group, boat, outbound, path.bodies, path.wheels)
  let seed = 447
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const sections = []
  function section(a, b) {
    const g = new T.Group()
    const shell = hardware(),
      glow = hardware(),
      panels = cards(map, 3, 2),
      trees = cards(nursery, 4, 3, true)
    const { box, quad } = shell
    const mid = -(a + b) / 2,
      w = b - a
    const park = a >= 620
    const bank = park ? 54 : 16
    box(mid, 0.035, -(bank + 6) / 2, w, 0.19, bank - 6, park ? 0x799653 : 0xb9b7a9)
    box(mid, 0.037, 43.5, w, 0.2, 61, park ? 0x779054 : 0x969289)
    box(mid, 0.118, 15.7, w, 0.1, 5.4, 0xc3beaf)
    box(mid, 0.118, -11.12, w, 0.1, 10.24, 0xcac1ac)
    box(mid, 0.176, -8.7, w, 0.01, 2.8, 0x377867)
    for (const z of [-7.31, -10.09]) box(mid, 0.187, z, w, 0.01, 0.085, 0xf1f1de)
    for (let i = a + 3; i < b; i += 7) box(-i, 0.19, -8.7, 1.62, 0.01, 0.075, 0xffce45)
    for (const h of [0.36, 0.93, 1.14]) box(mid, h, -bank + 0.1, w, 0.055, 0.067, iron)
    for (let i = a + 1; i < b; i += 3) box(-i, 0.58, -bank + 0.1, 0.067, 1.12, 0.086, iron)
    if (park) box(mid, 0.123, -51.2, w, 0.085, 4.7, 0xcbbca9)

    function tree(x, z, h) {
      const tile = 2 + Math.floor(random() * 7)
      for (const angle of [0.24, 1.66]) trees.face(x, 0.1, z, h * 0.83, h, angle, tile)
      box(x, 0.16, z, h * 0.39, 0.015, h * 0.36, 0x526d43)
    }
    for (let i = a + 9; i < b - 7; i += 15) {
      if (i < 149 || i > 216) tree(-i, 16.95, 6.2 + random() * 3)
      if (park && (i < 747 || i > 883)) tree(-i, -22 - random() * 22, 7 + random() * 8)
      if (park) for (const dz of [32, 48, 64]) tree(-i, dz + random() * 6, 9 + random() * 8)
    }
    for (let i = a + 12; i < b; i += 26) {
      const z = (i > 148 && i < 212) || (i > 741 && i < 863) ? 13.62 : -6.52
      box(-i, 2.72, z, 0.127, 5.25, 0.127, iron)
      box(-i, 5.41, z, 0.46, 0.11, 1.27, iron)
      glow.box(-i, 5.32, z, 0.37, 0.085, 1.1, 0xffdf9a)
      for (let k = 0; k < 3; k++) box(-i, 0.59, -14.4 + k * 0.17, 2.4, 0.085, 0.14, 0x945f3f)
      for (let k of [-1, 1]) box(-i + k * 0.95, 0.35, -14.22, 0.1, 0.45, 0.52, iron)
    }

    // Variation in the mirrored fronts comes from the direction of each
    // face, the widths of the setbacks and the night-time window pattern.
    function tower(x, z, width, h, depth, type, far = false) {
      box(x, h / 2, z, width, h, depth, type ? brick : 0x688592)
      const sign = z > 0 ? -1 : 1
      const front = z + sign * (depth / 2 + 0.025)
      const n = Math.ceil(h / (type ? 10 : 26)),
        floors = (h - 0.35) / n
      for (let j = 0; j < n; j++) {
        const y = 0.22 + j * floors
        panels.face(x, y, front, width - 0.25, floors, 0, type)
        panels.face(x + width / 2 + 0.03, y, z, depth - 0.26, floors, Math.PI / 2, type)
        if (!far) panels.face(x - width / 2 - 0.03, y, z, depth - 0.26, floors, -Math.PI / 2, type)
        if (random() < 0.72)
          glow.box(
            x + width * (random() - 0.5) * 0.7,
            y + floors * 0.34,
            front + sign * 0.077,
            2.8,
            1.06,
            0.08,
            0xffcd85,
          )
      }
      box(x, h, z, width + 0.48, 0.49, depth + 0.45, type ? cream : 0x9baab4)
      box(x, h + 1.45, z, width * 0.58, 2.86, depth * 0.55, 0x677782)
      if (far) return
      for (let j = -2; j <= 2; j++)
        box(x + j * width * 0.24, h / 2, front, 0.38, h, 0.5, type ? 0xb5684f : 0xb7c8cf)
      box(x, 4.4, front - 2, width * 0.77, 0.38, 4.5, 0x546470)
      for (const k of [-1, 1])
        box(x + k * width * 0.3, 2.23, front - 3.6, 0.25, 4.4, 0.25, 0xb2b7be)
    }
    if (!park)
      for (let i = a + 23; i < b - 20; i += 42) {
        const type = i > 338 ? 1 : 0
        tower(-i, 32, 30 + random() * 4, type ? 13 + random() * 13 : 36 + random() * 55, 23, type)
        tower(-i - 2, 59, 35, 36 + random() * 65, 19, 0, true)
      }

    // Layer the opposite shore, wakes and river reflections below the skyline.
    box(mid, 0.01, -(bank + 204) / 2, w, 0.033, 204 - bank, 0x41728c)
    box(mid, 0.52, -206, w, 1.1, 47, 0x677681)
    for (let i = a + 14; i < b - 10; i += 26) {
      const h = 20 + random() * 58
      const x = -i
      tower(x, -197, 23, h, 20, 0, true)
      box(x, h + 6, -197, 15, 12, 14, 0x607788)
      if (i % 3 === 0) box(x, h + 17, -197, 0.32, 13, 0.31, 0x676f72)
      for (let p = 0; p < 14; p++) {
        const z = -182 + random() * 58
        glow.box(x + random() * 12, 0.05, z, 0.42 + random() * 0.93, 0.02, 2.16, 0xe5a14a)
      }
    }
    for (let i = 0; i < 300; i++) {
      const x = -a - 8 - random() * (w - 8),
        z = -bank - 3 - random() * (177 - bank)
      const len = 1 + random() * 7
      quad(
        [x, 0.037, z],
        [x + len, 0.037, z],
        [x + len, 0.037, z + 0.22],
        [x, 0.037, z + 0.22],
        i % 3 ? 0x6590a8 : 0x9dbbc6,
      )
    }
    if (a === 0) {
      box(-200, 0.111, -21, 28, 0.16, 13, 0xb8b2a6)
      for (const dx of [-12, 12]) box(-200 + dx, 0.018, -22, 0.54, 0.44, 12, 0x767779)
    }
    if (a === 320) {
      for (let i = 0; i < 5; i++) {
        const x = -422 - i * 26
        box(x, 0.25, -29, 8, 0.4, 27, 0xa88e70)
        for (const dz of [-18, -29, -41])
          for (const dx of [-4, 4]) box(x + dx, 0.79, dz, 0.39, 1.56, 0.39, iron)
        box(x, 3.8, -22, 6.6, 0.34, 12, 0x456373)
        for (const dx of [-3, 3]) box(x + dx, 2, -21, 0.15, 3.55, 0.18, iron)
      }
    }
    if (a === 620) {
      box(-825, 0.148, -31, 101, 0.092, 30, 0xb4aa94)
      terminal(shell, panels)
    }
    for (const [x, id] of [
      [-49, 2],
      [-395, 4],
      [-672, 3],
    ]) {
      if (-x < a || -x >= b) continue
      box(x, 2.96, -14.95, 0.23, 2.88, 5.06, 0xf2ebdf)
      panels.face(x + 0.14, 1.58, -14.95, 4.87, 2.73, Math.PI / 2, id)
      for (const dz of [-1.9, 1.9]) box(x, 1.22, -14.95 + dz, 0.17, 2.4, 0.18, iron)
    }
    const solid = shell.build(),
      bulbs = glow.build(),
      fronts = panels.build(),
      foliage = trees.build()
    g.add(solid, bulbs, fronts, foliage)
    group.add(g)
    sections.push({ a, b, g, solid, bulbs, fronts, foliage })
  }
  section(0, 320)
  section(320, 620)
  section(620, 930)
  section(930, 1160)
  const tint = new T.Color(),
    dusk = new T.Color(0xffc69c),
    nightTint = new T.Color(0x435c80)
  function update(
    s,
    { night = 0, twilight = 0, cloud = 0, rain = 0, hour = 10.16 } = {},
    time = 0,
    reduced = false,
  ) {
    const t = reduced ? 0 : time
    tint
      .setHex(0xffffff)
      .lerp(dusk, twilight * 0.57)
      .lerp(nightTint, night)
      .multiplyScalar(1 - 0.31 * cloud - 0.14 * rain)
    for (const { a, b, g, solid, bulbs, fronts, foliage } of sections) {
      g.visible = s >= a - 370 && s <= b + 370
      if (!g.visible) continue
      for (const mesh of [solid, fronts, foliage]) mesh.material.color.copy(tint)
      bulbs.material.color.setScalar(0.35 + night * 1.06 + twilight * 0.42)
    }
    clock.group.visible = Math.abs(s - 200) < 365
    clock.update(hour, tint)
    boat.position.set(-580 + 530 * Math.sin(t * 0.016), 0.06, -83)
    boat.rotation.y = Math.PI * (1 - T.MathUtils.smoothstep(Math.cos(t * 0.016), -0.14, 0.14))
    outbound.position.set(-1160 - boat.position.x, 0.06, -118)
    outbound.rotation.y = Math.PI - boat.rotation.y
    boat.material.color.copy(tint)
    path.update(s, t)
  }
  return { group, update }
}
