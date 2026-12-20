import * as T from 'three'

import { hardware, interchanges } from './interchange.js'

// Pearl faces -X in the centre lane. All distances, including the dash
// spacing and shoulder widths, are in meters.
const span = 548
const period = 36.576
const leftEdge = 19.46
const rightEdge = -8.46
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
    const lane = Math.min(...[-3.66, 0, 3.66, 9, 12.66, 16.32].map((x) => Math.abs(x - z)))
    const ruts = Math.exp(-(((lane - 0.78) / 0.36) ** 2))
    const edge = Math.min(leftEdge - z, Math.abs(z - 6.33))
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
  for (const z of [18.15]) {
    ctx.fillStyle = '#efece1'
    ctx.fillRect(0, z - 0.075, period, 0.15)
    const side = z < 0 ? -1 : 1
    ctx.fillStyle = '#272a2c66'
    for (let x = 0; x < period; x += period / 108)
      ctx.fillRect(x, z + side * 0.27, 0.11, side * 0.32)
  }
  ctx.fillStyle = '#f5c14d'
  for (const z of [5.49, 7.17]) ctx.fillRect(0, z - 0.07, period, 0.14)
  for (const z of [-1.83, 1.83, 10.83, 14.49]) {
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
  for (const z of [19.34]) {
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
  const uprights = posts.build()
  group.add(steady.build(), uprights)
  const moveJunctions = interchanges(group, surface)
  return {
    group,
    update(meters, offset) {
      group.position.z = -offset
      shade.position.z = offset - 0.37
      asphalt.offset.x = -(meters % period) / period
      grass.offset.x = -(meters % 16) / 16
      uprights.position.x = meters % 15.24
      moveJunctions(meters)
    },
  }
}
