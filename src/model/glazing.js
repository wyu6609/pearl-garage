import { DoubleSide, MeshStandardMaterial } from 'three'

// The fixed quarter light has a black backing. All other panes share the
// same coating but transmit different amounts of light from the interior.
export function smokedPane(tint, name = 'side-glass') {
  const pane = new MeshStandardMaterial({
    name,
    color: 0x0a101a,
    side: DoubleSide,
    roughness: 0.096,
    metalness: 0.38,
    opacity: tint,
    transparent: tint < 1,
    depthWrite: tint === 1,
  })
  pane.forceSinglePass = true
  pane.userData.exteriorTint = tint
  const studio = (pane.userData.studio = { value: 1 })
  pane.onBeforeCompile = (shader) => {
    // One reflected direction across every pane keeps the overhead panels
    // continuous as the viewer orbits or opens a door. Fade the studio
    // strips away on the highway and keep the driver's view clear.
    shader.uniforms.showroom = studio
    shader.fragmentShader = 'uniform float showroom;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 eye = normalize(vViewPosition);
      vec3 ray = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
      float h = ray.y - 0.13 * ray.x;
      float softBox = smoothstep(.34, .49, h) * (1.0 - smoothstep(.51, .535, h));
      float strip = 1.0 - smoothstep(.005, .018, abs(h - .56));
      float edge = smoothstep(.15, .58, abs(ray.z));
      float fresnel = pow(1.0 - clamp(dot(eye, normal), 0., 1.), 3.);
      float reflection = (.09 * softBox + .086 * strip) * edge * (.55 + 3. * fresnel);
      outgoingLight *= .45 + .35 * fresnel;
      outgoingLight += vec3(.73, .84, 1.) * reflection * showroom;
      #include <opaque_fragment>
      `,
    )
  }
  return pane
}
