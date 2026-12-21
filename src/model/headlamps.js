import * as T from 'three'
import { mix, samples } from './parts.js'

// Component offsets are in metres, measured along the optical axis and
// away from the nose. Both sides share a parts list, mirrored at the grille.
// Every facet in a moulded part travels together, including the amber prisms.
const lampParts = {
  lampHarness: ['Sealed lamp connector and pigtail', -0.51, 1.25, 0.52],
  lampAdjuster: ['Beam adjuster and vent caps', -0.7, 1.13, 0.58],
  lampHousing: ['Moulded headlamp housing', -0.81, 1.13, 0.58],
  lampThermal: ['Finned LED heat sink', -1.04, 1.13, 0.58],
  lampDriver: ['LED carrier board', -1.14, 1.13, 0.58],
  lampReflector: ['Faceted projector reflector', -1.22, 1.13, 0.58],
  lampProjector: ['Bi-LED projector barrel', -1.32, 1.13, 0.58],
  lampOptic: ['Aspherical projector lens', -1.43, 1.13, 0.58],
  lampRing: ['Projector retaining ring', -1.51, 1.13, 0.58],
  lampTurn: ['Turn signal prism and reflector', -1.23, 0.94, 0.48],
  lampUpper: ['Upper LED accent guide', -1.26, 1.34, 0.58],
  lampGuide: ['Daytime running light guide', -1.42, 1.25, 0.58],
  lampMarker: ['Amber side reflector', -1.43, 1.13, 0.73],
  lampBezel: ['Headlamp bezel and side shroud', -1.64, 0.975, 0.67],
  lampSeal: ['Perimeter lens seal', -1.86, 0.943, 0.71],
  lampCover: ['Clear wraparound lens', -2.13, 0.925, 0.74],
}

export function headlampMotion(assembly, s) {
  if (!Object.hasOwn(lampParts, assembly)) return null
  const [name, x, y, z] = lampParts[assembly]
  return { section: s > 0 ? 'lampLeft' : 'lampRight', name, offset: [x, y, s * z] }
}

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

