import * as T from 'three'
import { createCars } from '../drive/cars.js'
import { illuminance, laneWidth, nose, probeDistance } from '../nightTest.js'

const horizon = 0x344462
const vertexShader = `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`
const fragmentHead = `
  varying vec3 world;
  float noise2(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    q += dot(q, q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  void outputColor(vec3 color) {
    gl_FragColor = sRGBTransferEOTF(vec4(clamp(color,0.,1.), 1.));
    #include <colorspace_fragment>
  }`

function skyDome() {
  const sky = new T.Mesh(
    new T.SphereGeometry(212, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader,
      fragmentShader:
        fragmentHead +
        `
        void main() {
          vec3 dir = normalize(world - cameraPosition);
          float h = max(dir.y,0.);
          vec3 sky = mix(vec3(.206,.267,.384),vec3(.021,.04,.097),smoothstep(.0,.5,h));
          float r = length(dir - normalize(vec3(-1.,.053,-.33)));
          sky += vec3(.55,.78,1.)*(.35*exp(-13.*r) + 1.-smoothstep(.011,.013,r));
          float stars = noise2(floor(dir.xz * 700.));
          sky += .35 * smoothstep(.999,.9998,stars) * smoothstep(.08,.5,h);
          float ridge = .024 + .013*sin(dir.x*33.) + .006*cos(dir.z*53.) + .005*sin(dir.z*128.);
          float valley = smoothstep(-.02,.02,dir.y);
          vec3 hills = mix(vec3(.206,.267,.384),vec3(.09,.135,.208),valley);
          outputColor(mix(hills,sky,smoothstep(ridge,ridge+.004,h)));
        }`,
    }),
  )
  sky.renderOrder = -1
  return sky
}

// Store the beam response as a small lookup table. More texels near the
// car preserve the split hot spots without running photometry per pixel.
function pattern(high) {
  const width = 256,
    height = 128
  const pixels = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    const lateral = ((y + 0.5) / height - 0.5) * 24
    for (let x = 0; x < width; x++) {
      const distance = ((x + 0.5) / width) ** 2 * 180
      const lux = illuminance(distance, lateral, 0, high)
      pixels[y * width + x] = Math.round((255 * lux) / (lux + 12))
    }
  }
  const beam = new T.DataTexture(pixels, width, height, T.RedFormat)
  beam.minFilter = beam.magFilter = T.LinearFilter
  beam.needsUpdate = true
  return beam
}

