// Shared between the editor preview and the two in-scene plate faces.
// Use a condensed set of die strokes so the serial stays legible without
// depending on the device's installed fonts or web font loading.
const oval = 'M15 6H33Q42 6 42 17V83Q42 94 33 94H15Q6 94 6 83V17Q6 6 15 6Z'
const dies = {
  A: 'M5 99L19 6H29L43 99M10 70H38',
  B: 'M6 50H31Q40 50 40 40V16Q40 6 30 6H6V94H31Q42 94 42 83V61Q42 50 31 50',
  C: 'M42 29V17Q42 6 32 6H16Q6 6 6 17V83Q6 94 16 94H32Q42 94 42 83V71',
  D: 'M6 6H27Q42 6 42 22V78Q42 94 27 94H6Z',
  E: 'M47 6H6V94H47M6 49H38',
  F: 'M47 6H6V100M6 49H37',
  G: 'M42 28V17Q42 6 32 6H16Q6 6 6 17V83Q6 94 16 94H32Q42 94 42 83V53H23',
  H: 'M6 0V100M42 0V100M6 49H42',
  I: 'M5 6H43M24 6V94M5 94H43',
  J: 'M42 0V82Q42 94 31 94H17Q6 94 6 82V68',
  K: 'M6 0V100M43 3L6 57M21 36L44 98',
  L: 'M6 0V94H47',
  M: 'M6 100V5L24 50L42 5V100',
  N: 'M6 100V6L42 94V0',
  O: oval,
  P: 'M6 100V6H32Q42 6 42 17V43Q42 54 32 54H6',
  Q: oval + 'M25 75L45 97',
  R: 'M6 100V6H32Q42 6 42 17V40Q42 51 32 51H6M25 51L43 98',
  S: 'M42 28V16Q42 6 32 6H16Q6 6 6 16V35Q6 42 13 45L35 55Q42 58 42 65V84Q42 94 32 94H16Q6 94 6 84V72',
  T: 'M0 6H48M24 6V100',
  U: 'M6 0V83Q6 94 16 94H32Q42 94 42 83V0',
  V: 'M5 1L20 94H28L43 1',
  W: 'M5 0L10 94L24 48L38 94L43 0',
  X: 'M5 2L43 98M43 2L5 98',
  Y: 'M5 1L24 52L43 1M24 52V100',
  Z: 'M2 6H42L6 94H46',
  0: 'M24 6Q42 6 42 25V75Q42 94 24 94Q6 94 6 75V25Q6 6 24 6Z',
  1: 'M9 22L25 6H28V94M8 94H45',
  2: 'M6 31V17Q6 6 17 6H31Q42 6 42 17V34Q42 41 35 49L12 74Q6 81 6 88V94H47',
  3: 'M6 27V17Q6 6 17 6H31Q42 6 42 17V37Q42 49 30 49H18M30 49Q42 49 42 61V83Q42 94 31 94H17Q6 94 6 83V73',
  4: 'M34 100V6H30L5 61V66H49',
  5: 'M46 6H8V47L17 43H31Q42 43 42 54V83Q42 94 31 94H17Q6 94 6 83V74',
  6: 'M42 25V17Q42 6 31 6H17Q6 6 6 17V83Q6 94 17 94H31Q42 94 42 83V57Q42 46 31 46H17Q6 46 6 57',
  7: 'M1 6H42V13L17 90V100',
  8: 'M17 49Q7 49 7 39V16Q7 6 17 6H31Q41 6 41 16V39Q41 49 31 49ZM17 49Q6 49 6 60V83Q6 94 17 94H31Q42 94 42 83V60Q42 49 31 49Z',
  9: 'M6 75V83Q6 94 17 94H31Q42 94 42 83V17Q42 6 31 6H17Q6 6 6 17V43Q6 54 17 54H31Q42 54 42 43',
}

