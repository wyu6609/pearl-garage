import { gpsErrorFrame } from '../freeDrive.js'

function grid(ctx) {
  // Echo the infinite ground plane, fading the lines behind the message.
  const sky = ctx.createLinearGradient(0, 47, 0, 386)
  sky.addColorStop(0, '#091429')
  sky.addColorStop(0.34, '#11434c')
  sky.addColorStop(0.7, '#09172c')
  sky.addColorStop(1, '#041025')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 640, 386)

  const lines = ctx.createLinearGradient(0, 162, 0, 386)
  lines.addColorStop(0, '#63ffcd00')
  lines.addColorStop(0.15, '#63ffcd4d')
  lines.addColorStop(0.4, '#63ffcd12')
  lines.addColorStop(0.75, '#63ffcd12')
  lines.addColorStop(1, '#63ffcd4d')
  ctx.strokeStyle = lines
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let i = -16; i <= 16; i++) {
    ctx.moveTo(320 + i * 16, 162)
    ctx.lineTo(320 + i * 116, 386)
  }
  for (const y of [166, 172, 180, 191, 207, 230, 262, 307, 370]) {
    ctx.moveTo(0, y)
    ctx.lineTo(640, y)
  }
  ctx.stroke()
}

function pin(ctx, frame, failed) {
  ctx.save()
  ctx.translate(320, 139)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, 0, 67, 0, 2 * Math.PI)
  ctx.fillStyle = '#081c32'
  ctx.fill()
  ctx.strokeStyle = '#31617c'
  ctx.lineWidth = 5
  ctx.stroke()
  if (!failed) {
    const angle = (frame * 2 * Math.PI) / gpsErrorFrame - Math.PI / 2
    ctx.beginPath()
    ctx.arc(0, 0, 67, angle, angle + Math.PI / 2)
    ctx.strokeStyle = '#76ecff'
    ctx.stroke()
  }

  ctx.beginPath()
  ctx.moveTo(0, 47)
  ctx.bezierCurveTo(-8, 37, -34, 9, -34, -11)
  ctx.arc(0, -11, 34, Math.PI, 2 * Math.PI)
  ctx.bezierCurveTo(34, 9, 8, 37, 0, 47)
  ctx.closePath()
  ctx.moveTo(13, -11)
  ctx.arc(0, -11, 13, 0, 2 * Math.PI)
  ctx.fillStyle = '#ddf4ff'
  ctx.fill('evenodd')
  if (failed) {
    ctx.beginPath()
    ctx.moveTo(-38, -38)
    ctx.lineTo(38, 38)
    ctx.strokeStyle = '#081c32'
    ctx.lineWidth = 21
    ctx.stroke()
    ctx.strokeStyle = '#ffb258'
    ctx.lineWidth = 11
    ctx.stroke()
  }
  ctx.restore()
}

// Twelve search frames at 8 Hz, then hold the same error until GPS is reopened.
export function drawFreeNavigation(ctx, frame) {
  const failed = frame >= gpsErrorFrame
  ctx.save()
  grid(ctx)
  pin(ctx, frame, failed)

  // Match the head unit's menu strip and blue divider.
  ctx.fillStyle = '#090e1e'
  ctx.fillRect(0, 0, 640, 44)
  ctx.fillStyle = '#538ad1'
  ctx.fillRect(0, 44, 640, 3)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = 'bold 23px sans-serif'
  ctx.fillStyle = '#f2f8ff'
  ctx.fillText('Navigation', 18, 23)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#84f5c5'
  ctx.fillText('The Matrix', 622, 23)

  ctx.textAlign = 'center'
  ctx.font = 'bold 66px sans-serif'
  ctx.fillStyle = '#fff'
  ctx.fillText(failed ? 'GPS not found' : 'Searching for GPS', 320, 258, 582)
  ctx.font = 'bold 42px sans-serif'
  ctx.fillStyle = failed ? '#ffc67d' : '#b6e2ff'
  ctx.fillText(failed ? 'Map loading error' : 'Loading map', 320, 323, 570)
  ctx.restore()
}
