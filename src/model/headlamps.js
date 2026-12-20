import * as T from 'three'
import { mix, samples } from './parts'

// Local measurements in mm. Each section gives distance along the lamp,
// lower edge and upper edge. Continue around the fender past the 820 mm seam.
const housing = [
  [423, 955, 976],
  [461, 926, 981],
  [573, 825, 990],
  [581, 826, 991],
  [739, 863, 1006],
  [820, 888, 1019],
  [913, 919, 1030],
  [994, 951, 1035],
  [1040, 975, 1037],
  [1125, 1025, 1040],
  [1150, 1037, 1041],
]
const signature = [
  [453, 962, 966],
  [497, 922, 972],
  [509, 914, 963],
  [523, 915, 949],
  [536, 916, 943],
  [548, 917, 943],
  [698, 940, 966],
  [820, 959, 984],
  [859, 963, 990],
  [870, 964, 994],
  [881, 966, 1012],
  [907, 969, 1015],
  [913, 972, 1016],
  [937, 1017, 1021],
]
const upper = [
  [531, 973, 976],
  [548, 951, 978],
  [637, 963, 987],
  [642, 972, 987],
  [646, 973, 988],
  [677, 977, 992],
  [683, 969, 993],
  [823, 987, 1011],
  [830, 990, 1012],
  [846, 1010, 1014],
]

function subdivide(rows, spacing) {
  return rows.flatMap((row, i) => {
    if (!i) return [row]
    const last = rows[i - 1]
    const count = Math.ceil((row[0] - last[0]) / spacing)
    return Array.from({ length: count }, (_, j) =>
      row.map((p, k) => mix(last[k], p, (j + 1) / count)),
    )
  })
}

