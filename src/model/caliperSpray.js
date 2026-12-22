import * as T from 'three'
import { strutBlue, caliperGray } from '../pearlWheels.js'
import { makeSprayGun, setSprayColor } from './sprayGun.js'

// A short fan of atomized paint, shared by the four nozzles. Advect the
// droplets away from the tip even when the assembly clock runs backwards.
const reach = 0.167
function makeMist() {
  const points = new T.BufferGeometry()
  const seeds = []
  for (let i = 0; i < 600; i++) {
    const angle = i * 2.39996
    const radius = Math.sqrt((i * 0.41421) % 1)
    seeds.push(radius * Math.cos(angle), radius * Math.sin(angle), (i * 0.75488) % 1)
  }
  points.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const finish = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new T.Color() }, flow: { value: 0 },
      travel: { value: 0 }, reach: { value: reach },
    },
    vertexShader: `
      uniform float travel, reach;
      varying float density;
      void main() {
        float t = fract(position.z + travel);
        float fan = .002 + .047 * t;
        vec3 drop = vec3(position.xy * vec2(1., .58) * fan, -reach * t);
        vec4 p = modelViewMatrix * vec4(drop, 1.);
        gl_Position = projectionMatrix * p;
        gl_PointSize = clamp((.55 + 1.5 * t) * projectionMatrix[1][1] / -p.z, 1., 13.);
        density = (.4 + .6 * t) * (1. - .75 * dot(position.xy, position.xy));
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float flow;
      varying float density;
      void main() {
        vec2 uv = gl_PointCoord * 2. - 1.;
        float alpha = 1. - smoothstep(.0, 1., dot(uv, uv));
        gl_FragColor = vec4(color, .52 * flow * density * alpha);
        #include <colorspace_fragment>
      }`,
  })
  const mist = new T.Points(points, finish)
  mist.name = 'Caliper paint mist'
  mist.renderOrder = 2
  return mist
}

export function makeCaliperSpray(wheels) {
  const gun = makeSprayGun()
  const mist = makeMist()
  const hose = new T.Mesh(
    new T.TubeGeometry(new T.CubicBezierCurve3(
      new T.Vector3(0, -0.146, 0.125), new T.Vector3(0, -0.34, 0.125),
      new T.Vector3(0, -0.34, 0.23), new T.Vector3(0, -0.36, 0.62),
    ), 16, 0.005, 8),
    new T.MeshStandardMaterial({ color: 0x1c2835, roughness: 0.63 }),
  )
  gun.add(mist, hose)
  gun.traverse(o => o.layers.set(1))
  const corners = wheels.children.map(hub => {
    const tool = gun.clone()
    const front = hub.position.x < 0
    const sign = Math.sign(hub.position.x * hub.position.z)
    // Match the front and rear castings, which face opposite bumpers.
    tool.rotation.y = -sign * 0.34
    return { hub, tool, sign, x: front ? 0.137 : 0.125, z: front ? 0.039 : 0.028 }
  })
  const uniforms = mist.material.uniforms
  let lastColor, travel = 0, previous
  function update(t, amount, gray) {
    if (t === 0 || t === 1) {
      if (t === previous) return
      for (const { tool } of corners) tool.removeFromParent()
      previous = t
      return
    }
    const color = gray ? caliperGray : strutBlue
    if (lastColor !== color) {
      setSprayColor(gun, color)
      uniforms.color.value.setHex(color).lerp(new T.Color(0xffffff), gray ? 0.52 : 0.09)
      lastColor = color
    }
    travel += Math.abs(t - (previous ?? t)) * 8.3
    previous = t
    uniforms.travel.value = travel
    const edge = Math.min(t, 1 - t)
    uniforms.flow.value = T.MathUtils.smoothstep(edge, 0.15, 0.24)
    const entry = T.MathUtils.smoothstep(edge, 0, 0.16)
    for (const part of [gun, hose]) {
      part.material.opacity = entry
      part.material.transparent = entry < 1
    }
    for (const { hub, tool, sign, x, z } of corners) {
      if (!tool.parent) hub.add(tool)
      tool.position.set(sign * x, sign * (amount - 0.5) * 0.19, z)
      tool.translateZ(reach + (1 - entry) * 0.24)
    }
  }
  return {
    update,
    dispose() {
      for (const { tool } of corners) tool.removeFromParent()
      for (const part of [gun, hose, mist]) {
        part.geometry.dispose()
        part.material.dispose()
      }
    },
  }
}