const jersey =
  'M0 -34L17 -25L14 -16L10 -15L9 -11L15 -10L13 1L12 8L5 19L-5 31L-3 24L-11 21L-18 14L-16 8L-9 4L0 -2L-9 -14L-7 -20L-8 -23Z'
const newYork =
  'M-23 12L-20 9L-23 2L-18 1L-14 2L-7 -1L-4 -4L-8 -6L-6 -10L-3 -14L3 -19L11 -20L12 -8L14 -5L14 8L12 13L14 16L24 11L20 16L12 19L10 14L7 13L4 10L-18 10L-23 14Z'

function serial(ctx, state, number, ink) {
  const separator =
    state === 'NJ' && number.length === 6
      ? jersey
      : state === 'NY' && number.length === 7
        ? newYork
        : null
  const gap = separator ? 56 : 0
  const pitch = Math.min(state === 'DE' ? 73 : 66, (454 - gap) / number.length)
  const left = 256 - (pitch * number.length + gap) / 2
  ctx.fillStyle = ctx.strokeStyle = ink
  ctx.lineWidth = state === 'DE' ? 10 : 12
  ctx.lineJoin = 'round'
  for (let i = 0; i < number.length; i++) {
    ctx.save()
    ctx.translate(left + pitch * i, 130)
    if (i === 3 && separator) {
      ctx.translate(gap / 2, 0)
      ctx.fill(new Path2D(separator))
      ctx.translate(gap / 2, 0)
    } else if (i > 3) ctx.translate(gap, 0)
    ctx.translate(pitch * 0.11, -60)
    ctx.scale((pitch * 0.78) / 48, 1.2)
    if (dies[number[i]]) ctx.stroke(new Path2D(dies[number[i]]))
    ctx.restore()
  }
}

function excelsior(ctx) {
  const paint = (color, path) => {
    ctx.fillStyle = color
    ctx.fill(new Path2D(path))
  }
  // Niagara, the Adirondacks, Liberty, Manhattan and Montauk.
  ctx.save()
  ctx.translate(0, 79)
  ctx.scale(1, 0.72)
  paint(
    '#b6cfda',
    'M0 221L64 207L80 201L99 207L120 197L143 209L160 202L218 223L319 223L379 207L512 217V256H0Z',
  )
  paint('#5d889e', 'M0 215L43 223L101 207L125 214L150 207L184 222L262 231L382 216L512 222V256H0Z')
  paint(
    '#396481',
    'M0 202L33 201L66 211L63 236L88 225L119 218L146 224L215 234L339 229L360 217L409 220L512 233V256H0Z',
  )
  for (let x = 6; x < 63; x += 4) {
    ctx.fillStyle = x % 3 ? '#b8d7dc' : '#8cb5bc'
    ctx.fillRect(x, 202 + x / 8, 3, 28 + 2 * Math.sin(x))
  }
  paint(
    '#1f465f',
    'M0 229L28 235L75 229L126 235L190 228L280 241L385 226L448 232L491 223L512 222V256H0Z',
  )
  ctx.fillStyle = '#224666'
  ;[14, 24, 20, 34, 27, 18, 38, 26, 48, 29, 41, 21, 24, 19].forEach((h, i) =>
    ctx.fillRect(369 + 6 * i, 233 - h, 5, h),
  )
  paint(
    '#153859',
    'M343 234V227H346L348 206L344 196L341 183H339L341 176L344 183H343L350 198L352 193L350 191L353 192L355 188L356 192L360 191L357 194V199L362 203L366 199L365 210L360 211L362 226H365V234ZM409 208L413 171L414 159L415 171L420 208ZM471 229L475 204H473V201H481V204H479L484 229Z',
  )
  paint('#faf6df', 'M474 224L476 204H479L481 224Z')
  paint('#203958', 'M474 209H480V215H474ZM473 200L477 194L481 200Z')
  ctx.restore()
  ctx.fillStyle = '#eab439'
  ctx.fillRect(18, 55, 476, 3)
  ctx.fillRect(475, 222, 4, 2)
  ctx.fillStyle = '#153859'
  ctx.fillRect(18, 59, 476, 2)
  ctx.font = 'bold 43px Georgia, serif'
  ctx.fillText('NEW YORK', 256, 36, 242)
  ctx.font = 'bold 30px Georgia, serif'
  ctx.strokeStyle = '#163954'
  ctx.lineWidth = 4
  ctx.strokeText('EXCELSIOR', 256, 224, 167)
  ctx.fillStyle = '#ffca46'
  ctx.fillText('EXCELSIOR', 256, 224, 167)
}

