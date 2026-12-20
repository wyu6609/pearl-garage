import { mix, samples } from './model/parts'
import { addCargo, addLiner } from './model/cargo'
export { addStruts } from './model/cargo'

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
  return {
    smoke: lens(0x0d1017, 0.17),
    clear: lens(0x32343c, 0.25),
    ruby: lens(0x220b14, 0.19),
    red: lens(0x400d19, 0.21),
  }
}

// All depths are measured from the curved rear skin, in metres. Positive Z is
// left when viewed from behind. The hatch, lamps and valance share that datum.
export function addRear(kit, optics) {
  const { line, strip, grid, box, oval, m, emblem, rear } = kit
  const pt = (z, y, d = 0) => [rear(y, z) + d, y, z]
  const both = (fn) => {
    for (const s of [-1, 1]) fn(s)
  }
  const curve = (material, r, path, s = 1) =>
    line(
      material,
      path.map(([z, y, d]) => pt(s * z, y, d)),
      r,
    )
  const symmetric = (rows) => [
    ...rows
      .slice(1)
      .reverse()
      .map(([z, ...row]) => [-z, ...row]),
    ...rows,
  ]
  // Station profiles accept independent upper and lower depths. Short spans
  // preserve the break lines when the body curves away on either side.
  function ribbon(mat, rows, s = 1) {
    const edge = (top) => rows.map(([z, hi, lo, d, e = d]) => pt(s * z, top ? hi : lo, top ? d : e))
    strip(mat, edge(true), edge(false))
  }
  function loft(mat, rows) {
    for (let i = 1; i < rows.length; i++) {
      const section = (a) => a.map(([z, y, d]) => pt(z, y, d))
      strip(mat, section(symmetric(rows[i - 1])), section(symmetric(rows[i])))
    }
  }

  // Pressed hatch skin. The sloping sides of the registration well expand
  // towards the lower crease and catch an oblique reflection on each edge.
  const skin = [
    // y, well half-width, recess depth, shoulder depth, outer edge, edge depth
    [0.705, 0.461, 0.009, 0.009, 0.644, 0.009],
    [0.726, 0.466, 0.03, 0.03, 0.658, 0.021],
    [0.74, 0.467, 0.042, 0.043, 0.663, 0.031],
    [0.754, 0.465, 0.044, 0.044, 0.666, 0.034],
    [0.777, 0.458, 0.042, 0.041, 0.671, 0.034],
    [0.794, 0.453, 0.029, 0.03, 0.675, 0.029],
    [0.814, 0.445, 0.017, 0.03, 0.679, 0.029],
    [0.85, 0.436, 0.008, 0.032, 0.682, 0.03],
    [0.883, 0.426, 0.006, 0.032, 0.685, 0.032],
    [0.954, 0.367, 0.004, 0.037, 0.686, 0.037],
    [1.032, 0.306, 0.005, 0.047, 0.686, 0.042],
    [1.06, 0.284, 0.006, 0.053, 0.685, 0.044],
    [1.069, 0.277, 0.017, 0.058, 0.685, 0.045],
    [1.09, 0.285, 0.058, 0.064, 0.684, 0.047],
    [1.105, 0.302, 0.069, 0.063, 0.682, 0.046],
    [1.12, 0.316, 0.064, 0.058, 0.681, 0.042],
  ]
  const section = ([y, w, d, e, edge, h]) => [
    [0, y, d],
    [0.17, y, d],
    [w - 0.045, y, d],
    [w - 0.023, y, d + 0.001],
    [w, y, d + 0.004],
    [w + 0.036, y, mix(d, e, 0.64)],
    [w + 0.052, y, mix(d, e, 0.93)],
    [w + 0.061, y, e],
    [mix(w + 0.061, edge, 0.5), y, e + 0.001],
    [edge - 0.024, y, h + 0.002],
    [edge, y, h],
    [edge + 0.012, y, h - 0.005],
    [0.731, y, h * 0.86],
    [0.787, y, h * 0.73],
    [0.826, y, h * 0.46],
    [0.852, y, h * 0.25],
    [0.87, y, 0.001],
  ]
  // Smooth the long pressed flanks while keeping knife-edge folds at the
  // lower shoulder and overhang. The shared vertex normals avoid faceting.
  const gate = (fn) => kit.section('hatch', fn)
  function press(stamped) {
    for (const [lo, hi] of [
      [0, 2],
      [2, 4],
      [4, 5],
      [5, 13],
      [13, skin.length - 1],
    ]) {
      const n = stamped[0].length - 1
      grid(m.paint, n, hi - lo, (u, v) => {
        const [z, y, d] = stamped[lo + Math.round((hi - lo) * v)][Math.round(u * n)]
        return pt(z, y, d)
      })
    }
  }
  // The crease near each taillamp is an actual panel boundary. The hatch
  // skin lifts, leaving the short return onto each fixed quarter panel.
  both((s) => {
    press(
      skin.map((row) =>
        section(row)
          .slice(10)
          .map(([z, y, d]) => [s * z, y, d]),
      ),
    )
    const rim = skin.map(([y, , , , z, d]) => pt(s * z, y, d))
    strip(
      m.paint,
      rim,
      skin.map(([y, , , , z]) => pt(s * z, y, -0.046)),
    )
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
  })
  addCargo(kit, skin)
  gate(() => {
    press(skin.map((row) => symmetric(section(row).slice(0, 11))))
    addLiner(kit, skin)
    const edge = skin.slice(2).map(([y, , , , z, d]) => [z, y, d + 0.002])
    both((s) => curve(m.seam, 0.0027, edge, s))

    // A continuous piano-black brow under the glass sweeps down into each
    // smoked lens. The painted lip below carries the black Toyota emblem.
    const garnish = [
      // z, top, lip height, outer depth
      [0, 1.247, 1.12, 0.069],
      [0.19, 1.247, 1.119, 0.069],
      [0.294, 1.246, 1.118, 0.068],
      [0.321, 1.243, 1.118, 0.067],
      [0.335, 1.237, 1.118, 0.066],
      [0.352, 1.226, 1.118, 0.065],
      [0.398, 1.191, 1.118, 0.062],
      [0.456, 1.147, 1.118, 0.058],
      [0.476, 1.133, 1.118, 0.055],
      [0.495, 1.129, 1.118, 0.053],
      [0.583, 1.128, 1.117, 0.049],
      [0.681, 1.124, 1.116, 0.045],
    ]
    const step = (h, d) => garnish.map(([z, hi, lo, depth]) => [z, mix(lo, hi, h), depth + d])
    const top = garnish.map(([z]) => [z, 1.29, 0.002])
    loft(m.gloss, [
      top,
      step(1.09, -0.031),
      step(1.02, -0.013),
      step(0.97, -0.008),
      step(0.94, -0.009),
      step(0.91, -0.013),
    ])
    loft(m.paint, [
      step(0.91, -0.013),
      step(0.852, -0.013),
      step(0.7, -0.009),
      step(0.064, 0.007),
      step(0, 0.006),
      step(-0.022, -0.007),
    ])
    curve(m.seam, 0.0028, symmetric(step(0, 0.007)))
    emblem(rear(1.177, 0) + 0.068, 1.177, 0.742, 1)
    // Housing and glass for the backup camera, hidden under the grab lip.
    const recess = m.paint.clone()
    recess.color.set(0xd2d2d1)
    recess.roughness = 0.63
    ribbon(
      recess,
      symmetric([
        [0, 1.099, 1.049, 0.069, 0.012],
        [0.18, 1.099, 1.049, 0.069, 0.012],
        [0.266, 1.099, 1.049, 0.065, 0.012],
        [0.292, 1.099, 1.061, 0.065, 0.019],
        [0.323, 1.099, 1.089, 0.059, 0.052],
        [0.328, 1.099, 1.091, 0.057, 0.055],
      ]),
    )
    ribbon(
      m.black,
      symmetric([
        [0, 1.104, 1.099, 0.075, 0.071],
        [0.2, 1.104, 1.099, 0.075, 0.071],
        [0.3, 1.103, 1.1, 0.07, 0.065],
        [0.327, 1.103, 1.102, 0.065, 0.065],
      ]),
    )
    box(m.black, pt(0.077, 1.095, 0.073), [0.021, 0.019, 0.032], 0.004)
    oval(m.window, pt(0.077, 1.092, 0.085), [0.005, 0.007, 0.008])
  })

  const { smoke, clear, ruby, red } = optics
  const filament = red.clone()
  filament.color.set(0x4c101c)
  filament.emissive.set(0x270209)
  filament.emissiveIntensity = 0.4
  // Separate optical stacks for the hatch and quarter panels. The bezel and
  // outer shoulder roll round the corner to join the side lens at z = .87.
  both((s) => {
    // Split every lens layer at one common seam. Insert a shared vertex
    // where a reflector crosses it, preserving its slope on both sides.
    function split(rows, draw) {
      const cut = 0.684
      const inner = [],
        outer = []
      for (let i = 0; i < rows.length; i++) {
        const [z, hi, lo, d, e = d] = rows[i]
        const row = [z, hi, lo, d, e]
        if (z > cut && i && rows[i - 1][0] < cut) {
          const [a, b, c, f, g = f] = rows[i - 1]
          const k = (cut - a) / (z - a)
          const join = [cut, mix(b, hi, k), mix(c, lo, k), mix(f, d, k), mix(g, e, k)]
          inner.push(join)
          outer.push(join)
        }
        if (z <= cut) inner.push(row)
        if (z >= cut) outer.push(row)
      }
      if (inner.length > 1) gate(() => draw(inner))
      if (outer.length > 1) draw(outer)
    }
    const band = (mat, rows) => split(rows, (group) => ribbon(mat, group, s))
    const contour = [
      [0.342, 1.255, 1.254, 0.047, 0.047],
      [0.373, 1.274, 1.232, 0.045, 0.049],
      [0.409, 1.283, 1.203, 0.041, 0.052],
      [0.454, 1.286, 1.17, 0.038, 0.054],
      [0.486, 1.287, 1.158, 0.036, 0.053],
      [0.63, 1.287, 1.146, 0.034, 0.049],
      [0.654, 1.287, 1.139, 0.033, 0.047],
      [0.673, 1.287, 1.118, 0.032, 0.047],
      [0.705, 1.286, 1.116, 0.032, 0.046],
      [0.764, 1.283, 1.114, 0.029, 0.039],
      [0.806, 1.278, 1.111, 0.025, 0.031],
      [0.832, 1.272, 1.109, 0.021, 0.024],
      [0.851, 1.263, 1.105, 0.017, 0.017],
      [0.87, 1.25, 1.1, 0.008, 0.008],
    ]
    band(m.black, contour)
    split(contour, (group) => {
      for (const top of [true, false]) {
        const outer = group.map(([z, hi, lo, d, e]) => pt(s * z, top ? hi : lo, top ? d : e))
        strip(
          m.gloss,
          outer,
          group.map(([z, hi, lo]) => pt(s * z, top ? hi : lo, -0.002)),
        )
      }
    })
    // Returns close the exposed red lens edge on both halves.
    for (const [z, draw] of [
      [0.682, gate],
      [0.686, (fn) => fn()],
    ]) {
      draw(() => {
        const wall = (d) => [pt(z * s, 1.115, d), pt(z * s, 1.29, d)]
        strip(m.black, wall(-0.035), wall(0.052))
        strip(
          ruby,
          [pt(z * s, 1.222, 0.052), pt(z * s, 1.265, 0.052)],
          [pt(z * s, 1.222, 0.057), pt(z * s, 1.265, 0.057)],
        )
      })
    }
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
      [0.853, 1.253, 1.115, 0.023, 0.022],
      [0.87, 1.24, 1.11, 0.011],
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
    band(clear, [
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
      [0.825, 1.258, 1.116, 0.038],
      [0.844, 1.251, 1.118, 0.03],
      [0.855, 1.242, 1.124, 0.024],
      [0.87, 1.23, 1.143, 0.014],
    ])
    band(red, [
      [0.37, 1.253, 1.252, 0.057],
      [0.409, 1.262, 1.229, 0.058],
      [0.456, 1.264, 1.225, 0.057],
      [0.583, 1.264, 1.226, 0.056],
      [0.685, 1.261, 1.227, 0.056],
      [0.719, 1.26, 1.223, 0.055],
      [0.745, 1.26, 1.214, 0.054],
      [0.767, 1.258, 1.193, 0.053],
      [0.788, 1.255, 1.159, 0.051],
      [0.803, 1.25, 1.136, 0.049],
      [0.829, 1.244, 1.131, 0.041],
      [0.846, 1.232, 1.14, 0.034],
      [0.86, 1.218, 1.163, 0.026],
      [0.87, 1.214, 1.175, 0.019],
    ])
    band(filament, [
      [0.39, 1.245, 1.242, 0.06],
      [0.414, 1.245, 1.232, 0.061],
      [0.59, 1.244, 1.231, 0.06],
      [0.684, 1.244, 1.231, 0.06],
      [0.722, 1.245, 1.229, 0.059],
      [0.749, 1.244, 1.222, 0.058],
      [0.773, 1.242, 1.204, 0.057],
      [0.79, 1.238, 1.181, 0.055],
      [0.802, 1.233, 1.166, 0.052],
      [0.82, 1.218, 1.166, 0.049],
      [0.834, 1.191, 1.166, 0.043],
      [0.84, 1.169, 1.166, 0.04],
    ])
    for (let i = 0; i < 21; i++) {
      const z = 0.406 + 0.016 * i
      band(filament, [
        [z, 1.258, 1.253, 0.061],
        [z + 0.006, 1.258, 1.253, 0.061],
      ])
    }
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
    curve(
      m.black,
      0.0047,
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
    )
  })

  gate(() => {
    // The plate sits behind the upper lip with four recessed fasteners.
    const plateX = Math.max(rear(1.039, 0), rear(0.871, 0), rear(0.955, 0)) + 0.014
    box(m.dark, [plateX, 0.955, 0], [0.016, 0.168, 0.332], 0.007)
    box(m.black, [plateX + 0.009, 0.955, 0], [0.009, 0.152, 0.315], 0.004)
    for (const s of [-1, 1]) {
      box(m.metal, [plateX + 0.015, 1.016, s * 0.092], [0.003, 0.009, 0.012], 0.001)
      box(m.gunmetal, [plateX + 0.015, 0.892, s * 0.092], [0.002, 0.007, 0.009], 0.001)
    }
    // A small vector alphabet keeps the badges sharp without external fonts.
    const letters = {
      P: ['00 06 36 45 44 33 03'],
      E: ['46 06 00 40', '03 33'],
      A: ['00 26 40', '12 32'],
      R: ['00 06 36 45 44 33 03', '23 40'],
      L: ['06 00 40'],
      V: ['06 20 46'],
      4: ['26 02 42', '36 30'],
      H: ['06 00', '03 43', '46 40'],
      Y: ['06 23 46', '23 20'],
      B: ['00 06 36 45 44 33 03', '33 42 41 30 00'],
      I: ['06 46', '26 20', '00 40'],
      D: ['00 06 36 45 41 30 00'],
      S: ['46 16 05 04 13 33 42 41 30 00'],
    }
    function mark(text, mat, z, y, u, spacing, depth, weight, slant = 0) {
      const start = z + (u * ((text.length - 1) * spacing + 4)) / 2
      Array.from(text).forEach((c, i) =>
        letters[c].forEach((stroke) => {
          const path = stroke.split(' ').map(([a, b]) => {
            const dz = start - u * (i * spacing + Number(a) + b * slant)
            const dy = y + u * (b - 3)
            return [typeof depth === 'function' ? depth(dy, dz) : depth, dy, dz]
          })
          const offset = (sign, relief = 0) =>
            path.map(([x, y, z], j) => {
              const prev = path[Math.max(0, j - 1)],
                next = path[Math.min(path.length - 1, j + 1)]
              const unit = (a, b) => {
                const len = Math.hypot(b[1] - a[1], b[2] - a[2])
                return [(b[2] - a[2]) / len, (a[1] - b[1]) / len]
              }
              const a = unit(prev, path[j] === prev ? next : path[j])
              const b = unit(path[j] === next ? prev : path[j], next)
              const mult = (sign * weight) / Math.max(0.28, 1 + a[0] * b[0] + a[1] * b[1])
              return [x + relief, y + mult * (a[0] + b[0]), z + mult * (a[1] + b[1])]
            })
          if (mat !== m.badge) {
            strip(mat, offset(-1), offset(1))
            return
          }
          // Raise the lettering off the hatch. A small chamfer catches the
          // studio lights along each stroke, even at a shallow viewing angle.
          const bevel = weight * 0.23
          const profile = [
            offset(-1, -0.008),
            offset(-1, -bevel),
            offset(-0.77),
            offset(0.77),
            offset(1, -bevel),
            offset(1, -0.008),
          ]
          for (let i = 1; i < profile.length; i++) strip(mat, profile[i - 1], profile[i])
          for (const end of [0, path.length - 1])
            kit.patch(
              mat,
              profile.map((row) => row[end]),
            )
        }),
      )
    }
    mark('PEARL', m.led, 0, 0.954, 0.0089, 6.4, plateX + 0.017, 0.0042)
    const raised = (y, z) => rear(y, z) + 0.038 + 0.05 * (y - 0.883)
    mark('RAV4', m.badge, 0.566, 0.883, 0.006, 6.3, raised, 0.0042, 0.18)
    mark('SE', m.badge, -0.591, 0.881, 0.0041, 6.4, raised, 0.003, 0.22)
    mark('HYBRID', m.badge, -0.566, 0.838, 0.00383, 6.8, raised, 0.00235, 0.08)
    curve(m.badge, 0.0022, [
      [-0.497, 0.816, 0.037],
      [-0.563, 0.816, 0.036],
      [-0.641, 0.816, 0.035],
    ])

    // An uninterrupted rubber seal closes the lower glass edge.
    curve(
      m.black,
      0.003,
      symmetric([
        [0, 1.29, 0.003],
        [0.29, 1.29, 0.003],
        [0.52, 1.29, 0.004],
        [0.658, 1.29, 0.003],
        [0.682, 1.29, 0.003],
      ]),
    )
    // Rear glass wiper and pivot.
    oval(m.black, pt(-0.046, 1.322, 0.019), [0.022, 0.019, 0.027])
    curve(m.dark, 0.012, [
      [-0.046, 1.322, 0.032],
      [0.048, 1.352, 0.032],
      [0.157, 1.361, 0.032],
      [0.221, 1.361, 0.032],
    ])
    curve(m.black, 0.009, [
      [0.031, 1.337, 0.024],
      [0.157, 1.34, 0.024],
      [0.284, 1.343, 0.024],
      [0.437, 1.342, 0.024],
    ])
  })
  // A continuous bumper skin rolls over the sill and returns below the diffuser.
  const outer = [
    [0, 0.746, 0.041],
    [0.21, 0.746, 0.041],
    [0.43, 0.745, 0.04],
    [0.61, 0.744, 0.037],
    [0.656, 0.742, 0.035],
    [0.701, 0.741, 0.031],
    [0.724, 0.737, 0.028],
    [0.742, 0.729, 0.026],
    [0.763, 0.713, 0.023],
    [0.782, 0.69, 0.021],
    [0.802, 0.663, 0.019],
    [0.824, 0.623, 0.014],
    [0.844, 0.576, 0.009],
    [0.856, 0.546, 0.005],
    [0.87, 0.522, 0.001],
  ]
  const bumper = (y, d) =>
    outer.map(([z, hi, h]) => [z, Math.min(y, hi), y > hi ? h : d * (1 - 0.97 * (z / 0.87) ** 8)])
  loft(m.gloss, [
    outer,
    bumper(0.73, 0.047),
    bumper(0.699, 0.047),
    bumper(0.64, 0.051),
    bumper(0.626, 0.052),
    bumper(0.609, 0.046),
    bumper(0.59, 0.035),
    bumper(0.567, 0.03),
    bumper(0.534, 0.029),
    bumper(0.521, 0.027),
    bumper(0.465, 0.029),
    bumper(0.397, 0.036),
    bumper(0.364, 0.042),
    bumper(0.339, 0.036),
    bumper(0.303, 0.016),
    bumper(0.28, 0.004),
  ])
  curve(m.black, 0.0034, symmetric(outer))

  // The lower hatch edge sweeps down through the gloss section. Its rubber
  // seal terminates immediately above the two inset horizontal reflectors.
  const seam = [
    [0, 0.625, 0.055],
    [0.22, 0.625, 0.055],
    [0.5, 0.625, 0.055],
    [0.567, 0.625, 0.053],
    [0.601, 0.631, 0.052],
    [0.617, 0.643, 0.051],
    [0.629, 0.659, 0.049],
    [0.643, 0.687, 0.046],
    [0.662, 0.742, 0.036],
  ]
  curve(m.gunmetal, 0.0035, symmetric(seam))
  curve(m.black, 0.0028, symmetric(seam.map(([z, y, d]) => [z, y + 0.002, d + 0.002])))
  // The corner pods roll inward alongside the graphite pressing.
  both((s) => {
    const shoulder = [
      [0.718, 0.739, 0.737, 0.033, 0.03],
      [0.746, 0.724, 0.652, 0.033, 0.047],
      [0.782, 0.68, 0.584, 0.031, 0.052],
      [0.811, 0.644, 0.505, 0.027, 0.047],
      [0.834, 0.597, 0.472, 0.018, 0.041],
      [0.856, 0.546, 0.449, 0.011, 0.03],
      [0.87, 0.522, 0.435, 0.001, 0.001],
    ]
    ribbon(m.gloss, shoulder, s)

    ribbon(
      m.gloss,
      [
        [0.656, 0.647, 0.631, 0.044, 0.046],
        [0.718, 0.737, 0.585, 0.03, 0.043],
        [0.746, 0.652, 0.544, 0.047, 0.044],
        [0.782, 0.584, 0.443, 0.052, 0.046],
        [0.811, 0.505, 0.402, 0.047, 0.045],
        [0.834, 0.472, 0.377, 0.041, 0.035],
        [0.856, 0.449, 0.359, 0.03, 0.024],
        [0.87, 0.435, 0.354, 0.001, 0.001],
      ],
      s,
    )
  })

  // Satin graphite stands out against the gloss-black bumper.
  const graphite = m.gunmetal.clone()
  graphite.color.set(0x34363b)
  graphite.roughness = 0.48
  graphite.metalness = 0.37
  const valance = (y, d, width) =>
    [0, 0.19, 0.34, 0.57, 0.79, 0.93, 0.974, 1].map((f) => [
      width * f,
      y - 0.004 * f * f,
      d - 0.019 * f ** 4,
    ])
  const pressing = [
    valance(0.571, 0.033, 0.649),
    valance(0.568, 0.052, 0.668),
    valance(0.562, 0.063, 0.682),
    valance(0.551, 0.069, 0.693),
    valance(0.533, 0.07, 0.703),
    valance(0.456, 0.078, 0.748),
    valance(0.439, 0.08, 0.756),
    valance(0.422, 0.081, 0.761),
    valance(0.41, 0.08, 0.762),
    valance(0.404, 0.078, 0.758),
    valance(0.369, 0.065, 0.716),
    valance(0.359, 0.061, 0.7),
  ]
  loft(graphite, pressing)
  loft(m.gloss, [
    valance(0.359, 0.062, 0.7),
    valance(0.341, 0.059, 0.641),
    valance(0.321, 0.038, 0.572),
    valance(0.303, 0.027, 0.533),
  ])
  // Raised skids break up the scalloped lower hem.
  for (const z of [-0.459, 0, 0.459]) {
    const skid = (y, d, w) =>
      [-1, -0.84, -0.5, 0, 0.5, 0.84, 1].map((f) => {
        const side = z + f * w
        return pt(side, y - 0.004 * (side / 0.76) ** 2, d - 0.019 * (side / 0.76) ** 4 - 0.009 * f ** 6)
      })
    const rows = [
      skid(0.433, 0.079, 0.079),
      skid(0.422, 0.086, 0.097),
      skid(0.405, 0.086, 0.102),
      skid(0.37, 0.074, 0.109),
      skid(0.361, 0.061, 0.111),
    ]
    for (let i = 1; i < rows.length; i++) strip(graphite, rows[i - 1], rows[i])
  }
  both((s) => {
    const edge = pressing.map((row) => row.at(-1))
    curve(m.black, 0.004, edge, s)
    strip(
      m.dark,
      edge.map(([z, y, d]) => pt(s * z, y, d)),
      edge.map(([z, y]) => pt(s * (z + 0.01), y, 0.018)),
    )
  })
  // Pearl's black 2-inch receiver, cross tube and safety-chain loops.
  box(m.dark, [2.071, 0.276, 0], [0.078, 0.08, 1.024], 0.009)
  box(m.dark, [2.158, 0.232, 0], [0.226, 0.068, 0.068], 0.006)
  box(m.gloss, [2.272, 0.232, 0], [0.018, 0.078, 0.078], 0.006)
  box(m.black, [2.282, 0.232, 0], [0.004, 0.051, 0.051], 0.002)
  both((s) =>
    line(
      m.dark,
      [
        [2.123, 0.221, 0],
        [2.14, 0.211, s * 0.063],
        [2.198, 0.21, s * 0.065],
        [2.216, 0.223, s * 0.031],
      ],
      0.007,
    ),
  )
  // Cross-hatched ribs between the outlets.
  for (let i = -24; i <= 24; i++) {
    for (const direction of [-1, 1]) {
      const z = 0.022 * i,
        q = z + 0.022 * direction
      const d = 0.063 - 0.019 * (Math.abs(z) / 0.641) ** 4
      strip(
        m.gunmetal,
        [pt(z, 0.349, d), pt(q, 0.324, d - 0.017)],
        [pt(z + 0.003, 0.349, d), pt(q + 0.003, 0.324, d - 0.017)],
      )
    }
  }
  both((s) => {
    ribbon(
      m.black,
      [
        [0.396, 0.614, 0.607, 0.055],
        [0.425, 0.618, 0.576, 0.057],
        [0.574, 0.618, 0.575, 0.055],
        [0.625, 0.611, 0.574, 0.053],
        [0.648, 0.585, 0.576, 0.05],
      ],
      s,
    )
    ribbon(
      ruby,
      [
        [0.417, 0.609, 0.607, 0.058],
        [0.431, 0.609, 0.585, 0.06],
        [0.447, 0.609, 0.582, 0.061],
        [0.591, 0.608, 0.582, 0.06],
        [0.611, 0.6, 0.582, 0.058],
        [0.621, 0.586, 0.583, 0.057],
      ],
      s,
    )
    ribbon(
      red,
      [
        [0.429, 0.603, 0.601, 0.062],
        [0.441, 0.604, 0.592, 0.063],
        [0.578, 0.602, 0.59, 0.062],
        [0.601, 0.594, 0.59, 0.06],
        [0.607, 0.589, 0.588, 0.059],
      ],
      s,
    )
    // Double-wall rolled stainless steel exhaust tip. The inner tube is dark
    // enough to read as a hollow outlet even without a shadow map.
    const z = 0.611 * s
    const x = rear(0.317, z) + 0.068
    const ring = (depth, r) =>
      samples(28, (t) => [
        x + depth,
        0.279 + r * Math.cos(t * Math.PI * 2),
        z + r * Math.sin(t * Math.PI * 2),
      ])
    const pipe = (mat, from, to) => strip(mat, ring(...from), ring(...to))
    pipe(m.dark, [-0.258, 0.029], [-0.12, 0.037])
    pipe(m.metal, [-0.13, 0.038], [-0.08, 0.046])
    pipe(m.metal, [-0.08, 0.046], [0.001, 0.046])
    pipe(m.metal, [0.001, 0.046], [0.004, 0.044])
    pipe(m.metal, [0.004, 0.044], [0.001, 0.04])
    pipe(m.dark, [0.001, 0.04], [-0.016, 0.039])
    pipe(m.black, [-0.016, 0.039], [-0.075, 0.035])
    pipe(m.black, [-0.025, 0.039], [-0.035, 0])
  })
}
