import * as T from 'three'

// Pearl faces -X in a right-hand lane. All distances, including the dash
// spacing and shoulder widths, are in meters.
const span = 548
const period = 36.576
const leftEdge = 15.8
const rightEdge = -4.8
const width = leftEdge - rightEdge

function surface(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

function pavement(ctx, w, h) {
  const data = ctx.createImageData(w, h)
  for (let j = 0; j < h; j++) {
    const z = rightEdge + (width * j) / h
    const lane = Math.min(...[0, 3.66, 9, 12.66].map((x) => Math.abs(x - z)))
    const ruts = Math.exp(-(((lane - 0.78) / 0.36) ** 2))
    const edge = Math.min(leftEdge - z, z - rightEdge, Math.abs(z - 6.33))
    const gray =
      87 - 13 * ruts + 6 * Math.min(1, lane / 2) - 41 * Math.exp(-edge * 2.1) + 3 * Math.random()
    for (let i = 0; i < w; i++) {
      const k = 4 * (j * w + i)
      const shade = gray + 41 * (Math.random() - 0.5) + 2 * Math.sin((i * Math.PI * 8) / w + z * 2)
      data.data[k] = shade
      data.data[k + 1] = shade + 2
      data.data[k + 2] = shade + 5
      data.data[k + 3] = 255
    }
  }
  ctx.putImageData(data, 0, 0)
  ctx.scale(w / period, h / width)
  ctx.translate(0, -rightEdge)
  for (const z of [-1.83, 14.49]) {
    ctx.fillStyle = '#efece1'
    ctx.fillRect(0, z - 0.075, period, 0.15)
    const side = z < 0 ? -1 : 1
    ctx.fillStyle = '#272a2c66'
    for (let x = 0; x < period; x += period / 108)
      ctx.fillRect(x, z + side * 0.27, 0.11, side * 0.32)
  }
  ctx.fillStyle = '#f5c14d'
  for (const z of [5.49, 7.17]) ctx.fillRect(0, z - 0.07, period, 0.14)
  for (const z of [1.83, 10.83]) {
    for (let x = 0; x < period - 0.1; x += period / 3) {
      ctx.fillStyle = '#eaeae4'
      ctx.fillRect(x, z - 0.075, 3.048, 0.15)
      ctx.fillStyle = '#424449'
      ctx.fillRect(x + 5.95, z - 0.09, 0.3, 0.18)
      ctx.fillStyle = '#fffce5'
      ctx.fillRect(x + 6.04, z - 0.063, 0.13, 0.126)
    }
  }
  // Longitudinal seams and shoulder wear.
  ctx.fillStyle = '#1f252b46'
  for (const z of [-3.2, 1.64, 4.97, 9.92, 14.78]) ctx.fillRect(0, z, period, 0.028)
  for (let i = 0; i < 21000; i++)
    ctx.fillRect(
      Math.random() * period,
      Math.random() * width + rightEdge,
      0.01 + Math.random() * 0.1,
      0.018,
    )
}

function verge(ctx, w, h) {
  ctx.fillStyle = '#82904e'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 36000; i++) {
    ctx.fillStyle = ['#5a733e4d', '#52603540', '#e3c86d3b', '#abb9604a'][i % 4]
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 15, Math.random() * 5)
  }
}

// Flat-shaded batches for rails, posts and sign structures. Fixed rails and
// moving posts each take one draw call, regardless of the visible distance.
function hardware() {
  const positions = [],
    colors = [],
    indices = []
  const cube = new T.BoxGeometry(1, 1, 1)
  const { position, normal } = cube.attributes
  const tone = new T.Color()
  function box(x, y, z, length, height, depth, color) {
    const first = positions.length / 3
    tone.setHex(color)
    for (let i = 0; i < position.count; i++) {
      positions.push(
        x + position.getX(i) * length,
        y + position.getY(i) * height,
        z + position.getZ(i) * depth,
      )
      const light = 0.83 + 0.36 * normal.getY(i) - 0.09 * normal.getX(i) + 0.1 * normal.getZ(i)
      colors.push(tone.r * light, tone.g * light, tone.b * light)
    }
    for (const index of cube.index.array) indices.push(first + index)
  }
  function build() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    cube.dispose()
    return new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  }
  return { box, build }
}

