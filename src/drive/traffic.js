import * as T from 'three'
import { createCars } from './cars.js'
import { createTrucks, truckLights } from './trucks.js'

const paint = [
  0x446484, 0xa32930, 0x40515b, 0xdeddd8, 0xb1bcc0, 0x22578a, 0x38393d, 0x86877e, 0xf3eee7,
  0x6d2736, 0x526974, 0x162a44,
]

// Match the curved outer lens strips of each passenger model in cars.js.
// Length, nose and tail heights, in metres.
function carLights(index) {
  const [length, nose, tail] = [
    [4.92, 0.745, 1.01],
    [4.97, 0.791, 1.028],
    [4.695, 0.991, 1.116],
    [4.39, 0.737, 0.982],
  ][index]
  const half = length * 0.5
  return {
    front: [0.065 - half, nose - 0.072, 0.755],
    rear: [half - 0.094, tail - 0.075, 0.787],
    brake: [half - 0.033, tail - 0.082, 0.622],
  }
}

// One draw per active circuit. Mirror the paired front and rear amber
// lenses in local Z for a right signal. Brakes stay visible on both sides.
function optics(kind, index) {
  const { front, rear, brake } = truckLights[kind] || carLights(index)
  const car = kind === 'car'
  const face = ([x, y, z], sign, w, h, rake = 0) => {
    const dx = Math.sign(x) * 0.01
    const a = [x + dx + rake, y - h, sign * (z - w)]
    const b = [x + dx - rake, y - h, sign * (z + w)]
    return [a, b, [a[0], y + h, a[2]], b, [a[0], y + h, a[2]], [b[0], y + h, b[2]]]
  }
  const pair = (a, b) =>
    new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute([...a, ...b].flat(), 3),
    )
  const h = kind === 'pickup' || kind === 'van' ? 0.077 : 0.05
  return {
    turn: pair(
      face(front, 1, 0.071, 0.047, car ? -0.038 : 0),
      face(rear, 1, 0.071, 0.049, car ? 0.042 : 0),
    ),
    stop: pair(
      face(brake, -1, 0.082, h, car ? 0.025 : 0),
      face(brake, 1, 0.082, h, car ? 0.025 : 0),
    ),
  }
}

function shadowMesh() {
  const paper = document.createElement('canvas')
  paper.width = 128
  paper.height = 64
  const c = paper.getContext('2d')
  c.filter = 'blur(5px)'
  c.fillStyle = 'rgba(8,12,19,.83)'
  c.fillRect(12, 12, 104, 40)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(paper),
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(0.09, 0.018, -0.06)
  return shadow
}

export function makeTraffic() {
  const group = new T.Group()
  const cars = createCars(),
    trucks = createTrucks()
  const lamp = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, toneMapped: false })
  const amber = lamp(0xffb20b),
    red = lamp(0xff1824)
  const shadow = shadowMesh()
  // Keep even unused templates in the disposal traversal. All instances
  // share the buffers, materials and shadow texture of this small fleet.
  const library = new T.Group()
  library.visible = false
  group.add(library)
  const fleet = {}
  for (const [i, kind] of ['car', 'semi', 'box', 'pickup', 'van'].entries()) {
    const lights = {}
    fleet[kind] = Array.from({ length: i ? 4 : paint.length }, (_, n) => {
      const index = i ? 0 : n % 4
      const model = i ? trucks(kind, paint[(i + n * 3) % paint.length], n) : cars(index, paint[n])
      const body = model.children[0]
      body.geometry.computeBoundingBox()
      const bounds = body.geometry.boundingBox.clone().expandByScalar(0.32)
      if (!lights[index]) {
        lights[index] = optics(kind, index)
        library.add(new T.Mesh(lights[index].turn, amber), new T.Mesh(lights[index].stop, red))
      }
      const { turn, stop } = lights[index]
      library.add(model)
      const { radius, wheels } = model.userData
      return { name: model.name, body, bounds, radius, wheels, turn, stop }
    })
  }

  // One rig per simulation slot. Each slot keeps its vehicle type on
  // successive trips. Wraps just swap shared buffers, including the new
  // wheelbase and lamp positions when a passenger car changes model.
  const pool = []
  function makeSlot(kind) {
    const car = new T.Group()
    const sample = fleet[kind][0]
    const body = sample.body.clone()
    const axles = sample.wheels.map((pair) => pair.clone())
    const shade = shadow.clone()
    const turn = new T.Mesh(sample.turn, amber)
    const stop = new T.Mesh(sample.stop, red)
    car.add(body, ...axles, shade, turn, stop)
    group.add(car)
    car.userData.wheels = axles
    function fit(model) {
      car.name = model.name
      car.userData.radius = model.radius
      body.geometry = model.body.geometry
      for (let i = 0; i < axles.length; i++) {
        const axle = axles[i],
          source = model.wheels[i]
        axle.geometry = source.geometry
        axle.position.copy(source.position)
      }
      const { min, max } = model.body.geometry.boundingBox
      shade.scale.set((max.x - min.x) * 1.22, (max.z - min.z) * 1.5, 1)
      turn.geometry = model.turn
      stop.geometry = model.stop
    }
    fit(sample)
    return { car, body, turn, stop, fit }
  }

  const ray = new T.Ray(),
    hit = new T.Vector3(),
    box = new T.Box3()
  const center = new T.Vector3(0, 1, 0)
  let slots
  function update(drive, camera) {
    if (slots !== drive.spots) {
      slots = drive.spots
      for (let i = 0; i < slots.length; i++) {
        pool[i] ??= makeSlot(slots[i].kind)
        slots[i].car = pool[i].car
      }
      for (let i = slots.length; i < pool.length; i++) pool[i].car.visible = false
    }
    // Check the full sightline on manual orbits. A long trailer can block
    // Pearl without the lens actually entering the trailer itself.
    ray.origin.copy(camera.position)
    ray.direction.subVectors(center, ray.origin).normalize()
    const range = center.distanceToSquared(ray.origin)
    for (let i = 0; i < slots.length; i++) {
      const spot = slots[i]
      const { car, body, turn, stop, fit } = pool[i]
      const { x, speed, travel } = spot
      const z = spot.z - drive.offset
      car.visible = !spot.hidden && x * x + z * z < 238 ** 2
      if (!car.visible) continue
      const options = fleet[spot.kind]
      const model = options[spot.style % options.length]
      if (body.geometry !== model.body.geometry) fit(model)
      car.position.set(x, spot.y, z)
      if (Math.abs(x) < 22 && Math.abs(z) < 12) {
        box.copy(model.bounds).translate(car.position)
        if (
          box.containsPoint(ray.origin) ||
          (ray.intersectBox(box, hit) && hit.distanceToSquared(ray.origin) < range)
        ) {
          car.visible = false
          continue
        }
      }
      car.rotation.set(0, speed < 0 ? Math.PI : spot.yaw, -spot.pitch, 'YXZ')
      const angle = ((speed < 0 ? -travel : travel) / model.radius) % (Math.PI * 2)
      for (const wheel of car.userData.wheels) wheel.rotation.z = angle
      turn.visible = !!spot.blink
      if (turn.visible) turn.scale.z = spot.blink
      stop.visible = !!spot.braking
    }
  }
  return { group, update }
}
