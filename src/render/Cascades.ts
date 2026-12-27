import * as THREE from 'three';

/**
 * Cascaded sun shadows: a tight map on the car, a middle one on the corner it
 * is in, and a wide one on the scenery.
 *
 * Done by teaching three's own lighting chunk to read three shadow maps as one
 * light, so no material has to know. The two outer lights have no intensity of
 * their own; they exist to get their maps drawn. A renderer with one shadow
 * light, such as the car studio, compiles exactly what it did before.
 */

const HALF_M = [22, 80, 320] as const;
const MAP = [2048, 2048, 2048] as const;
/** Redraw one frame in this many. The outer maps hold things that stand still. */
const EVERY = [1, 2, 5] as const;
const DEPTH_M = 900;

const LOOP = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
const CALL = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/;

/**
 * One pixel that is not a number becomes a black square across half the screen:
 * the glow spreads it, a level at a time. All it takes is a sliver of a triangle
 * with no normal, seen from one exact spot, and every grandstand has a few.
 */
function guardPixels(): void {
  const C = THREE.ShaderChunk;
  C.normal_fragment_begin = C.normal_fragment_begin.replace('vec3 normal = normalize( vNormal );',
    'vec3 normal = dot( vNormal, vNormal ) > 1e-12 ? normalize( vNormal ) : vec3( 0.0, 0.0, 1.0 );');
  C.opaque_fragment += `
float lit = gl_FragColor.r + gl_FragColor.g + gl_FragColor.b;
gl_FragColor.rgb = ( lit >= 0.0 || lit < 0.0 ) ? min( gl_FragColor.rgb, vec3( 3e4 ) ) : vec3( 0.0 );
`;
}

let patched = false;
/**
 * Every material that reads `sunShadow` calls this as it is defined, not when a
 * race starts: the menu's car is drawn before there is one.
 */
export function patchLightingChunks(): void {
  if (patched) return;
  patched = true;
  guardPixels();
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const original = chunk.match(CALL)?.[0];
  if (!original || !chunk.includes(LOOP)) {
    console.warn('Cascades: three changed its lighting chunk; using one shadow map.');
    THREE.ShaderChunk.lights_fragment_begin = 'float sunShadow = 1.0;\n' + chunk;
    return;
  }
  const map = (i: number): string =>
    `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, ` +
    `directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, ` +
    `directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
  // `sunShadow` is left behind for the leaf and flake terms further down.
  THREE.ShaderChunk.lights_fragment_begin = 'float sunShadow = 1.0;\n' + chunk
    .replace(LOOP, `
#if defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS == 3 )
  if ( receiveShadow ) {
    vec3 cEdge;
    for ( int c = 0; c < 3; c ++ ) {
      vec2 e = abs( vDirectionalShadowCoord[ c ].xy * 2.0 - 1.0 );
      cEdge[ c ] = smoothstep( 0.86, 0.98, max( e.x, e.y ) );
    }
    // One map for nearly every pixel, and two only where they cross over.
    if ( cEdge.x > 0.0 ) {
      if ( cEdge.y > 0.0 && cEdge.z < 1.0 ) sunShadow = mix( ${map(2)}, 1.0, cEdge.z );
      if ( cEdge.y < 1.0 ) sunShadow = mix( ${map(1)}, sunShadow, cEdge.y );
    }
    if ( cEdge.x < 1.0 ) sunShadow = mix( ${map(0)}, sunShadow, cEdge.x );
  }
#endif
${LOOP}`)
    .replace(CALL, `
#if NUM_DIR_LIGHT_SHADOWS == 3
    #if UNROLLED_LOOP_INDEX == 0
    directLight.color *= sunShadow;
    #endif
#else
    ${original.replace('directLight.color *=', 'sunShadow =')}
    directLight.color *= sunShadow;
#endif`);
}

export class Cascades {
  private readonly outer: THREE.DirectionalLight[] = [];
  readonly lights: readonly THREE.DirectionalLight[];
  private frame = 0;
  private readonly dir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, sun: THREE.DirectionalLight) {
    patchLightingChunks();
    for (let i = 1; i < 3; i++) {
      const l = new THREE.DirectionalLight(0xffffff, 0);
      l.name = `cascade-${i}`;
      this.outer.push(l);
    }
    this.lights = [sun, ...this.outer];
    this.lights.forEach((l, i) => {
      const s = l.shadow;
      s.mapSize.set(MAP[i], MAP[i]);
      const c = s.camera;
      c.left = c.bottom = -HALF_M[i];
      c.right = c.top = HALF_M[i];
      c.near = 1;
      c.far = DEPTH_M;
      // Depth is spread over the whole range, so the bias is a distance.
      s.bias = -[0.10, 0.22, 0.7][i] / DEPTH_M;
      s.normalBias = [0.018, 0.09, 0.35][i];
      s.radius = [2.6, 1.6, 1.2][i];
      s.autoUpdate = i === 0;
    });
  }

  /** After the sun is in the scene: shadow lights are numbered in scene order. */
  set enabled(on: boolean) {
    for (const l of this.lights) l.castShadow = on;
    for (const l of this.outer) {
      if (on) this.scene.add(l, l.target);
      else this.scene.remove(l, l.target);
    }
    this.frame = 0;
  }

  /** Direction TOWARD the sun. */
  setSun(position: THREE.Vector3): void {
    this.dir.copy(position).normalize();
    // Below about ten degrees a shadow is longer than any map can hold.
    this.dir.y = Math.max(this.dir.y, 0.2);
    this.dir.normalize();
    this.frame = 0;
  }

  update(x: number, y: number, z: number, heading: number): void {
    this.right.set(0, 1, 0).cross(this.dir).normalize();
    this.up.copy(this.dir).cross(this.right);
    for (let i = 0; i < 3; i++) {
      const l = this.lights[i];
      if (i > 0) {
        if (this.frame % EVERY[i] !== 0) continue;
        l.shadow.needsUpdate = true;
      }
      // The outer maps look up the road: that is where the camera is pointing.
      const lead = i * HALF_M[i] * 0.3;
      this.at.set(x + Math.sin(heading) * lead, y, z + Math.cos(heading) * lead);
      // Move in whole texels or every edge crawls as the car goes along.
      const texel = (HALF_M[i] * 2) / MAP[i];
      const r = this.at.dot(this.right);
      const u = this.at.dot(this.up);
      this.at.addScaledVector(this.right, Math.round(r / texel) * texel - r);
      this.at.addScaledVector(this.up, Math.round(u / texel) * texel - u);
      l.target.position.copy(this.at);
      l.position.copy(this.at).addScaledVector(this.dir, DEPTH_M * 0.5);
    }
    this.frame++;
  }

  dispose(): void {
    for (const l of this.outer) {
      this.scene.remove(l, l.target);
      l.dispose();
    }
  }
}
