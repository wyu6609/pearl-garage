import * as T from 'three'

// One local texture for the vinyl wrap and shutter.
// Canvas coordinates start at the top left. Keep a mip gutter around each print.
const width = 1536, height = 1024
const areas = {
  side: [4, 4, 1024, 624],
  front: [4, 640, 324, 380],
  shutter: [1040, 4, 492, 620],
}
const white = '#f8f8f4', ink = '#171a1a', orange = '#f34816'

function rect(ctx, color, ...bounds) {
  ctx.fillStyle = color
  ctx.fillRect(...bounds)
}

function label(ctx, text, x, y, size, color = ink, max = 2000, weight = 800) {
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif'
  ctx.fillText(text, x, y, max)
}

function wordmark(ctx, x, y, w) {
  ctx.save()
  ctx.translate(x - w / 2, y)
  ctx.scale(w / 602, w / 602)
  // Wide squared letterforms keep a crisp silhouette on the distant side.
  ctx.fillStyle = '#111311'
  for (const path of [
    'M0 0H36V64Q36 75 62 75T88 64V0H124V65Q124 100 62 100T0 65Z',
    'M189 0H225V36H277V0H313V98H277V61H225V98H189Z',
    'M318 98L354 0H417L451 98H413L407 79H362L355 98ZM370 55H400L389 21H382Z',
    'M450 0H486V64Q486 75 505 75T524 64V0H560V65Q560 100 505 100T450 65Z',
    'M570 0H606V72H668V98H570Z',
  ]) ctx.fill(new Path2D(path), 'evenodd')
  rect(ctx, orange, 133, 36, 48, 25)
  ctx.restore()
}

// An original illustrated New Jersey coastal scene, drawn once at fit time.
function coast(ctx) {
  ctx.save()
  ctx.translate(671, 319)
  ctx.beginPath()
  ctx.ellipse(0, 0, 325, 151, -0.045, 0, 2 * Math.PI)
  ctx.clip()
  const sky = ctx.createLinearGradient(0, -158, 0, 118)
  sky.addColorStop(0, '#15618a')
  sky.addColorStop(0.5, '#7acfd2')
  sky.addColorStop(0.72, '#ffe3ab')
  sky.addColorStop(1, '#f7944e')
  rect(ctx, sky, -336, -188, 672, 376)
  ctx.fillStyle = '#ffe19d'
  ctx.beginPath()
  ctx.arc(95, 9, 47, 0, 2 * Math.PI)
  ctx.fill()
  rect(ctx, '#135c7d', -334, 33, 668, 156)
  for (let i = 0; i < 45; i++) {
    rect(ctx, '#61b8bf', (131 * i) % 580 - 275, 36 + (i * 17) % 108, 12 + i % 6 * 7, 2)
    rect(ctx, '#ffcd8d', 64 + 13 * Math.sin(i), 34 + 1.5 * i, 58 - i, 1)
  }
  function paint(color, path) {
    ctx.fillStyle = color
    ctx.fill(new Path2D(path))
  }
  paint('#e4d29f', 'M-330 60 Q-140 14 2 82 Q119 123 331 73 V180H-330Z')
  paint('#607d54', 'M-330 57 Q-127 9 -13 82 L100 148H-330Z')
  paint('#193c45', 'M-330 84Q-176 28 -63 83L-9 110L70 162H-330Z')
  // Keeper's cottage and the flared lantern room.
  paint('#eee1c5', 'M-182 9 L-161 -8 H-97 L-82 9 V52H-182Z')
  paint('#9e3725', 'M-189 11 L-166 -11H-93L-71 11Z')
  for (const x of [-171, -147, -106]) rect(ctx, ink, x, 19, 10, 18)
  paint('#fdf5d9', 'M-91 -83 H-63 L-41 63 H-114Z')
  paint('#a19c8f', 'M-91 -83 H-83 L-93 63 H-114Z')
  for (const y of [-63, -25, 14]) rect(ctx, '#454a47', -78, y, 6, 11)
  rect(ctx, '#182a32', -100, -90, 47, 8)
  rect(ctx, '#883e2b', -92, -114, 31, 24)
  for (const x of [-90, -80, -70]) rect(ctx, '#ffdb83', x, -111, 8, 14)
  paint('#763425', 'M-99 -115L-77 -131L-54 -115Z')
  rect(ctx, ink, -78, -138, 3, 13)
  for (const [x, y] of [[18, -58], [58, -81], [85, -43], [230, -16]]) {
    ctx.save()
    ctx.translate(x, y)
    paint('#122c37', 'M-23 -7Q-6 -7 0 1Q11 -8 25 -4Q9 -3 0 7Q-9 -4 -23 -7Z')
    ctx.restore()
  }
  ctx.restore()
}

