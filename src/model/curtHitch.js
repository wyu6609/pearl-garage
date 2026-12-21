import * as T from 'three'

// CURT 13416, the exposed square-beam Class 3 hitch. Bore and mounting
// hardware follow CURT's product and installation sheets. Other dimensions
// are reconstructed from the reference, Pearl's rails and the Yakima tongue.
// https://assets.curtmfg.com/masterlibrary/13416/installsheet/13416_INS.PDF
const bore = 0.0508
const wall = 0.00635
const outer = bore + 2 * wall
const beamX = 2.079
const axisY = 0.232
const beamY = axisY + outer
const pinX = 2.173
const railZ = 0.536
const plate = 0.008

// The cross tube, ears and socket are a weldment. The inspection exposes
// its fabrication layers as well as the removable bolt and washer sets.
const motions = {
  curtBeam: ['CURT · Square cross tube', 0.8, -0.52, 0],
  curtShield: ['CURT · Class 3 identification', 0.8, -0.52, 0],
  curtBracket: ['Side plate', 0.77, -0.39, 0.15],
  curtWasher: ['Conical toothed washer · ½ in', 0.77, -0.39, 0.206],
  curtBolt: ['Frame bolt · M12 × 1.25 × 35 mm', 0.77, -0.39, 0.277],
  curtSocket: ['Open-back receiver · 2 in', 1.012, -0.63, 0],
  curtCollar: ['Reinforced receiver collar', 1.115, -0.63, 0],
  curtBrace: ['Receiver gusset', 0.884, -0.557, 0.117],
  curtChain: ['Safety-chain loops', 1.012, -0.74, 0],
}

export function hitchMotion(assembly, s) {
  if (!Object.hasOwn(motions, assembly)) return null
  const [label, x, y, z] = motions[assembly]
  const name = z ? (s > 0 ? 'Left · ' : 'Right · ') + label : label
  return { section: 'hitch', name, offset: [x, y, z * s] }
}

function rounded(path, x, y, w, h, r) {
  const a = x - w / 2,
    b = x + w / 2,
    c = y - h / 2,
    d = y + h / 2
  path.moveTo(a + r, c)
  path.lineTo(b - r, c)
  path.quadraticCurveTo(b, c, b, c + r)
  path.lineTo(b, d - r)
  path.quadraticCurveTo(b, d, b - r, d)
  path.lineTo(a + r, d)
  path.quadraticCurveTo(a, d, a, d - r)
  path.lineTo(a, c + r)
  path.quadraticCurveTo(a, c, a + r, c)
  return path
}

function tube(width, height, radius) {
  const path = rounded(new T.Shape(), 0, 0, width, width, radius)
  path.holes.push(rounded(new T.Path(), 0, 0, height, height, 0.002))
  return path
}

function hole(shape, x, y, r) {
  const arc = new T.Path()
  arc.absarc(x, y, r, 0, 2 * Math.PI, true)
  shape.holes.push(arc)
}

function extrude(shape, depth, bevel = 0.0006) {
  return new T.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: !!bevel,
    bevelSegments: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 8,
  }).translate(0, 0, bevel - depth / 2)
}

