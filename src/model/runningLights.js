import * as THREE from 'three'
import { shape } from './surface'

// A depth-tested veil of scattered light follows the LED light guides all
// the way around the fender. The body hides the far side as the camera orbits.
export function runningLights(body) {
  const lens = body.children.find((o) => o.material?.name === 'pearl-drl')?.material
  if (!lens) return () => {}
  const guide = [
    [-2.179, 0.959, 0.476],
    [-2.174, 0.924, 0.535],
    [-2.147, 0.934, 0.62],
    [-2.094, 0.948, 0.734],
    [-2.038, 0.962, 0.82],
    [-1.931, 0.987, 0.888],
    [-1.895, 1.007, 0.888],
  ]
  const pts = []
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3(
      guide.map(([x, y, z]) => new THREE.Vector3(...shape(x - 0.013, y, side * (z + 0.006)))),
    )
    pts.push(...curve.getSpacedPoints(24))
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
          gl_PointSize=clamp(height*.132*projectionMatrix[1][1]/-p.z,5.,128.);
        }`,
      fragmentShader: `
        uniform float strength;
        void main(){
          vec2 delta=gl_PointCoord-.5;
          float square=dot(delta,delta);
          float halo=.29*exp(-square*138.)+.047*exp(-square*23.);
          gl_FragColor=vec4(mix(vec3(.71,.86,1.),vec3(.965,.985,1.),exp(-square*97.)),strength*halo);
        }`,
    }),
  )
  glow.frustumCulled = false
  glow.renderOrder = 3
  body.add(glow)
  return (on, angle, height) => {
    lens.emissive.setHex(0xcdeeff)
    lens.emissiveIntensity = on ? 3.1 : 0
    lens.color.setHex(on ? 0xf6fdff : 0x9ca5ae)
    const facing = THREE.MathUtils.smoothstep(Math.cos(angle), -0.25, 0.84)
    glow.visible = on && facing > 0
    glow.material.uniforms.height.value = height
    glow.material.uniforms.strength.value = facing
  }
}
