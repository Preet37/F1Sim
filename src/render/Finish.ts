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
 * The light of the sky on something matte, without the mirror image of the sky
 * that three looks up as well: for grass, cloth, leaves and dry walls the two
 * are the same picture. `gloss` is the GLSL that says when it is needed.
 */
export function matte(fragmentShader: string, gloss = 'false'): string {
  const look = 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
  const chunk = THREE.ShaderChunk.lights_fragment_maps;
  return chunk.includes(look)
    ? fragmentShader.replace('#include <lights_fragment_maps>', chunk.replace(look, `if (${gloss}) { ${look} } else radiance += iblIrradiance * RECIPROCAL_PI;`))
    : fragmentShader;
}