// Render the test paint, projections, reflections and traffic shadows
// together so the distant markings can be filtered at grazing angles.
function course(beam) {
  const uniforms = {
    beam: { value: beam },
    travel: { value: 0 },
    lateral: { value: 0 },
    yaw: { value: 0 },
    lead: { value: 0 },
    passing: { value: 0 },
    alert: { value: 0 },
    braking: { value: 0 },
    sensors: { value: new T.Vector3() },
  }
  const material = new T.ShaderMaterial({
    vertexShader,
    uniforms,
    fragmentShader:
      fragmentHead +
      `
      uniform float travel, lateral, yaw, lead, passing, alert, braking;
      uniform vec3 sensors;
      uniform sampler2D beam;
      float band(float offset, float halfWidth, float feather) {
        return 1.-smoothstep(halfWidth-feather,halfWidth+feather,abs(offset));
      }
      float spot(vec2 uv) {
        return exp(-dot(uv,uv));
      }
      float shade(vec2 uv) {
        return band(uv.x,2.46,.66)*band(uv.y,.93,.38);
      }
      void main() {
        float x = world.x;
        float z = world.z + lateral;
        float chain = travel-x;
        float w = max(.012,fwidth(z));
        float f = min(1.,max(.02,fwidth(x)));
        vec2 vehicle = mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*world.xz;
        float depth = -vehicle.x - ${nose.toFixed(2)};
        float light = texture2D(beam,vec2(sqrt(max(0.,depth/180.)),vehicle.y/24.+.5)).r;
        light *= band(vehicle.y,10.,2.) * (1.-smoothstep(145.,180.,depth));
        // The lead car masks the beam beyond its two outer edges.
        float penumbra = smoothstep(-1.,2.,lead-x);
        light *= 1.-.89*penumbra*band(z,.9*(x/min(-1.,lead)),.38);
        float grit = noise2(floor(vec2(chain,z)*36.))-.5;
        float shoulder = 1.-band(z-1.83,4.6,.12);
        vec3 base = mix(vec3(.113,.147,.191),vec3(.054,.084,.104),shoulder);
        base += .021 * band(abs(z)-.78,.19,.18);
        base += light*vec3(.45,.49,.54);
        base += grit*(.031+.045*light) * (1.-smoothstep(.07,.37,f));
        float dash = band(mod(chain,12.)-6.,1.6,f);
        float edge = max(band(z+1.83,.075,w),dash*band(z-1.83,.072,w));
        vec3 paint = vec3(.36,.41,.49) + .8*light;
        base = mix(base,paint,edge);
        base = mix(base,paint*vec3(1.,.72,.18),band(z-5.49,.085,w));
        base += band(abs(z)-1.83,.067,w)*band(mod(chain,6.)-1.,.08,f)*vec3(.65,.76,.85);
        // Running lights reflected behind each vehicle.
        vec2 sideCar = vec2(x-passing,z-3.66);
        vec2 leadCar = vec2(x-lead,z);
        float tails = spot(vec2((x-2.75)*.86,(abs(world.z)-.67)*3.3))*(.14+braking*.48)
          + .37*spot(vec2((leadCar.x-3.)*.63,(abs(z)-.66)*3.2))
          + .18*spot(vec2((sideCar.x-2.8)*.87,(abs(sideCar.y)-.66)*3.6));
        base += vec3(1.,.035,.07)*tails;
        base += vec3(.19,.23,.28)*spot(vec2((sideCar.x+8.)*.16,sideCar.y*.55));
        // Receiver footprints illuminate with their measured signals.
        float nearProbe = x-sensors.x;
        float visible = length(vec2(nearProbe,z+1.83));
        float exposure = length(vec2(nearProbe,z-3.66));
        base += vec3(.01,.79,.94)*sensors.y*(band(visible-.60,.048,w)+.63*exp(-visible*2.));
        base += vec3(.94,.42,.03)*sensors.z*(band(exposure-.60,.048,w)+.63*exp(-exposure*2.));
        // Diagnostic overlays lock onto the lane edge, rear-quarter
        // detection area and stopped vehicle in their respective trials.
        if (alert == 1.) {
          float line = band(z+1.83,.07,w) + .46*exp(-abs(z+1.83)*3.);
          base += vec3(.08,.79,.99)*line*band(x+3.,6.5,1.1);
        } else if (alert == 2.) {
          vec2 p = vec2((x-1.85)/5.6,(world.z-.82)/4.);
          float radius = length(p);
          float arcs = band(mod(radius,.30)-.15,.017,.009);
          base += vec3(1.,.52,.065)*smoothstep(.0,.14,p.y)*(.19+.67*arcs)*(1.-smoothstep(.8,1.,radius));
        } else if (alert == 3.) {
          float ring = max(abs(leadCar.x)/2.1,abs(z));
          float line = band(ring-1.42,.045,w)*step(.65,abs(z))*step(1.55,abs(leadCar.x));
          base += vec3(1.,.045,.03)*(line + .6*band(ring-1.42,.15,.42));
        }
        base *= 1. - .90*max(shade(leadCar),shade(sideCar));
        float fog = smoothstep(32.,170.,length(cameraPosition-world));
        outputColor(mix(base,vec3(.206,.267,.384),fog));
      }`,
  })
  const road = new T.Mesh(new T.PlaneGeometry(410, 410), material)
  road.rotation.x = -Math.PI / 2
  road.position.y = -0.004
  road.name = 'Headlight range'
  return road
}

// Batch the repeating guardrail sections and the paired reflectors.
function margins() {
  const props = []
  function box(color, x, y, z, length, height, width) {
    props.push([color, x, y, z, length, height, width])
  }
  for (const z of [-4.5, 8.16]) {
    const side = Math.sign(z)
    for (const y of [0.41, 0.57]) {
      box(0x202c3e, 0, y, z, 360, 0.165, 0.08)
      box(0x48556c, 0, y + 0.05, z - side * 0.043, 360, 0.042, 0.034)
    }
    for (let x = -180; x < 180; x += 4) {
      box(0x253246, x, 0.35, z + side * 0.09, 0.16, 0.7, 0.11)
      if (x % 12 === 0) {
        box(0x718497, x, 0.77, z, 0.084, 0.25, 0.115)
        box(side < 0 ? 0xeaf9ff : 0xffbc52, x, 0.865, z, 0.09, 0.078, 0.124)
      }
    }
  }
  // Static beacons along the far perimeter give depth behind the barriers.
  for (const z of [-31, 34]) {
    for (let x = -168; x <= 168; x += 24) {
      box(0x1d2b3e, x, 2.3, z, 0.13, 4.6, 0.13)
      box(0xff7650, x, 4.64, z, 0.17, 0.17, 0.17)
      for (const dx of [-1.4, 0, 1.4]) box(0xffcc7b, x + dx, 0.3, z, 0.3, 0.2, 0.31)
    }
  }
  const rail = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), props.length)
  const item = new T.Object3D(),
    rgb = new T.Color()
  props.forEach(([color, x, y, z, length, height, width], index) => {
    item.position.set(x, y, z)
    item.scale.set(length, height, width)
    item.updateMatrix()
    rail.setColorAt(index, rgb.setHex(color))
    rail.setMatrixAt(index, item.matrix)
  })
  return rail
}