// A folded plate clears the exhaust at the inboard end and flattens
// against the outboard face of the longitudinal rail above the muffler.
function sidePlate(s) {
  const p = new T.Shape()
  p.moveTo(1.741, 0.515)
  p.lineTo(1.817, 0.515)
  p.lineTo(1.971, 0.524)
  p.lineTo(2.098, 0.524)
  p.quadraticCurveTo(2.122, 0.524, 2.122, 0.502)
  p.lineTo(2.122, 0.421)
  p.lineTo(2.122, 0.353)
  p.lineTo(2.122, 0.271)
  p.quadraticCurveTo(2.122, 0.254, 2.105, 0.254)
  p.lineTo(2.056, 0.254)
  p.quadraticCurveTo(2.038, 0.254, 2.026, 0.274)
  p.lineTo(1.966, 0.353)
  p.lineTo(1.962, 0.421)
  p.bezierCurveTo(1.951, 0.456, 1.916, 0.454, 1.863, 0.454)
  p.lineTo(1.741, 0.454)
  p.quadraticCurveTo(1.727, 0.454, 1.727, 0.469)
  p.lineTo(1.727, 0.501)
  p.quadraticCurveTo(1.727, 0.515, 1.741, 0.515)
  for (const x of [1.753, 2.048]) hole(p, x, 0.485, 0.008)
  p.holes.push(rounded(new T.Path(), beamX, beamY, 0.066, 0.066, 0.005))
  const geo = extrude(p, plate)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = T.MathUtils.clamp((pos.getY(i) - 0.353) / 0.068, 0, 1)
    const mid = T.MathUtils.lerp(0.501, railZ + plate / 2, t)
    pos.setZ(i, s * mid + pos.getZ(i))
  }
  return geo
}

function fastener(emit, m, x, s) {
  const y = 0.485
  const surface = railZ + plate
  // The conical cup and separate serrated contact edge face the bracket.
  const rings = [
    [0.0064, 0.005],
    [0.0133, 0.0023],
    [0.013, 0],
    [0.0064, 0.0026],
  ]
  const washer = new T.LatheGeometry(
    [...rings, rings[0]].map(([r, h]) => new T.Vector2(r, h)),
    32,
  )
  const p = washer.attributes.position
  for (let i = 2; i < p.count; i += 10) p.setY(i, 0.0013)
  emit('curtWasher', m.metal, washer.rotateX((s * Math.PI) / 2).translate(x, y, s * surface))
  function cylinder(r, len, offset, sides, mat) {
    const g = new T.CylinderGeometry(r, r, len, sides).rotateX(Math.PI / 2)
    emit('curtBolt', mat, g.translate(x, y, s * (surface + offset)))
  }
  cylinder(0.0056, 0.035, 0.005 - 0.0175, 12, m.gunmetal)
  cylinder(0.011, 0.0078, 0.0089, 6, m.metal)
  cylinder(0.0082, 0.00045, 0.0129, 12, m.gunmetal)
  // A continuous helical crest leaves the lead-in and shoulder smooth.
  const points = []
  for (let i = 0; i <= 22 * 8; i++) {
    const a = (i * Math.PI) / 4
    points.push(
      new T.Vector3(
        x + 0.0056 * Math.cos(a),
        y + 0.0056 * Math.sin(a),
        s * (surface - 0.029 + (0.00125 * i) / 8),
      ),
    )
  }
  const g = new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length - 1, 0.00038, 3)
  emit('curtBolt', m.metal, g)
}

// A vector mark on the back face reads correctly when viewed from +X.
// Keep it in the ordinary finish batches without loading another texture.
function wordmark(emit, m) {
  const x = beamX + outer / 2
  emit(
    'curtShield',
    m.black,
    new T.BoxGeometry(0.001, 0.042, 0.131).translate(x + 0.0005, beamY, -0.337),
  )
  const letters = [
    [
      [3, 0],
      [8, 0],
      [8, 2.5],
      [3.4, 2.5],
      [2.5, 3.4],
      [2.5, 6.6],
      [3.4, 7.5],
      [8, 7.5],
      [8, 10],
      [3, 10],
      [0, 7],
      [0, 3],
    ],
    [
      [0, 0],
      [2.5, 0],
      [2.5, 6.6],
      [3.4, 7.5],
      [4.6, 7.5],
      [5.5, 6.6],
      [5.5, 0],
      [8, 0],
      [8, 7.8],
      [5.8, 10],
      [2.2, 10],
      [0, 7.8],
    ],
    [
      [0, 0],
      [6.2, 0],
      [8, 1.8],
      [8, 4.7],
      [6.2, 6.3],
      [8.5, 10],
      [5.4, 10],
      [3.3, 6.6],
      [2.5, 6.6],
      [2.5, 10],
      [0, 10],
    ],
    [
      [0, 0],
      [8.5, 0],
      [8.5, 2.5],
      [5.5, 2.5],
      [5.5, 10],
      [3, 10],
      [3, 2.5],
      [0, 2.5],
    ],
  ]
  const poly = (pts) => pts.map(([a, b]) => new T.Vector2(a, -b))
  for (let i = 0; i < letters.length; i++) {
    const g = new T.Shape(poly(letters[i]))
    if (i === 2)
      g.holes.push(
        new T.Path(
          poly([
            [2.5, 2.2],
            [5.5, 2.2],
            [5.5, 4.3],
            [2.5, 4.3],
          ]),
        ),
      )
    const geo = new T.ShapeGeometry(g).scale(0.003, 0.003, 1).rotateY(Math.PI / 2)
    emit('curtShield', m.amber, geo.translate(x + 0.0012, beamY + 0.015, -0.282 - i * 0.028))
  }
}

