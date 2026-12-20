import * as T from 'three'
import { mix, samples } from './parts'

// Local measurements in mm. Each section gives distance along the lamp,
// lower edge and upper edge. Continue around the fender past the 820 mm seam.
const housing = [
  [423, 955, 976],
  [461, 926, 981],
  [573, 825, 990],
  [588, 827, 991],
  [739, 855, 1006],
  [820, 874, 1019],
  [913, 902, 1030],
  [994, 934, 1035],
  [1040, 961, 1037],
  [1125, 1022, 1040],
  [1150, 1037, 1041],
]
const signature = [
  [459, 960, 965],
  [501, 929, 970],
  [520, 914, 955],
  [538, 916, 941],
  [701, 938, 963],
  [821, 954, 979],
  [879, 966, 990],
  [897, 971, 1008],
  [930, 1008, 1015],
]
const upper = [
  [551, 970, 976],
  [570, 953, 978],
  [649, 964, 988],
  [655, 971, 989],
  [695, 976, 994],
  [702, 970, 995],
  [803, 983, 1007],
  [812, 989, 1008],
  [824, 1006, 1009],
]

function subdivide(rows, spacing) {
  return rows.flatMap((row, i) => {
    if (!i) return [row]
    const last = rows[i - 1]
    const count = Math.ceil((row[0] - last[0]) / spacing)
    return Array.from({ length: count }, (_, j) => row.map((p, k) => mix(last[k], p, (j + 1) / count)))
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
        vec3 glass=mix(vec3(.004,.009,.023),vec3(.075,.155,.285),
                        smoothstep(.44,.98,radius));
        glass+=vec3(.29,.44,.61)*spot(q,vec2(.03,-.6),vec2(.63,.25));
        glass+=vec3(.095,.15,.27)*spot(q,vec2(.2,.35),vec2(.64,.28));
        glass+=vec3(.58,.73,1.)*spot(q,vec2(-.05,-.12),vec2(.45,.06));
        // Long strip lights glancing across the convex front surface.
        vec2 h=vec2(R.x,R.y-.12*R.x);
        glass+=vec3(2.,2.45,3.)*spot(h,vec2(-.28,.40),vec2(.71,.082));
        glass+=vec3(3.9,4.8,5.)*spot(h,vec2(.27,.63),vec2(.13,.115));
        glass+=vec3(.78,1.,1.3)*spot(h,vec2(.26,-.53),vec2(.32,.044));
        glass+=vec3(.6,.9,1.)*fresnel;
        glass+=mix(vec3(.12,.44,.85),vec3(.33,.14,.56),.5+.5*p.y)
             *exp(-abs(radius-.93)*49.);
        // One bi-LED projector per side. Lifting the cutoff illuminates
        // the rest of the optic while leaving the two accent rails alone.
        float high = step(1.5,beam);
        float aperture = 1.-smoothstep(.66,.985,radius);
        float cutoff = smoothstep(-.18,.1,p.y+.065*p.x);
        float mask = mix(.12+.88*cutoff,1.,high);
        glass += vec3(.71,.87,1.) * step(.5,beam) * aperture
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
  const clear = trim(0x374353, 0.17, 0.085, 1.45)
  clear.name = 'pearl-lens-cover'
  clear.transparent = true
  clear.opacity = 0.092
  clear.depthWrite = false
  clear.forceSinglePass = true
  const amber = trim(0x82330b, 0.4, 0.2)
  const led = trim(0xb9c4cf, 0.25, 0.195)
  led.name = 'pearl-drl'
  led.userData.paths = []
  const diffuser = trim(0x8592a2, 0.48, 0.22)
  diffuser.name = 'pearl-drl-prisms'

  for (const sign of [-1, 1]) {
    function point(u, y, d) {
      const h = y * 0.001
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
    band(
      clear,
      housing,
      (u, v) => 45 + Math.sin(Math.PI * v) * (6 + 18 * Math.exp(-(((u - 746) / 113) ** 2))),
      0,
      1,
      14,
    )
    edge(m.gloss, housing, 26, 45)
    for (const [u, low, high] of [housing[0], housing.at(-1)])
      grid(m.gloss, 1, 1, (a, b) => point(u, mix(low, high, b), mix(-1, 45, a)))
    band(m.gloss, bezel, 44, 0, 0.047)
    band(m.gloss, bezel, 44, 0.951, 1)
    // Lower inner chamber: a clear fluted strip over four inclined vanes.
    const returnLens = [
      [524, 904, 909],
      [538, 894, 911],
      [653, 910, 926],
      [668, 920, 927],
    ]
    band(pewter, returnLens, 32)
    band(chrome, returnLens, 36, 0.06, 0.16)
    band(chrome, returnLens, 36, 0.86, 0.95)
    for (let j = 0; j < 36; j++) {
      const u = 537 + j * 3.32,
        y = 896 + (u - 537) * 0.14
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
      const a = 542 + i * 9,
        b = 660 + i * 10,
        y = 885 - i * 8.3
      const rail = [
        [a, y + 1, y + 6],
        [b - 7, y + 17, y + 22],
        [b, y + 19, y + 21],
      ]
      band(pewter, rail, 32)
      band(chrome, rail, (_, v) => 34 + 4 * v, 0.2, 0.8)
      band(m.mirror, rail, (_, v) => 37 - (v - 0.8) * 25, 0.8, 1)
    }
    const bezelStrip = [
      [451, 949, 954],
      [468, 931, 941],
      [518, 886, 895],
      [531, 877, 884],
    ]
    band(pewter, bezelStrip, 36)
    for (let j = 0; j < 17; j++) {
      const u = 458 + 4 * j,
        y = 943 - 3.63 * j
      strip(
        chrome,
        [point(u, y, 37), point(u + 6, y + 1, 37)],
        [point(u + 3, y - 3, 39), point(u + 9, y - 2, 38)],
      )
    }

    // A single round projector under the upper light guides. The reflector
    // follows the lamp, but the glass looks forward instead of wrapping around.
    const centre = 739,
      height = 909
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
      [649, 923, 924],
      [690, 875, 933],
      [734, 868, 939],
      [786, 882, 946],
      [818, 941, 947],
    ]
    band(pewter, well, 30)
    band(shroud, well, 31, 0.06, 0.995)
    band(chrome, well, 32, 0.005, 0.031)
    const reflector = (t, w, h, d) => {
      const a = t * Math.PI * 2
      return point(centre + w * Math.cos(a), height + h * Math.sin(a), d)
    }
    for (let i = 0; i < 18; i++) {
      const t = 0.535 + (0.453 * i) / 18
      strip(
        i % 3 === 0 ? pewter : chrome,
        [reflector(t, 57, 33, 32), reflector(t + 0.022, 57, 33, 34)],
        [reflector(t, 32, 28, 37), reflector(t + 0.022, 32, 28, 36)],
      )
    }
    ring(m.black, 34, -23, 34, -3)
    ring(m.black, 34, -3, 32, 2)
    ring(pewter, 32, 2, 30.5, 4)
    ring(chrome, 30.5, 4, 29.4, 4.8)
    ring(shroud, 29.4, 4.8, 26.7, 4.5)
    ring(chrome, 26.7, 4.5, 25.5, 4)
    const coords = []
    const dome = grid(optical, 52, 12, (t, v) => {
      const r = Math.max(0.0001, v)
      coords.push(r * Math.cos(t * 2 * Math.PI), r * Math.sin(t * 2 * Math.PI))
      return polar(t, r * 25.6, 4 + 9.7 * (1 - r * r))
    })
    dome.geometry.setAttribute('disc', new T.Float32BufferAttribute(coords, 2))

    // Upper guide with a stepped cutout, then the folded DRL below. The
    // small diagonal prisms above the light pipe scatter the running lights.
    for (const bar of [upper, signature]) {
      const lower = bar === signature
      band(m.gloss, bar, 39)
      edge(m.gloss, bar, 28, 39)
      band(chrome, bar, 40, 0.025, 0.146)
      band(pewter, bar, 40, 0.87, 0.99)
      const lo = 0.15,
        hi = lower ? 0.684 : 0.898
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
      [799, 893, 896],
      [837, 900, 948],
      [885, 914, 963],
      [918, 927, 978],
      [963, 1006, 1011],
    ]
    band(m.gloss, shield, (_, v) => 31 + 6 * Math.sin(v * Math.PI), 0, 1, 7)
    band(m.gunmetal, shield, 35, 0.025, 0.047)
    band(pewter, shield, 37, 0.84, 0.865)
    const divider = [
      [918, 923, 926],
      [940, 931, 960],
      [976, 998, 1012],
      [997, 1017, 1021],
    ]
    band(m.black, divider, 34)
    band(m.gunmetal, divider, 36, 0.7, 0.79)
    // Amber corner reflector in a dark socket. Alternating triangular facets
    // return small highlights as the car turns instead of a solid orange patch.
    const marker = [
      [969, 935, 938],
      [990, 953, 988],
      [1018, 977, 1017],
      [1051, 1005, 1026],
      [1082, 1027, 1028],
    ]
    band(m.gloss, marker, 32)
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