function side(ctx) {
  rect(ctx, white, 0, 0, 1024, 624)
  wordmark(ctx, 489, 26, 552)
  rect(ctx, orange, 0, 144, 1024, 135)
  rect(ctx, '#d93412', 0, 276, 1024, 4)
  rect(ctx, '#313534', 0, 506, 1024, 118)
  label(ctx, 'AV  5628 K', 931, 49, 24)
  label(ctx, "5' × 8'", 86, 96, 37)
  label(ctx, 'CARGO TRAILER', 87, 119, 15)
  label(ctx, 'ONE-WAY', 181, 205, 56, '#fff', 304, 900)
  label(ctx, '& IN-TOWN', 179, 254, 41, '#fff', 290)
  label(ctx, 'uhaul.com', 168, 355, 57, ink, 292)
  label(ctx, '1-800-GO-U-HAUL', 170, 393, 27, ink, 294)
  coast(ctx)
  label(ctx, 'NEW JERSEY', 680, 206, 41, '#ffffff', 304)
  label(ctx, 'CAPE MAY  •  THE GARDEN STATE', 692, 486, 17, '#142d37')
  label(ctx, 'LOW DECK', 130, 571, 33, '#feffff')
  label(ctx, 'SOFT RIDE', 891, 571, 33, '#feffff')
}

function front(ctx) {
  rect(ctx, white, 0, 0, 324, 380)
  wordmark(ctx, 149, 23, 260)
  rect(ctx, orange, 0, 86, 324, 85)
  label(ctx, 'ONE-WAY', 162, 124, 42, white)
  label(ctx, '& IN-TOWN', 162, 158, 28, white)
  label(ctx, 'uhaul.com', 162, 247, 40)
  label(ctx, 'AV  5628 K', 162, 339, 19)
}

function shutter(ctx) {
  rect(ctx, white, 0, 0, 492, 620)
  wordmark(ctx, 226, 56, 381)
  rect(ctx, orange, 0, 139, 492, 128)
  label(ctx, 'ONE-WAY', 246, 199, 63, white)
  label(ctx, '& IN-TOWN', 246, 247, 45, white)
  label(ctx, 'uhaul.com', 246, 344, 62)
  label(ctx, '1-800-GO-U-HAUL', 246, 392, 34)
  label(ctx, 'AV  5628 K', 246, 474, 28)
  rect(ctx, '#ffca31', 22, 516, 129, 62)
  label(ctx, '55 MPH', 86, 552, 30)
  label(ctx, 'MAXIMUM SPEED', 86, 568, 11)
  for (let i = 0; i < 37; i++)
    rect(ctx, ink, 351 + i * 3, 529, i % 3 ? 1 : 2, 29)
  label(ctx, 'AV  5628 K', 406, 574, 13)
}

export function trailerWrap() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  rect(ctx, white, 0, 0, width, height)
  for (const [key, draw] of Object.entries({ side, front, shutter })) {
    const [x, y, w, h] = areas[key]
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.clip()
    draw(ctx)
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function printFace(key, w, h, bottom = 0, top = 1) {
  const [x, y, dx, dy] = areas[key]
  const face = new T.PlaneGeometry(w, h)
  const uv = face.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    const v = T.MathUtils.lerp(bottom, top, uv.getY(i))
    uv.setXY(i, (x + u * dx) / width, 1 - (y + (1 - v) * dy) / height)
  }
  return face
}
