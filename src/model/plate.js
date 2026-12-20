import * as T from 'three'
import { shape } from './surface'

// NJ MVC standard-issue sample, with the placeholder split around the state.
// Draw the letters locally so the viewer needs no plate image or external font.
function gardenState() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  ctx.fillStyle = '#111215'
  ctx.fillRect(0, 0, 512, 256)
  const enamel = ctx.createLinearGradient(0, 10, 0, 246)
  enamel.addColorStop(0, '#ffe661')
  enamel.addColorStop(0.58, '#fff1a4')
  enamel.addColorStop(1, '#fff9d9')
  ctx.fillStyle = enamel
  ctx.beginPath()
  ctx.roundRect(2, 2, 508, 252, 12)
  ctx.fill()
  ctx.strokeStyle = '#736e57'
  ctx.lineWidth = 0.6
  ctx.stroke()
  ctx.fillStyle = '#211f20'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 54px Georgia, "Times New Roman", serif'
  ctx.fillText('New Jersey', 256, 39, 235)
  ctx.font = 'bold 40px sans-serif'
  ctx.fillText('Garden State', 256, 222, 228)
  const letters = [
    'M51 26H37V14H14V51H35Q51 51 51 67V101Q51 117 35 117H16Q0 117 0 101V91H14V103H37V65H16Q0 65 0 49V16Q0 0 16 0H35Q51 0 51 16Z',
    'M0 117L17 0H34L51 117H37L35 100H16L14 117ZM19 86H32L25.5 32Z',
    'M0 117V0H14L26 42L37 0H51V117H37V47L26 82L14 47V117Z',
    'M0 117V0H34Q51 0 51 16V53Q51 70 34 70H14V117ZM14 14V56H37V14Z',
    'M0 0H14V103H51V117H0Z',
    'M0 0H51V14H14V50H38V64H14V103H51V117H0Z',
  ]
  letters.forEach((path, i) => {
    ctx.save()
    ctx.translate(35 + i * 64 + (i >= 3 ? 71 : 0), 72)
    ctx.fill(new Path2D(path), 'evenodd')
    ctx.restore()
  })
  ctx.fill(
    new Path2D(
      'M257 96L273 105L270 114L266 115L265 119L271 120L269 131L268 138L261 149L251 161L253 154L245 151L238 144L240 138L247 134L256 128L247 116L249 110L248 107Z',
    ),
  )

  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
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
  const decals = (kit.plateMaps ??= { face: gardenState(), type: toyotaLabel() })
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
