import { mix, samples } from './parts.js'

export const sideLampTip = [1.813, 1.067]

// Shared cross sections at the turn from the side to the rear face.
// Each row gives half-width, upper and lower heights, and lens depth.
const lensSegments = 6
const lampCorner = {
  housing: [0.87, 1.261, 1.1, 0.008],
  smoke: [0.87, 1.251, 1.11, 0.011],
  ruby: [0.87, 1.24, 1.139, 0.014],
  tail: [0.87, 1.231, 1.149, 0.019],
}

// The rear and quarter-panel lamps wrap continuously around each corner.
// Tint the individual optics without changing other reds in the cabin or
// engine bay, or adding a transparent shell that could sort over the hatch.
export function smokedOptics(m) {
  const lens = (color, roughness) => {
    const material = m.smoke.clone()
    material.color.set(color)
    material.roughness = roughness
    material.envMapIntensity = 0.72
    return material
  }
  // The taillights and high center lamp light up together. Reflectors stay passive.
  const running = (color, emission, strength, brakeIntensity = strength) => {
    const material = lens(color, 0.2)
    material.emissive.set(emission)
    material.userData.runningIntensity = strength
    material.userData.brakeIntensity = brakeIntensity
    return material
  }
  const guide = running(0x4c101c, 0xff0c1c, 1.4, 3.9)
  guide.userData.emitters = []
  const reverse = Object.assign(lens(0x32343c, 0.25), { name: 'reverse-lamp' })
  reverse.userData.emitters = []
  return {
    smoke: lens(0x0d1017, 0.17),
    clear: lens(0x32343c, 0.25),
    reverse,
    ruby: lens(0x220b14, 0.19),
    red: lens(0x770a18, 0.19),
    tail: running(0x400d19, 0xff0012, 0.54, 1.38),
    guide,
  }
}

