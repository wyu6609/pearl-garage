import * as T from 'three'

const { sin, cos, PI } = Math
const mix = T.MathUtils.lerp
const foam = 0x22242a
const inlet = 0x0d1016
const half = PI / 2

// Profiles are in millimetres. Each helmet takes one rigid shell draw
// and one strip of adjustable webbing with a single morph target.
function batch() {
  const pos = [],
    color = [],
    index = []
  const tint = new T.Color()
  function patch(n, m, point) {
    const base = pos.length / 3
    for (let j = 0; j <= m; ++j) {
      for (let i = 0; i <= n; ++i) {
        const [x, y, z, paint, shade = 1] = point(i / n, j / m)
        pos.push(x * 0.001, y * 0.001, z * 0.001)
        tint.setHex(paint).multiplyScalar(shade)
        color.push(tint.r, tint.g, tint.b)
        if (i === n || j === m) continue
        const a = base + j * (n + 1) + i
        index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1)
      }
    }
  }
  function build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }
  return { patch, build }
}

// Longitude runs from the brow to the point of the tail. Below the
// concave edge at each temple is a thin exposed rim of impact foam.
function shell(paint, accent) {
  const { patch, build } = batch()
  const rim = (s) => 28 + 19 * s * s - 7 * s - 27 * Math.max(0, s) ** 6
  const surface = (t, a, depth, finish, shade) => {
    const s = sin(t)
    return [
      (137 - depth) * s,
      rim(s) + (119 - depth) * cos(t) * cos(a),
      (106 - depth) * cos(t) * sin(a),
      finish,
      shade,
    ]
  }
  for (const side of [-1, 1]) {
    // Twelve flared ports with rolled lips, recessed foam walls and
    // actual gaps all the way through the inner liner.
    for (let row = 0; row < 3; ++row) {
      // Use one longitude grid around the entire shell. Adjacent vents
      // have staggered bridges, but their shared crests stay watertight.
      const first = -2 + row * 2
      const ports = [
        [-14 + row, first],
        [first + 2, 14 - Math.floor(row / 2)],
      ]
      const cut = (t) => {
        for (const [a, b] of ports) {
          if (t <= a || t >= b) continue
          const k = (t - a) / (b - a)
          return Math.pow(sin(k * PI), 0.45) * (0.113 + 0.024 * k + row * 0.013)
        }
        return 0
      }
      const curve = (t, d, dir) => {
        const center = row * 0.524 + 0.238 + 0.075 * sin(t + 0.54)
        const start = center + dir * cut((t * 32) / PI)
        return side * mix(start, ((row + (dir > 0 ? 1 : 0)) * PI) / 6, d)
      }
      // Sample from each cut to the crest of its neighbouring rib.
      for (const dir of [-1, 1]) {
        const finish = row === 1 && dir > 0 ? accent : paint
        patch(32, 4, (u, v) => {
          const t = (u - 0.5) * PI
          const lip = Math.min(1, cut(32 * u - 16) * 16) * (1 - v) ** 4
          return surface(t, curve(t, v, dir), lip * 3, finish, 1 - 0.33 * lip)
        })
        patch(32, 1, (u, v) => {
          const t = (u - 0.5) * PI
          return surface(t, curve(t, v, dir), 18, inlet)
        })
        for (const [a, b] of ports) {
          patch(b - a, 2, (u, v) => {
            const step = mix(a, b, u)
            const t = (step * PI) / 32
            const lip = Math.min(1, cut(step) * 16) * 3
            return surface(t, curve(t, 0, dir), mix(lip, 18, v), foam, 1 - 0.72 * v)
          })
        }
      }
    }
    // Lower trim, wraparound sweat pad and rear retention cage.
    const profile = [
      [0, 0, paint],
      [3, 5, paint],
      [5, 5, accent],
      [5, 10, accent],
      [7, 10, foam],
      [9, 20, foam],
      [22, 20, inlet],
      [18, 0, inlet],
    ]
    for (let k = 1; k < profile.length; k++) {
      patch(32, 1, (u, v) => {
        const [d, drop] = profile[k - 1 + v]
        const p = surface((u - 0.5) * PI, side * half, d, profile[k - 1][2])
        p[1] -= drop * Math.min(1.4, p[1] / 20)
        return p
      })
    }
    patch(24, 1, (u, v) => {
      const t = -0.25 + u * 1.82
      return [113 * sin(t), 13 * cos(t) ** 2 + 12 * v, 86 * side * cos(t), foam]
    })
  }
  // Ratcheting rear fit wheel with a contrasting centre.
  patch(32, 3, (u, v) => {
    const a = u * 2 * PI
    const r = [12, 12, 9, 0][Math.round(v * 3)] * (1 + 0.07 * cos(16 * a))
    return [110 + 9 * Math.min(1, v * 2), 13 + r * cos(a), r * sin(a), v > 0.7 ? accent : inlet]
  })
  return build()
}

