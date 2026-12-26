import * as T from 'three'
import { createCars } from './cars.js'
import { createTrucks, truckLights } from './trucks.js'

const paint = [
  0x446484, 0xa32930, 0x40515b, 0xdeddd8, 0xb1bcc0, 0x22578a, 0x38393d, 0x86877e, 0xf3eee7,
  0x6d2736, 0x526974, 0x162a44, 0xffb600,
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
  const lenses = []
  for (const sign of [-1, 1]) {
    lenses.push(
      new T.Vector3(
        front[0] + (car ? -0.06 : -0.013),
        front[1],
        sign * (front[2] - (car ? 0.13 : 0.205)),
      ),
      new T.Vector3(brake[0] + 0.022, brake[1], sign * brake[2]),
    )
  }
  return {
    lenses,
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

// The traffic bodies are single vertex-coloured meshes. Light the existing
// lens strips in place so they still wrap around the corners at night.
function lightLenses(material, power) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lampPower = power
    shader.vertexShader =
      'varying vec3 lens;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
      lens = vec3(0.0);
      // Linear colour ranges of cars.js and trucks.js LEDs, red optics
      // and amber marker lights. Paint, chrome and glass remain unlit.
      if (color.b > 0.99 && color.g > 0.88 && color.r > 0.73)
        lens = vec3(1.0,1.14,1.34);
      if (color.r > 0.72 && color.g < 0.02 && color.b < 0.04)
        lens = vec3(0.47,0.004,0.012);
      if (color.r > 0.99 && color.g > 0.31 && color.g < 0.34 && color.b < 0.03)
        lens = vec3(0.52,0.13,0.004);`,
      )
    shader.fragmentShader =
      'uniform float lampPower; varying vec3 lens;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += lampPower * lens;',
      )
  }
}

// A single draw for the whole fleet. Each instance pairs a view-facing
// halo with a rain reflection that lies on the pavement. Compute the
// viewing direction in the shader so each mirror gets its own highlights.
function makeLampGlow(group, count, power) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1, -1, 1, 1, -1, 1, -1, 1, 1, 1, 1, 1],
      3,
    ),
  )
  geometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7])
  function buffer(name, size) {
    const data = new T.InstancedBufferAttribute(new Float32Array(count * 4 * size), size)
    data.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name, data)
    return data
  }
  const center = buffer('center', 3),
    beam = buffer('beam', 4)
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      power,
      wet: { value: 0 },
      roadOrigin: { value: new T.Vector2() },
    },
    vertexShader: `
      attribute vec3 center;
      attribute vec4 beam;
      uniform float fogDensity, power, wet;
      uniform vec2 roadOrigin;
      varying vec3 tint;
      varying vec2 uvLamp, pavement;
      varying float intensity;
      void main() {
        vec2 delta = cameraPosition.xz - center.xz;
        float dist = max(length(delta),0.001);
        vec2 toward = delta/dist;
        float facing = smoothstep(0.02,0.89,dot(beam.xy,toward));
        float falloff = dist*fogDensity;
        intensity = power*beam.w*facing*exp(-0.7*falloff*falloff);
        tint = beam.z < 0.0 ? vec3(0.76,0.89,1.0) : vec3(1.0,0.014,0.032);
        uvLamp = position.xy;
        pavement = vec2(0.0);
        vec4 view = viewMatrix * vec4(center,1.);
        if (position.z < 0.5) {
          // Guarantee a luminous core at distance without a screen-space filter.
          view.xy += position.xy * vec2(1.0,0.76) * (0.88+dist*0.011);
          view.z += 0.035;
        } else {
          vec3 ground = center;
          ground.y = 0.027;
          float reach = min(beam.z < 0.0 ? 9.0 : 6.0,dist*0.84);
          ground.xz += toward * (position.y+1.0)*0.5*reach
            + vec2(-toward.y,toward.x)*0.48*position.x;
          pavement = ground.xz - roadOrigin;
          view = viewMatrix * vec4(ground,1.);
          // Do not project elevated traffic onto the highway below.
          intensity *= wet * 0.41 * (1.0-smoothstep(1.5,2.0,center.y));
        }
        gl_Position = intensity > 0.0005 ? projectionMatrix*view : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying vec2 uvLamp, pavement;
      varying float intensity;
      void main() {
        float r2 = dot(uvLamp,uvLamp);
        float glow = 0.58*exp(-160.*r2)+0.27*exp(-12.*r2)+0.06*exp(-3.*r2);
        if (any(notEqual(pavement,vec2(0.0)))) {
          float grain = fract(52.982*fract(dot(floor(pavement*vec2(23.,12.)),vec2(0.06711,0.00584))));
          glow = exp(-3.5*r2)*(0.3+grain);
        }
        gl_FragColor = vec4(tint,intensity*glow);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  group.add(mesh)
  const p = new T.Vector3()
  const begin = ({ distance, offset }, rain) => {
    geometry.instanceCount = 0
    material.uniforms.wet.value = rain
    material.uniforms.roadOrigin.value.set(distance, -offset)
    mesh.visible = power.value > 0.001
    if (mesh.visible) center.needsUpdate = beam.needsUpdate = true
  }
  function add(car, lenses, braking, blink) {
    if (!mesh.visible) return
    const { x, y, z } = car.position
    const dx = Math.cos(car.rotation.y),
      dz = -Math.sin(car.rotation.y)
    for (const lens of lenses) {
      const side = Math.sign(lens.z)
      const dir = Math.sign(lens.x)
      p.copy(lens).applyQuaternion(car.quaternion)
      const i = geometry.instanceCount++
      const level = dir < 0 ? 1.04 : braking ? 1.28 : 0.66
      center.setXYZ(i, x + p.x, y + p.y, z + p.z)
      beam.setXYZW(i, dir * dx, dir * dz, dir, blink === side ? level * 0.4 : level)
    }
  }
  return { begin, add }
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

export function makeTraffic(compact = false) {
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
  const power = { value: 0 }
  // Keep nearby vehicles reflective. Distant traffic still uses the same
  // paint, vertex colors, signal geometry and emissive night-light shader.
  const distant = compact && new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  if (distant) {
    lightLenses(distant, power)
    library.add(new T.Mesh(new T.BufferGeometry(), distant))
  }
  let glow
  for (const [i, kind] of ['car', 'semi', 'box', 'pickup', 'van'].entries()) {
    const lights = {}
    fleet[kind] = Array.from({ length: i ? 4 : paint.length }, (_, n) => {
      const index = i ? 0 : n % 4
      const model = i ? trucks(kind, paint[(i + n * 3) % paint.length], n) : cars(index, paint[n])
      const body = model.children[0]
      if (n === 0) lightLenses(body.material, power)
      body.geometry.computeBoundingBox()
      const bounds = body.geometry.boundingBox.clone().expandByScalar(0.32)
      if (!lights[index]) {
        lights[index] = optics(kind, index)
        library.add(new T.Mesh(lights[index].turn, amber), new T.Mesh(lights[index].stop, red))
      }
      const { turn, stop, lenses } = lights[index]
      library.add(model)
      const { radius, wheels } = model.userData
      return { name: model.name, body, bounds, radius, wheels, turn, stop, lenses }
    })
  }

  // One rig per simulation slot. Each slot keeps its vehicle type on
  // successive trips. Wraps just swap shared buffers, including the new
  // wheelbase and lamp positions when a passenger car changes model.
  const taxiBase = new T.Mesh(new T.BoxGeometry(0.93, 0.09, 0.38), lamp(0x191e24))
  const taxiLight = new T.Mesh(new T.BoxGeometry(0.77, 0.23, 0.28), lamp(0xffedb1))
  taxiLight.position.y = 0.15
  taxiBase.position.set(0.12, 1.46, 0)
  taxiBase.add(taxiLight)
  library.add(taxiBase)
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
    const taxi = kind === 'car' ? taxiBase.clone() : null
    if (taxi) car.add(taxi)
    group.add(car)
    car.userData.wheels = axles
    function fit(model) {
      car.name = model.name
      if (taxi) taxi.visible = model === fleet.car[12]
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
  function update(drive, camera, { night = 0, twilight = 0, rain = 0, mist = 0, cloud = 0 } = {}) {
    power.value = Math.max(night, 0.7 * twilight, 0.84 * rain, 0.9 * mist, 0.24 * cloud)
    glow ??= makeLampGlow(group, drive.spots.length, power)
    glow.begin(drive, rain)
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
    const onAvenue = drive.offset < -86
    for (let i = 0; i < slots.length; i++) {
      const spot = slots[i]
      const { car, body, turn, stop, fit } = pool[i]
      const { x, speed, travel } = spot
      const z = spot.z - drive.offset
      const range2 = x * x + z * z
      car.visible = !spot.hidden && range2 < 238 ** 2 && !(onAvenue && spot.z > -20)
      if (!car.visible) continue
      const options = fleet[spot.kind]
      const model = options[spot.style % options.length]
      if (body.geometry !== model.body.geometry) fit(model)
      if (distant) body.material = range2 > 85 ** 2 ? distant : model.body.material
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
      car.rotation.set(0, (speed < 0 ? Math.PI : 0) + spot.yaw, -spot.pitch, 'YXZ')
      const angle = ((speed < 0 ? -travel : travel) / model.radius) % (Math.PI * 2)
      for (const wheel of car.userData.wheels) {
        wheel.visible = range2 < 105 ** 2
        if (wheel.visible) wheel.rotation.z = angle
      }
      turn.visible = !!spot.blink
      if (turn.visible) turn.scale.z = spot.blink
      stop.visible = !!spot.braking
      glow.add(car, model.lenses, spot.braking, spot.blink)
    }
  }
  return { group, update }
}
