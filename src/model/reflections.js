import * as T from 'three'
import { frameMirror, mirrorTarget, mirrorWindow } from './mirrorCapture.js'
import { shape } from './surface.js'
import { allPanels } from '../inspection.js'
import { mirrorCenter, mirrorNormal, mirrorSpan as halfHeight } from './sightlines.js'

// Each glass face samples a rear-facing camera attached to its own housing.
// The reflected eye ray moves every frame. The views of the seats and bodywork
// only need to be captured again when the doors or liftgate change position.
const aspect = 2

export function mirrorGlass(side) {
  const center = mirrorCenter(side)
  const glass = new T.ShaderMaterial({
    name: 'rear-facing-mirror',
    side: T.DoubleSide,
    uniforms: {
      center: { value: center },
      inset: { value: new T.Vector4() },
      glassCenter: { value: new T.Vector3(...shape(center.x, center.y, center.z)) },
      wing: { value: side },
      aim: { value: mirrorNormal(side) },
      span: { value: new T.Vector2(halfHeight * aspect, halfHeight) },
      crop: { value: mirrorWindow(side, false) },
      reflection: { value: null },
      rearRoad: { value: null },
      onRoad: { value: false },
    },
    vertexShader: `
      #include <morphtarget_pars_vertex>
      uniform vec3 center;
      uniform vec3 glassCenter;
      uniform float wing;
      uniform vec4 inset;
      varying vec2 border;
      varying vec3 toEye;
      varying vec3 offset;
      void main() {
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 eye = modelViewMatrix * vec4(transformed, 1.);
        toEye = -eye.xyz * mat3(modelViewMatrix);
        offset = position - center;
        gl_Position = projectionMatrix * eye;
        // Match the rounded rim in mirrors.js while preserving the real
        // eye ray for the reflection. Only the on-screen placement changes.
        if (inset.z > 0.) {
          vec3 face = position - glassCenter;
          float v = face.y / .074;
          float u = (face.z * wing - .006 * v) / (.119 - .006 * v);
          v = (face.y - .004 * u) / (.074 - .009 * u);
          border = vec2(u,v) / .86;
          gl_Position = vec4(inset.xy + vec2(-face.z,face.y) * inset.zw, -.999, 1.);
        }
      }
    `,
    fragmentShader: `
      uniform float wing;
      uniform vec3 aim;
      uniform vec2 span;
      uniform vec4 crop;
      uniform sampler2D reflection;
      uniform sampler2D rearRoad;
      uniform bool onRoad;
      uniform vec4 inset;
      varying vec2 border;
      varying vec3 toEye;
      varying vec3 offset;

      // The silver backing picks up the studio horizon beyond the car.
      vec3 studio(vec3 ray) {
        float h = ray.y + .075 - .1 * ray.z;
        vec3 c = mix(vec3(.27,.31,.37), vec3(.72,.83,.97), smoothstep(-.04,.02,h));
        c *= 1. - .58 * smoothstep(.03,.68,h);
        c += .25 * smoothstep(.05,.65,-h);
        c += .46 * (1. - smoothstep(.012,.046,abs(h - .26 - ray.z*.09)));
        c += .34 * (1. - smoothstep(.015,.075,abs(h + .31 - ray.x*.24)));
        c += .16 * (1. - smoothstep(.018,.06,abs(h + .45 + ray.z*.24)));
        c += .26 * (1. - smoothstep(.03,.21,abs(ray.z + .31))) * smoothstep(.0,.35,h);
        return c;
      }
      void main() {
        // Slight convexity broadens the field at each outer edge.
        vec3 normal = aim;
        float outer = max(0.,wing*offset.z/.102);
        float sweep = wing > 0. ? 1.28 : 1.88;
        normal.yz += offset.yz * mix(vec2(.34), vec2(1.4,sweep+.56*outer*outer), abs(wing));
        vec3 ray = reflect(-normalize(toEye), normalize(normal));
        vec2 plane = ray.zy / (max(ray.x,.001) * span);
        vec2 uv = (.5 + .5 * plane - crop.xy) / crop.zw;
        vec4 view = texture2D(reflection, uv, -.35);
        float inside = step(.01,ray.x) * (1. - smoothstep(.83,1.,max(abs(plane.x),abs(plane.y))));
        vec3 sky = onRoad ? texture2D(rearRoad, clamp(uv, .001, .999), -.35).rgb : studio(ray);
        // From outside the wing mirror catches the darker studio wall.
        // Leave the driver's sightline and live highway capture untouched.
        if (!onRoad) {
          float outside = smoothstep(.0, .35, wing * normalize(toEye).z);
          sky *= mix(1., .075 + .18 * smoothstep(.04, .3, ray.y), outside);
        }
        vec3 color = mix(sky, view.rgb + sky * (1. - view.a), inside);
        float glint = pow(1. - abs(dot(normalize(toEye),normalize(normal))), 4.);
        color = color * vec3(.80,.89,.98) + vec3(.014,.020,.028) + .14 * glint;
        if (inset.z > 0.) {
          vec2 q = abs(border);
          float r = dot(q*q,q);
          color = mix(color, vec3(.008,.01,.016), smoothstep(.73,.82,r));
          color += .085 * smoothstep(.9,.99,r);
        }
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  return glass
}

export function createMirrors(body, scene, renderer) {
  const camera = new T.PerspectiveCamera(
    T.MathUtils.radToDeg(2 * Math.atan(halfHeight)),
    aspect,
    0.04,
    6,
  )
  const look = new T.Vector3()
  const localEye = new T.Vector3()
  const mirrors = []
  body.traverse((mesh) => {
    if (mesh.material?.name !== 'rear-facing-mirror') return
    const { center, reflection, wing } = mesh.material.uniforms
    const target = wing.value ? mirrorTarget(832, 576) : mirrorTarget(1280, 512)
    reflection.value = target.texture
    mirrors.push({ mesh, center: center.value, target, wing: wing.value })
  })
  function update(
    eye,
    opened,
    cabin,
    occupied,
    loaded,
    seated = false,
    passenger = false,
    roof = false,
  ) {
    // Cache in the vehicle's frame of reference. Idling, zooming and orbiting
    // do not require any additional passes over the car.
    let pose =
      Number(cabin) +
      2 * Number(occupied) +
      4 * Number(loaded) +
      8 * Number(seated) +
      16 * Number(passenger) +
      32 * Number(roof)
    for (const key of allPanels) {
      if (key === 'hood') continue
      const openness = opened[key] || 0
      if (openness > 0 && openness < 1) return
      pose = 2 * pose + openness
    }
    let capturing = false
    for (const mirror of mirrors) {
      const { mesh, center, target, wing } = mirror
      if (mirror.pose === pose) continue
      mesh.worldToLocal(localEye.copy(eye.position)).sub(center)
      if (localEye.dot(mesh.material.uniforms.aim.value) <= 0) continue
      if (!capturing) {
        for (const other of mirrors) other.mesh.visible = false
        capturing = true
      }
      const crop = mirrorWindow(wing, seated)
      mesh.material.uniforms.crop.value = crop
      frameMirror(camera, crop)
      camera.position.copy(center).applyMatrix4(mesh.matrixWorld)
      camera.up.set(0, 1, 0).transformDirection(mesh.matrixWorld)
      camera.lookAt(look.set(1, 0, 0).transformDirection(mesh.matrixWorld).add(camera.position))
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      mirror.pose = pose
    }
    if (capturing) {
      renderer.setRenderTarget(null)
      for (const { mesh } of mirrors) mesh.visible = true
    }
  }
  function setRoad(textures) {
    for (const { mesh, wing } of mirrors) {
      const texture = textures?.[wing] ?? null
      mesh.material.uniforms.rearRoad.value = texture
      mesh.material.uniforms.onRoad.value = !!texture
    }
  }
  // Draw only the two glass meshes over the headliner. Reuse the captured
  // textures and the seated eye, without rendering either environment again.
  function drawInsets(eye, width, height, header = 106) {
    const size = Math.min(0.265 * width, 0.196 * height, 155)
    const top = Math.max(height * 0.198, header + 9 + size * 0.32)
    for (const { mesh, wing } of mirrors) {
      if (!wing) continue
      const inset = mesh.material.uniforms.inset.value
      const cull = mesh.frustumCulled
      try {
        mesh.frustumCulled = false
        inset.set(
          -wing * (0.92 - size / width),
          1 - (2 * top) / height,
          size / (0.103 * width),
          size / (0.103 * height),
        )
        renderer.render(mesh, eye)
      } finally {
        inset.set(0, 0, 0, 0)
        mesh.frustumCulled = cull
      }
    }
  }
  // Layer 1 contains the grid, course and tire tracks. Use the same crop
  // as the cached body reflections, but refresh the surroundings as Pearl
  // moves. The fixed captures stay in vehicle coordinates.
  let practice
  function practiceView(car) {
    if (!practice) {
      const lens = new T.PerspectiveCamera(camera.fov, aspect, 0.06, 145)
      lens.layers.set(1)
      practice = { lens, background: new T.Color(0xe2e5e8), textures: {}, time: -1 }
      for (const m of mirrors) {
        m.practice = mirrorTarget(m.wing ? 288 : 384, m.wing ? 180 : 144)
        practice.textures[m.wing] = m.practice.texture
      }
    }
    const { lens, textures, time } = practice
    if (
      car.elapsed >= time &&
      (car.elapsed - time < 1 / 14 ||
        (practice.x === car.x &&
          practice.z === car.z &&
          practice.yaw === car.yaw &&
          car.elapsed - time < 0.4))
    )
      return textures
    const background = scene.background
    const previous = renderer.getRenderTarget()
    try {
      scene.background = practice.background
      for (const m of mirrors) {
        lens.position.copy(m.center).applyMatrix4(m.mesh.matrixWorld)
        lens.rotation.set(0, car.yaw - Math.PI / 2, 0)
        frameMirror(lens, mirrorWindow(m.wing, true))
        renderer.setRenderTarget(m.practice)
        renderer.render(scene, lens)
      }
      Object.assign(practice, { time: car.elapsed, x: car.x, z: car.z, yaw: car.yaw })
    } finally {
      renderer.setRenderTarget(previous)
      scene.background = background
    }
    return textures
  }
  function sideAt(raycaster) {
    for (const { mesh, wing } of mirrors) {
      if (raycaster.intersectObject(mesh, false).length) return wing
    }
    return null
  }
  return {
    update,
    setRoad,
    drawInsets,
    practiceView,
    sideAt,
    dispose() {
      for (const m of mirrors) {
        m.target.dispose()
        m.practice?.dispose()
      }
    },
  }
}
