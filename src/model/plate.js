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
  ctx.fillStyle = '#fafaf8'
  ctx.fillRect(0, 0, 512, 256)
  const enamel = ctx.createLinearGradient(0, 10, 0, 246)
  enamel.addColorStop(0, '#ffe661')
  enamel.addColorStop(0.58, '#fff1a4')
  enamel.addColorStop(1, '#fff9d9')
  ctx.fillStyle = enamel
  ctx.beginPath()
  ctx.roundRect(11, 11, 490, 234, 12)
  ctx.fill()
  ctx.strokeStyle = '#736e57'
  ctx.lineWidth = 0.6
  ctx.stroke()
  ctx.fillStyle = '#211f20'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 54px Georgia, "Times New Roman", serif'
  ctx.fillText('New Jersey', 256, 37, 252)
  ctx.font = 'bold 40px sans-serif'
  ctx.fillText('Garden State', 256, 224, 249)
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
  for (const x of [107, 405]) {
    ctx.beginPath()
    ctx.arc(x, 229, 5, 0, 2 * Math.PI)
    ctx.fillStyle = '#8c887e'
    ctx.fill()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function addPlate({ body, box, oval, m, rear }) {
  const y = 0.961
  const x = rear(y, 0) + 0.017
  box(m.gloss, [x - 0.006, y, 0], [0.012, 0.164, 0.314], 0.005)
  const face = new T.Mesh(
    new T.PlaneGeometry(0.305, 0.1524),
    new T.MeshBasicMaterial({ map: gardenState(), toneMapped: false }),
  )
  // Mapped faces bypass the trim batch, so follow the hatch curvature here.
  face.position.set(...shape(x + 0.0007, y, 0))
  face.rotation.y = Math.PI / 2
  body.add(face)
  for (const side of [-1, 1])
    oval(m.gunmetal, [x + 0.001, y + 0.062, 0.089 * side], [0.0025, 0.005, 0.005])
}