// Two side Y straps are buckled over the crown. As the hand releases
// the webbing it folds onto the shell rather than retreating inside it.
function webbing(held, accent) {
  const { patch, build } = batch()
  for (const side of [-1, 1]) {
    const strap = (path, width, steps) => {
      const line = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x, y, z * side)))
      // Give the binding a real edge for end-on views.
      patch(8, steps, (u, v) => {
        const p = line.getPoint(v)
        const tangent = line.getTangent(v)
        const a = 2 * PI * u
        const dx = cos(a) * width * 0.5
        const depth = sin(a) * 1.65
        return [
          p.x + dx,
          p.y - depth * tangent.z,
          p.z + depth * tangent.y,
          Math.abs(cos(a)) > 0.9 ? 0x3c4048 : 0x15181d,
        ]
      })
    }
    for (const end of [-1, 1]) {
      strap(
        [
          [54 * end, 17, 89],
          [49 * end, 28, 98],
          [33 * end, 41, 106],
          [0, 73, held ? 107 : 110],
        ],
        12,
        7,
      )
    }
    const points = held
      ? [
          [0, 69, 107],
          [0, 103, 102],
          [0, 163, 77],
          [0, 220, 39],
          [0, 230, 24],
          [0, 230, 0],
        ]
      : [
          [0, 69, 110],
          [10, 109, 94],
          [25, 133, 70],
          [35, 146, 40],
          [43, 148, 24],
          [52, 148, 0],
        ]
    strap(points, 15, 16)
    const z = side * (held ? 107 : 110)
    patch(12, 5, (u, v) => {
      const a = 2 * PI * u
      const r = sin(v * PI)
      return [
        13 * r * cos(a),
        70 + 11 * cos(v * PI),
        z + 5 * r * sin(a),
        v > 0.3 && v < 0.65 ? accent : foam,
      ]
    })
  }
  return build()
}

export function makeHelmets() {
  const gloss = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.06,
    side: T.DoubleSide,
  })
  const fabric = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    side: T.DoubleSide,
  })
  return [
    ['Pearl and mint', 0xf5fafb, 0x34d1ae],
    ['Graphite and red', 0x454a55, 0xff3236],
  ].map(([name, paint, accent]) => {
    const group = new T.Group()
    group.name = name + ' road helmet'
    group.add(new T.Mesh(shell(paint, accent), gloss))
    const strap = webbing(false, accent)
    const raised = webbing(true, accent)
    for (const key of ['position', 'normal']) strap.morphAttributes[key] = [raised.attributes[key]]
    const handle = new T.Mesh(strap, fabric)
    group.add(handle)
    // At full extension the grip is centred at (0, .230, 0) in local metres.
    group.userData.carry = (value) => {
      handle.morphTargetInfluences[0] = T.MathUtils.clamp(value, 0, 1)
    }
    group.userData.carry(1)
    return group
  })
}