function receiver(z, height, color) {
  const stand = new T.Group()
  stand.position.z = z
  const solid = new T.MeshStandardMaterial({ color: 0x99a4b6 })
  const foot = new T.Mesh(new T.CylinderGeometry(0.105, 0.19, 0.07, 10), solid)
  foot.position.y = 0.035
  const mast = new T.Mesh(new T.CylinderGeometry(0.024, 0.027, height, 8), solid)
  mast.position.y = height / 2
  const sensor = new T.Mesh(new T.BoxGeometry(0.14, 0.14, 0.17), solid)
  sensor.position.y = height
  const lamp = new T.Mesh(new T.CircleGeometry(0.063, 12), new T.MeshBasicMaterial({ color }))
  lamp.position.set(0.071, height, 0)
  lamp.rotation.y = Math.PI / 2
  stand.add(foot, mast, sensor, lamp)
  return stand
}

function illuminateTraffic(car) {
  // Reuse the emissive strip shapes already painted into the traffic mesh.
  const { color } = car.children[0].geometry.attributes
  for (let i = 0; i < color.count; i++) {
    const r = color.getX(i),
      g = color.getY(i),
      b = color.getZ(i)
    if (r > 0.99 && g < 0.02) color.setXYZ(i, 3.8, 0.015, 0.04)
    if (b > 0.99 && g > 0.88) color.setXYZ(i, 8, 10, 12)
  }
}

export function makeNightRig({ scene }, test) {
  const root = new T.Group()
  root.name = 'Night proving ground'
  const oldFog = scene.fog
  const oldBackground = scene.background
  const oldEnvironment = scene.environmentIntensity
  const lights = scene.children
    .filter((l) => l.isLight)
    .map((l) => [l, l.intensity, l.color.clone()])
  scene.environmentIntensity = 0.18
  scene.background = new T.Color(horizon)
  scene.fog = new T.Fog(horizon, 32, 170)
  for (const [light, intensity] of lights) {
    light.color.setHex(0xcadfff)
    light.intensity = intensity * 0.34
  }

  const beam = pattern(test.variant === 'high')
  const road = course(beam)
  const rail = margins()
  const probes = new T.Group()
  probes.name = 'Photometers'
  probes.add(receiver(-laneWidth / 2, 0.25, 0x83ffff), receiver(laneWidth, 1.1, 0xffb65f))
  const cars = createCars()
  const passing = cars(0, 0x398bdf),
    stopped = cars(2, 0xc8d5e0)
  illuminateTraffic(stopped)
  illuminateTraffic(passing)
  root.add(skyDome(), road, rail, probes, passing, stopped)
  function update({ motion: m }) {
    rail.position.set(m.distance % 24, 0, -m.lateral)
    probes.position.set(m.distance - probeDistance - nose, 0, -m.lateral)
    // Recess the detectors before the second car reaches the test gates.
    probes.scale.y = 1 - T.MathUtils.smoothstep(probes.position.x, 0.4, 6)
    probes.visible = probes.scale.y > 0
    stopped.position.set(-nose - m.gap - 4.695 / 2, 0, -m.lateral)
    passing.position.set(m.passingX, 0, laneWidth - m.lateral)
    for (const axle of passing.userData.wheels)
      axle.rotation.z = m.passingDistance / passing.userData.radius
    const u = road.material.uniforms
    u.travel.value = m.distance
    u.lateral.value = m.lateral
    u.yaw.value = m.yaw
    u.sensors.value.set(
      probes.position.x,
      Math.min(1, m.edge / 5),
      Math.sqrt(m.glare / (m.glare + 1)),
    )
    u.passing.value = m.passingX
    u.lead.value = stopped.position.x
    u.alert.value = m.alert === 'lane' ? 1 : m.alert === 'blind' ? 2 : m.alert === 'forward' ? 3 : 0
    u.braking.value = +m.braking
  }

  function dispose() {
    root.removeFromParent()
    const owned = new Set([beam])
    root.traverse((o) => {
      if (o.isMesh) owned.add(o.geometry).add(o.material)
      if (o.isInstancedMesh) owned.add(o)
    })
    for (const resource of owned) resource.dispose()
    scene.fog = oldFog
    scene.background = oldBackground
    scene.environmentIntensity = oldEnvironment
    for (const [light, intensity, color] of lights) {
      light.intensity = intensity
      light.color.copy(color)
    }
  }
  return { root, update, dispose }
}
