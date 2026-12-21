import * as T from 'three'

// Pearl's batched positions are in vehicle metres. Sample the unbent sheet
// so the film stretches, tears and travels with the actual panel triangles.
// The hood and fender fragments carry the same coordinates through release.
const targets = `
  varying vec3 vLabSheet;

  // Return yellow coverage and film opacity. Smooth the quadrant edges at
  // the projected pixel size, including in grazing and distant views.
  vec2 labTarget(vec2 p, vec2 pixel, float radius) {
    float r = length(p);
    float aa = min(.018, .5 * max(pixel.x,pixel.y));
    vec2 quadrant = smoothstep(-.5*pixel, .5*pixel, p);
    float yellow = mix(1.-quadrant.y, quadrant.y, quadrant.x);
    float ring = smoothstep(radius-.007-aa, radius-.007+aa, r);
    return vec2(yellow*(1.-ring), 1.-smoothstep(radius-aa, radius+aa, r));
  }

  vec2 labFilm(vec3 p) {
    vec3 pixel = clamp(fwidth(p), vec3(.0001), vec3(.036));
    float w = abs(p.z);
    if (w > .85) {
      // A 1.5 m reference strip with 50 mm squares, above the rocker.
      if (p.y < .65) {
        vec2 q = abs(p.xy-vec2(0.,.595));
        vec2 edge = smoothstep(-.5*pixel.xy, .5*pixel.xy, q-vec2(.754,.029));
        vec2 inset = smoothstep(-.5*pixel.xy, .5*pixel.xy, q-vec2(.75,.025));
        float a = abs(mod(p.x+.025,.1)-.05)-.025;
        float yellow = smoothstep(-.5*pixel.x,.5*pixel.x,a);
        return vec2(yellow*(1.-max(inset.x,inset.y)), 1.-max(edge.x,edge.y));
      }
      // Track intrusion on both doors and the skin over each axle.
      vec2 center = abs(p.x) > .9 ? vec2(1.345,.995) : vec2(.50,.728);
      return labTarget(vec2(abs(p.x),p.y)-center,pixel.xy,.061);
    }
    if (p.y > 1.60)
      return labTarget(vec2(p.x,w)-vec2(1.345,.416),pixel.xz,.073);
    if (p.y > 1.035 && p.x < -1.1)
      return labTarget(vec2(p.x,w)-vec2(-1.595,.416),pixel.xz,.073);
    if (p.x > 2.12)
      return labTarget(vec2(w,p.y)-vec2(.405,.909),pixel.zy,.058);
    return vec2(0.);
  }
`

function markPaint(base, released) {
  const film = base.clone()
  // Keep the lab's existing scuff shader and its cache variants intact.
  film.customProgramCacheKey = () => base.customProgramCacheKey() + '/lab-film/' + released
  film.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer)
    shader.vertexShader =
      (released ? 'attribute vec3 labRest;\n' : '') +
      'varying vec3 vLabSheet;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vLabSheet = ${released ? 'labRest' : 'position'};`,
      )
    shader.fragmentShader =
      targets +
      shader.fragmentShader.replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
         vec2 film = labFilm(vLabSheet);
         vec3 ink = mix(vec3(.004), vec3(1.,.68,.004), film.x);
         diffuseColor.rgb = mix(diffuseColor.rgb, ink, film.y);
         roughnessFactor = mix(roughnessFactor,.63,film.y);
         metalnessFactor *= 1.-film.y;`,
      )
  }
  return film
}

// One small shared disc just over the 98 mm relief of each centre cap.
// Mount on the rim itself so wheelspin, deflection and separation all agree.
function hubTargets(wheels) {
  const disc = new T.CircleGeometry(0.036, 32).toNonIndexed()
  const colors = []
  for (let i = 0; i < 32; i++) {
    const color = i % 16 < 8 ? [1, 0.68, 0.004] : [0.004, 0.004, 0.004]
    colors.push(...color, ...color, ...color)
  }
  disc.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.63 })
  const marks = []
  for (const hub of wheels.children) {
    const cap = hub.getObjectByName('Toyota center cap and bezel')
    if (!cap) continue
    const mark = new T.Mesh(disc, material)
    mark.name = 'Hub optical target'
    mark.layers.mask = cap.layers.mask
    mark.position.z = 0.0985
    cap.parent.add(mark)
    marks.push(mark)
  }
  return () => {
    for (const mark of marks) mark.removeFromParent()
    material.dispose()
    disc.dispose()
  }
}

export function applyLabTargets({ parts, wheels, debris }) {
  const films = new Map()
  const originals = new Map()
  function mark(mesh) {
    const base = mesh.material
    if (base?.name !== 'pearl-paint') return
    if (!films.has(base)) films.set(base, markPaint(base, !!mesh.geometry.attributes.labRest))
    originals.set(mesh, base)
    mesh.material = films.get(base)
  }
  for (const part of parts) part.traverse(mark)
  debris?.traverse((mesh) => {
    if (mesh.geometry?.attributes.labRest) mark(mesh)
  })
  const removeHubs = hubTargets(wheels)
  return () => {
    removeHubs()
    for (const [mesh, base] of originals) mesh.material = base
    for (const film of films.values()) film.dispose()
  }
}
