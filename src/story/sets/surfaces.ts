import * as THREE from 'three';

/**
 * What a room is made of. The light on every surface is already known, so none
 * of these look at a lamp: they take the light they were given, and add what the
 * room itself would show in them.
 */

export interface Lit {
  range: number; lightMap: THREE.Texture; around: THREE.Texture;
  /** Whoever's room it is now, when it is not Kestrel's. */
  repaint: boolean; team: THREE.Color; accent: THREE.Color;
  /** Lamps of this colour (three numbers) are down to this share of themselves (the fourth). */
  dim?: number[];
}

/** Kestrel's navy, its walls, drawers and floor lines, and its ice blue, as the packer writes them: the square root, in 255ths. */
const NAVY = 'vec3( 27.9, 63.5, 93.7 )', WALL = 'vec3( 80.6, 103.6, 123.6 )', DRAWER = 'vec3( 36.1, 74.3, 105.1 )', LINE = 'vec3( 139.7, 216.4, 248.5 )', ICE = 'vec3( 132.5, 211.8, 255.0 )';
const swap = (from: string, to: string, into: string): string =>
  `{ vec3 off = abs( look.rgb * 255.0 - ${from} ); if ( max( off.r, max( off.g, off.b ) ) < 1.6 ) ${into} = ${to}; }`;

type From = 'map' | 'vertex';

/** Takes the light from `from`, and nothing from the lamps the people are lit by. */
function given(m: THREE.MeshStandardMaterial, lit: Lit, from: From, key: string, patch: (s: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) => void): THREE.MeshStandardMaterial {
  m.envMap = lit.around;
  m.onBeforeCompile = (s) => {
    s.uniforms.uLight = { value: lit.lightMap };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', from === 'map'
        ? '#include <common>\nattribute vec2 lm;\nvarying vec2 vLm;' : '#include <common>\nattribute vec3 lit;\nvarying vec3 vLit;')
      // Eight bits hold its square root, which blends evenly enough across a face.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (from === 'map' ? 'vLm = lm;' : 'vLit = lit * lit;'));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + (from === 'map' ? 'uniform sampler2D uLight;\nvarying vec2 vLm;' : 'varying vec3 vLit;'))
      .replace('#include <lights_fragment_begin>', `
        vec3 geometryPosition = - vViewPosition;
        vec3 geometryNormal = normal;
        vec3 geometryViewDir = normalize( vViewPosition );
        vec3 geometryClearcoatNormal = vec3( 0.0 );
        ${from === 'map' ? 'vec3 fell = texture2D( uLight, vLm ).rgb; fell *= fell;' : 'vec3 fell = vLit;'}
        fell *= ${lit.range.toFixed(1)};
        vec3 iblIrradiance = vec3( 0.0 );
        vec3 irradiance = fell * PI;
        // A dark corner has little to reflect, whatever the middle of the room is like.
        float open = clamp( dot( fell, vec3( 0.30, 0.55, 0.15 ) ) * 2.6, 0.06, 1.0 );
        vec3 radiance = vec3( 0.0 );
        vec3 clearcoatRadiance = vec3( 0.0 );`)
      .replace('#include <lights_fragment_maps>', 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * open;');
    patch(s);
  };
  m.customProgramCacheKey = () => `story-${key}-${from}-${lit.range}`;
  return m;
}

/** A photographed surface that repeats. Its second picture is bumps in red and green, and roughness in blue. */
export function tileMaterial(lit: Lit, map: THREE.Texture, bumps: THREE.Texture, t: { tint: number[]; rough: number; metal: number | null }): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: bumps, roughness: Math.min(1, t.rough * 1.1), metalness: t.metal ?? 0 });
  m.color.setRGB(t.tint[0], t.tint[1], t.tint[2], THREE.LinearSRGBColorSpace);
  return given(m, lit, 'map', 'tile', (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( roughness * texture2D( normalMap, vNormalMapUv ).b, 0.06, 1.0 );')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps
        .replace(/vec3 mapN = texture2D\( normalMap, vNormalMapUv \)\.xyz \* 2\.0 - 1\.0;/, 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\nmapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );'));
  });
}

/** Painted things: colour, roughness and metal on the vertex. */
export function flatMaterial(lit: Lit, big: boolean): THREE.Material {
  return given(new THREE.MeshStandardMaterial(), lit, big ? 'map' : 'vertex', lit.repaint ? 'flat-team' : 'flat', (s) => {
    s.uniforms.uTeam = { value: lit.team }; s.uniforms.uAccent = { value: lit.accent };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 look;\nuniform vec3 uTeam, uAccent;\nvarying vec3 vTint;\nvarying vec2 vRm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = look.rgb * look.rgb;\n' + (lit.repaint ? swap(NAVY, 'uTeam', 'vTint') + swap(WALL, 'mix( vec3( 0.16 ), uTeam, 0.3 )', 'vTint') + swap(DRAWER, 'uTeam * 1.2 + 0.012', 'vTint') + swap(LINE, 'uAccent', 'vTint') : '') + '\nfloat rm = floor( look.a * 255.0 + 0.5 );\nvRm = vec2( floor( rm / 16.0 ), mod( rm, 16.0 ) ) / 15.0;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;\nvarying vec2 vRm;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max( vRm.x, 0.06 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;');
  });
}

/** Scanned models, sharing one picture. */
export function propMaterial(lit: Lit, map: THREE.Texture, bumps: THREE.Texture, rest: THREE.Texture): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: bumps, roughnessMap: rest, metalnessMap: rest, roughness: 1, metalness: 1 });
  return given(m, lit, 'vertex', 'prop', (s) => {
    s.fragmentShader = s.fragmentShader.replace('vec3 irradiance = fell * PI;', 'fell *= texture2D( roughnessMap, vRoughnessMapUv ).r;\nvec3 irradiance = fell * PI;');
  });
}

/** Printed things, and screens. */
export function signMaterial(lit: Lit, map: THREE.Texture): THREE.Material {
  return given(new THREE.MeshStandardMaterial({ map, roughness: 0.5 }), lit, 'vertex', 'sign', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 look;\nvarying float vOn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = look.a * 255.0 / 64.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vOn;');
  });
}

/** Lamps: only their colour. */
export function glowMaterial(lit: Lit): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { uAccent: { value: lit.accent }, uDim: { value: new THREE.Vector4(...(lit.dim ?? [9, 9, 9, 1])) } },
    vertexShader: 'attribute vec4 look;\nvarying vec3 vGlow;\nuniform vec3 uAccent;\nuniform vec4 uDim;\nvoid main() { vec3 c = look.rgb * look.rgb; if ( distance( c, uDim.rgb ) < 0.03 ) c *= uDim.a; ' + (lit.repaint ? swap(ICE, 'uAccent', 'c') : '') + ' vGlow = c * ( look.a * 255.0 / 32.0 ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'varying vec3 vGlow;\nvoid main() { gl_FragColor = vec4( vGlow, 1.0 ); }',
  });
}