// Flatten the back of the bowl where the adjusters, breathers and cable
// glands seat. The outer return sweeps back up the fender. All dimensions
// here approximate the moulding, not production tooling.
function lampBack(kit, point, sign, finish) {
  const { m, grid, strip, box, line } = kit
  const sections = subdivide(housing, 12)
  const backX = (z) => -1.956 + Math.max(0, z - 730) * 0.00047
  const local = (z, y, d = 0) => [backX(z) + d * 0.001, y * 0.001, sign * z * 0.001]
  const rear = (u, t) => {
    const [s, lo, hi] = sections[Math.round(u * (sections.length - 1))]
    const lip = point(s, mix(lo, hi, t), -1)
    const z = 1000 * Math.abs(lip[2])
    const shoulder = T.MathUtils.smoothstep(s, 800, 1150)
    const innerZ = mix(680, z, 0.9 - 0.34 * shoulder)
    const y = mix(960, lip[1] * 1000, 0.9) - 26 * (1 - t) - 8 * shoulder
    const a = local(innerZ, y)
    a[0] = Math.max(a[0], lip[0] + 0.012)
    return [lip, a]
  }
  const n = sections.length - 1
  grid(m.dark, n, 4, (u, v) => rear(u, v)[1])
  // The angled sides, collar, and lip give the assembly actual depth when
  // the clear cover separates. The inboard corners have two returns.
  for (const level of [0, 1]) {
    const rail = (d) =>
      samples(n, (u) => {
        const [lip, p] = rear(u, level)
        return p.map((v, i) => mix(lip[i], v, d))
      })
    strip(m.black, rail(0), rail(0.17))
    strip(m.dark, rail(0.17), rail(1))
    line(m.black, rail(0.88), 0.0025)
  }
  for (const side of [0, 1]) {
    const [a, b] = rear(side, 0)
    const [c, d] = rear(side, 1)
    strip(m.black, [a, b], [c, d])
  }
  const block = (mat, z, y, d, w, h, depth) =>
    box(mat, local(z, y, d), [depth / 1000, h / 1000, w / 1000], 0)
  const collar = (mat, z, y, d, r, length, bore, count = 20) => {
    const circle = (radius, dx) =>
      samples(count, (t) => {
        const a = t * 2 * Math.PI
        return [
          backX(z) + (d + dx) / 1000,
          (y + Math.cos(a) * radius) / 1000,
          (sign * (z + Math.sin(a) * radius)) / 1000,
        ]
      })
    strip(mat, circle(r, 0), circle(r, length))
    strip(mat, circle(r, length), circle(bore, length))
    strip(mat, circle(bore, length), circle(bore, 0))
  }
  for (const [z, y, r] of [
    [543, 945, 15],
    [602, 948, 12],
    [619, 902, 13],
    [679, 917, 13],
    [715, 962, 12],
    [730, 883, 14],
    [794, 949, 17],
  ]) {
    collar(m.black, z, y, -9, r, 22, r - 3)
    collar(m.dark, z, y, 0, r - 3, 8, 1)
  }
  for (const [z, y, angle] of [
    [566, 935, 0.5],
    [654, 916, -0.34],
    [714, 931, 0.1],
    [778, 941, -0.53],
  ]) {
    block(m.black, z, y, 3, 2.6, 82, 12).rotation.x = sign * angle
  }
  for (const [z, y] of [
    [510, 959],
    [583, 882],
    [691, 851],
    [796, 914],
  ]) {
    block(m.black, z, y, 1, 18, 13, 16)
    collar(m.black, z, y, 7, 7.4, 5, 3, 12)
    collar(m.gunmetal, z, y, 12, 5.5, 2, 2.4, 6)
  }
  // The mounting ears are moulded into the upper and lower flanges.
  // Lower tabs project below the body of the lamp.
  for (const [z, y, direction] of [
    [557, 977, 1],
    [653, 986, 1],
    [756, 996, 1],
    [668, 837, -1],
    [764, 870, -1],
  ]) {
    const center = y + direction * 6
    collar(m.dark, z, center, -8, 9, 14, 4, 16)
    collar(m.gunmetal, z, center, 6, 5.7, 1.8, 3.8, 16)
    for (const side of [-1, 1]) block(m.dark, z + 6.6 * side, y - direction * 5, -2, 4.6, 18, 13)
  }
  // Twin aiming screws with fluted collars and inset sockets.
  for (const [z, y] of [
    [588, 958],
    [690, 964],
  ]) {
    collar(m.black, z, y, -4, 14, 19, 9)
    block(m.black, z, y + 11, -1, 6, 24, 17)
  }
  finish('lampHousing')
  for (const [z, y] of [
    [588, 958],
    [690, 964],
  ]) {
    collar(m.gunmetal, z, y, 0, 5, 19, 1, 10)
    collar(m.metal, z, y, 16, 10.5, 4, 4)
    collar(m.chrome, z, y, 20, 5, 3, 2.7, 6)
    for (let i = 0; i < 12; i++) {
      const a = (2 * Math.PI * i) / 12
      block(m.metal, z + 10 * Math.sin(a), y + 10 * Math.cos(a), 18, 1.7, 2.8, 4).rotation.x =
        sign * a
    }
  }
  for (const [z, y] of [
    [619, 902],
    [715, 962],
    [679, 917],
  ]) {
    collar(m.black, z, y, 11, 12, 7, 9)
    collar(m.dark, z, y, 14, 9, 2, 1.5)
  }
  finish('lampAdjuster')
  block(m.black, 629, 866, 8, 42, 24, 24)
  block(m.dark, 629, 867, 24, 37, 21, 12)
  block(m.gunmetal, 629, 879, 20, 12, 6, 17)
  block(m.black, 629, 866, 32, 30, 16, 6)
  for (const s of [-1, 1]) {
    line(
      s < 0 ? m.black : m.seam,
      [
        local(629 + s * 5, 865, 30),
        local(629 + s * 5, 865, 47),
        local(620 + s * 4, 859, 62),
        local(597 + s * 4, 857, 61),
        local(572 + s * 4, 871, 56),
        local(561 + s * 4, 902, 40),
        local(545 + s * 4, 913, 28),
      ],
      0.0034,
    )
  }
  block(m.dark, 545, 913, 20, 26, 19, 21)
  block(m.black, 545, 914, 11, 22, 14, 5)
  finish('lampHarness')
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
      #include <morphtarget_pars_vertex>
      attribute vec2 disc;
      varying vec3 eye, n;
      varying vec2 p;
      void main() {
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 view = modelViewMatrix * vec4(transformed,1.);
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
        glass+=vec3(.36,.51,.67)*fresnel;
        glass+=vec3(.39,.28,.106)*spot(q,vec2(.17,-.64),vec2(.48,.063));
        glass*=.72;
        // Black iris and the rim of the aspherical inner condenser.
        float inner = length(q-vec2(-.06,.03));
        glass*=.62+.38*smoothstep(.51,.62,inner);
        glass+=vec3(.13,.20,.28)*exp(-abs(inner-.59)*72.);
        glass+=vec3(2.,2.2,2.3)*spot(h,vec2(-.31,.29),vec2(.054,.034));
        glass+=mix(vec3(.097,.31,.68),vec3(.26,.13,.36),.5+.5*p.y)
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
  const chrome = trim(0xd6d9e2, 0.84, 0.125, 1.3)
  const pewter = trim(0x788592, 0.84, 0.19, 1.4)
  const shroud = trim(0x111622, 0.42, 0.23, 0.82)
  const optical = projectorMaterial()
  const clear = trim(0x8799a3, 0.33, 0.083, 1.74)
  clear.name = 'pearl-lens-cover'
  clear.transparent = true
  clear.opacity = 0.154
  clear.depthWrite = false
  clear.forceSinglePass = true
  const amber = trim(0x82330b, 0.4, 0.2)
  const satin = trim(0x8d98a5, 0.48, 0.29, 1.2)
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
      const lift =
        19 * T.MathUtils.clamp((820 - u) / 218, 0, 1) * T.MathUtils.clamp((976 - y) / 151, 0, 1)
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
    let next = kit.body.children.length
    const finish = (assembly) => {
      while (next < kit.body.children.length) kit.body.children[next++].userData.assembly = assembly
    }
    lampBack(kit, point, sign, finish)
    // Seal, recessed black bowl and wrap-around polycarbonate cover.
    const bezel = housing.map(([u, y, h]) => [u, y + (h - y) * 0.052, h - (h - y) * 0.055])
    band(m.gloss, housing, 26, 0, 1, 12)
    edge(m.gloss, housing, -1, 26)
    band(shroud, bezel, 28, 0, 1, 12)
    band(m.gunmetal, bezel, 29, 0.018, 0.034)
    band(pewter, bezel, 29, 0.963, 0.983)
    finish('lampHousing')
    band(m.gloss, housing, 44, 0.933, 1)
    band(m.gunmetal, housing, 44.5, 0.937, 0.946)
    finish('lampBezel')
    band(
      clear,
      housing,
      (u, v) => 45 + Math.sin(Math.PI * v) * (6 + 18 * Math.exp(-(((u - 754) / 108) ** 2))),
      0,
      1,
      14,
    )
    // Injection seam, polished bevel and return on the polycarbonate.
    edge(clear, housing, 31, 45)
    band(clear, housing, 41.2, 0.012, 0.036)
    band(clear, housing, 41.2, 0.965, 0.988)
    band(pewter, housing, 45.15, 0, 0.012)
    band(pewter, housing, 45.15, 0.988, 1)
    for (const [u, y, dir] of [
      [511, 985, 1],
      [654, 998, 1],
      [777, 1012, 1],
      [583, 827, -1],
      [721, 859, -1],
    ]) {
      // Clear retaining tangs hook the lip into the elastomer channel.
      const tangent = (d, h) => [
        point(u - 6, y + (h - 6.5) * dir, d),
        point(u + 6, y + (h - 6.5) * dir, d),
      ]
      strip(clear, tangent(44, 0), tangent(42, 3.2))
      strip(clear, tangent(42, 3.2), tangent(28, 3.2))
      strip(m.mirror, tangent(28, 3.2), tangent(26, 0.1))
    }
    finish('lampCover')
    edge(m.black, housing, 26, 33.6)
    for (const [u, low, high] of [housing[0], housing.at(-1)])
      grid(m.gloss, 1, 1, (a, b) => point(u, mix(low, high, b), mix(-1, 45, a)))
    band(m.gloss, bezel, 33.4, 0, 0.025)
    band(m.black, housing, 33.5, 0.966, 1)
    edge(m.black, bezel, 31, 33)
    finish('lampSeal')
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
      edge(m.gunmetal, rail, 28, 32)
      band(m.gunmetal, rail, 28)
      band(pewter, rail, 32)
      band(satin, rail, (_, v) => 34 + 4 * v, 0.2, 0.8)
      band(m.mirror, rail, (_, v) => 37 - (v - 0.8) * 25, 0.8, 1)
    }
    // The lower blades clip into the clear turn-signal cage.
    const carrier = [
      [518, 903, 905],
      [540, 871, 902],
      [569, 843, 913],
      [658, 867, 926],
      [702, 878, 880],
    ]
    band(shroud, carrier, 27)
    edge(m.gunmetal, carrier, 24, 27)
    finish('lampTurn')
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

    finish('lampBezel')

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
          const glint = top ? 0.115 : 0.125
          const p = [
            ridge(a, 0, 37),
            ridge(b, 0, 37),
            ridge(b, glint, 32),
            ridge(a, glint, 32),
            ridge(peak, glint * 0.52, 36 + (i % 2)),
          ]
          kit.mesh(top ? m.gunmetal : pewter, p, [0, 1, 4, 2, 3, 4])
          kit.mesh((i + j) % 3 ? pewter : m.mirror, p, [1, 2, 4])
          kit.mesh(top ? shroud : m.mirror, p, [0, 4, 3])
          strip(m.gloss, [p[3], p[2]], [ridge(a, 0.93, 36), ridge(b, 0.93, 36)])
        }
      }
    }
    finish('lampReflector')
    // Finned aluminium core and metal-backed emitter board behind the
    // projector. Attach the locating pins to the plate, not to the lens.
    const pack = (mat, d, h, z, length, height, width) =>
      kit.box(
        mat,
        [axis[0] - d / 1000, axis[1] + h / 1000, axis[2] + (sign * z) / 1000],
        [length / 1000, height / 1000, width / 1000],
        0,
      )
    pack(pewter, -57, 0, 0, 6, 57, 67)
    for (let j = -5; j <= 5; j++)
      pack(m.mirror, -71, 0, j * 6, 22, 55 - Math.max(0, Math.abs(j) - 3) * 6, 1.75)
    for (const side of [-1, 1]) {
      pack(m.gunmetal, -64, side * 25, 0, 14, 2.8, 67)
      pack(m.metal, -53, 0, side * 29, 12, 3, 3)
    }
    finish('lampThermal')
    pack(m.gunmetal, -52, 0, 0, 3, 44, 52)
    pack(m.metal, -50, 0, 0, 1.3, 37, 45)
    pack(m.black, -48, 0, 0, 3.2, 20, 26)
    for (let i = -1; i <= 1; i++)
      for (const side of [-1, 1]) {
        pack(m.amber, -46, side * 4.2, i * 7, 1.3, 6.2, 5.8)
        pack(m.metal, -45, side * 4.2, i * 7, 1, 3.6, 3.2)
      }
    pack(m.black, -46, -17.5, 0, 9, 6, 19)
    for (const z of [-6, -2, 2, 6]) pack(m.metal, -41, -17.5, z, 1.7, 3, 1.8)
    for (const side of [-1, 1]) {
      pack(pewter, -46, 0, side * 20, 6, 15, 4)
      pack(m.dark, -48, 14, side * 9, 4, 5, 14)
    }
    finish('lampDriver')
    // Stepped inner reflector. The rabbets and front lip remain joined
    // when the lens and its compression ring are drawn forward.
    ring(m.gunmetal, 14, -43, 24, -38)
    ring(pewter, 24, -38, 31.5, -26)
    ring(shroud, 31.5, -26, 31.5, -6)
    ring(pewter, 31.5, -6, 28.7, -5)
    ring(m.black, 28.7, -5, 27.1, -9)
    ring(m.mirror, 27.1, -9, 21.7, -33)
    ring(pewter, 21.7, -33, 14, -43)
    for (const d of [-22, -18, -14, -10]) {
      ring(m.gunmetal, 31.5, d - 1.1, 32.9, d)
      ring(m.black, 32.9, d, 31.5, d + 1.1)
    }
    for (const side of [-1, 1]) {
      pack(m.dark, -22, -2, side * 34, 14, 14, 10)
      pack(m.gunmetal, -16, -2, side * 34, 5, 6, 6)
    }
    finish('lampProjector')
    ring(m.black, 31.5, -6, 27, -6)
    ring(m.black, 27, -6, 24, 3.5)
    ring(shroud, 31.5, -6, 30, -1)
    ring(m.gunmetal, 30, -1, 29.2, 1.5)
    ring(m.gunmetal, 29.2, 1.5, 28.3, 1.7)
    ring(m.black, 28.3, 1.7, 27, 4.2)
    ring(chrome, 27, 4.2, 26.4, 4.5)
    ring(shroud, 26.4, 4.5, 25.1, 4.3)
    ring(pewter, 25.1, 4.3, 24, 3.5)
    finish('lampRing')
    const coords = []
    const dome = grid(optical, 52, 12, (t, v) => {
      const r = Math.max(0.0001, v)
      coords.push(r * Math.cos(t * 2 * Math.PI), r * Math.sin(t * 2 * Math.PI))
      return polar(t, r * 24.1, 3.5 + 9.7 * (1 - r * r))
    })
    dome.geometry.setAttribute('disc', new T.Float32BufferAttribute(coords, 2))

    ring(m.smoke, 24, 3.5, 24, -3)
    ring(shroud, 24, -3, 0.001, -3)
    finish('lampOptic')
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
      finish(lower ? 'lampGuide' : 'lampUpper')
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
    // Continuous inner black frame around the upper and lower apertures.
    band(m.gloss, housing, 39.5, 0.016, 0.048)
    edge(m.gloss, housing, 34.1, 39.5)
    band(pewter, housing, 39.6, 0.042, 0.05)
    const ribs = [
      [820, 929],
      [846, 933],
      [872, 938],
      [898, 943],
    ]
    for (const [u, y] of ribs) {
      const rib = [
        [u, y - 8, y - 6],
        [u + 16, y + 10, y + 13],
      ]
      band(m.gunmetal, rib, 38)
      edge(m.gloss, rib, 35, 38)
    }
    finish('lampBezel')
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
    band(m.black, marker, 30)
    finish('lampMarker')
  }
}
