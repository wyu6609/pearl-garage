import * as THREE from 'three'
import { shape } from './surface.js'

const { smoothstep, lerp } = THREE.MathUtils

// The guide, prisms and their halo share one moving edge in body coordinates.
// Both sides light up from the grille out without splitting the batched meshes.
const sweepShader = `
  uniform float edge;
  varying float lit;
  float guideLight(float z) { return smoothstep(-.025,.025,edge-abs(z)); }
`
function sweepMaterial(material, edge) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.edge = edge
    shader.vertexShader =
      sweepShader +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlit = guideLight(position.z);',
      )
    shader.fragmentShader =
      'varying float lit;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= lit;',
      )
  }
}

// Depth-test the light spill at its source so the body hides far-side lamps.
function makeFlare(pupils, tint = [0.8, 0.91, 1]) {
  const geometry = new THREE.BufferGeometry().setFromPoints(
    pupils.map((p) => new THREE.Vector3(...shape(...p))),
  )
  const axes = pupils.flatMap(([x]) => [Math.sign(x), 0, 0])
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(axes, 3))
  const material = new THREE.ShaderMaterial({
    uniforms: { size: { value: 0 }, intensity: { value: 0 }, tint: { value: tint } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float size;
      varying float facing;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        // Stop the halo from leaking around a mirror or fender when
        // the camera sees the back of the lamp.
        facing = smoothstep(-.65, -.1, (mat3(modelViewMatrix) * normal).z);
        gl_Position = projectionMatrix * p;
        gl_PointSize = clamp(size * projectionMatrix[1][1] / -p.z, 4., 230.);
      }`,
    fragmentShader: `
      uniform float intensity;
      uniform vec3 tint;
      varying float facing;
      void main() {
        vec2 r = gl_PointCoord - .5;
        float d = dot(r,r);
        float halo = .61*exp(-d*125.) + .17*exp(-d*23.);
        float streak = exp(-r.y*r.y*1700. - r.x*r.x*19.);
        gl_FragColor = vec4(tint,(halo + .16*streak)*intensity*facing);
      }`,
  })
  const flare = new THREE.Points(geometry, material)
  flare.renderOrder = 4
  return flare
}

// The last two amber sources share the front door's hinge. Rotate just
// these positions and their emission axes, retaining one draw per side.
function mirrorMotion(geometry, door, first) {
  const { position, normal } = geometry.attributes
  const offsets = []
  for (let i = first; i < position.count; i++)
    offsets.push(new THREE.Vector3().fromBufferAttribute(position, i).sub(door.position))
  const point = new THREE.Vector3()
  const axis = new THREE.Vector3()
  let previous = 0
  return () => {
    if (door.rotation.y === previous) return
    previous = door.rotation.y
    axis.set(-1, 0, 0).applyQuaternion(door.quaternion)
    for (let i = 0; i < offsets.length; i++) {
      point.copy(offsets[i]).applyQuaternion(door.quaternion).add(door.position)
      position.setXYZ(first + i, point.x, point.y, point.z)
      normal.setXYZ(first + i, axis.x, axis.y, axis.z)
    }
    position.needsUpdate = normal.needsUpdate = true
    geometry.computeBoundingSphere()
  }
}

// A depth-tested veil of scattered light follows the LED light guides all
// the way around the fender. The body hides the far side as the camera orbits.
export function runningLights(body) {
  // The hatch and both quarter panels share the same lens materials.
  const rear = new Set()
  const signals = new Set()
  let reverse
  body.traverse(({ material }) => {
    if (material?.userData.runningIntensity) rear.add(material)
    if (material?.userData.turnSide) signals.add(material)
    if (material?.name === 'reverse-lamp') reverse = material
  })
  const lens = body.children.find((o) => o.material?.name === 'pearl-drl')?.material
  if (!lens) return () => {}
  const prisms = body.children.find((o) => o.material?.name === 'pearl-drl-prisms')?.material
  const projector = body.children.find((o) => o.material?.name === 'pearl-projector').material
  const edge = { value: 1 }
  sweepMaterial(lens, edge)
  if (prisms) sweepMaterial(prisms, edge)
  const flare = makeFlare(projector.userData.pupils)
  const backup = reverse?.userData.emitters && makeFlare(reverse.userData.emitters)
  if (backup) body.add(backup)
  const spill = new Map()
  for (const mat of [...signals, ...rear]) {
    const { emitters, turnSide, mirrorEmitters } = mat.userData
    if (!emitters) continue
    const sources = mirrorEmitters ? emitters.concat(mirrorEmitters) : emitters
    const points = makeFlare(sources, turnSide ? [1, 0.53, 0.025] : [1, 0.045, 0.065])
    const door = mirrorEmitters && body.getObjectByName(turnSide > 0 ? 'frontLeft' : 'frontRight')
    const follow = door && mirrorMotion(points.geometry, door, emitters.length)
    points.material.uniforms.intensity.value = turnSide ? 0.91 : 0.21
    body.add(points)
    spill.set(mat, { points, follow })
  }
  // Sample the same paths that generated the two guides, including the
  // step at the grille. Even spacing prevents a bright dot at each corner.
  const pts = []
  for (const path of lens.userData.paths) {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...shape(...p))))
    pts.push(...curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.005)))
  }
  const glow = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.ShaderMaterial({
      uniforms: { edge, strength: { value: 1 }, height: { value: 500 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader:
        sweepShader +
        `
        uniform float height;
        void main(){
          lit=guideLight(position.z);
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(height*.097*projectionMatrix[1][1]/-p.z,5.,180.);
        }`,
      fragmentShader: `
        varying float lit;
        uniform float strength;
        void main(){
          vec2 delta=gl_PointCoord-.5;
          float square=dot(delta,delta);
          float halo=.041*exp(-square*113.)+.012*exp(-square*26.);
          gl_FragColor=vec4(mix(vec3(.73,.86,1.),vec3(.97,.99,1.),exp(-square*91.)),lit*strength*halo);
        }`,
    }),
  )
  glow.frustumCulled = false
  glow.renderOrder = 3
  body.add(glow, flare)
  return (on, high, angle, height, view, welcome, drive, night = 0, hazards = false, testing = false) => {
    // Only the front optics participate in the greeting. Let the projectors
    // follow the light guides, then ease back to the selected power state.
    const t = welcome ?? 1
    const settle = smoothstep(t, 0.73, 1)
    const guide = on ? 1 : 1 - settle
    const low = guide * smoothstep(t, 0.4, 0.64)
    edge.value = lerp(0.425, 0.955, smoothstep(t, 0, 0.52))
    for (const mat of rear) {
      const { runningIntensity, brakeIntensity } = mat.userData
      mat.emissiveIntensity = !on && !testing ? 0 : drive?.braking ? brakeIntensity : runningIntensity
    }
    if (reverse) {
      reverse.emissive.setHex(0xe5f3ff)
      reverse.emissiveIntensity = on && drive?.reverse ? 2.8 : 0
      if (backup) {
        backup.visible = view === 'exterior' && reverse.emissiveIntensity > 0
        backup.material.uniforms.size.value = height * 0.16
        backup.material.uniforms.intensity.value = 0.56
      }
    }
    for (const mat of signals)
      mat.visible = hazards || (on && drive?.blink === mat.userData.turnSide)
    for (const [mat, { points, follow }] of spill) {
      const amber = mat.userData.turnSide
      points.visible =
        view === 'exterior' && (amber ? mat.visible : on && (drive?.braking || night > 0))
      if (points.visible) follow?.()
      if (!amber) points.material.uniforms.intensity.value = drive?.braking ? 0.21 : 0.063 * night
      points.material.uniforms.size.value = height * (amber ? 0.135 : 0.093 + 0.038 * night)
    }
    projector.uniforms.beam.value = on && high ? 2 : low
    lens.emissive.setHex(0xd9edff)
    lens.emissiveIntensity = 3.8 * guide
    lens.color.setHex(on ? 0xf6fdff : 0xa7b4c4)
    if (prisms) {
      prisms.emissive.setHex(0xc3dfff)
      prisms.emissiveIntensity = 0.56 * guide
    }
    const facing = smoothstep(Math.cos(angle), -0.25, 0.84)
    const outward = view === 'exterior' || view === 'lampLeft' || view === 'lampRight'
    flare.visible = low > 0 && outward && facing > 0
    flare.material.uniforms.size.value = height * (high ? 0.29 : lerp(0.255, 0.149, settle))
    flare.material.uniforms.intensity.value =
      low * facing * facing * (high ? 1 : lerp(1, 0.47 + 0.34 * night, settle))
    glow.visible = guide > 0 && outward && facing > 0
    glow.material.uniforms.height.value = height
    glow.material.uniforms.strength.value = guide * facing * lerp(1.7, 1, settle)
  }
}
