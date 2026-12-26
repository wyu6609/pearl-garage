import * as T from 'three'
import { tunnelAt, jerseyAt, tourStation } from './tour.js'
import { junctions, routeLength } from './route.js'

// A single draw of narrow rain streaks in road space. Falling drops wrap
// around Pearl, so looking sideways or backwards changes their perspective.
export function makeRain(density = 1) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3),
  )
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  let seed = 3487
  const seeds = Float32Array.from({ length: 4 * Math.ceil(4600 * density) }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  geometry.setAttribute('drop', new T.InstancedBufferAttribute(seeds, 4))
  const uniforms = {
    clock: { value: 0 },
    travel: { value: 0 },
    speed: { value: 0 },
    lane: { value: 0 },
    lateral: { value: 0 },
    strength: { value: 0 },
    dark: { value: 0 },
    bridge: { value: new T.Vector2() },
  }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms,
    vertexShader: `
      attribute vec4 drop;
      uniform float clock,travel,speed,lane,lateral;
      uniform vec2 bridge;
      varying float opacity;
      void main() {
        vec3 point = vec3(mod(64.*drop.x+travel,64.)-32.,
                          mod(10.*drop.y-clock*(6.5+3.*drop.w),10.),
                          mod(26.*drop.z+clock*.8-lane,26.)-13.);
        vec3 delta = point-cameraPosition;
        float dist = length(delta);
        float fade = smoothstep(1.2,3.,dist)*(1.-smoothstep(14.,30.,dist));
        fade *= smoothstep(bridge.y-.3,bridge.y+.3,abs(point.x-bridge.x));
        if (fade <= 0.) {
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec3 velocity = vec3(speed,-6.5-3.*drop.w,.8-lateral);
        vec3 sideways = normalize(cross(delta,velocity));
        point -= velocity * (.011+.008*drop.w)*position.y;
        point += sideways * position.x * (.003+.00044*dist);
        opacity = fade * (.28+.65*drop.w)*(1.-.82*position.y);
        gl_Position = projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader: `
      uniform float strength, dark;
      varying float opacity;
      void main(){
        gl_FragColor=vec4(mix(vec3(.83,.89,.94),vec3(.54,.71,.88),dark),
          strength * opacity * (.42-.13*dark));
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Highway rainfall'
  mesh.frustumCulled = false
  mesh.renderOrder = 50
  function update(drive, small) {
    const { rain, night } = drive.conditions
    mesh.visible = rain > 0.005
    if (!mesh.visible) return
    geometry.instanceCount = drive.reduced ? 1000 : Math.ceil((small ? 3000 : 4600) * density)
    uniforms.clock.value = drive.elapsed
    uniforms.travel.value = drive.distance % 64
    uniforms.speed.value = drive.speed
    uniforms.lane.value = drive.offset
    uniforms.lateral.value = drive.speed * Math.tan(drive.yaw)
    uniforms.strength.value = rain
    uniforms.dark.value = night
    // Keep the section under a bridge dry as it passes overhead.
    const position = drive.distance % routeLength
    uniforms.bridge.value.set(-100, 0)
    if (Math.abs(drive.offset) > 25) {
      const s = tourStation(drive.distance)
      uniforms.bridge.value.set(s - (tunnelAt + jerseyAt) / 2, (jerseyAt - tunnelAt) / 2)
      if (drive.cover === 1 && s > tunnelAt + 32 && s < jerseyAt - 32) mesh.visible = false
      return
    }
    for (const j of junctions) {
      const dx = position - j.at - (j.loop ? 2.25 : 0)
      if (Math.abs(dx) < 40) uniforms.bridge.value.set(dx, j.loop ? 3.1 : 6.3)
    }
  }
  return { mesh, update }
}
