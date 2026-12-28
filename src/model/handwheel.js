import * as T from 'three'
import { columnTilt } from './steering.js'

// 2022 RAV4 Hybrid SE. Millimetres in the driver's view, with +Z toward
// the driver. Keep the rim centerline used by the driver's hand targets.
// The garage and tour batch the same surfaces into their own materials.
export function addHandwheel(emit) {
  function add(finish, geometry) {
    emit(finish, geometry.rotateY(Math.PI / 2).rotateZ(columnTilt))
  }
  function disc(finish, x, y, z, r, height, aspect = 1) {
    add(finish, new T.CylinderGeometry(r, r, height, 32)
      .rotateX(Math.PI / 2).scale(1, aspect, 1).translate(x, y, z))
  }
  function panel(finish, points, back, front, bevel, side = 1) {
    const path = new T.Shape(points.map(([x, y]) => new T.Vector2(x * side, y)))
    add(finish, new T.ExtrudeGeometry(path, {
      depth: front - back - 2 * bevel, bevelThickness: bevel,
      bevelSize: bevel, bevelSegments: 3,
    }).translate(0, 0, back + bevel))
  }

  // Thicken the side grips inward at the thumb rests without growing
  // the outside diameter. The four joints divide the wrapped sections.
  const rim = new T.TorusGeometry(174, 18, 18, 120)
  const p = rim.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const r = Math.hypot(x, y)
    const thumb = Math.exp(-(((y / r - .36) / .135) ** 2)) * (1 - (r - 156) / 36)
    const grip = (x / r) ** 6
    const radius = r - 10 * thumb - 2.5 * grip * (192 - r) / 36
    p.setXYZ(i, x * radius / r, y * radius / r, z * (1 + .11 * grip) + 2.5 * thumb)
  }
  rim.computeVertexNormals()
  add('leather', rim)
  for (const a of [.83, -.88, Math.PI - .83, Math.PI + .88]) {
    add('seam', new T.TorusGeometry(18.15, .68, 5, 28)
      .rotateX(Math.PI / 2).translate(174, 0, 0).rotateZ(a))
  }

  // Rear hub, bottom spoke and the recessed black insert inside the silver U.
  disc('seam', 0, 0, -30, 50, 33)
  panel('black', [[-74,-32],[-30,-166],[-21,-170],[21,-170],[30,-166],[74,-32]], -23, 8, 5)
  panel('silver', [[-79,-25],[-32,-160],[-25,-166],[25,-166],[32,-160],[79,-25]], 5, 16, 2)
  panel('black', [[-68,-32],[-22,-150],[-16,-154],[16,-154],[22,-150],[68,-32]], 13, 18, 1.6)

  // Each multifunction pod has a recessed control ring and a separate
  // three-button row. The left pad controls the display, the right cruise.
  for (const s of [-1, 1]) {
    const x = s * 119
    panel('leather', [[56,34],[115,29],[146,22],[167,9],[166,-22],[143,-38],[69,-43]], -21, 12, 5, s)
    panel('seam', [[68,27],[124,26],[143,21],[157,-12],[141,-34],[77,-38]], 10, 17, 2, s)
    panel('black', [[70,26],[127,24],[143,19],[155,-13],[78,-16]], 15, 19, 1.4, s)
    disc('seam', x, 5, 19, 19.6, 3)
    disc('switch', x, 5, 20.4, 18, 3)
    disc('seam', x, 5, 22, 9.7, 1)
    disc('black', x, 5, 22.6, 8.5, 1.5)
    for (let i = 0; i < 3; i++) {
      const u = 85 + i * 20
      panel('switch', [[u,-19],[u+17,-18],[u+16,-31],[u,-32]], 15, 20, .85, s)
    }
    for (const y of [-4, 15]) {
      panel('switch', [[83,y+7],[97,y+7],[97,y-7],[84,y-7]], 16, 20, .9, s)
    }
  }
  add('ink', switchLegends())

  // Closed, crowned airbag cover. The narrow perimeter return sits behind
  // the horn pad, leaving a continuous reveal around the switch packs.
  const edge = new T.CatmullRomCurve3([
    [0,55],[-54,52],[-72,47],[-82,30],[-87,1],[-82,-29],[-60,-66],
    [-39,-91],[0,-96],[39,-91],[60,-66],[82,-29],[87,1],[82,30],[72,47],[54,52],
  ].map(([x, y]) => new T.Vector3(x, y, 0)), true).getSpacedPoints(64).slice(0, -1)
  function cover(finish, sections) {
    const vertices = [], indices = [], n = edge.length
    for (const [scale, depth] of sections) {
      const base = vertices.length / 3
      edge.forEach(({ x, y }, i) => {
        vertices.push(x * .91 * scale, (y + 17) * scale - 17, depth)
        const a = base + i, b = base + (i + 1) % n
        if (base) indices.push(a - n, b - n, b, a - n, b, a)
      })
    }
    const last = vertices.length / 3 - n
    for (let i = 1; i < n - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1)
    const surface = new T.BufferGeometry()
    surface.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    surface.setIndex(indices)
    surface.computeVertexNormals()
    add(finish, surface)
  }
  cover('seam', [[.73,-30],[.95,-17],[1.02,5],[1.02,19],[1,24]])
  cover('pad', [[.98,21],[.99,26],[.96,33],[.88,39],[.72,44],[.51,46],[.25,46.7]])

  // Chrome badge on a dark oval inset. Tubes retain a circular section
  // through the tight bends of the inner two ellipses.
  disc('seam', 0, 6, 46.5, 35, 2.5, .7)
  for (const [w, h, y, radius] of [[32,21,6,2.1],[9,19.5,5,2],[24,8.8,15,2]]) {
    const pts = Array.from({ length: 32 }, (_, i) => {
      const a = Math.PI * i / 16
      return new T.Vector3(w * Math.cos(a), y + h * Math.sin(a), 48.7)
    })
    add('chrome', new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 48, radius, 8, true))
  }
}

