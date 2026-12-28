import { Group, Vector3 } from 'three'
import { addHybridAncillaries } from '../model/hybridAncillaries.js'

// These are the same insulated ducts, cooling loop, and sensor electronics
// exported to Pearl UE. Keep the tour cutaways in the shared rigid batches.
function group(parent, name, x = 0, y = 0, z = 0) {
  const node = new Group()
  node.name = name
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

export function createPowertrainDetails({ pack, inverter, transmission, add, prepared, capture }) {
  const battery = group(pack, 'Battery auxiliaries')
  const filter = group(battery, 'Underseat intake filter')
  const board = group(battery, 'Battery voltage sensor board')
  const shield = group(battery, 'Battery ECU shield')
  const harness = group(battery, 'Voltage sense harness')
  const cooling = group(inverter, 'Inverter coolant circuit')
  const radiator = group(cooling, 'Inverter radiator core')
  const pump = group(cooling, 'Inverter coolant pump')
  const impeller = group(cooling, 'Coolant pump impeller', -1.835, .616, -.018)
  const scroll = group(cooling, 'Pump scroll')
  const hoses = new Map()
  const travels = []

  function batteryBody(name) {
    // Leave the existing animated blower open, as in PearlMotion::IsCutaway.
    if (name === 'Blower inlet gasket' || name === 'Battery air intake elbow') return
    if (/^(Filter |Pleated |Underseat |Grille support|Air intake side)/.test(name)) return filter
    if (/^(Battery ECU (shield|lid)|Shield pressing)/.test(name)) return shield
    if (/^(Battery voltage|Cell monitor|Monitor terminal|Voltage sense socket|Signal contact|ECU smoothing|Capacitor cap|Harness connector|Signal loom)/.test(name)) return board
    if (/^(Sense harness|Voltage sense harness|Loom clip|Battery temperature|Thermistor)/.test(name)) return harness
    return battery
  }

  function coolerBody(name, move) {
    if (name === 'Pump cover' || name === 'Pump inlet' || name === 'Pump housing bolt') return
    if (/^(Pump rotor|Pump spindle|Coolant pump impeller|Impeller vane)/.test(name)) return impeller
    if (/^Pump (scroll|outlet|O-ring)/.test(name)) return scroll
    if (/^(Inverter coolant pump|Pump )/.test(name)) return pump
    // Clamp pairs and hoses carry a common authored travel vector.
    if (name.endsWith(' hose')) {
      hoses.set(move.join(), group(cooling, name))
      if (capture) capture.hoses.push(name)
    }
    return hoses.get(move.join()) ?? radiator
  }

  function register(section, name, geometry, color, move) {
    const body = section === 'battery' ? batteryBody(name) : coolerBody(name, move)
    if (!body) return
    if (section === 'inverter' && name === body.name) {
      // Each rigid batch follows its namesake part. Remove the common PCU
      // translation because the stack separates vertically at its installed X/Z.
      const delta = new Vector3(move[0] - .080, move[1], move[2] - .380)
      travels.push({ body, base: body.position.clone(), delta })
      if (capture) capture.travels.push([body.name, delta.toArray()])
    }
    // The open duct profiles are authored without normals.
    if (!geometry.attributes.normal) geometry.computeVertexNormals()
    add(body, geometry, color)
  }
  if (prepared) {
    for (const name of prepared.hoses) group(cooling, name)
    for (const [name, offset] of prepared.travels) {
      const body = cooling.getObjectByName(name)
      travels.push({ body, base: body.position.clone(), delta: new Vector3().fromArray(offset) })
    }
  } else addHybridAncillaries(register)

  // The gerotor uses a seven-lobe driver and an eight-lobe outer rotor
  // on a parallel shaft offset by 3 mm. Leave the end cover off.
  const inner = group(transmission, 'Oil pump inner rotor', -1.583, .511)
  const outer = group(transmission, 'Oil pump outer rotor', -1.580, .511)
  const housing = group(transmission, 'Oil pump housing')
  function oilPump(name) {
    if (name === inner.name) return inner
    if (name === outer.name) return outer
    if (name === housing.name) return housing
  }

  function update(view, road, crank, spread) {
    // The full vehicle's exploded shell already supplies these two groups.
    battery.visible = cooling.visible = view !== 'all'
    if (battery.visible && pack.visible) {
      filter.position.x = -.166 * spread
      board.position.y = .111 * spread
      shield.position.y = .214 * spread
      harness.position.y = .315 * spread
    }
    if (cooling.visible && inverter.visible) {
      for (const { body, base, delta } of travels) body.position.copy(base).addScaledVector(delta, spread)
      impeller.rotation.x = road * 11
    }
    if (transmission.visible) {
      inner.rotation.z = crank
      outer.rotation.z = crank * 7 / 8
      // Preserve the authored distances from MG1's stator as it slides.
      inner.position.z = .567 * spread
      outer.position.z = .603 * spread
      housing.position.z = .640 * spread
    }
  }
  return { oilPump, update }
}