function signTexture(lines, limit) {
  return surface(768, 384, (c, w, h) => {
    c.fillStyle = limit ? '#efece4' : '#056c56'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = c.fillStyle = limit ? '#202123' : '#f7faf4'
    c.lineWidth = 7
    c.beginPath()
    c.roundRect(10, 10, w - 20, h - 20, 20)
    c.stroke()
    c.textAlign = 'center'
    if (limit) {
      c.scale(2.8, 1)
      c.font = 'bold 58px sans-serif'
      c.fillText('SPEED', 137, 83)
      c.fillText('LIMIT', 137, 142)
      c.font = 'bold 222px sans-serif'
      c.fillText('50', 137, 337)
      return
    }
    c.font = 'bold 48px sans-serif'
    c.fillText('WEST', 449, 94)
    c.fillStyle = '#1d4891'
    c.beginPath()
    c.moveTo(250, 43)
    c.lineTo(347, 43)
    c.quadraticCurveTo(356, 119, 299, 131)
    c.quadraticCurveTo(239, 119, 250, 43)
    c.closePath()
    c.fill()
    c.lineWidth = 4
    c.stroke()
    c.fillStyle = '#c33e35'
    c.fillRect(252, 45, 93, 22)
    c.fillStyle = '#fff'
    c.font = 'bold 13px sans-serif'
    c.fillText('INTERSTATE', 299, 61)
    c.font = 'bold 52px sans-serif'
    c.fillText('80', 299, 111)
    c.font = '600 73px sans-serif'
    c.fillText(lines[0], w / 2, 215, 710)
    c.font = '500 48px sans-serif'
    c.fillText(lines[1], w / 2, 277)
    for (const x of [193, 575]) {
      c.beginPath()
      c.moveTo(x, 296)
      c.lineTo(x, 350)
      c.moveTo(x - 26, 325)
      c.lineTo(x, 350)
      c.lineTo(x + 26, 325)
      c.lineWidth = 11
      c.stroke()
    }
  })
}

function board(lines) {
  const small = !lines,
    w = small ? 0.84 : 7.15,
    h = small ? 1.18 : 3.1
  const group = new T.Group()
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map: signTexture(lines, small),
      toneMapped: false,
    }),
  )
  mesh.rotation.y = Math.PI / 2
  const frame = hardware()
  const y = small ? 2.1 : 7.08,
    z = small ? -3.8 : 1.83
  mesh.position.set(0.075, y, z)
  frame.box(0, y, z, 0.133, h + 0.04, w + 0.04, 0x777c7c)
  if (small) frame.box(0, 1, -3.8, 0.08, 2, 0.09, 0xa2a2a2)
  else {
    for (const end of [-4.48, 6.33]) {
      frame.box(-0.25, 3.32, end, 0.22, 6.64, 0.23, 0x969c9f)
      frame.box(-0.25, 0.32, end, 0.55, 0.64, 0.53, 0x89898a)
    }
    for (const height of [5.83, 6.56]) frame.box(-0.25, height, 0.92, 0.25, 0.15, 11, 0xb2b6b8)
    for (let i = 0; i <= 14; i++) frame.box(-0.25, 6.2, -4.4 + 0.76 * i, 0.12, 0.76, 0.1, 0x959b9d)
  }
  group.add(mesh, frame.build())
  return group
}

