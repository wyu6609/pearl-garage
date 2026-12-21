import { CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, Vector2 } from 'three'

// Sampled on the u = 0.891 rail centreline in cabin.js. Millimetres at the
// sheet metal, including the roof crown and the sweep of the leading edge.
const mounts = [
  ['Front', 144.2, 1655, 604.95],
  ['Centre front', 550, 1667.69, 599.31],
  ['Centre rear', 1005, 1669.98, 597.2],
  ['Rear', 1386, 1661.35, 600.16],
]

function ring(inner, outer, bottom, top) {
  const c = 0.35
  return new LatheGeometry([
    new Vector2(inner, bottom), new Vector2(outer - c, bottom),
    new Vector2(outer, bottom + c), new Vector2(outer, top - c),
    new Vector2(outer - c, top), new Vector2(inner, top),
    new Vector2(inner, bottom),
  ], 24)
}

// Cut a recessed hex drive into the head. Its floor is the top of the
// lower cylinder, so the socket has visible depth from oblique angles.
function socketHead() {
  const cap = new Shape()
  cap.absarc(0, 0, 7, 0, Math.PI * 2)
  const socket = new Path()
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI * i / 3
    const point = [3.46 * Math.cos(angle), 3.46 * Math.sin(angle)]
    if (i === 0) socket.moveTo(...point)
    else socket.lineTo(...point)
  }
  socket.closePath()
  cap.holes.push(socket)
  return new ExtrudeGeometry(cap, {
    depth: 3.2, curveSegments: 12, bevelSegments: 1, bevelSize: 0.3, bevelThickness: 0.3,
  }).rotateX(-Math.PI / 2).translate(0, 41.3, 0)
}

export function addRoofFasteners(add) {
  for (const s of [1, -1]) {
    const side = s > 0 ? 'Left' : 'Right'
    const rail = 'roofRail' + side
    for (const [station, x, y, z] of mounts) {
      const fit = (part, geometry, color, lift = 0) => {
        const name = side + ' roof rail · ' + station + ' ' + part
        const position = geometry.translate(x, y, z * s).scale(0.001, 0.001, 0.001)
        const move = lift ? [0, 2.16 + lift, 0.3 * s] : [0, 1.94, 0]
        add(lift ? rail : 'roofSkin', name, position, color, move)
      }
      fit('seal', ring(7, 13, -2.2, 2.5), 0x23252b)
      fit('insert', ring(4.1, 7, -10, 3.4), 0x838995)
      fit('washer', ring(4.4, 9.5, 35, 37), 0xc8cdd3, 0.05)

      const screw = (g, color = 0x9ea6ad) => fit('socket screw', g, color, 0.127)
      screw(new CylinderGeometry(3.45, 3.45, 45, 14).translate(0, 14.5, 0))
      // Turn the threaded end of the shank as a single serrated profile.
      const ridges = []
      for (let n = 0; n < 13; n++) {
        const h = -8 + n * 1.25
        ridges.push(new Vector2(3.4, h), new Vector2(4, h + 0.6))
      }
      ridges.push(new Vector2(3.4, 8.25))
      screw(new LatheGeometry(ridges, 12), 0x717d89)
      screw(new CylinderGeometry(7.25, 7.25, 4, 24).translate(0, 39, 0), 0x636e7b)
      screw(socketHead())
    }
  }
}
