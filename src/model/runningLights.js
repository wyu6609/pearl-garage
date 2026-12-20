import * as THREE from 'three'
import { shape } from './surface'

// A depth-tested veil of scattered light follows the LED light guides all
// the way around the fender. The body hides the far side as the camera orbits.
export function runningLights(body) {
  const lens = body.children.find((o) => o.material?.name === 'pearl-drl')?.material
  if (!lens) return () => {}
  const prisms = body.children.find((o) => o.material?.name === 'pearl-drl-prisms')?.material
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
  body.add(glow)
  return (on, angle, height) => {
    lens.emissive.setHex(0xd9edff)
    lens.emissiveIntensity = on ? 3.8 : 0
    lens.color.setHex(on ? 0xf6fdff : 0xa7b4c4)
    if (prisms) {
      prisms.emissive.setHex(0xc3dfff)
      prisms.emissiveIntensity = on ? 0.56 : 0
    }
    const facing = THREE.MathUtils.smoothstep(Math.cos(angle), -0.25, 0.84)
    glow.visible = on && facing > 0
    glow.material.uniforms.height.value = height
    glow.material.uniforms.strength.value = facing
  }
}