// The retaining ring, mirror bowl and optical dome share one axis. The dome
// has its own local coordinates so the reflections move independently of
// the small cobalt and violet edges of the coated glass.
function projectorMaterial() {
  return new T.ShaderMaterial({
    name: 'pearl-projector',
    uniforms: { beam: { value: 0 } },
    userData: { pupils: [] },
    side: T.DoubleSide,
    vertexShader: `
      attribute vec2 disc;
      varying vec3 eye, n;
      varying vec2 p;
      void main() {
        vec4 view = modelViewMatrix * vec4(position,1.);
        eye = -view.xyz;
        n = normalMatrix * normal;
        p = disc;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float beam;
      varying vec3 eye, n;
      varying vec2 p;
      float spot(vec2 coord,vec2 centre,vec2 scale) {
        vec2 d=(coord-centre)/scale;
        return exp(-dot(d,d));
      }
      void main() {
        vec3 V=normalize(eye);
        vec3 N=normalize(n);
        if(dot(V,N)<0.)N=-N;
        vec3 R=reflect(-V,N);
        float radius=length(p);
        float fresnel=pow(1.-abs(dot(N,V)),3.);
        // Dark aperture, pale inverted image of the ground, secondary pupil.
        vec2 q=p+N.xy*.22;
        vec3 glass=mix(vec3(.004,.009,.023),vec3(.05,.072,.10),
                        smoothstep(.44,.98,radius));
        glass+=vec3(.22,.28,.36)*spot(q,vec2(.03,-.6),vec2(.63,.25));
        glass+=vec3(.095,.15,.27)*spot(q,vec2(.2,.35),vec2(.64,.28));
        glass+=vec3(.16,.23,.32)*spot(q,vec2(-.05,-.12),vec2(.45,.06));
        // Long strip lights glancing across the convex front surface.
        vec2 h=vec2(R.x,R.y-.12*R.x);
        glass+=vec3(1.22,1.5,1.65)*spot(h,vec2(-.28,.40),vec2(.62,.047));
        glass+=vec3(3.9,4.8,5.)*spot(h,vec2(.27,.63),vec2(.13,.115));
        glass+=vec3(.58,.71,.87)*spot(h,vec2(.26,-.53),vec2(.32,.029));
        glass+=vec3(.6,.9,1.)*fresnel;
        // Black iris and the rim of the aspherical inner condenser.
        float inner = length(q-vec2(-.06,.03));
        glass*=.62+.38*smoothstep(.51,.62,inner);
        glass+=vec3(.13,.20,.28)*exp(-abs(inner-.59)*72.);
        glass+=vec3(2.,2.2,2.3)*spot(h,vec2(-.31,.29),vec2(.054,.034));
        glass+=mix(vec3(.12,.44,.85),vec3(.33,.14,.56),.5+.5*p.y)
             *exp(-abs(radius-.93)*49.);
        // One bi-LED projector per side. Lifting the cutoff illuminates
        // the rest of the optic while leaving the two accent rails alone.
        float high = step(1.5,beam);
        float aperture = 1.-smoothstep(.66,.985,radius);
        float cutoff = smoothstep(-.18,.1,p.y+.065*p.x);
        float mask = mix(.12+.88*cutoff,1.,high);
        glass += vec3(.71,.87,1.) * clamp(beam,0.,1.) * aperture
                 * mask * (1.85 + 2.6*high + 5.*exp(-radius*radius*7.));
        gl_FragColor=vec4(glass,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

export function addHeadlamps(kit) {
  const { m, grid, strip, front, side } = kit
  const trim = (color, metalness, roughness, envMapIntensity = 1) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      envMapIntensity,
      side: T.DoubleSide,
    })
  const chrome = trim(0xe1e6ef, 0.76, 0.115, 1.45)
  const pewter = trim(0x788592, 0.84, 0.19, 1.4)
  const shroud = trim(0x111622, 0.42, 0.23, 0.82)
  const optical = projectorMaterial()
  const clear = trim(0x6a7680, 0.46, 0.11, 1.6)
  clear.name = 'pearl-lens-cover'
  clear.transparent = true
  clear.opacity = 0.105
  clear.depthWrite = false
  clear.forceSinglePass = true
  const amber = trim(0x82330b, 0.4, 0.2)
  const satin = trim(0xb9c3ce, 0.49, 0.26, 1.38)
  const led = trim(0xb9c4cf, 0.25, 0.195)
  led.name = 'pearl-drl'
  led.userData.paths = []
  const diffuser = trim(0x9dabb9, 0.54, 0.21)
  diffuser.name = 'pearl-drl-prisms'

  for (const sign of [-1, 1]) {
    function point(u, y, d) {
      // Set the inner points farther apart and raise the lower V. Keep the
      // amber tip seated on the fender and move each LED guide with its lens.
      const inner = 1 - T.MathUtils.smoothstep(u, 458, 746)
      u += 39 * inner
      const lift = 19 * T.MathUtils.clamp((820 - u) / 218, 0, 1) *
        T.MathUtils.clamp((976 - y) / 151, 0, 1)
      const h = (y + lift) * 0.001
      if (u <= 820) return [front(h, 0.001 * u) - 0.001 * d, h, sign * 0.001 * u]
      const t = (u - 820) / 330
      const x = front(h, 0.82) + 0.33 * t - (0.011 * t) / (t + 0.13) - 0.001 * d * (1 - 0.7 * t * t)
      // Match the front tangent, then ease around the corner into the
      // fender. A kink here would break the reflection across the lens.
      const shoulder = side(mix(-1.77, x, T.MathUtils.smoothstep(t, 0.48, 0.82)), h)
      const reach = shoulder - 0.82 + 0.001 * d * (1 - 0.72 * t)
      const z = 0.82 + reach * (1 - Math.max(0, 1 - (0.33 * t) / (2 * reach)) ** 2)
      return [x, h, sign * z]
    }
    // One continuous grid per face keeps the reflected strip lights smooth
    // across the bend. Separate faces preserve the sharp lens bevels.
    function band(mat, rows, depth, lo = 0, hi = 1, steps = 1) {
      const sections = subdivide(rows, 10)
      return grid(mat, sections.length - 1, steps, (a, b) => {
        const [u, low, high] = sections[Math.round(a * (sections.length - 1))]
        const v = mix(lo, hi, b)
        return point(u, mix(low, high, v), typeof depth === 'function' ? depth(u, v) : depth)
      })
    }
    const edge = (mat, rows, from, to) => {
      const sections = subdivide(rows, 10)
      for (const k of [1, 2]) {
        const line = (d) => sections.map((r) => point(r[0], r[k], d))
        strip(mat, line(from), line(to))
      }
    }
    // Seal, recessed black bowl and wrap-around polycarbonate cover.
    const bezel = housing.map(([u, y, h]) => [u, y + (h - y) * 0.052, h - (h - y) * 0.055])
    band(m.gloss, housing, 26, 0, 1, 12)
    edge(m.gloss, housing, -1, 26)
    band(shroud, bezel, 28, 0, 1, 12)
    band(m.gunmetal, bezel, 29, 0.018, 0.034)
    band(pewter, bezel, 29, 0.963, 0.983)
    band(m.gloss, housing, 44, 0.933, 1)
    band(m.gunmetal, housing, 44.5, 0.937, 0.946)
    band(
      clear,
      housing,
      (u, v) => 45 + Math.sin(Math.PI * v) * (6 + 18 * Math.exp(-(((u - 754) / 108) ** 2))),
      0,
      1,
      14,
    )
    edge(m.gloss, housing, 26, 45)
    for (const [u, low, high] of [housing[0], housing.at(-1)])
      grid(m.gloss, 1, 1, (a, b) => point(u, mix(low, high, b), mix(-1, 45, a)))
    band(m.gloss, bezel, 44, 0, 0.047)
    // Lower inner chamber: a clear fluted strip over four inclined vanes.
    const returnLens = [
      [514, 903, 907],
      [532, 889, 910],
      [653, 911, 928],
      [667, 925, 929],
    ]
    band(pewter, returnLens, 32)
    band(chrome, returnLens, 36, 0.06, 0.16)
    band(chrome, returnLens, 36, 0.86, 0.95)
    // The turn lamp shines through the fluted chamber below the white DRL.
    band(m.turn[sign], returnLens, 38, 0.045, 0.96)
    m.turn[sign].userData.emitters.push(point(561, 904, 54), point(621, 914, 54))
    for (let j = 0; j < 36; j++) {
      const u = 530 + j * 3.39,
        y = 891 + (u - 530) * 0.17
      strip(
        j % 3 === 1 ? m.mirror : chrome,
        [point(u, y, 33), point(u + 2, y + 12, 33)],
        [point(u + 1.8, y + 0.25, 36), point(u + 3.8, y + 12.25, 36)],
      )
      strip(
        pewter,
        [point(u + 1.8, y + 0.25, 36), point(u + 3.8, y + 12.25, 36)],
        [point(u + 3.32, y + 0.46, 33), point(u + 5.32, y + 12.46, 33)],
      )
    }
    for (let i = 0; i < 4; i++) {
      const a = 535 + i * 10,
        b = 662 + i * 12,
        y = 880 - i * 10.8
      const rail = [
        [a, y + 2, y + 8],
        [b - 7, y + 28, y + 34],
        [b, y + 30, y + 33],
      ]
      band(pewter, rail, 32)
      band(satin, rail, (_, v) => 34 + 4 * v, 0.2, 0.8)
      band(m.mirror, rail, (_, v) => 37 - (v - 0.8) * 25, 0.8, 1)
    }
    const bezelStrip = [
      [436, 960, 965],
      [452, 943, 957],
      [507, 893, 905],
      [523, 882, 894],
    ]
    band(pewter, bezelStrip, 36)
    for (let j = 0; j < 17; j++) {
      const u = 448 + 4 * j,
        y = 952 - 3.63 * j
      strip(
        chrome,
        [point(u, y, 37), point(u + 6, y + 1, 37)],
        [point(u + 3, y - 3, 39), point(u + 9, y - 2, 38)],
      )
    }

    // A single round projector under the upper light guides. The reflector
    // follows the lamp, but the glass looks forward instead of wrapping around.
    const centre = 755,
      height = 915
    const axis = point(centre, height, 45)
    optical.userData.pupils.push([axis[0] - 0.016, axis[1], axis[2]])
    function polar(t, r, d) {
      const a = t * Math.PI * 2,
        du = r * Math.cos(a),
        dy = r * Math.sin(a)
      return [axis[0] + 0.001 * (0.15 * du - d), axis[1] + 0.001 * dy, axis[2] + 0.001 * du * sign]
    }
    const ring = (mat, r1, d1, r2, d2, n = 48) =>
      strip(
        mat,
        samples(n, (t) => polar(t, r1, d1)),
        samples(n, (t) => polar(t, r2, d2)),
      )
    const well = [
      [649, 923, 926],
      [696, 877, 935],
      [708, 872, 937],
      [771, 886, 946],
      [790, 894, 949],
      [827, 949, 954],
    ]
    band(pewter, well, 30)
    band(shroud, well, 31, 0.06, 0.995)
    band(pewter, well, 32, 0.025, 0.105)
    band(chrome, well, 33, 0.005, 0.035)
    // The lamp's stamped reflector is split into inclined facets, leaving
    // a dark recess around the projector. Each facet returns a different
    // strip of the environment as the lamp turns past the camera.
    const rim = [
      [658, 923],
      [690, 889],
      [708, 875],
      [737, 882],
      [764, 889],
      [780, 893],
      [791, 901],
      [811, 931],
      [824, 949],
    ]
    const guide = [
      [681, 929],
      [708, 935],
      [733, 939],
      [754, 942],
      [783, 946],
      [822, 953],
    ]
    for (const [path, top] of [
      [rim, false],
      [guide, true],
    ]) {
      for (let i = 1; i < path.length; i++) {
        const [u, y] = path[i - 1],
          [v, h] = path[i]
        const count = Math.ceil(Math.hypot(v - u, h - y) / 10)
        const ridge = (t, f, d) => {
          const x = mix(u, v, t),
            level = mix(y, h, t)
          return point(mix(x, centre, f), mix(level, height, f), d)
        }
        for (let j = 0; j < count; j++) {
          const a = j / count,
            b = (j + 1) / count
          const peak = (a + b) * 0.5
          const glint = top ? 0.12 : 0.22
          const p = [
            ridge(a, 0, 37),
            ridge(b, 0, 37),
            ridge(b, glint, 32),
            ridge(a, glint, 32),
            ridge(peak, glint * 0.52, 36 + (i % 2)),
          ]
          kit.mesh(top ? m.gunmetal : pewter, p, [0, 1, 4, 2, 3, 4])
          kit.mesh((i + j) % 3 ? m.mirror : chrome, p, [1, 2, 4])
          kit.mesh(top ? shroud : m.mirror, p, [0, 4, 3])
          strip(m.gloss, [p[3], p[2]], [ridge(a, 0.93, 36), ridge(b, 0.93, 36)])
        }
      }
    }
    ring(m.black, 31.5, -24, 31.5, -6)
    ring(shroud, 31.5, -6, 30, -1)
    ring(pewter, 30, -1, 29.2, 1.5)
    ring(chrome, 29.2, 1.5, 28.3, 1.7)
    ring(m.black, 28.3, 1.7, 27, 4.2)
    ring(chrome, 27, 4.2, 26.4, 4.5)
    ring(shroud, 26.4, 4.5, 25.1, 4.3)
    ring(pewter, 25.1, 4.3, 24, 3.5)
    const coords = []
    const dome = grid(optical, 52, 12, (t, v) => {
      const r = Math.max(0.0001, v)
      coords.push(r * Math.cos(t * 2 * Math.PI), r * Math.sin(t * 2 * Math.PI))
      return polar(t, r * 24.1, 3.5 + 9.7 * (1 - r * r))
    })
    dome.geometry.setAttribute('disc', new T.Float32BufferAttribute(coords, 2))

    // Upper guide with a stepped cutout, then the folded DRL below. The
    // small diagonal prisms above the light pipe scatter the running lights.
    for (const bar of [upper, signature]) {
      const lower = bar === signature
      band(m.gloss, bar, 39)
      edge(m.gloss, bar, 28, 39)
      band(chrome, bar, 40, 0.025, 0.146)
      band(satin, bar, 40, 0.87, 0.99)
      const lo = 0.12,
        hi = lower ? 0.715 : 0.874
      band(led, bar, (_, v) => 42 + 1.55 * Math.sin(((v - lo) / (hi - lo)) * Math.PI), lo, hi, 4)
      const guide = subdivide(bar, 4)
      led.userData.paths.push(guide.map(([u, l, h]) => point(u, mix(l, h, (lo + hi) / 2), 48)))
      if (lower) {
        band(diffuser, bar, 41, hi, 0.887)
        const teeth = subdivide(bar, 5.4)
        const prism = (j, k, depth) => {
          const [u, l, h] = teeth[j]
          return point(u + k * Math.min(4, (h - l) * 0.13), mix(l, h, mix(hi, 0.89, k)), depth)
        }
        for (let j = 1; j < teeth.length; j++) {
          const l = prism(j - 1, 0, 41.1),
            r = prism(j, 0, 41.1)
          const a = prism(j - 1, 1, 41.5),
            b = prism(j, 1, 41.5)
          const tip = prism(j, 0.42, 43.1)
          kit.mesh(chrome, [l, r, tip, a], [0, 1, 2, 0, 2, 3])
          kit.mesh(diffuser, [a, tip, b], [0, 1, 2])
        }
      }
    }
    // The gloss-black side shield rolls under the white outer tip.
    const shield = [
      [794, 890, 892],
      [833, 901, 952],
      [885, 919, 960],
      [917, 931, 963],
      [981, 1013, 1017],
    ]
    band(m.gloss, shield, (_, v) => 31 + 6 * Math.sin(v * Math.PI), 0, 1, 7)
    const channel = [
      [787, 894, 896],
      [796, 901, 914],
      [826, 946, 954],
      [835, 954, 955],
    ]
    band(pewter, channel, 36)
    band(satin, channel, 38, 0.5, 0.94)
    band(m.gunmetal, shield, 35, 0.025, 0.047)
    band(pewter, shield, 37, 0.84, 0.865)
    const divider = [
      [916, 931, 937],
      [939, 943, 977],
      [970, 998, 1017],
      [992, 1019, 1023],
    ]
    band(m.black, divider, 34)
    band(m.gunmetal, divider, 36, 0.7, 0.79)
    // Clear wedge ahead of the amber marker, separated by a bright upright.
    const returnEdge = [
      [904, 965, 968],
      [928, 969, 1005],
      [943, 985, 1017],
      [957, 1014, 1018],
    ]
    band(pewter, returnEdge, 37)
    band(m.smoke, returnEdge, 38, 0.08, 0.94)
    band(chrome, divider, 38, 0.8, 0.875)
    // Amber corner reflector in a dark socket. Alternating triangular facets
    // return small highlights as the car turns instead of a solid orange patch.
    const marker = [
      [945, 941, 942],
      [954, 946, 962],
      [986, 964, 1011],
      [994, 968, 1021],
      [1045, 996, 1028],
      [1091, 1028, 1031],
    ]
    edge(m.black, marker, 30, 38)
    band(pewter, marker, 32)
    band(chrome, marker, 36, 0.006, 0.053)
    band(satin, marker, 36, 0.933, 0.982)
    band(amber, marker, 33, 0.08, 0.91)
    const cells = subdivide(marker, 5)
    for (let j = 1; j < cells.length; j++) {
      const p = (i, t, d) => {
        const [x, a, b] = cells[i]
        return point(x, mix(a, b, 0.1 + 0.79 * t), d)
      }
      for (let k = 0; k < 6; k++) {
        const a = k / 6,
          b = (k + 1) / 6
        const base = [p(j - 1, a, 34), p(j, a, 34), p(j, b, 34), p(j - 1, b, 34)]
        const tip = base[0].map((v, i) => (v + base[2][i]) / 2)
        tip[2] += sign * 0.0017
        kit.mesh(amber, [...base, tip], [0, 1, 4, 2, 3, 4])
        kit.mesh((k + j) % 3 ? m.amber : amber, [...base, tip], [1, 2, 4, 3, 0, 4])
      }
    }
  }
}
