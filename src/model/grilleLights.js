import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { casting, installation } from './trailRoof.js'
import { front, grilleSeats } from './nose.js'
import { ease } from '../rack.js'
import { plugAt, snapAt } from '../grilleSequence.js'

const seats = [...grilleSeats.map(z => -z).reverse(), ...grilleSeats].map(z => z / 1000)
const bow = z => front(0.875, z) - front(0.875, 0)
const lip = z => front(0.875, z) - 0.011 - 0.043
const aim = z => new T.Euler(0, Math.atan(3.6 * bow(z) / z), -Math.atan(0.2))
const rubber = 0x15171d, graphite = 0x373d46, seal = 0xf9b21a
const loomOffset = [-1.68, 0.98, 0]

function piece(name, offset, build) {
  return casting(name, tools => {
    tools.part(name, ...offset)
    build(tools)
  }, 0.18, 'trailGrille')
}

// Form a single draw for all flexible leads. Update the rings in place so
// the cable jacket bends rather than stretching in diameter during mating.
// Each wire keeps the inspection displacement of the part it belongs to.
function wiring(root) {
  const leads = []
  const sections = 18, sides = 7
  const stride = (sections + 1) * sides
  const geometry = new T.BufferGeometry()
  const pieces = geometry.userData.pieces = []
  const colors = [], indices = []
  function lead(name, offset, color, radius) {
    const path = new T.CatmullRomCurve3(Array.from({ length: 5 }, () => new T.Vector3()))
    const tint = new T.Color(color)
    const start = leads.length * stride
    for (let i = 0; i <= sections; i++) {
      for (let j = 0; j < sides; j++) {
        colors.push(tint.r, tint.g, tint.b)
        if (i === sections) continue
        const a = start + i * sides + j, b = start + i * sides + (j + 1) % sides
        indices.push(a, b, a + sides, b, b + sides, a + sides)
      }
    }
    leads.push({ path, radius })
    pieces.push({ end: start + stride, until: indices.length,
      assembly: { section: 'trailGrille', name, offset } })
  }
  for (const z of seats) lead('Lamp pigtail', lampOffset(z), rubber, 2.7)
  for (const z of seats) lead('Sealed branch lead', loomOffset, 0x272b32, 3)
  lead('Grille light harness', loomOffset, rubber, 4.25)
  lead('Parking light return', loomOffset, 0x23272e, 1.95)
  lead('Parking light feed', loomOffset, 0xdf301f, 1.95)
  geometry.setIndex(indices)
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  for (const key of ['position', 'normal'])
    geometry.setAttribute(key, new T.BufferAttribute(new Float32Array(colors.length), 3).setUsage(T.DynamicDrawUsage))
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.53 }))
  mesh.name = 'Grille light harness'
  root.add(mesh)
  const { position, normal } = geometry.attributes
  const point = new T.Vector3(), previous = new T.Vector3(), tangent = new T.Vector3()
  const axis = new T.Vector3(), cross = new T.Vector3(), n = new T.Vector3()
  const angles = Array.from({ length: sides }, (_, j) => 2 * Math.PI * j / sides)
  function bend(index, points) {
    const { path, radius } = leads[index]
    if (!points) {
      position.array.fill(0, index * stride * 3, (index + 1) * stride * 3)
      return
    }
    points.forEach((p, i) => path.points[i].fromArray(p))
    path.getPoint(0, previous)
    axis.set(0, 1, 0)
    for (let i = 0; i <= sections; i++) {
      path.getPoint(i / sections, point)
      path.getPoint(Math.min(1, (i + 1) / sections), tangent).sub(previous).normalize()
      previous.copy(point)
      cross.crossVectors(tangent, axis).normalize()
      axis.crossVectors(cross, tangent)
      for (let j = 0; j < sides; j++) {
        n.copy(axis).multiplyScalar(Math.cos(angles[j])).addScaledVector(cross, Math.sin(angles[j]))
        const v = index * stride + i * sides + j
        position.setXYZ(v, (point.x + n.x * radius) / 1000, (point.y + n.y * radius) / 1000,
          (point.z + n.z * radius) / 1000)
        normal.setXYZ(v, n.x, n.y, n.z)
      }
    }
  }
  return {
    bend,
    finish() {
      position.needsUpdate = normal.needsUpdate = true
      mesh.geometry.computeBoundingSphere()
    },
  }
}

function lampOffset(z) {
  return [-1.88, 0.95, Math.sign(z) * (Math.abs(z) > 0.2 ? 0.14 : 0.06)]
}

function socket({ box, pin }) {
  box(graphite, -11, 0, 0, 22, 11, 16, 2)
  box(rubber, -6, 0, 0, 7, 12, 17, 1)
  box(rubber, -0.2, 0, 0, 1, 8, 12)
  for (const k of [-3, 3]) pin(0xe7b864, 1, 0, k, 1.2, 3, 'x')
  pin(rubber, -25, 0, 0, 4.4, 7, 'x')
}

function plug({ box, pin }) {
  box(graphite, 11, 0, 0, 20, 13, 18, 2)
  box(seal, 1, 0, 0, 2.5, 10, 15, 1)
  box(rubber, 13, 7, 0, 14, 3, 7, 1)
  box(0x868d96, 8, 9, 0, 13, 1.3, 4)
  for (const x of [4, 9, 14, 19]) box(rubber, x, 0, 0, 1.7, 12, 19, 0.7)
  pin(rubber, 24, 0, 0, 5, 8, 'x')
  for (const z of [-3, 3]) pin(seal, 27, 0, z, 2.4, 4, 'x')
}