export function makeRoad() {
  const group = new T.Group()
  function ground(map, depth, y, z, tile) {
    const flat = new T.Mesh(
      new T.PlaneGeometry(span, depth),
      new T.MeshBasicMaterial({ map, toneMapped: false }),
    )
    flat.position.set(0, y, z)
    flat.rotation.x = -Math.PI / 2
    map.repeat.set(span / tile, depth === width ? 1 : depth / tile)
    group.add(flat)
    return map
  }
  const grass = ground(surface(512, 512, verge), 520, -0.06, 0, 16)
  const asphalt = ground(surface(2048, 1024, pavement), width, 0, 5.5, period)
  // A sunward contact edge and softer projected silhouette on the asphalt.
  const footprint = surface(256, 128, (ctx) => {
    ctx.filter = 'blur(5px)'
    ctx.fillStyle = '#0a0e17'
    ctx.beginPath()
    ctx.moveTo(16, 50)
    ctx.lineTo(187, 33)
    ctx.lineTo(233, 17)
    ctx.lineTo(241, 83)
    ctx.lineTo(208, 111)
    ctx.lineTo(14, 114)
    ctx.closePath()
    ctx.fill()
  })
  const shade = new T.Mesh(
    new T.PlaneGeometry(6.25, 3.46),
    new T.MeshBasicMaterial({
      map: footprint,
      transparent: true,
      depthWrite: false,
      opacity: 0.49,
      toneMapped: false,
    }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.set(0.44, 0.006, -0.37)
  group.add(shade)
  const steady = hardware(),
    posts = hardware()
  for (const z of [-4.68, 15.68]) {
    const dir = Math.sign(z)
    steady.box(0, 0.599, z, span, 0.32, 0.045, 0x898f95)
    for (const y of [0.484, 0.691]) steady.box(0, y, z - dir * 0.04, span, 0.086, 0.076, 0xbac0c3)
    steady.box(0, 0.762, z, span, 0.017, 0.066, 0xe2e2dc)
    for (let i = -75; i <= 75; i++) {
      posts.box(3.81 * i, 0.39, z + 0.1 * dir, 0.145, 0.78, 0.15, 0x6a6c69)
      if (i % 4 === 0) posts.box(3.81 * i, 0.84, z, 0.08, 0.185, 0.076, 0xfff3ce)
    }
  }
  const median = 6.33
  steady.box(0, 0.127, median, span, 0.254, 0.58, 0x938e85)
  steady.box(0, 0.43, median, span, 0.48, 0.34, 0xb5b1a8)
  steady.box(0, 0.682, median, span, 0.055, 0.338, 0xd3cfc2)
  const fittings = hardware()
  for (let i = -7; i <= 7; i++) {
    const x = 45.72 * i
    fittings.box(x, 4.94, median, 0.112, 9, 0.112, 0x8b949a)
    fittings.box(x, 9.45, median, 0.086, 0.086, 4.5, 0xc3cace)
    for (const s of [-1, 1]) {
      fittings.box(x, 9.42, median + 2.22 * s, 0.28, 0.133, 0.69, 0x72797c)
      fittings.box(x, 9.347, median + 2.22 * s, 0.24, 0.019, 0.62, 0xf6f0e4)
      fittings.box(x, 0.66, median + s * 0.188, 0.16, 0.085, 0.045, 0xffc940)
    }
  }
  const uprights = posts.build(),
    lamps = fittings.build()
  group.add(steady.build(), uprights, lamps)
  const signs = [
    board(['Delaware Water Gap', 'KEEP LEFT']),
    board(),
    board(['Great Meadows', 'NEXT EXIT']),
    board(),
  ]
  for (const sign of signs) group.add(sign)
  return {
    group,
    update(meters, offset) {
      group.position.z = -offset
      shade.position.z = offset - 0.37
      asphalt.offset.x = -(meters % period) / period
      grass.offset.x = -(meters % 16) / 16
      uprights.position.x = meters % 15.24
      lamps.position.x = meters % 45.72
      signs.forEach((sign, i) => {
        sign.position.x = ((meters + 640 - 93 + i * 320) % 1280) - 640
        sign.visible = Math.abs(sign.position.x) < 265
      })
    },
  }
}