export function addRearLamps(kit, optics) {
  const { line, strip, grid, m, rear } = kit
  const pt = (z, y, d = 0) => [rear(y, z) + d, y, z]
  const curve = (material, r, path, s) =>
    line(
      material,
      path.map(([z, y, d]) => pt(s * z, y, d)),
      r,
    )
  const { smoke, clear, ruby, tail, guide } = optics
  // Separate optical stacks for the hatch and quarter panels. The bezel and
  // outer shoulder roll round the corner to join the side lens at z = .87.
  for (const s of [-1, 1]) {
    // The seam is the only mechanical split. Preserve this identity when
    // batching the lenses, brackets, light guides and case by material.
    const unit = (inner, draw) => {
      const start = kit.body.children.length
      if (inner) kit.section('hatch', draw)
      else draw()
      for (let i = start; i < kit.body.children.length; i++)
        kit.body.children[i].userData.assembly = inner ? 'liftgateLamp' : 'quarterLamp'
    }
    const gate = (draw) => unit(true, draw)
    unit(false, () => {
      // The outer housing stays on the quarter panel. Its swept upper cap
      // meets the D-pillar trim without a painted gap beneath the glass.
      grid(m.gloss, 8, 6, (u, v) => pt(s * mix(0.684, 0.87, u), mix(1.112, 1.29, v), 0.001))
      grid(m.gloss, 8, 3, (u, v) => {
        const y = mix(1.246, 1.29, v)
        const corner = rear(y, 0.87)
        if (u <= 0.5) {
          const angle = u * Math.PI
          return [corner + 0.007 * Math.cos(angle), y, s * (0.87 + 0.007 * Math.sin(angle))]
        }
        const x = corner - mix(0.056, 0.024, v) * (2 * u - 1)
        return [x, y, s * (kit.side(x, y) + 0.007)]
      })
      const panel = (x, y, d) => [x, y, s * (kit.side(x, y) + d)]
      const [tipX, tipY] = sideLampTip
      // The long, pointed side lens turns the corner into the tailgate lamp.
      // Sample the bulged quarter at each height so the trim hugs the paint.
      function lamp(mat, [width, top, bottom, depth], rows) {
        const last = rows.length - 1
        const surface = (i, v, d = depth) => {
          if (i <= last) {
            const [x, hi, lo] = rows[i]
            return panel(x, mix(lo, hi, v), d)
          }
          const t = ((i - last - 1) * Math.PI) / 14
          const y = mix(bottom, top, v)
          return [rear(y, width) + d * Math.sin(t), y, s * (width + d * Math.cos(t))]
        }
        grid(mat, last + 8, lensSegments, (u, v) => surface(Math.round(u * (last + 8)), v))
        if (mat === m.black) {
          // Return the side marker into a tapered moulded shell. Its rear
          // flange turns the corner with the lens, even when removed.
          const edge = (v, inner) =>
            samples(last + 8, (t) => {
              const i = Math.round(t * (last + 8))
              const [x, y, z] = surface(i, v)
              const inset = inner ? mix(0.001, 0.024, Math.min(1, i / 5)) : 0
              const angle = (Math.max(0, i - last - 1) * Math.PI) / 14
              return [x - inset * Math.sin(angle), y, z - s * inset * Math.cos(angle)]
            })
          for (const v of [0, 1]) strip(m.gloss, edge(v, false), edge(v, true))
          strip(m.dark, edge(0, true), edge(1, true))
        }
      }
      lamp(m.black, lampCorner.housing, [
        [tipX, tipY + 0.001, tipY],
        [1.874, 1.119, 1.074],
        [1.933, 1.172, 1.081],
        [1.993, 1.223, 1.09],
        [2.019, 1.243, 1.094],
        [2.045, 1.254, 1.097],
        [2.082, 1.258, 1.099],
        [2.122, 1.26, 1.1],
      ])
      lamp(optics.smoke, lampCorner.smoke, [
        [1.846, 1.083, 1.083],
        [1.903, 1.131, 1.087],
        [1.964, 1.185, 1.097],
        [2.012, 1.228, 1.104],
        [2.042, 1.241, 1.107],
        [2.085, 1.247, 1.109],
        [2.127, 1.25, 1.11],
      ])
      // Diagonal red light pipe over the smoked lower reflector. The open
      // ends of these layers match the corresponding rear optic radii.
      lamp(optics.ruby, lampCorner.ruby, [
        [1.952, 1.133, 1.132],
        [2.006, 1.187, 1.135],
        [2.048, 1.226, 1.137],
        [2.082, 1.232, 1.14],
        [2.106, 1.236, 1.141],
        [2.134, 1.239, 1.14],
      ])
      lamp(optics.tail, lampCorner.tail, [
        [1.972, 1.143, 1.142],
        [2.014, 1.185, 1.145],
        [2.046, 1.216, 1.147],
        [2.06, 1.222, 1.148],
        [2.103, 1.227, 1.151],
        [2.133, 1.23, 1.15],
      ])
      const blade = (mat, start, end, lo, hi, depth, halfWidth = 0.004) => {
        const edge = (offset) =>
          samples(10, (u) => panel(mix(start, end, u), mix(lo, hi, u) + offset, depth))
        strip(mat, edge(-halfWidth), edge(halfWidth))
      }
      blade(optics.clear, 1.949, 2.046, 1.113, 1.123, 0.014, 0.0022)
      // The outboard reflex panel sits under the unlit black brow.
      const prism = (t) => panel(1.931 + 0.077 * t, 1.137 + 0.069 * t, 0.016)
      strip(
        optics.red,
        samples(10, prism),
        samples(10, (t) => panel(1.977 + 0.061 * t, 1.141 + 0.067 * t, 0.016)),
      )
      for (let j = 0; j < 6; j++) {
        const start = 1.941 + 0.006 * j
        blade(optics.ruby, start, start + 0.072, 1.141, 1.207, 0.017, 0.0009)
      }
      for (let i = 0; i < 3; i++) {
        const dx = i * 0.034
        blade(
          optics.ruby,
          1.984 + dx,
          2.049 + dx,
          1.146 + 0.003 * i,
          1.213 + 0.003 * i,
          0.0205,
          0.0015,
        )
      }
    })
    // Clip optical strips to the two faces of the liftgate reveal.
    // Both sample the same slope, including where a strip spans the seam.
    function split(rows, draw) {
      for (const inner of [true, false]) {
        const cut = inner ? 0.682 : 0.686
        const group = []
        rows.forEach(([z, hi, lo, d, e = d], i) => {
          if (i && rows[i - 1][0] < cut && z > cut) {
            const [a, b, c, f, g = f] = rows[i - 1]
            const t = (cut - a) / (z - a)
            group.push([cut, mix(b, hi, t), mix(c, lo, t), mix(f, d, t), mix(g, e, t)])
          }
          if (inner ? z <= cut : z >= cut) group.push([z, hi, lo, d, e])
        })
        if (group.length > 1) unit(inner, () => draw(group, inner))
      }
    }
    const band = (mat, rows) => {
      // The baked body shape bends straight edges. Split both faces at
      // identical heights so they stay together along the wrapped edge.
      const segments = rows.at(-1)[0] === lampCorner.housing[0] ? lensSegments : 1
      split(rows, (group) => {
        const n = group.length - 1
        grid(mat, n, segments, (u, v) => {
          const [z, hi, lo, d, e = d] = group[Math.round(u * n)]
          return pt(s * z, mix(lo, hi, v), mix(e, d, v))
        })
      })
    }
    const contour = [
      [0.342, 1.255, 1.254, 0.047, 0.047],
      [0.373, 1.274, 1.232, 0.045, 0.049],
      [0.409, 1.283, 1.203, 0.041, 0.052],
      [0.454, 1.286, 1.17, 0.038, 0.054],
      [0.486, 1.287, 1.158, 0.036, 0.053],
      [0.63, 1.287, 1.146, 0.034, 0.049],
      [0.654, 1.287, 1.139, 0.033, 0.047],
      [0.673, 1.287, 1.114, 0.032, 0.049],
      [0.705, 1.286, 1.112, 0.032, 0.048],
      [0.764, 1.283, 1.109, 0.029, 0.04],
      [0.806, 1.278, 1.106, 0.025, 0.032],
      [0.832, 1.272, 1.104, 0.021, 0.025],
      [0.851, 1.265, 1.102, 0.017, 0.018],
      lampCorner.housing,
    ]
    band(m.black, contour)
    split(contour, (group, inner) => {
      // Gasket, stepped rear shell and the side walls visible with the
      // hatch raised. Close both ends at the same break as the lenses.
      const seat = inner ? -0.022 : -0.037
      const point = ([z, hi, lo, d, e], v, t) => {
        const back = inner ? seat : mix(seat, -0.016, Math.max(0, (z - 0.82) / 0.05))
        return pt(s * z, mix(lo, hi, v), mix(mix(e, d, v), back, t))
      }
      for (const v of [0, 1]) {
        const rim = (t) => group.map((row) => point(row, v, t))
        strip(m.gloss, rim(0), rim(0.35))
        strip(m.dark, rim(0.35), rim(1))
        line(m.black, rim(0.93), 0.0025)
      }
      const n = group.length - 1
      grid(m.dark, n, lensSegments, (u, v) => point(group[Math.round(u * n)], v, 1))
      for (const row of [group[0], group.at(-1)]) {
        grid(m.black, 2, lensSegments, (u, v) => point(row, v, u))
      }
      const z = inner ? 0.682 : 0.686
      const wall = (d) => [pt(z * s, 1.115, d), pt(z * s, 1.286, d)]
      strip(m.black, wall(0.031), wall(0.056))
      strip(
        ruby,
        [pt(z * s, 1.222, 0.056), pt(z * s, 1.265, 0.056)],
        [pt(z * s, 1.222, 0.06), pt(z * s, 1.265, 0.06)],
      )
      mount(kit, s, inner, seat)
    })
    band(smoke, [
      [0.353, 1.255, 1.253, 0.049],
      [0.409, 1.273, 1.214, 0.048, 0.055],
      [0.464, 1.278, 1.176, 0.046, 0.057],
      [0.504, 1.278, 1.167, 0.044, 0.057],
      [0.639, 1.277, 1.151, 0.042, 0.055],
      [0.682, 1.277, 1.126, 0.042, 0.052],
      [0.754, 1.274, 1.122, 0.04, 0.046],
      [0.798, 1.269, 1.121, 0.035, 0.038],
      [0.835, 1.261, 1.117, 0.029, 0.031],
      [0.853, 1.255, 1.115, 0.023, 0.022],
      lampCorner.smoke,
    ])
    // Prisms behind the smoked reverse lens stay visible in reflected light.
    band(smoke, [
      [0.398, 1.218, 1.214, 0.058],
      [0.465, 1.222, 1.181, 0.059],
      [0.523, 1.223, 1.174, 0.059],
      [0.68, 1.223, 1.155, 0.058],
      [0.715, 1.224, 1.138, 0.056],
      [0.745, 1.212, 1.135, 0.054],
      [0.784, 1.161, 1.129, 0.049],
      [0.797, 1.128, 1.127, 0.047],
    ])
    const lens = (z, top, bottom, depth) => [z, top, bottom, depth, depth + 0.002]
    for (const z of [0.505, 0.557, 0.609, 0.655])
      optics.reverse.userData.emitters.push(pt(s * z, 1.196, 0.072))
    band(optics.reverse, [
      lens(0.431, 1.213, 1.206, 0.065),
      lens(0.5, 1.213, 1.185, 0.064),
      lens(0.55, 1.215, 1.181, 0.061),
      lens(0.61, 1.216, 1.174, 0.061),
      lens(0.676, 1.217, 1.168, 0.06),
    ])
    band(m.gloss, [
      [0.411, 1.214, 1.21, 0.061],
      [0.474, 1.214, 1.188, 0.062],
      [0.524, 1.215, 1.184, 0.063],
    ])
    for (let i = 0; i < 3; i++) {
      const y = 1.212 - 0.011 * i
      band(i === 0 ? m.gunmetal : smoke, [
        [0.513, y, y - 0.002, 0.065],
        [0.676, y - 0.003 * i, y - 0.003 * i - 0.003, 0.065],
      ])
    }
    // Crystal diffuser lattice above the reverse reflector. Bright and
    // dark facets are fixed in the housing when the reverse LED lights.
    gate(() => {
      for (let j = 0; j < 16; j++) {
        const z = 0.525 + j * 0.009
        for (let i = 0; i < 3; i++) {
          const y = 1.211 - i * (0.011 + j * 0.00017)
          const corner = (a, b, d) => pt(s * (z + a), y + b, d)
          const apex = corner(0.005, -0.004, 0.068)
          const edge = [
            corner(0.001, 0, 0.065),
            corner(0.009, 0, 0.065),
            corner(0.009, -0.008, 0.065),
            corner(0.001, -0.008, 0.065),
          ]
          kit.mesh(clear, [...edge, apex], [0, 1, 4, 2, 3, 4])
          kit.mesh(m.gunmetal, [...edge, apex], [1, 2, 4, 3, 0, 4])
        }
      }
    })
    for (let j = 0; j < 16; j++) {
      const z = 0.525 + j * 0.009
      band(m.gloss, [
        [z, 1.212, 1.185 - 0.001 * j, 0.065],
        [z + 0.003, 1.211, 1.184 - 0.001 * j, 0.065],
      ])
    }
    for (let j = 0; j < 5; j++) {
      const y = 1.2 - 0.012 * j
      band(clear, [
        [0.697, y, y - 0.003, 0.058],
        [0.732 + j * 0.01, y - 0.007, y - 0.009, 0.057 - 0.001 * j],
      ])
    }
    // The amber segment lives in the outer lamp, between the hatch seam
    // and the downward sweep of the red guide. Keep the reverse lens clear.
    band(m.turn[s], [
      lens(0.692, 1.21, 1.147, 0.06),
      lens(0.73, 1.205, 1.143, 0.059),
      lens(0.746, 1.192, 1.141, 0.058),
      lens(0.766, 1.164, 1.139, 0.056),
      lens(0.779, 1.139, 1.138, 0.054),
    ])
    m.turn[s].userData.emitters.push(pt(s * 0.722, 1.173, 0.072))
    band(ruby, [
      [0.351, 1.254, 1.253, 0.052],
      [0.395, 1.268, 1.223, 0.054],
      [0.45, 1.273, 1.218, 0.054],
      [0.595, 1.273, 1.22, 0.052],
      [0.68, 1.271, 1.22, 0.051],
      [0.72, 1.269, 1.215, 0.05],
      [0.75, 1.268, 1.196, 0.049],
      [0.771, 1.267, 1.17, 0.048],
      [0.793, 1.265, 1.121, 0.045],
      [0.825, 1.258, 1.12, 0.038],
      [0.844, 1.251, 1.125, 0.03],
      [0.855, 1.247, 1.13, 0.024],
      lampCorner.ruby,
    ])
    band(tail, [
      [0.37, 1.253, 1.252, 0.057],
      [0.409, 1.262, 1.229, 0.058],
      [0.456, 1.264, 1.225, 0.057],
      [0.583, 1.264, 1.226, 0.056],
      [0.685, 1.261, 1.227, 0.056],
      [0.719, 1.26, 1.223, 0.055],
      [0.745, 1.26, 1.214, 0.054],
      [0.767, 1.258, 1.193, 0.053],
      [0.788, 1.255, 1.159, 0.051],
      [0.803, 1.25, 1.133, 0.049],
      [0.817, 1.247, 1.133, 0.045],
      [0.834, 1.242, 1.135, 0.039],
      [0.85, 1.237, 1.14, 0.031],
      lampCorner.tail,
    ])
    band(guide, [
      [0.39, 1.245, 1.242, 0.06],
      [0.414, 1.245, 1.232, 0.061],
      [0.59, 1.244, 1.231, 0.06],
      [0.684, 1.244, 1.231, 0.06],
      [0.722, 1.245, 1.229, 0.059],
      [0.749, 1.244, 1.222, 0.058],
      [0.773, 1.242, 1.204, 0.057],
      [0.79, 1.238, 1.181, 0.055],
      [0.802, 1.233, 1.166, 0.052],
      [0.82, 1.227, 1.15, 0.049],
      [0.834, 1.199, 1.15, 0.043],
      [0.848, 1.153, 1.15, 0.037],
    ])
    for (let i = 0; i < 21; i++) {
      const z = 0.406 + 0.016 * i
      guide.userData.emitters.push(pt(s * z, 1.24, 0.071))
      band(guide, [
        [z, 1.258, 1.253, 0.061],
        [z + 0.006, 1.258, 1.253, 0.061],
      ])
    }
    guide.userData.emitters.push(pt(s * 0.757, 1.232, 0.069), pt(s * 0.8, 1.199, 0.064))
    gate(() =>
      curve(
        ruby,
        0.0016,
        [
          [0.376, 1.258, 0.057],
          [0.423, 1.267, 0.057],
          [0.568, 1.267, 0.056],
          [0.678, 1.266, 0.056],
        ],
        s,
      ),
    )
    unit(false, () =>
      curve(
        m.black,
        0.0031,
        [
          [0.682, 1.29, 0.005],
          [0.683, 1.28, 0.049],
          [0.684, 1.253, 0.061],
          [0.685, 1.205, 0.064],
          [0.686, 1.158, 0.065],
          [0.685, 1.116, 0.05],
          [0.683, 1.102, 0.048],
        ],
        s,
      ),
    )
  }
}

