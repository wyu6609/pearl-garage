import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { casting, installation, stage } from './trailRoof.js'

// The top row in nose.js has 122 mm pitch. Skip the two cells behind the
// Toyota badge. The 43 mm raised lip follows the 1:5 rake and plan-view bow.
const seats = [-0.305, -0.183, 0.183, 0.305]
const bow = (z) => 0.164 * (Math.abs(z) / 0.82) ** 3.6
const lip = (z) => -2.177 - 0.011 - 0.043 + bow(z)
const aim = (z) => new T.Euler(0, Math.atan(3.6 * bow(z) / z), -Math.atan(0.2))
const rubber = 0x101115, graphite = 0x282b2f

// A common loom behind the radiator grille dips under the badge radar.
// Each branch terminates at the back of a lamp in a sealed two-pin plug.
function harness({ add, box, pin, part }) {
  part('Grille light harness', -1.77, 0.95, 0)
  const cable = (color, radius, path) => {
    const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)))
    add(color, new T.TubeGeometry(curve, 15, radius, 6))
  }
  cable(rubber, 3.5, [
    [-2154, 826, -305], [-2161, 817, -183], [-2164, 810, 0],
    [-2161, 817, 183], [-2154, 826, 305], [-2145, 845, 368],
  ])
  for (const z of seats) {
    const plug = new T.Vector3(41, 0, 0).applyEuler(aim(z))
    const x = 1000 * lip(z) + plug.x
    const h = 875 + plug.y
    const outer = Math.abs(z) > 0.2
    const w = z * 1000
    const k = w + plug.z
    const base = outer ? -2154 : -2161
    const y = outer ? 826 : 817
    cable(rubber, 2.6, [[x + 20, h, k], [base + 11, 862, w], [base + 9, 842, w], [base, y, w]])
    pin(graphite, base, y, w, 5.5, 15)
    box(graphite, x + 10, h, k, 18, 11, 15, 2)
    box(rubber, x + 15, h + 6, k, 12, 3, 7, 1)
    pin(rubber, x + 22, h, k, 4, 8, 'x')
    box(0xf3b829, x, h, k, 2, 9, 13, 1)
  }
  // Short red feed and black return disappear into the headlamp loom.
  for (const side of [-1, 1]) {
    const y = 845 + side * 3
    cable(side > 0 ? 0xc72e1a : rubber, 1.6, [
      [-2145, 845, 368], [-2137, y, 400], [-2120, y + 6, 423], [-2100, y + 6, 443],
    ])
  }
  box(rubber, -2101, 851, 443, 20, 17, 12, 2)
  box(0xa2261b, -2101, 860, 443, 9, 4, 10, 1)
}

function housing({ add, box, pin }) {
  // A shallow hexagonal gasket contacts the lip. The smaller body and its
  // two flexible snap tangs fit through the tapered web behind it.
  const rim = new T.Shape([
    [-49, 0], [-36, -13], [36, -13], [49, 0], [36, 13], [-36, 13],
  ].map(v => new T.Vector2(...v)))
  const flange = new T.ExtrudeGeometry(rim, {
    depth: 5, bevelThickness: 1, bevelSize: 1, bevelSegments: 2,
  })
  add(graphite, flange.rotateY(-Math.PI / 2), -1, 0, 0)
  box(rubber, 10, 0, 0, 21, 14, 57, 2)
  for (const s of [-1, 1]) {
    box(graphite, 11, 0, s * 33, 24, 8, 2)
    box(graphite, 21, 0, s * 35, 5, 8, 5, 1)
  }
  pin(rubber, 26, 0, 0, 4, 12, 'x')
  box(rubber, 36, 0, 0, 10, 11, 15, 2)
  box(0x08090b, -7, 0, 0, 6, 23, 71, 3)
}

function optics({ box }) {
  // Twelve SMD emitters under a fluted amber lens. Keep the edge seal
  // unlit so the individual optics remain distinct when switched on.
  box(0x9a4009, -10, 0, 0, 4, 18, 63, 2)
  for (let n = 0; n < 6; n++) {
    const z = (n - 2.5) * 9.5
    for (const y of [-3.45, 3.45]) box(0xffb334, -12.2, y, z, 0.7, 5.2, 7.4)
    if (n) box(0xe77710, -12.3, 0, z - 4.75, 1, 14, 0.9)
  }
}

// Draw four short horizontal glints in one depth-tested pass. They face
// the camera and fade away at grazing angles, even in the close-up shot.
function makeSpill() {
  const patches = seats.map(z => {
    const quad = new T.PlaneGeometry(1, 1)
    quad.attributes.position.array.fill(0)
    return quad.translate(lip(z) - 0.018, 0.878, z)
  })
  const glow = new T.Mesh(
    mergeGeometries(patches),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { power: { value: 0 } },
      vertexShader: `
        varying vec2 offset;
        varying float facing;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.);
          facing = smoothstep(.1, .88, dot(-normalMatrix[0], normalize(-p.xyz)));
          offset = uv - .5;
          p.xy += offset * vec2(.26, .18);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        varying vec2 offset;
        varying float facing;
        uniform float power;
        void main() {
          vec2 d = offset * offset;
          float halo = .48 * exp(-64. * d.x - 98. * d.y) + .23 * exp(-32. * d.x - 24. * d.y);
          float streak = .32 * exp(-20. * d.x - 1150. * d.y);
          gl_FragColor = vec4(1., .51, .035, power * facing * (halo + streak));
        }`,
    }),
  )
  for (const g of patches) g.dispose()
  glow.name = 'Amber grille spill'
  glow.layers.set(1)
  glow.renderOrder = 4
  return glow
}

export function makeGrilleLights() {
  const root = new T.Group()
  root.name = 'Grille lights'
  const loom = casting('Grille light harness', harness, 0.1, 'trailGrille')
  const origin = [-2.16, 0.84, 0]
  loom.geometry.translate(-origin[0], -origin[1], 0)
  const fitLoom = stage(root, loom, 0, 0.2, origin, [0.08, 0.055, 0])
  const glow = makeSpill()
  root.add(glow)
  const pods = seats.map((z, i) => {
    const side = z > 0 ? 'Left' : 'Right'
    const outside = Math.abs(z) > 0.2
    const name = side + (outside ? ' outer' : ' inner') + ' grille light'
    const out = Math.sign(z) * (outside ? 0.14 : 0.06)
    function piece(label, offset, build) {
      return casting(label, tools => {
        tools.part(label, offset, 0.95, out)
        build(tools)
      }, 0.18, 'trailGrille')
    }
    const shell = piece(name, -1.88, housing)
    const lens = piece(name + ' LED array', -1.98, optics)
    lens.material.roughness = 0.16
    lens.material.emissive.setHex(0xff8d03)
    shell.add(lens)
    shell.rotation.copy(aim(z))
    const snap = 0.35 + 0.16 * i
    const fit = stage(root, shell, snap - 0.24, snap, [lip(z), 0.875, z], [-0.24, 0.08, 0], [0, 0, -0.26])
    return { fit, lens }
  })
  return installation(root, (progress, lit) => {
    fitLoom(progress)
    const power = lit ? T.MathUtils.smoothstep(progress, 0.85, 0.97) : 0
    for (const { fit, lens } of pods) {
      fit(progress)
      lens.material.emissiveIntensity = 1.68 * power
    }
    glow.visible = power > 0
    glow.material.uniforms.power.value = power
  })
}
