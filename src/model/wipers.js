import * as T from 'three'
import { shape } from './surface.js'

// The windshield parameterisation is almost square in metres. Keep the
// blades on its compound curve, including the last few degrees near the pillars.
const blades = [
  { pivot: -0.022, reach: 0.868, height: 0.077, limit: 1.85 },
  { pivot: 0.856, reach: 0.858, height: 0.063, limit: 1.61 },
]
const rise = 0.94
const sweep = 0.76
const period = 2.34 // highway seconds per out-and-back stroke, including dwell

function linkage(wind, material) {
  const index = []
  // A shallow ridge along the blade and a raised link to its central clip.
  // Pose samples also bake in the shaping applied to the batched windshield.
  function pose(amount) {
    const xyz = []
    for (const { pivot, reach, height, limit } of blades) {
      const angle = limit * amount,
        c = Math.cos(angle),
        s = Math.sin(angle)
      for (const arm of [false, true]) {
        const n = arm ? 7 : 18
        for (let i = 0; i <= n; i++) {
          const t = i / n
          const length = reach * t * (arm ? 0.5 : 1)
          const u = pivot - length * c
          const v =
            height +
            rise * length * s +
            (arm ? 0.017 - 0.062 * (1 - t) ** 2 : 0.017 * Math.sin(Math.PI * t))
          const half = arm ? 0.0055 : 0.008
          const base = arm ? 0.017 + 0.009 * Math.sin(Math.PI * t) : 0.006
          const start = xyz.length / 3
          for (const w of [-half, 0, half]) {
            xyz.push(...shape(...wind(u + w * s, v + w * c * rise, base + (w ? 0 : 0.009))))
          }
          if (!amount && i < n) {
            for (let j = start; j < start + 2; j++) index.push(j, j + 1, j + 3, j + 1, j + 4, j + 3)
          }
        }
      }
    }
    return new Float32Array(xyz)
  }
  const rest = pose(0)
  let poses
  const geometry = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(rest.slice(), 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', xyz)
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'Windshield wipers'
  let previous = 0
  function move(amount) {
    if (amount === previous) return
    previous = amount
    poses ??= [rest, ...Array.from({ length: 24 }, (_, i) => pose((i + 1) / 24))]
    const frame = amount * (poses.length - 1)
    const i = Math.min(poses.length - 2, Math.floor(frame))
    const a = poses[i],
      b = poses[i + 1]
    for (let j = 0; j < a.length; j++) xyz.array[j] = a[j] + (b[j] - a[j]) * (frame - i)
    xyz.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { mesh, move }
}

// Store the first crossing time of each blade at each bead. The return
// stroke is symmetric, so the shader can age the droplets without simulation.
function crossing({ pivot, height, reach, limit }, u, v) {
  const x = pivot - u,
    y = (v - height) / rise
  const angle = Math.atan2(y, x)
  if (angle < 0 || angle > limit || Math.hypot(x, y) > reach) return -1
  return (sweep * Math.acos(1 - (2 * angle) / limit)) / (Math.PI * 2)
}

function droplets(wind) {
  const xyz = [],
    timing = []
  let seed = 728
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 1550; i++) {
    const u = (random() - 0.5) * 1.85,
      v = 0.064 + random() * 0.878
    xyz.push(...shape(...wind(u, v, 0.004)))
    timing.push(crossing(blades[0], u, v), crossing(blades[1], u, v), random(), random())
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('timing', new T.Float32BufferAttribute(timing, 4))
  const uniforms = {
    phase: { value: 0 },
    rain: { value: 0 },
    sweep: { value: sweep },
    height: { value: 0 },
  }
  const beads = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float phase, rain, sweep, height;
      attribute vec4 timing;
      varying float opacity;
      float age(float time){
        if(time<0.) return 1.;
        return min(fract(phase-time),fract(phase-(sweep-time)));
      }
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        float since=min(age(timing.x),age(timing.y));
        float growth=smoothstep(.02,.18,since-timing.w*.72);
        float size=(.0015+.0045*timing.z*timing.z)*height*projectionMatrix[1][1]/max(.01,-p.z);
        gl_PointSize=clamp(size,1.,11.);
        opacity=rain*growth*smoothstep(.4,1.6,size);
      }`,
      fragmentShader: `
      varying float opacity;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float r=dot(uv,uv);
        float rim=1.-smoothstep(.56,1.,r);
        float light=smoothstep(-.18,.62,uv.y);
        gl_FragColor=vec4(mix(vec3(.047,.073,.1),vec3(.86,.95,1.),light),opacity*rim*(.16+.5*abs(uv.y)));
      }`,
    }),
  )
  beads.name = 'Rain on windshield'
  beads.renderOrder = 3
  beads.onBeforeRender = (renderer) => {
    uniforms.height.value = renderer.domElement.height * 0.5
  }
  return { beads, uniforms }
}

export function addWipers({ body, m }, wind) {
  const rig = new T.Group()
  const { mesh, move } = linkage(wind, m.dark)
  rig.add(mesh)
  body.add(rig)
  let rainGlass, startedAt
  body.userData.updateWipers = (rain, elapsed, reduced) => {
    if (!rain || reduced) {
      startedAt = undefined
      move(0)
      if (rainGlass) rainGlass.beads.visible = false
      return
    }
    if (!rainGlass) {
      rainGlass = droplets(wind)
      rig.add(rainGlass.beads)
    }
    // Wait for the first beads to collect and finish the last stroke
    // before stopping. The garage always restores the parked position.
    if (rain >= 0.24 && (startedAt === undefined || elapsed < startedAt))
      startedAt = rain === 1 ? 0 : elapsed
    const phase = startedAt === undefined ? 0 : ((elapsed - startedAt) / period) % 1
    if (rain < 0.24 && phase >= sweep) startedAt = undefined
    const { beads, uniforms } = rainGlass
    beads.visible = true
    uniforms.rain.value = rain
    uniforms.phase.value = phase
    move(phase >= sweep ? 0 : 0.5 - 0.5 * Math.cos((phase * 2 * Math.PI) / sweep))
  }
}
