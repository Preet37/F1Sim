import * as THREE from 'three';

/**
 * How much the materials of the world around the track may spend on a pixel.
 *
 * `detail` is what a circuit is BUILT at and cannot change under a running race;
 * and `medium` builds the same meshes as `high`. What `medium` has no room for
 * is on the pixels: rooms behind the windows, relief in a wall, the net of a
 * fence laid over half the picture. So that is a number every shader reads, and
 * a change of tier takes hold in the next frame.
 */
export const fine = { value: 1 };
export function setFine(on: boolean): void { fine.value = on ? 1 : 0; }

/**
 * Lighting for things that do not shine: grass, cloth, leaves, dry walls.
 *
 * three works out a highlight for every lamp and looks up the mirror image of
 * the sky as well, six reads of a table and two of a cube, and on something this
 * rough the answer is a constant. So a pixel that is matte gets the constant.
 * `gloss` is GLSL that says which pixels are not.
 */
export function matte(fragmentShader: string, gloss = 'false'): string {
  const look = 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
  const maps = THREE.ShaderChunk.lights_fragment_maps;
  if (!maps.includes(look) || !THREE.ShaderChunk.lights_physical_pars_fragment.includes('void RE_Direct_Physical(')) return fragmentShader;
  return fragmentShader
    .replace('#include <lights_fragment_maps>', maps.replace(look, `if (gShiny) { ${look} }`))
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\ngShiny = ${gloss};`)
    .replace('#include <lights_physical_pars_fragment>', /* glsl */`#include <lights_physical_pars_fragment>
      bool gShiny = true;
      void directMatte(const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in PhysicalMaterial material, inout ReflectedLight sum) {
        if (gShiny) { RE_Direct_Physical(light, p, n, v, c, material, sum); return; }
        vec3 lit = saturate(dot(n, light.direction)) * light.color * RECIPROCAL_PI;
        sum.directDiffuse += lit * material.diffuseColor; sum.directSpecular += lit * 0.04;
      }
      void skyMatte(const in vec3 radiance, const in vec3 irradiance, const in vec3 coat, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in PhysicalMaterial material, inout ReflectedLight sum) {
        if (gShiny) { RE_IndirectSpecular_Physical(radiance, irradiance, coat, p, n, v, c, material, sum); return; }
        vec3 lit = irradiance * RECIPROCAL_PI;
        sum.indirectDiffuse += lit * material.diffuseColor * 0.95; sum.indirectSpecular += lit * 0.05;
      }
      #undef RE_Direct
      #define RE_Direct directMatte
      #undef RE_IndirectSpecular
      #define RE_IndirectSpecular skyMatte`);
}

/** The same for a material that has no other changes to its shader. */
export function dull<T extends THREE.MeshStandardMaterial>(mat: T): T {
  mat.onBeforeCompile = (s) => { s.fragmentShader = matte(s.fragmentShader); };
  mat.customProgramCacheKey = () => 'dull';
  return mat;
}
