import { Vector3 } from 'three'

// Points are in each named assembly's local frame. They follow the actual
// pivots when the mechanisms move, even with the film paused and rotated.
const drive = [
  ['MG2', 'Front motor', [-1.339, .51, .34]],
  ['Cell banks', 'Traction battery', [.79, .54, 0]],
  ['Rear drive', 'Rear motor', [1.526, .364, -.08]],
]
const targets = {
  engine: [
    ['Piston 2', 'Piston', [0, .02, 0]],
    ['Crankshaft', 'Crankshaft', [0, 0, -.21]],
  ],
  shaft: [
    ['Input shaft', 'Input shaft', [0, 0, 0]],
    ['Powertrain', 'Carrier', [-1.583, .511, .307]],
    ['Crankshaft', 'Crankshaft', [0, 0, -.12]],
  ],
  split: [['Sun gear', 'Sun gear', [0, 0, .163]], ['Planet 1', 'Planet gear', [0, 0, .164]]],
  transaxle: [
    ['MG1', 'MG1', [-1.583, .51, .28]],
    ['MG2', 'MG2', [-1.339, .51, .28]],
  ],
  battery: [
    ['Cell banks', 'Cell bank', [.78, .51, .25]],
    ['Battery fan', 'Cooling fan', [0, 0, 0]],
  ],
  inverter: [
    ['Gate driver board', 'Control board', [-1.58, .87, .25]],
    ['Liquid cooling plate', 'Cooling plate', [-1.6, .8, .25]],
  ],
  motor: [
    ['MG2 rotor', 'Rotor', [0, 0, .35]],
    ['MG2 coils', 'Stator', [-1.339, .59, .33]],
  ],
  awd: drive, ev: drive.slice(0, 2),
  regen: [['MG2', 'Generating', [-1.339, .51, .34]], ['Cell banks', 'Charging', [.79, .54, 0]]],
  rearDrive: [['Rear rotor', 'Rotor', [0, 0, -.06]], ['Rear countershaft', 'Reduction gears', [0, 0, .07]]],
  pedal: [['Sensor rocker', 'Sensor', [0, 0, 0]], ['Accelerator tread', 'Pedal', [-50, 80, 0]]],
  chassis: [['Front suspension', 'Front strut', [-1310, 705, 575]], ['Rear suspension', 'Rear shock', [1525, 630, 600]]],
  front: [['Coil', 'Spring', [0, -70, 0]], ['Wheel carrier', 'Hub', [0, 0, 110]]],
  rear: [['Coil', 'Spring', [0, -125, 0]], ['Lower seat', 'Damper', [0, -298, 0]]],
  steering: [['Handwheel', 'Steering wheel', [0, 0, 0]], ['Sliding rack', 'Rack', [-1160, 365, 0]]],
  hydraulic: [['Brake pedal', 'Pedal', [105, -176, 0]], ['Brake controls', 'Actuator', [-1087, 735, -308]]],
  // The caliper mesh already turns 180 degrees to face the nose.
  disc: [['Front brake', 'Disc', [.108, 0, .0084]], ['Caliper', 'Caliper', [.119, 0, .039]]],
}
targets.generator = targets.motor

export function createLabels(scene) {
  const pointer = new Vector3()
  const groups = new Map()
  for (const [view, list] of Object.entries(targets)) {
    // Both axles have paired coils and carriers. Resolve the near side of
    // the selected axle, including its moving rear damper, once per tour.
    const axle = view === 'front' ? 'Front suspension' : view === 'rear' ? 'Rear suspension' : null
    const suspension = axle && scene.getObjectByName(axle)
    groups.set(view, list.map(([name, label, xyz]) => ({
      node: suspension ? suspension.getObjectsByProperty('name',name).at(-1) : scene.getObjectByName(name),
      label, point: new Vector3(...xyz), screen: new Vector3(),
    })))
  }
  return function position(container, view, camera, w, h, translations, layout) {
    const visible = groups.get(view)
    const compact = w < 570
    const pad = compact ? 8 : 18
    const width = compact ? 105 : 128
    const used = []
    const x0 = layout?.x ?? 0, y0 = layout?.y ?? 0
    const centerX = (w + x0) / 2
    const height = layout?.height ?? h
    const top = Math.max(35, y0 + 4)
    const bottom = h - (y0 ? Math.min(64, h * .18) : h < 350 ? 58 : 20)
    for (const anchor of visible ?? []) {
      if (!anchor.node) continue
      pointer.copy(anchor.point).applyMatrix4(anchor.node.matrixWorld).project(camera)
      anchor.screen.set((pointer.x + 1) * w / 2, (1 - pointer.y) * h / 2, pointer.z)
    }
    for (let i = 0; i < container.children.length; i++) {
      const tag = container.children[i]
      const anchor = visible?.[i]
      if (!anchor?.node || h < 200 || w < width + 2 * pad || (compact && i === 2)) {
        tag.hidden = true
        continue
      }
      const { x, y, z } = anchor.screen
      if (x < x0 || x > w || y < y0 || y > h || Math.abs(z) > 1) {
        tag.hidden = true
        continue
      }
      // Attach to the nearest edge of a label, keeping the label inside the
      // safe area. Put the two gear names on opposite sides of their orbit.
      const left = view === 'split' || view === 'shaft' ? !i : x < centerX
      const dx = Math.min((w - x0) * .18, height * .38)
      const labelX = onLeft => Math.max(x0 + pad, Math.min(w - pad - width, x + (onLeft ? -dx - width : dx)))
      const direction = Math.max(-1, Math.min(1, ((y - y0) / height - .5) * 6))
      const preferred = view === 'split' ? y0 + height * (i ? .18 : .72)
        : view === 'shaft' ? y0 + height * [.23, .77, .68][i] : y + direction * Math.min(65, height * .14)
      // Near a narrow screen edge the callout can sit directly over its
      // marker. Move to the nearest clear row without leaving the viewport.
      let posX = labelX(left), posY
      const limit = 2 * Math.ceil((bottom - top) / 34) + 1
      const start = Math.max(top, Math.min(bottom, preferred))
      for (let side = 0; side < 2 && posY === undefined; side++) {
        if (side) posX = labelX(!left)
        for (let step = 0; step < limit; step++) {
          const offset = Math.ceil(step / 2) * (step % 2 ? 34 : -34)
          const candidate = Math.max(top, Math.min(bottom, start + offset))
          if (visible.some(({ screen: p }) => p.x > posX - 9 && p.x < posX + width + 9 &&
            Math.abs(candidate - p.y) < 23)) continue
          if (used.some(p => Math.abs(posX - p.x) < width + 5 && Math.abs(candidate - p.y) < 32)) continue
          posY = candidate
          break
        }
      }
      if (posY === undefined) {
        tag.hidden = true
        continue
      }
      used.push({ x: posX, y: posY })
      const tx = Math.max(posX, Math.min(posX + width, x))
      const line = tag.firstElementChild, label = tag.lastElementChild
      tag.hidden = false
      tag.style.transform = 'translate(' + x + 'px,' + y + 'px)'
      line.style.width = Math.hypot(tx - x, posY - y) + 'px'
      line.style.transform = 'rotate(' + Math.atan2(posY - y, tx - x) + 'rad)'
      label.style.transform = 'translate(' + (posX - x) + 'px,' + (posY - y) + 'px)'
      const text = translations?.[anchor.label] ?? anchor.label
      if (label.textContent !== text) label.textContent = text
    }
  }
}
