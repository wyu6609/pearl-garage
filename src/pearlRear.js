import { addLettering } from './model/lettering'
import { at, mix, samples } from './model/parts'
import { shape } from './model/surface.js'
import { addCargo, addLiner } from './model/cargo'
import { addPlate } from './model/plate'
export { addStruts } from './model/cargo'

// Shared cross sections at the turn from the side to the rear face.
// Each row gives half-width, upper and lower heights, and lens depth.
export const lensSegments = 6
export const lampCorner = {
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

// The turn follows the tangents of the rear face and the side return.
// Its height eases to horizontal at both ends of the painted edge.
function bumperCorner([x0, y0, z0], [x1, y1, z1], height = 0) {
  const reach = mix(0.14, 0.108, height)
  const turn = 0.026 + 0.017 * (1 - (1 - height) ** 5) + 0.006 * height ** 5
  return samples(24, (t) => {
    const s = 1 - t
    const v = t * t * (3 - 2 * t)
    return [
      mix(x0, x1, v) + 3 * t * s * (reach * t - mix(0.04, 0.046, height) * s),
      mix(y0, y1, v),
      mix(z0, z1, v) + 3 * t * s * (mix(0.125, 0.103, height) * s - turn * t),
    ]
  })
}

// All depths are measured from the curved rear skin, in metres. Positive Z is
// left when viewed from behind. The hatch, lamps and valance share that datum.
export function addRear(kit, optics, quarterRows) {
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
  function ribbon(mat, rows, s = 1, segments = 1) {
    if (segments > 1) {
      const n = rows.length - 1
      grid(mat, n, segments, (u, v) => {
        const [z, hi, lo, d, e = d] = rows[Math.round(u * n)]
        return pt(s * z, mix(lo, hi, v), mix(e, d, v))
      })
      return
    }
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
    [0.777, 0.456, 0.039, 0.039, 0.671, 0.034],
    [0.794, 0.445, 0.023, 0.033, 0.675, 0.031],
    [0.814, 0.436, 0.011, 0.03, 0.679, 0.029],
    [0.85, 0.425, 0.004, 0.032, 0.682, 0.03],
    [0.883, 0.413, 0.003, 0.032, 0.685, 0.032],
    [0.954, 0.375, 0.003, 0.037, 0.686, 0.037],
    [1.032, 0.332, 0.004, 0.047, 0.686, 0.042],
    [1.06, 0.318, 0.006, 0.053, 0.685, 0.044],
    [1.069, 0.313, 0.017, 0.058, 0.685, 0.045],
    [1.09, 0.285, 0.058, 0.064, 0.684, 0.047],
    [1.105, 0.302, 0.069, 0.063, 0.682, 0.046],
    [1.12, 0.316, 0.064, 0.058, 0.681, 0.042],
  ]
  // Kick the crease up into the lamp shoulders. The floor stays flat under
  // the plate, with a short radius on each fold of the recessed stamping.
  const section = ([y, w, d, e, edge, h]) => [
    [0, y, d],
    [0.17, y, d],
    [w - 0.055, y, d],
    [w - 0.009, y, d],
    [w, y, mix(d, e, 0.075)],
    [w + 0.034, y, mix(d, e, 0.91)],
    [w + 0.041, y, e],
    [w + 0.054, y, e + 0.001],
    [mix(w + 0.054, edge, 0.5), y, e + 0.001],
    [edge - 0.024, y, h + 0.002],
    [edge, y, h],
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
    const rim = skin.map(([y, , , , z, d]) => pt(s * z, y, d - 0.012))
    strip(
      m.black,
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
    press(skin.map((row) => symmetric(section(row))))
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
      step(1.02, -0.01),
      step(0.97, -0.006),
      step(0.86, -0.007),
      step(0.83, -0.015),
    ])
    loft(m.paint, [
      step(0.83, -0.015),
      step(0.8, -0.013),
      step(0.7, -0.009),
      step(0.064, 0.007),
      step(0, 0.006),
      step(-0.022, -0.007),
    ])
    curve(m.seam, 0.0028, symmetric(step(0, 0.007)))
    emblem(rear(1.173, 0) + 0.068, 1.173, 0.72, 1)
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
    addPlate(kit, 'rear')
  })

  const { smoke, clear, ruby, red, tail, guide } = optics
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
    const band = (mat, rows) => {
      // The baked body shape bends straight edges. Split both faces at
      // identical heights so they stay together along the wrapped edge.
      const segments = rows.at(-1)[0] === lampCorner.housing[0] ? lensSegments : 1
      split(rows, (group) => ribbon(mat, group, s, segments))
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
    addLettering(kit, rear)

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
  // One continuous bumper wraps from the hatch to the rear arches. Following
  // the shoulder around the corner keeps the white chamfer and the black
  // return on the same edge, even when viewed almost parallel to the doors.
  // Share the piano-black finish already batched with the nose trim.
  const fascia = m.badge
  const back = [
    // Distance around skin, paint edge, crease, depths at edge, crease and heel
    [0, 0.736, 0.625, 0.047, 0.052, 0.027],
    [0.21, 0.736, 0.625, 0.047, 0.052, 0.027],
    [0.43, 0.736, 0.625, 0.047, 0.052, 0.027],
    [0.567, 0.736, 0.625, 0.045, 0.051, 0.024],
    [0.611, 0.736, 0.625, 0.042, 0.05, 0.021],
    [0.666, 0.736, 0.623, 0.031, 0.044, 0.016],
  ]
  const flank = [
    [0.995, 0.522, 0.424, 0, 0.019, 0.018],
    [1.038, 0.522, 0.422, 0.001, 0.018, 0.017],
    [1.1, 0.522, 0.419, 0.004, 0.015, 0.014],
    [1.143, 0.522, 0.418, 0.004, 0.011, 0.011],
    [1.21, 0.522, 0.417, 0.003, 0.005, 0.004],
  ]
  const clamp = (t) => Math.max(0, Math.min(1, t))
  // Shape the two straight sections first. Sweeping the corner in the
  // finished body coordinates keeps the rear skin's rake from putting a
  // second bend in the bumper as the paint line slopes towards the wheel.
  const rim = (profile) => {
    const point = (station) => {
      const [u] = station
      const [y, depth] = profile(...station)
      if (u < 0.87) return shape(...pt(u, y, depth))
      // Settle the wheel end under the arch trim, even as the heel turns in.
      const sweep = (u - flank[0][0]) / (flank.at(-1)[0] - flank[0][0])
      const x = mix(rear(y, 0.87) - (flank[0][0] - 0.87), 1.825, sweep)
      return shape(x, y, kit.side(x, y) + depth)
    }
    const arc = bumperCorner(point(back.at(-1)), point(flank[0]))
    return [...back.slice(0, -1).map(point), ...arc, ...flank.slice(1).map(point)]
  }
  const mirror = (row) => row.map(([x, y, z]) => [x, y, -z])
  // Smooth only within a pressed face. A separate strip on either side of
  // each break preserves its narrow moving highlight as the camera orbits.
  const surface = (mat, rows) => {
    const n = rows[0].length - 1
    const h = rows.length - 1
    return grid(mat, n, h, (u, v) => rows[Math.round(h * v)][Math.round(n * u)])
  }
  const wrap = (profile) => {
    const half = rim(profile)
    return [...mirror(half.slice(1)).reverse(), ...half]
  }
  const bumper = (material, rows) => {
    const { geometry } = surface(material, rows)
    geometry.userData.shaped = true
    if (material === m.paint) geometry.userData.fender = true
  }
  const taper = (u) => clamp((flank.at(-1)[0] - u) * 5)
  const flange = (t, bulge) =>
    wrap((u, hi, mid, d, e) => [
      mix(hi, mid, t),
      mix(d, e, t) + bulge * taper(u),
    ])
  const crown = flange(0, 0)
  const tuck = wrap((u, hi, mid, d) => [hi, d - 0.002 - 0.019 * clamp((0.75 - u) * 10)])
  bumper(m.black, [tuck, crown])
  const lip = flange(1, 0)
  bumper(fascia, [crown, flange(0.035, 0.003), flange(0.11, 0.005), flange(0.17, 0.005)])
  bumper(fascia, [flange(0.17, 0.005), flange(0.52, 0.002), flange(0.92, 0.001), lip])
  const lower = (t, bulge) =>
    wrap((u, hi, mid, d, e, f) => [
      mix(mid, 0.355, t),
      mix(e, f, t) + bulge * taper(u) -
        0.01 * Math.sin(Math.PI * t) * clamp((0.78 - u) * 14),
    ])
  const lowerEdge = lower(1, 0)
  bumper(fascia, [lip, lower(0.04, -0.003), lower(0.15, -0.005)])
  bumper(fascia, [lower(0.15, -0.005), lower(0.48, -0.002), lower(0.88, 0.002), lowerEdge])
  bumper(m.gloss, [
    lowerEdge,
    wrap((u, hi, mid, d, e, f) => [0.336, f * 0.86]),
    wrap((u, hi, mid, d, e, f) => [0.306, f * 0.48]),
    wrap((u) => [0.276, mix(0.004, -0.002, taper(u))]),
  ])

  // The painted corner and the black fascia share the same lower contour.
  // Loft directly to the lamp with a continuous reflection across the turn.
  const center = (crown.length - 1) / 2
  const base = crown.slice(center + back.length - 1, 1 - flank.length)
  const seal = skin.slice(2).map(([y, , , , z, d]) => shape(...pt(z, y, d)))
  const rake = seal.map(([x, y]) => [y, x])
  const width = seal.map(([, y, z]) => [y, z])
  const start = base[0]
  const end = seal.at(-1)
  const quarter = quarterRows.map((y, i) => {
    if (i === 0) return base
    const x = kit.quarterEnd(y)
    const v = (y - quarterRows[0]) / (quarterRows.at(-1) - quarterRows[0])
    const h = mix(start[1], end[1], v)
    const edge = [at(h, rake) - 0.001, h, at(h, width) + 0.0033]
    const join = shape(x, y, kit.side(x, y))
    const row = bumperCorner(edge, join, v)
    // Continue the side panel's tangent into the turn. Ease the adjustment
    // out before the middle of the corner so the lamp seat stays recessed.
    const near = shape(x - 0.018, y, kit.side(x - 0.018, y))
    const slope = (near[2] - join[2]) / (join[0] - near[0])
    const last = row.at(-2)
    const correction = (join[2] - last[2]) / (last[0] - join[0]) - slope
    for (let j = 1; j < row.length - 1; j++) {
      const dx = row[j][0] - join[0]
      const weight = Math.max(0, 1 - (row[j][0] - last[0]) / 0.08)
      row[j][2] += dx * correction * weight ** 3
    }
    return row
  })
  const reveal = quarter.map(([[x, y, z]]) => [[x, y, z], [x - 0.012, y, z]])
  // Follow the side grid's winding from the arch towards the liftgate.
  for (const row of quarter) row.reverse()
  for (const [material, rows] of [[m.paint, quarter], [m.black, reveal]]) {
    bumper(material, rows)
    bumper(material, rows.map(mirror))
  }
  // The lower hatch seal terminates just above the reflector sockets.
  const seam = [
    [0, 0.625, 0.055],
    [0.22, 0.625, 0.055],
    [0.5, 0.625, 0.055],
    [0.567, 0.625, 0.054],
    [0.601, 0.631, 0.053],
    [0.617, 0.643, 0.051],
    [0.629, 0.659, 0.05],
    [0.643, 0.687, 0.047],
    [0.662, 0.738, 0.037],
  ]
  curve(m.gunmetal, 0.0035, symmetric(seam))
  curve(m.black, 0.0028, symmetric(seam.map(([z, y, d]) => [z, y + 0.002, d + 0.002])))

  // The lower shield is satin charcoal, with a broad angled bevel and
  // a recessed black return behind the outside edge.
  const graphite = m.gunmetal.clone()
  graphite.color.set(0x33363a)
  graphite.roughness = 0.38
  graphite.metalness = 0.32

  // The three broad skids are pressed into the lower face. Share vertices
  // at their shoulders to avoid extra plates or a seam at grazing angles.
  const valance = (y, x, width, lift = 0) =>
    [0, 0.09, 0.11, 0.14, 0.33, 0.44, 0.47, 0.49, 0.65, 0.68, 0.71, 0.83, 0.93, 0.974, 1].map((f) => {
      const h = y - 0.004 * f * f
      const skid = f <= 0.09 || (f >= 0.49 && f <= 0.65) ? lift : 0
      return [width * f, h, x - rear(h, 0) - 0.013 * f ** 4 + skid]
    })
  const pressing = [
    valance(0.574, 2.272, 0.602),
    valance(0.571, 2.288, 0.624),
    valance(0.567, 2.296, 0.637),
    valance(0.557, 2.303, 0.65),
    valance(0.543, 2.311, 0.661),
    valance(0.456, 2.321, 0.737),
    valance(0.435, 2.322, 0.752),
    valance(0.419, 2.321, 0.761, 0.004),
    valance(0.41, 2.319, 0.762, 0.005),
    valance(0.402, 2.312, 0.757, 0.006),
    valance(0.371, 2.284, 0.723, 0.005),
    valance(0.361, 2.267, 0.694),
  ]
  const shield = pressing.map((row) => symmetric(row).map(([z, y, d]) => pt(z, y, d)))
  surface(graphite, shield.slice(0, 5))
  surface(graphite, shield.slice(4, 9))
  surface(graphite, shield.slice(8))
  loft(m.gloss, [
    pressing.at(-1),
    valance(0.341, 2.252, 0.641),
    valance(0.321, 2.222, 0.572),
    valance(0.303, 2.201, 0.533),
  ])
  both((s) => {
    const edge = pressing.map((row) => row.at(-1))
    const hem = (w, offset) => edge.map(([z, y, d]) => pt(s * (z + w), y, d + offset))
    surface(graphite, [hem(0, 0), hem(0.008, -0.005), hem(0.012, -0.014)])
    strip(m.black, hem(0.012, -0.014), hem(0.02, -0.052))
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
    // Slightly oval, slash-cut stainless outlets with rolled lips. The
    // bevel starts beyond the rear skirt so the vapor origin stays fixed.
    const z = 0.611 * s
    const x = rear(0.317, z) + 0.068
    const ring = (depth, r) =>
      samples(28, (t) => [
        x + depth + Math.max(0, 1 + depth * 10) * 0.28 * r * Math.cos(t * Math.PI * 2),
        0.279 + r * 0.91 * Math.cos(t * Math.PI * 2),
        z + r * 1.11 * Math.sin(t * Math.PI * 2),
      ])
    const pipe = (mat, from, to) => {
      strip(mat, ring(...from), ring(...to)).userData.assembly = 'outlet'
    }
    pipe(m.dark, [-0.258, 0.029], [-0.12, 0.037])
    pipe(m.gunmetal, [-0.13, 0.038], [-0.08, 0.046])
    pipe(m.gunmetal, [-0.08, 0.046], [0.001, 0.046])
    pipe(m.metal, [0.001, 0.046], [0.004, 0.044])
    pipe(m.metal, [0.004, 0.044], [0.001, 0.04])
    pipe(m.dark, [0.001, 0.04], [-0.016, 0.039])
    pipe(m.black, [-0.016, 0.039], [-0.075, 0.035])
    pipe(m.black, [-0.025, 0.039], [-0.035, 0])
  })
}