export function addCurtHitch(kit) {
  const { body, m } = kit
  // Chassis hardpoints and the rack use final body coordinates. Avoid
  // applying the painted bumper's corner taper to these straight tubes.
  const emit = (assembly, material, geometry) => {
    geometry.userData.shaped = true
    const mesh = new T.Mesh(geometry, material)
    mesh.userData.assembly = assembly
    body.add(mesh)
  }
  const coat = m.smoke
  const beam = extrude(tube(outer, 0.055, 0.005), 1.035, 0)
  emit('curtBeam', coat, beam.translate(beamX, beamY, 0))
  wordmark(emit, m)

  const x0 = 2.044,
    x1 = 2.26
  for (const s of [-1, 1]) {
    emit('curtBracket', coat, sidePlate(s))
    for (const x of [1.753, 2.048]) fastener(emit, m, x, s)
    const weld = extrude(tube(0.07, 0.063, 0.006), 0.0036, 0)
    emit('curtBracket', m.dark, weld.translate(beamX, beamY, s * 0.506))

    // Two bored cheeks leave a real through-pin hole across the open tube.
    const cheek = rounded(new T.Shape(), (x0 + x1) / 2, axisY, x1 - x0, outer, 0.001)
    hole(cheek, pinX, axisY, 0.00825)
    emit('curtSocket', coat, extrude(cheek, wall, 0).translate(0, 0, (s * (bore + wall)) / 2))
    const flat = new T.BoxGeometry(x1 - x0, wall, bore)
    emit('curtSocket', coat, flat.translate((x0 + x1) / 2, axisY + (s * (bore + wall)) / 2, 0))

    const gusset = new T.Shape(
      [
        [2.041, 0.201],
        [2.041, 0.325],
        [2.047, 0.325],
        [2.047, 0.263],
        [2.111, 0.263],
        [2.111, 0.325],
        [2.117, 0.325],
        [2.117, 0.265],
        [2.135, 0.247],
        [2.135, 0.203],
        [2.11, 0.2],
        [2.05, 0.2],
      ].map(([x, y]) => new T.Vector2(x, y)),
    )
    const g = extrude(gusset, 0.0065)
    // The upper portion saddles the cross tube rather than blocking its bore.
    emit('curtBrace', coat, g.translate(0, 0, (s * (outer + 0.0065)) / 2))
  }
  const lip = extrude(tube(0.078, bore + 0.0008, 0.008), 0.019, 0.0004)
  emit('curtCollar', m.gloss, lip.rotateY(Math.PI / 2).translate(x1 + 0.0095, axisY, 0))

  const loops = rounded(new T.Shape(), 2.117, 0, 0.082, 0.156, 0.029)
  for (const s of [-1, 1]) {
    loops.holes.push(rounded(new T.Path(), 2.117, s * 0.0545, 0.053, 0.026, 0.0128))
  }
  const chain = extrude(loops, 0.007).rotateX(Math.PI / 2)
  emit('curtChain', coat, chain.translate(0, axisY - outer / 2 - 0.0035, 0))
}
