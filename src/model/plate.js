import * as T from 'three'
import { shape } from './surface'
import { drawPlate } from '../plateArt.js'

// Repaint one texture shared by the fixed bumper and moving liftgate.
function plateTexture() {
  const canvas = document.createElement('canvas')
  drawPlate(canvas)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function repaintPlate(map, plate) {
  drawPlate(map.image, plate)
  map.needsUpdate = true
}

// Red block wordmark on the bottom rail. These unit outlines keep the wide
// strokes and circular O consistent without relying on device fonts.
function toyotaLabel() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.scale(1024 / 666, 160 / 104)
  ctx.fillStyle = '#ff1728'
  const shapes = {
    T: 'M0 2H99V26H64V102H35V26H0Z',
    O: 'M55 0C128 0 128 104 55 104C-18 104 -18 0 55 0Z M55 22C22 22 22 82 55 82C88 82 88 22 55 22Z',
    Y: 'M0 2H33L56 42L80 2H112L70 65V102H42V65Z',
    A: 'M0 102L40 2H77L118 102H87L80 83H37L30 102Z M45 62H72L58 24Z',
  }
  for (const [letter, x] of [
    ['T', 0],
    ['O', 102],
    ['Y', 210],
    ['O', 320],
    ['T', 433],
    ['A', 531],
  ]) {
    ctx.save()
    ctx.translate(x + 8, 0)
    ctx.fill(new Path2D(shapes[letter]), 'evenodd')
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// The front assembly stays on the bumper. The other is built inside the
// liftgate group, so every part of the frame rises with the hatch.
export function addPlate(kit, end) {
  const { body, box, oval, strip, m, rear } = kit
  const nose = end === 'front'
  const dir = nose ? -1 : 1
  const y = nose ? 0.508 : 0.955
  const x = nose ? -2.289 : rear(y, 0) + 0.017
  const p = (d, h, z) => [x + dir * d, y + h, z]
  const rings = (d, w, h, dy, r) => {
    const points = []
    for (let i = 0; i < 4; i++) {
      const z0 = (i === 0 || i === 3 ? 1 : -1) * (w - r)
      const y0 = dy + (i < 2 ? 1 : -1) * (h - r)
      for (let j = 0; j <= 6; j++) {
        const a = ((i + j / 6) * Math.PI) / 2
        points.push(p(d, y0 + r * Math.sin(a), z0 + r * Math.cos(a)))
      }
    }
    return [...points, points[0]]
  }
  if (nose) box(m.black, p(-0.018, 0.012, 0), [0.038, 0.126, 0.312], 0.007)
  box(m.black, p(-0.005, 0, 0), [0.012, 0.171, 0.321], 0.006)
  const outside = rings(0.001, 0.164, 0.086, 0, 0.011)
  const lip = rings(0.006, 0.164, 0.086, 0, 0.011)
  const bevel = rings(0.009, 0.161, 0.083, 0, 0.009)
  const opening = rings(0.009, 0.149, 0.068, 0.006, 0.005)
  strip(m.black, rings(-0.007, 0.16, 0.084, 0, 0.009), outside)
  strip(m.gloss, outside, lip)
  strip(m.gloss, lip, bevel)
  strip(m.black, bevel, opening)
  strip(m.gloss, opening, rings(0.002, 0.148, 0.067, 0.006, 0.005))
  const decals = (kit.plateMaps ??= { face: plateTexture(), type: toyotaLabel() })
  function print(map, w, h, d, offset, transparent = false) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map,
        toneMapped: false,
        transparent,
        depthWrite: !transparent,
      }),
    )
    // Textured faces bypass the normal geometry batch. Apply the same body
    // curvature transform here and orient text outwards at both ends.
    mesh.position.set(...shape(...p(d, offset, 0)))
    mesh.rotation.y = (dir * Math.PI) / 2
    mesh.name = end + (transparent ? ' plate frame wordmark' : ' license plate')
    mesh.userData.plate = !transparent
    body.add(mesh)
  }
  print(decals.face, 0.302, 0.14, 0.0023, 0.006)
  print(decals.type, 0.127, 0.019, 0.00955, -0.072, true)
  for (const side of [-1, 1]) {
    const z = side * 0.089
    oval(m.black, p(0.007, 0.074, z), [0.003, 0.012, 0.015])
    oval(m.gunmetal, p(0.0094, 0.072, z), [0.002, 0.0042, 0.0042])
  }
}
