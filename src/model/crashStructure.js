import * as T from 'three'
import { maxCrush, nose, frontalProfile } from '../crashTest.js'
import { carrierRelease, frontalOffsets, extraStroke } from './crushPanels.js'
import { addFrontBumperParts } from './frontBumper.js'

const { smoothstep, clamp } = T.MathUtils
const steel = 0xa2acb4,
  zinc = 0xd0d5d9,
  rubber = 0x17191e,
  graphite = 0x414851
const wall = maxCrush - nose

// Bake the folded metal and its new face normals once. One draw for the
// body structure, one for the loose harness, independent of fin count.
function batch() {
  const positions = [],
    colors = [],
    folded = []
  const rgb = new T.Color(),
    v = new T.Vector3()
  function append(g, color, bend) {
    const p = g.attributes.position
    rgb.setHex(color)
    for (let j = 0; j < (g.index?.count ?? p.count); j++) {
      v.fromBufferAttribute(p, g.index ? g.index.getX(j) : j)
      positions.push(v.x, v.y, v.z)
      colors.push(rgb.r, rgb.g, rgb.b)
      if (bend) {
        bend(v, v.x, v.y, v.z)
        folded.push(v.x, v.y, v.z)
      }
    }
    g.dispose()
  }
  function box(color, c, size, bend, segments = 1) {
    append(new T.BoxGeometry(...size, 1, 1, segments).translate(...c), color, bend)
  }
  function build(name, material) {
    const geometry = new T.BufferGeometry()
    if (folded.length) {
      const bent = new T.Float32BufferAttribute(folded, 3)
      geometry.setAttribute('position', bent)
      geometry.computeVertexNormals()
      geometry.morphAttributes.normal = [geometry.getAttribute('normal')]
      geometry.morphAttributes.position = [bent]
      geometry.deleteAttribute('normal')
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.layers.set(1)
    return mesh
  }
  return { box, append, build }
}

// Preserve the two hollow cells of the inspection-model reinforcement.
// Bow at the rail mounts. On the struck corner the foam shears down,
// uncovering the recessed middle of the beam and its zinc fasteners.
function bendBeam(v, x, y, z, foam = 0) {
  const kink = smoothstep(Math.abs(z), 0.38, 0.7)
  const tear = foam * smoothstep(z, 0.015, 0.245)
  const crease = 0.032 * Math.sin(11 * z) + 0.012 * Math.sin(30 * z)
  v.set(
    wall + 0.097 + 0.54 * (x + 2.216) + 0.015 * Math.cos(z * 14) - 0.018 * kink,
    0.56 + (y - 0.56) * (1 - 0.47 * tear) + crease - 0.062 * kink - 0.083 * tear,
    z * (1 + 0.028 * kink) + 0.014 * foam * Math.sin(20 * z),
  )
}

// The thin core kinks between two pressed-steel uprights. Sample the same
// ridges on the fins, header tanks and shroud so their edges stay attached.
function bendCore(v, x, y, z) {
  const raised = smoothstep(y, 0.6, 0.92)
  const peak = (center, w) => Math.max(0, 1 - Math.abs(z - center) / w)
  const seam = 0.19 - 0.14 * (y - 0.6)
  const ripple =
    1.39 * peak(seam, 0.116) -
    0.73 * peak(seam - 0.17, 0.14) +
    0.69 * peak(-0.237, 0.182) -
    0.49 * peak(0.44, 0.12)
  const left = smoothstep(z, 0.35, 0.73)
  v.set(
    wall + 0.23 + 0.62 * (x + 1.975) + 0.019 * ripple - 0.041 * raised - 0.047 * left,
    y + 0.048 * raised * ripple - 0.044 * left + 0.009 * Math.sin(26 * y + 12 * z),
    z + 0.062 * left + 0.019 * Math.sin(13 * y + 5 * z),
  )
}

function frontEnd(material) {
  const { box, append, build } = batch()
  addFrontBumperParts((_, label, g, color) => {
    if (label === 'Front energy absorber') append(g, color, (v, x, y, z) => bendBeam(v, x, y, z, 1))
    else if (/reinforcement|Crush box|Reinforcement bolt|Rail flange bolt/.test(label))
      append(g, color, bendBeam)
    else g.dispose()
  })
  // Radiator, condenser tubes, upper tie bar and folded edge returns.
  append(
    new T.BoxGeometry(0.065, 0.486, 0.81, 1, 10, 22).translate(-1.938, 0.634, 0),
    rubber,
    bendCore,
  )
  for (let i = 0; i < 23; i++) {
    box(
      i % 4 ? 0x727f87 : steel,
      [-1.98, 0.408 + i * 0.0205, 0],
      [0.02, 0.007, 0.788],
      bendCore,
      22,
    )
  }
  for (const y of [0.368, 0.909]) {
    box(graphite, [-1.97, y, 0], [0.12, 0.065, 1.19], bendCore, 28)
    box(zinc, [-2.034, y + 0.024, 0], [0.016, 0.012, 1.19], bendCore, 28)
  }
  for (const side of [-1, 1]) {
    const z = side * 0.4
    append(
      new T.BoxGeometry(0.104, 0.504, 0.052, 1, 14, 1).translate(-1.959, 0.637, z),
      steel,
      bendCore,
    )
    // Recess behind the lamp, with a returned edge and split mounting ears.
    box(rubber, [-1.842, 0.793, side * 0.565], [0.083, 0.249, 0.34], bendCore, 9)
    box(graphite, [-1.913, 0.812, side * 0.665], [0.079, 0.157, 0.033], bendCore, 2)
    box(graphite, [-1.929, 0.697, side * 0.586], [0.115, 0.031, 0.339], bendCore, 9)
    for (const y of [0.72, 0.89]) {
      box(steel, [-1.97, y, side * 0.61], [0.077, 0.024, 0.19], bendCore, 6)
      const tab = new T.BoxGeometry(0.046, 0.05, 0.111).rotateX(side * (y < 0.8 ? -0.42 : 0.28))
      append(tab.translate(-1.962, y + 0.019, side * 0.688), 0x737d85, bendCore)
      const bolt = new T.CylinderGeometry(0.013, 0.013, 0.016, 6).rotateZ(Math.PI / 2)
      append(bolt.translate(-1.99, y + 0.02, side * 0.685), zinc, bendCore)
    }
  }
  return build('Crush boxes, reinforcement and radiator pack', material)
}

function lampLead(material) {
  const { box, append, build } = batch()
  function cable(color, radius, path) {
    const spline = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    append(new T.TubeGeometry(spline, path.length * 3, radius, 6), color)
  }
  cable(rubber, 0.013, [
    [0, 0, 0],
    [-0.041, -0.03, 0.072],
    [-0.075, -0.102, 0.125],
    [-0.09, -0.207, 0.117],
    [-0.103, -0.254, 0.143],
  ])
  for (const s of [-1, 1]) {
    cable(s > 0 ? 0xe8b34b : 0x9a2c26, 0.0045, [
      [-0.103, -0.25, 0.143],
      [-0.106, -0.28, 0.145 + 0.012 * s],
      [-0.105, -0.32, 0.154 + 0.008 * s],
    ])
  }
  box(graphite, [-0.105, -0.341, 0.154], [0.042, 0.057, 0.052])
  box(rubber, [-0.105, -0.362, 0.154], [0.052, 0.021, 0.065])
  box(0xeea435, [-0.105, -0.341, 0.183], [0.026, 0.023, 0.01])
  return build('Torn left headlamp lead', material)
}

export function makeCrashStructure(mph = 50) {
  const { pulse } = frontalProfile(mph)
  const lampBreak = mph >= carrierRelease.mph ? carrierRelease.phase * pulse : Infinity
  const root = new T.Group()
  root.name = 'Front structure'
  root.visible = false
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.49,
    metalness: 0.33,
    side: T.DoubleSide,
  })
  const front = frontEnd(material),
    lead = lampLead(material)
  root.add(front, lead)
  const anchor = new T.Vector3(-1.906, 0.866, 0.665)
  const bent = anchor.clone()
  bendCore(bent, bent.x, bent.y, bent.z)
  function update(test) {
    root.visible = test.impactTime >= 0
    const f = root.visible ? clamp(test.crush / maxCrush, 0, 1) : 0
    front.morphTargetInfluences[0] = f
    front.position.x = extraStroke * frontalOffsets(root.visible ? test.crush : 0).buckle
    const age = test.impactTime - lampBreak
    lead.visible = age >= 0
    if (!lead.visible) return
    lead.position.lerpVectors(anchor, bent, f)
    lead.position.x += front.position.x
    lead.scale.set(
      0.72,
      0.18 + 0.82 * smoothstep(age, 0, 0.044),
      0.2 + 0.8 * smoothstep(age, 0, 0.035),
    )
    // The socket stays tethered. Damped swing follows the physical
    // playhead, including seeks, slow motion and replays.
    lead.rotation.x = 0.19 - 0.85 * Math.exp(-4.4 * age) * Math.cos(13 * age)
  }
  function dispose() {
    root.removeFromParent()
    lead.geometry.dispose()
    front.geometry.dispose()
    material.dispose()
  }
  return { root, update, dispose }
}
