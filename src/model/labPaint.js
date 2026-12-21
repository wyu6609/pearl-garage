// Use the change in triangle area to find the stretched and compressed
// sheet metal. Scuffs follow the original paint through each fold. They
// need no decals, additional draws, or simulation state during a replay.
function finish(material) {
  const paint = material.clone()
  paint.onBeforeCompile = (shader) => {
    const field = 'varying vec4 vSheet;\n'
    shader.vertexShader =
      field +
      shader.vertexShader.replace(
        '#include <morphtarget_vertex>',
        `#include <morphtarget_vertex>
       vSheet = vec4(position, length(transformed - position));`,
      )
    shader.fragmentShader =
      field +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       vec3 p = vSheet.xyz;
       float rest = length(cross(dFdx(p), dFdy(p)));
       float bent = length(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
       float strain = abs(rest - bent) / max(1e-10, rest + bent);
       float crease = smoothstep(.09, .47, strain) * smoothstep(.04, .27, vSheet.w);
       // Broken streaks of primer along the folds, with exposed metal in
       // the narrowest ridges. Keep the paint clean on undeformed panels.
       float line = 196. * (p.y + .42*p.x + .21*p.z) + 3.8*sin(21.*p.x + 13.*p.z);
       float grain = sin(line + 1.6*sin(line*1.37)) * cos(47.*p.z - 31.*p.x + line*.18);
       float grazed = .24 + .68 * smoothstep(.18,.62,grain);
       float nick = sin(3.56*line + 142.*p.z + 11.*sin(27.*p.x)) * cos(73.*p.x - 28.*p.z);
       float folded = .14 + .37 * smoothstep(.36,.87,nick + .48*grain);
       float scar = crease * mix(grazed,folded,smoothstep(.80,1.03,p.y));
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.045,.054,.067), scar);`,
      )
  }
  return paint
}

export function labPaint(parts) {
  const finishes = new Map()
  const restore = []
  for (const part of parts) {
    part.traverse((mesh) => {
      const original = mesh.material
      if (original?.name !== 'pearl-paint' || !mesh.geometry.morphAttributes.position) return
      if (!finishes.has(original)) finishes.set(original, finish(original))
      mesh.material = finishes.get(original)
      restore.push(() => {
        mesh.material = original
      })
    })
  }
  return () => {
    for (const reset of restore) reset()
    for (const paint of finishes.values()) paint.dispose()
  }
}