// Fine printed strokes, batched once without a font or texture dependency.
function switchLegends() {
  const vertices = []
  function stroke(x, y, z, points, width = .8) {
    for (let i = 1; i < points.length; i++) {
      const [a,b] = points[i-1], [c,d] = points[i]
      const k = width / (2 * Math.hypot(c-a, d-b))
      const u = (b-d)*k, v = (c-a)*k
      vertices.push(x+a-u,y+b-v,z, x+c-u,y+d-v,z, x+c+u,y+d+v,z,
        x+a-u,y+b-v,z, x+c+u,y+d+v,z, x+a+u,y+b+v,z)
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2
    const arrow = [[-2,12],[0,14],[2,12]].map(([x,y]) =>
      [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])
    stroke(-119, 5, 22.1, arrow)
  }
  stroke(-119, 5, 23.5, [[-4,-2],[-4,2],[-1,2],[-1,-2],[-4,-2]])
  stroke(-119, 5, 23.5, [[1,-2],[1,2]])
  stroke(-119, 5, 23.5, [[4,2],[1,0],[4,-2]])
  for (const x of [-134,-114,119]) stroke(x, x < 0 ? -25 : -8, x < 0 ? 20.1 : 22.1, [[-2,0],[2,0]])
  stroke(-114, -25, 20.1, [[0,-2],[0,2]])
  stroke(119, 18, 22.1, [[-2,0],[2,0]])
  stroke(119, 18, 22.1, [[0,-2],[0,2]])
  for (const s of [-1, 1]) {
    stroke(124+s*10, -25, 20.1, [[-2*s,2],[s,0],[-2*s,-2]])
    stroke(90+s*2, -4, 20.1, [[s,-3],[0,3]])
  }
  stroke(-90, 15, 20.1, [[-1,3],[-4,0],[-1,-3]])
  stroke(-90, 15, 20.1, [[-4,0],[2,0],[3,-1],[3,-3]])
  stroke(-90, -4, 20.1, [[-3,3],[-3,1],[-1,-2],[2,-3],[3,-2],[2,-1]])
  stroke(90, 15, 20.1, [[-3,-1],[-2,2],[2,2],[3,-1],[-3,-1]])
  stroke(90, 15, 20.1, [[-3,-3],[3,-3]])
  // Adaptive cruise dial, voice input and audio source.
  stroke(119, 5, 23.5, [[-4,-1],[-3,2],[0,3],[3,2],[4,-1]])
  stroke(119, 5, 23.5, [[-1,-2],[2,1]])
  stroke(-94, -25, 20.1, [[-3,0],[-2,-2],[0,-3],[2,-2],[3,0]])
  stroke(-94, -25, 20.1, [[0,-3],[0,-4]])
  stroke(-94, -25, 20.1, [[-1,0],[-1,2],[0,3],[1,2],[1,0],[0,-1],[-1,0]])
  stroke(94, -25, 20.1, [[-3,-2],[-3,1],[0,3],[3,1],[3,-2],[-3,-2]])
  stroke(94, -25, 20.1, [[0,0],[0,-2]])
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.computeVertexNormals()
  return g
}