// Fixed socket, harness and fasteners are visual details of the two service
// assemblies. Use short fasteners and retain the loom against the rear case
// to keep the hatch liner clear. Depth increases toward the exterior.
function mount({ m, rear, strip, patch, box, line }, side, inner, seat) {
  const pt = (z, y, d) => [rear(y, z) + seat + d, y, side * z]
  const bore = (z, y, depth, front, radius, material, n = 16) => {
    const ring = (d) =>
      samples(n, (i) =>
        pt(z + radius * Math.cos(i * 2 * Math.PI), y + radius * Math.sin(i * 2 * Math.PI), d),
      )
    strip(material, ring(front), ring(depth))
    patch(material, ring(depth).slice(0, -1))
  }
  const tab = (z, y, d, w, h, depth, material = m.dark) =>
    box(material, pt(z, y, d), [depth, h, w], 0)
  // Three stepped socket shoulders, with the plug keyed into its collar.
  const center = inner ? 0.542 : 0.734,
    h = inner ? 1.209 : 1.186
  bore(center, h, -0.007, 0.004, 0.038, m.black)
  bore(center, h, -0.011, -0.007, 0.028, m.gunmetal)
  bore(center, h, -0.021, -0.011, 0.025, m.dark)
  tab(center, h, -0.026, 0.032, 0.019, 0.014, inner ? m.chrome : m.black)
  for (const dz of [-0.009, 0, 0.009]) tab(center + dz, h, -0.033, 0.004, 0.009, 0.002, m.black)
  for (const [z, y] of inner
    ? [
        [0.421, 1.245],
        [0.597, 1.249],
        [0.642, 1.182],
      ]
    : [
        [0.705, 1.145],
        [0.754, 1.248],
        [0.796, 1.162],
      ]) {
    bore(z, y, -0.012, 0.003, 0.012, m.black)
    bore(z, y, -0.016, -0.012, 0.007, m.metal, 6)
    bore(z, y, -0.025, -0.016, 0.0035, m.gunmetal, 8)
  }
  if (inner) {
    const path = [
      [0.429, 1.245],
      [0.458, 1.259],
      [0.571, 1.259],
      [0.594, 1.242],
      [0.594, 1.192],
      [0.571, 1.17],
      [0.501, 1.174],
      [0.449, 1.203],
      [0.429, 1.245],
    ]
    line(
      m.black,
      path.map(([z, y]) => pt(z, y, -0.003)),
      0.0065,
    )
    bore(0.463, 1.227, -0.019, 0.005, 0.021, m.black)
    bore(0.463, 1.227, -0.021, -0.019, 0.016, m.gunmetal)
    bore(0.463, 1.227, -0.023, -0.021, 0.013, m.black)
    for (const z of [0.588, 0.629, 0.664]) tab(z, 1.215, 0, 0.004, 0.106, 0.013)
  } else {
    // Ribbed lower support, locating ears and loom with a rubber grommet.
    for (let j = 0; j < 5; j++) tab(0.708 + j * 0.022, 1.129, -0.001, 0.004, 0.023, 0.018)
    for (const z of [0.704, 0.797]) {
      tab(z, 1.115, 0.009, 0.03, 0.04, 0.014)
      bore(z, 1.104, 0.002, 0.018, 0.007, m.black)
    }
    const path = [
      [0.734, 1.186, -0.03],
      [0.748, 1.212, -0.041],
      [0.769, 1.219, -0.04],
      [0.787, 1.204, -0.022],
      [0.799, 1.188, -0.018],
    ]
    line(
      m.black,
      path.map((p) => pt(...p)),
      0.005,
    )
    bore(0.799, 1.188, -0.024, 0.003, 0.015, m.black)
    tab(0.788, 1.243, -0.003, 0.027, 0.015, 0.01, m.metal)
  }
}
