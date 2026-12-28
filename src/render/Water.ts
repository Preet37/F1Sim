import * as THREE from 'three';
import type { Water } from '../data/tracks/looks';

/** Seconds, shared by every sheet of water. */
const clock = { value: 0 };

/**
 * Sea, lagoon and lake. A flat sheet that mirrors the sky, with waves put into
 * its normal, so it costs one draw call and a few hundred triangles.
 */
export function buildWater(all: readonly Water[], night: boolean): THREE.Mesh[] {
  return all.map((w) => {
    const shape = new THREE.Shape(w.shore.map(([x, z]) => new THREE.Vector2(x, z)));
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    // `ShapeGeometry` faces +z, which that turn points at the ground.
    const index = geo.getIndex()!;
    for (let i = 0; i < index.count; i += 3) { const t = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, t); }
    const nor = geo.getAttribute('normal');
    for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
    geo.translate(0, w.level, 0);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ color: w.colour, roughness: 0.16, metalness: 0.02, envMapIntensity: night ? 0.35 : 0.8 });
    const chop = w.edge === 'bank' ? 0.35 : 1;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = clock;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */`#include <common>
          varying vec3 vSea; uniform float uTime;
          vec2 swell(vec2 p, vec2 d, float len, float speed) {
            float a = dot(p, d) * 6.2832 / len + uTime * speed;
            // Gone before a wave is as small as a pixel.
            return d * cos(a) * (1.0 - smoothstep(0.1, 0.4, fwidth(dot(p, d)) / len));
          }`)
        .replace('#include <normal_fragment_maps>', /* glsl */`
          {
            // Bent out of line, or the crests rule the whole bay.
            vec2 p = vSea.xz + vec2(sin(vSea.z * 0.05 + sin(vSea.x * 0.021) * 2.0), cos(vSea.x * 0.043 + sin(vSea.z * 0.017) * 2.0)) * 9.0
              + vec2(sin(vSea.z * 0.31), cos(vSea.x * 0.27)) * 0.9;
            vec2 s = swell(p, vec2(0.8, 0.6), 23.0, 0.9) * 0.05 + swell(p, vec2(-0.5, 0.86), 11.3, 1.3) * 0.055
              + swell(p, vec2(0.96, -0.28), 5.7, 1.9) * 0.06 + swell(p, vec2(0.2, 0.98), 2.9, 2.7) * 0.06
              + swell(p, vec2(-0.74, -0.67), 1.6, 3.6) * 0.05;
            normal = normalize((viewMatrix * vec4(-s.x * ${chop.toFixed(2)}, 1.0, -s.y * ${chop.toFixed(2)}, 0.0)).xyz);
          }`)
        .replace('#include <emissivemap_fragment>', night ? /* glsl */`#include <emissivemap_fragment>
          {
            // The lamps along the far shore, drawn out toward the eye.
            vec3 look = vSea - cameraPosition;
            float az = atan(look.x, look.z) * 46.0;
            float grazing = pow(clamp(1.0 - abs(normalize(look).y), 0.0, 1.0), 14.0);
            float i = floor(az), f = fract(az);
            float lampHere = fract(sin(i * 12.99) * 43758.5);
            float column = step(0.45, lampHere) * smoothstep(0.5, 0.08, abs(f - 0.5) + 0.12 * sin(length(look) * 0.5 + uTime * 2.0 + i));
            vec3 tint = mix(vec3(1.0, 0.68, 0.34), vec3(0.45, 0.85, 1.0), step(0.8, lampHere));
            totalEmissiveRadiance += tint * column * grazing * 0.34;
          }` : '#include <emissivemap_fragment>');
      // The lamps on the masts are one light in the sky here, and must not lie
      // on the water as a moon.
      if (night) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.02;');
    };
    mat.customProgramCacheKey = () => `water${night ? 1 : 0}${chop}`;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'water';
    mesh.receiveShadow = false;
    mesh.onBeforeRender = () => { clock.value = (performance.now() / 1000) % 3600; };
    return mesh;
  });
}
