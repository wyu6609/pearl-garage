import * as THREE from 'three'
import { shape } from './surface'

// A soft flare follows only the two round projector pupils. The model
// occludes both points from the rear and the far one from the side.
function makeFlare(pupils) {
  const geometry = new THREE.BufferGeometry().setFromPoints(
    pupils.map((p) => new THREE.Vector3(...shape(...p))),
  )
  const material = new THREE.ShaderMaterial({
    uniforms: { size: { value: 0 }, intensity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float size;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * p;
        gl_PointSize = clamp(size * projectionMatrix[1][1] / -p.z, 4., 230.);
      }`,
    fragmentShader: `
      uniform float intensity;
      void main() {
        vec2 r = gl_PointCoord - .5;
        float d = dot(r,r);
        float halo = .61*exp(-d*125.) + .17*exp(-d*23.);
        float streak = exp(-r.y*r.y*1700. - r.x*r.x*19.);
        gl_FragColor = vec4(.8,.91,1.,(halo + .16*streak)*intensity);
      }`,
  })
  const flare = new THREE.Points(geometry, material)
  flare.renderOrder = 4
  return flare
}

// Light falling on the floor gives the beam a direction as the model turns.
function makeFootprint() {
  const material = new THREE.ShaderMaterial({
    uniforms: { high: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 ground;
      void main(){
        ground=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 ground;
      uniform float high;
      void main() {
        float dist = 1.98 - ground.x;
        float width = .24 + dist * .35;
        float across = (abs(ground.y) - .72) / width;
        float edge = 1. - smoothstep(.25, 1., abs(across));
        float footprint = smoothstep(.05,.7,dist)*(1.-smoothstep(.68,2.3+high*1.5,dist));
        gl_FragColor=vec4(.75,.88,1.,edge*footprint*(.21+.18*high));
      }`,
  })
  const light = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), material)
  light.position.set(-4.13, 0.008, 0)
  light.rotation.x = -Math.PI / 2
  return light
}

// A depth-tested veil of scattered light follows the LED light guides all
// the way around the fender. The body hides the far side as the camera orbits.
export function runningLights(body) {
  // The hatch and both quarter panels share the same lens materials.
  const rear = new Set()
  body.traverse(({ material }) => {
    if (material?.userData.runningIntensity) rear.add(material)
  })
  const lens = body.children.find((o) => o.material?.name === 'pearl-drl')?.material
  if (!lens) return () => {}
  const prisms = body.children.find((o) => o.material?.name === 'pearl-drl-prisms')?.material
  const projector = body.children.find((o) => o.material?.name === 'pearl-projector').material
  const flare = makeFlare(projector.userData.pupils)
  const footprint = makeFootprint()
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
      uniforms: { strength: { value: 1 }, height: { value: 500 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: `
        uniform float height;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(height*.097*projectionMatrix[1][1]/-p.z,5.,180.);
        }`,
      fragmentShader: `
        uniform float strength;
        void main(){
          vec2 delta=gl_PointCoord-.5;
          float square=dot(delta,delta);
          float halo=.041*exp(-square*113.)+.012*exp(-square*26.);
          gl_FragColor=vec4(mix(vec3(.73,.86,1.),vec3(.97,.99,1.),exp(-square*91.)),strength*halo);
        }`,
    }),
  )
  glow.frustumCulled = false
  glow.renderOrder = 3
  body.add(glow, flare, footprint)
  return (on, high, angle, height, view) => {
    for (const mat of rear) mat.emissiveIntensity = on ? mat.userData.runningIntensity : 0
    projector.uniforms.beam.value = on ? (high ? 2 : 1) : 0
    footprint.visible = on && view === 'exterior'
    footprint.material.uniforms.high.value = Number(high)
    lens.emissive.setHex(0xd9edff)
    lens.emissiveIntensity = on ? 3.8 : 0
    lens.color.setHex(on ? 0xf6fdff : 0xa7b4c4)
    if (prisms) {
      prisms.emissive.setHex(0xc3dfff)
      prisms.emissiveIntensity = on ? 0.56 : 0
    }
    const facing = THREE.MathUtils.smoothstep(Math.cos(angle), -0.25, 0.84)
    const outward = view === 'exterior' || view === 'lampLeft' || view === 'lampRight'
    flare.visible = on && outward && facing > 0
    flare.material.uniforms.size.value = height * (high ? 0.29 : 0.149)
    flare.material.uniforms.intensity.value = facing * facing * (high ? 1 : 0.47)
    glow.visible = on && outward && facing > 0
    glow.material.uniforms.height.value = height
    glow.material.uniforms.strength.value = facing
  }
}