// Letter the California heading with connected brush strokes so the
// appearance does not depend on a local cursive fallback.
function california(ctx) {
  ctx.save()
  ctx.translate(126, 14)
  ctx.transform(1.1, 0, -0.15, 0.86, 4, 0)
  ctx.lineWidth = 5
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = '#c62432'
  ctx.stroke(
    new Path2D(
      'M30 20C56 -7 6 -2 5 34C4 55 22 52 38 32M49 27C44 16 29 32 32 41Q35 51 52 23Q38 54 59 37C86 10 74 -5 63 21Q48 58 78 33L84 24Q68 56 96 35M84 15L86 12' +
        'M91 51C106 -15 127 3 109 18L97 28C116 47 86 66 91 51M92 30Q106 34 119 26C104 46 122 53 131 32C135 17 115 20 124 29Q137 38 147 22L137 43Q158 13 157 28Q145 56 169 30L174 23L165 43Q190 8 184 31Q175 54 198 26L200 23Q184 54 207 35M200 14L202 11' +
        'M224 25C219 17 204 33 207 41Q210 52 226 23Q214 54 234 37',
    ),
  )
  ctx.restore()
  ctx.fillStyle = '#c62432'
  ctx.font = 'bold 29px Arial, sans-serif'
  ctx.fillText('dmv.ca.gov', 256, 223, 192)
}

export function drawPlate(canvas, { state = 'NJ', number = 'SAMPLE' } = {}) {
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const ink = { NJ: '#1b1b1c', NY: '#183455', DE: '#ffd655', CA: '#172d52' }[state]
  const enamel = ctx.createLinearGradient(0, 0, 0, 256)
  const [top, bottom] = {
    NJ: ['#ffe362', '#fffdf1'],
    NY: ['#f3f6f8', '#ffffff'],
    DE: ['#103c81', '#0b3066'],
    CA: ['#fbfaf6', '#f2f4f6'],
  }[state]
  enamel.addColorStop(0, top)
  enamel.addColorStop(1, bottom)
  ctx.beginPath()
  ctx.roundRect(0, 0, 512, 256, 13)
  ctx.clip()
  ctx.fillStyle = enamel
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = ink
  if (state === 'NJ') {
    ctx.font = 'bold 54px Georgia, "Times New Roman", serif'
    ctx.fillText('New Jersey', 256, 39, 235)
    ctx.font = 'bold 40px Arial, sans-serif'
    ctx.fillText('Garden State', 256, 222, 228)
  } else if (state === 'DE') {
    ctx.font = 'bold 28px Arial, sans-serif'
    ctx.fillText('THE FIRST STATE', 256, 38, 252)
    ctx.font = 'bold 35px Arial, sans-serif'
    ctx.fillText('DELAWARE', 256, 222, 236)
  } else if (state === 'NY') excelsior(ctx)
  else california(ctx)
  serial(ctx, state, String(number), ink)
  ctx.beginPath()
  ctx.roundRect(7, 7, 498, 242, 10)
  ctx.strokeStyle = state === 'DE' || state === 'NY' ? ink : '#0002'
  ctx.lineWidth = state === 'DE' ? 4 : 2
  ctx.stroke()
  return canvas
}