function branches({ pin, box }) {
  for (const z of seats) {
    const w = z * 1000 + 50
    pin(graphite, 0, 0, w, 6.8, 24)
    for (const k of [-9, -6, 6, 9]) pin(rubber, 0, 0, w + k, 7.2, 1.5)
    box(rubber, 0, 6, w, 9, 13, 9, 2)
  }
  pin(graphite, 0, 0, 370, 5.7, 16)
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

// The narrow pigtails feed through the top row first. The larger Y-side
// connectors enter from above after the removable air guide is lifted.
export function makeGrilleLights(body) {
  const root = new T.Group()
  root.name = 'Grille lights'
  const cover = body?.getObjectByName('Grille sight shield')
  const clips = cover?.getObjectByName('Grille push clips')
  function expose(p) {
    if (!cover) return
    const lift = ease(p, 0.345, 0.401) * (1 - ease(p, 0.811, 0.855))
    cover.position.set(-0.26 * lift ** 3, 0.34 * lift, 0)
    cover.visible = lift < 1
    if (clips) {
      const pull = ease(p, 0.312, 0.346) * (1 - ease(p, 0.852, 0.877))
      clips.position.y = 0.085 * pull
      clips.visible = pull < 1
    }
  }
  const glow = makeSpill()
  const wires = wiring(root)
  const loom = piece('Y-harness junctions', loomOffset, branches)
  const taps = [-1, 1].map(sign => {
    const tap = piece(sign < 0 ? 'Parking light return tap' : 'Parking light feed tap',
      loomOffset, ({ box, pin }) => {
        box(sign < 0 ? 0x47515c : 0xac2419, 0, 0, 0, 18, 12, 8, 1.5)
        box(0x242932, 0, 6, 0, 11, 2, 6)
        pin(0xb1b7c0, 0, -6, 0, 2.5, 4, 'y')
      })
    root.add(tap)
    return tap
  })
  root.add(loom, glow)
  const pods = seats.map((z, i) => {
    const side = z > 0 ? 'Left' : 'Right'
    const name = side + (Math.abs(z) > 0.2 ? ' outer' : ' inner') + ' grille light'
    const offset = lampOffset(z)
    const shell = piece(name, offset, housing)
    const lens = piece(name + ' LED array', [offset[0] - 0.1, ...offset.slice(1)], optics)
    lens.material.roughness = 0.16
    lens.material.emissive.setHex(0xff8d03)
    shell.add(lens)
    shell.rotation.copy(aim(z))
    const receptacle = piece(name + ' socket', offset, socket)
    const coupler = piece(name + ' plug', loomOffset, plug)
    root.add(shell, receptacle, coupler)
    const snap = snapAt(i), mate = plugAt(i)
    const outlet = new T.Vector3(30, 0, 0).applyEuler(aim(z))
    return (p, power, height) => {
      const slide = ease(p, snap - 0.095, snap)
      shell.visible = receptacle.visible = slide > 0
      const x = lip(z) * 1000 - 267 * (1 - slide), w = z * 1000
      shell.position.set(x / 1000, 0.875, z)
      lens.material.emissiveIntensity = 1.68 * power
      const seat = x + 89
      receptacle.position.set(seat / 1000, 0.875, z)
      wires.bend(i, slide && [
        [x + outlet.x, 875 + outlet.y, w + outlet.z], [x + 39, 871, w],
        [x + 50, 873, w], [x + 62, 875, w], [seat - 26, 875, w],
      ])
      // Lower the socket bodies through the 50 mm gap in front of the
      // upper tie bar before sliding them home along the lamp axis.
      const plugX = T.MathUtils.lerp(-2129, lip(z) * 1000 + 89, ease(p, mate - 0.056, mate))
      coupler.visible = loom.visible
      coupler.position.set(plugX / 1000, (875 + height) / 1000, z)
      wires.bend(i + 4, loom.visible && [
        [plugX + 27, 875 + height, w], [plugX + 28, 874 + height, w + 6],
        [-2104, 866 + height, w + 25], [-2110, 851 + height, w + 47],
        [-2111, 839 + height, w + 50],
      ])
    }
  })
  const kit = installation(root, (p, lit) => {
    expose(p)
    const power = lit ? ease(p, 0.963, 0.997) : 0
    const height = 329 * (1 - ease(p, 0.398, 0.482))
    loom.visible = p > 0.398
    loom.position.set(-2.111, (827 + height) / 1000, 0)
    for (const pose of pods) pose(p, power, height)
    wires.bend(8, loom.visible && [-255, -133, 0, 233, 371].map(z => [-2111, 827 + height, z]))
    // Route the feed and return over the driver's side duct and behind
    // the lamp. The last two contacts land on the factory pigtail.
    taps.forEach((tap, i) => {
      const lead = ease(p, 0.72, 0.78 + i * 0.029)
      const tail = 1 - lead
      const z = 538 + 10 * i
      const tapX = -1943 - 88 * tail ** 3
      const tapY = 930 + 183 * tail + height
      tap.position.set(tapX / 1000, tapY / 1000, z / 1000)
      tap.visible = loom.visible
      wires.bend(i + 9, loom.visible && [
        [-2111, 824 + height + 6 * i, 372], [-2111, 921 + height + 6 * i, 399],
        [-2079, 980 + height + 6 * i + 77 * tail, 429],
        [tapX - 5, 997 + height + 6 * i + 131 * tail, 529 + 10 * i],
        [tapX, tapY, z],
      ])
    })
    wires.finish()
    glow.visible = power > 0
    glow.material.uniforms.power.value = power
  })
  return {
    ...kit,
    dispose() {
      expose(0)
      kit.dispose()
    },
  }
}
