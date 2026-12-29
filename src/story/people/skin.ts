import * as THREE from 'three';

/**
 * What people are made of, as light sees them. All of it is the ordinary lit
 * material with a few lines changed: skin lets light in and reddens it, hair
 * shines along the strand, an eye is wet and sits in the shade of its lid.
 */

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

const swap = (from: string, a: string, b: string): string => {
  if (!from.includes(a)) throw new Error('shader changed: ' + a.slice(0, 60));
  return from.replace(a, b);
};

/** The relief picture carries slope in red and green, and roughness in blue. */
const RELIEF = /* glsl */`
  vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
  mapN.xy *= normalScale;
  vec3 fine = texture2D( fineMap, vNormalMapUv * fineScale ).xyz * 2.0 - 1.0;
  mapN.xy += fine.xy * fineAmount * kind.y;
  // Drawn out over the eye, a lid would show its pores as furrows.
  mapN.xy *= 1.0 - 0.94 * kind.z;
  mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );
  softNormal = normalize( mix( normal, normalize( tbn * mapN ), 0.35 ) );
  normal = normalize( tbn * mapN );
`;

/**
 * How cloth falls: metres in or out of its own surface, by where it is on somebody who stands. It gathers over the shoe,
 * breaks behind the knee and inside the elbow, is pulled to the top of the legs, and crumples over the belt.
 * `foldAt`: how high the hips, the knee and the elbow are. `foldBy`: how much of it there is below the belt and above.
 */
const FOLDS = /* glsl */`
  varying vec3 atRest; uniform vec3 foldAt; uniform vec2 foldBy; float foldHigh;
  float crease( float u ) { float s = 0.5 + 0.5 * sin( u ); return s * s * ( 3.0 - 2.0 * s ) - 0.5; }
  float bump( float x, float wide ) { x /= wide; return exp( - x * x ); }
  float folds( vec3 p ) {
    float side = clamp( p.x * 30.0, -1.0, 1.0 ), x = abs( p.x );
    vec3 w = p + 0.013 * sin( p.yzx * vec3( 23.0, 31.0, 19.0 ) + side * 1.7 ) + 0.006 * sin( p.zxy * vec3( 57.0, 47.0, 66.0 ) + side );
    float patchy = 0.62 + 0.38 * sin( p.y * 17.0 + p.z * 29.0 + p.x * 21.0 + side );
    float leg = ( 1.0 - smoothstep( foldAt.x - 0.05, foldAt.x + 0.01, p.y ) ) * smoothstep( 0.10, 0.14, p.y ), arm = smoothstep( 0.195, 0.225, x ) * ( 1.0 - leg );
    float knee = p.y - foldAt.y, elbow = p.y - foldAt.z, h = 0.0;
    h += 0.0036 * smoothstep( 0.36, 0.14, p.y ) * crease( ( w.y + 0.9 * p.z * side + 0.5 * x ) * 80.0 + 2.2 * sin( p.z * 38.0 + p.x * 26.0 ) );
    h += 0.0042 * bump( knee - 0.01, 0.10 ) * ( 0.45 + 0.75 * smoothstep( 0.05, -0.04, p.z ) ) * crease( ( w.y - 0.75 * p.z ) * 104.0 + 1.0 );
    h += 0.0040 * bump( p.y - foldAt.x + 0.12, 0.075 ) * smoothstep( 0.19, 0.05, x ) * crease( ( w.y - 1.05 * x ) * 92.0 );
    h += 0.0024 * crease( ( w.x * side + 0.7 * w.z ) * 62.0 + 3.0 * sin( p.y * 6.0 + side ) );
    h *= leg * foldBy.x * 1.7;
    float t = 0.0040 * bump( p.y - foldAt.x - 0.11, 0.075 ) * crease( ( w.y + 0.5 * p.x + 0.4 * p.z ) * 96.0 );
    t += 0.0026 * crease( ( w.y + 1.3 * x ) * 47.0 + 2.0 * sin( p.y * 9.0 ) ) * bump( p.y - foldAt.z - 0.05, 0.16 );
    float s = 0.0044 * bump( elbow, 0.10 ) * crease( ( w.y + 0.9 * p.z ) * 108.0 ) + 0.0034 * smoothstep( -0.10, -0.20, elbow ) * crease( ( w.y - 0.4 * p.z ) * 112.0 ) + 0.0018 * crease( ( w.y + 1.4 * p.z ) * 60.0 );
    return ( h + mix( t, s, arm ) * ( 1.0 - leg ) * foldBy.y ) * patchy;
  }
`;
const FOLDED = /* glsl */`
  { // Too far off to be seen, they would only glitter.
    vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition ), across = cross( py, normal ), up = cross( normal, px );
    float det = dot( px, across ) * faceDirection; vec3 slope = sign( det ) * ( dFdx( foldHigh ) * across + dFdy( foldHigh ) * up );
    // Seen exactly edge on there is no slope, and nothing to divide by.
    if ( abs( det ) > 1e-14 ) normal = normalize( abs( det ) * normal - slope ); }
`;

const SKIN_DIRECT = /* glsl */`
  float bare = kind.x;
  // Red travels furthest under the skin, so it goes furthest round into the shade.
  float hard = dot( geometryNormal, directLight.direction );
  float soft = dot( softNormal, directLight.direction );
  vec3 wrap = vec3( 0.24, 0.07, 0.035 ) * bare;
  vec3 facing = mix( vec3( hard ), vec3( soft ), vec3( 0.75, 0.40, 0.25 ) * bare );
  vec3 lit = pow( saturate( ( facing + wrap ) / ( 1.0 + wrap ) ), 1.0 + wrap * 1.6 );
  float dotNL = saturate( hard );
  vec3 irradiance = dotNL * directLight.color;
  vec3 spec = BRDF_GGX_Multiscatter( directLight.direction, geometryViewDir, geometryNormal, material );
  spec *= 1.0 + 0.9 * bare * cavity;
  reflectedLight.directSpecular += irradiance * spec;
  // Cloth: a little light caught by the fibres that stand up at the edge.
  float edge = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
  reflectedLight.directDiffuse += directLight.color * lit * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 + edge * 0.8 * ( 1.0 - bare ) );
#ifdef BARE
  reflectedLight.directDiffuse += directLight.color * vec3( 0.032, 0.008, 0.005 ) * thin * saturate( - hard );
#endif
}
`;

export interface PersonPictures { map: THREE.Texture; relief: THREE.Texture; fine: THREE.Texture }
export interface PersonOptions {
  fineScale: number; fineAmount: number; skin: boolean;
  /** Where hair grows on this head, its colour, and how much of a beard there is under the skin. */
  dye?: { map: THREE.Texture; tone: number[]; stubble: number };
  /** Hands that were painted once, for faces of every colour. */
  tone?: number[];
  /** On clothes: see `FOLDS`. */
  folds?: { at: [number, number, number]; by: [number, number] };
}

/** Skin and clothes. On clothes `extra.x` says where the hands are. On a face it is the lids: how far each part slides, their edge, and what is behind the eye. */
export function personMaterial(p: PersonPictures, o: PersonOptions): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.relief, roughness: 1, metalness: 0 });
  // The inside of a jacket shows where it stands off a lap, and the inside of a cheek where a mouth is open. The shadow is still thrown by the far side.
  m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide;
  m.onBeforeCompile = (s: Shader) => {
    s.uniforms.fineMap = { value: p.fine };
    s.uniforms.fineScale = { value: o.fineScale };
    s.uniforms.fineAmount = { value: o.fineAmount };
    Object.assign(s.uniforms, m.userData.uniforms ?? {});
    if (o.dye) { s.uniforms.dyeMap = { value: o.dye.map }; s.uniforms.dyeTone = { value: new THREE.Vector4(o.dye.tone[0], o.dye.tone[1], o.dye.tone[2], o.dye.stubble) }; }
    if (o.tone) s.uniforms.handTone = { value: new THREE.Vector3(...o.tone) };
    s.vertexShader = (o.skin ? '#define BARE\n' : '') + s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec4 kind; attribute vec4 extra;
        #ifdef BARE
        varying float within; varying float cheek; varying float thin;
        uniform vec4 eyeballs[2]; uniform vec2 shut; uniform float lips;
        #endif`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
        #ifdef BARE
        kind = vec4( 1.0, 1.0, extra.xy * ( position.x > 0.0 ? shut.x : shut.y ) );
        // From the middle of the mouth. Within: the side of a lip that is turned back to the teeth, or up or down to the other lip.
        vec3 m = position - vec3( 0.0, lips, eyeballs[0].z );
        float other = abs( m.y ) < 0.001 ? abs( normal.y ) : - sign( m.y ) * normal.y;
        within = step( abs( m.x ), 0.036 ) * ( 1.0 - smoothstep( 0.006, 0.010, abs( m.y ) ) ) * step( -0.030, m.z ) * saturate( max( step( -0.1, other ) * ( 0.3 - normal.z ) / 0.5, ( other - 0.45 ) / 0.3 ) );
        cheek = step( abs( m.x ), 0.065 ) * step( abs( m.y ), 0.035 ) * step( -0.050, m.z );
        // Ears are thin enough for a lamp behind them to be seen through them.
        thin = smoothstep( 0.070, 0.084, abs( position.x ) );
        // A lid slides over the eye. Moved in a straight line it would cut through it. What is behind the eye stays there, but for the corners.
        for ( int i = 0; i < 2; i ++ ) {
          vec3 d = transformed - eyeballs[i].xyz; float r = length( d );
          if ( d.z > 0.0 ) transformed += d / r * max( 0.0, eyeballs[i].w - r ) * ( 1.0 - extra.z * smoothstep( 0.0135, 0.0115, abs( d.x ) ) );
        }
        #else
        kind = extra;
        #endif${o.folds ? '\n        atRest = position;' : ''}`);
    if (o.folds) { s.vertexShader = 'varying vec3 atRest;\n' + s.vertexShader; s.uniforms.foldAt = { value: new THREE.Vector3(...o.folds.at) }; s.uniforms.foldBy = { value: new THREE.Vector2(...o.folds.by) }; }
    let f = s.fragmentShader;
    f = f.replace('#include <common>', `#include <common>
      varying vec4 kind; uniform sampler2D fineMap; uniform float fineScale; uniform float fineAmount; vec3 softNormal; float cavity;
      vec3 bleed( float s ) { return mix( vec3( s ), vec3( pow( s, 0.55 ), s, s * ( 0.75 + 0.25 * s ) ), kind.x ); }`);
    if (o.skin) f = '#define BARE\nvarying float thin;\n' + f;
    if (o.dye) f = 'uniform sampler2D dyeMap; uniform vec4 dyeTone;\n' + f.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 grown = texture2D( dyeMap, vMapUv ).rg;
      diffuseColor.rgb = mix( diffuseColor.rgb, dyeTone.rgb * 0.75 + 0.008, saturate( grown.r * 1.05 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, dyeTone.rgb * 0.80 + 0.012, saturate( grown.g * dyeTone.w ) * 0.9 );`);
    if (o.tone) f = 'uniform vec3 handTone;\n' + f.replace('#include <map_fragment>', '#include <map_fragment>\n      diffuseColor.rgb *= mix( vec3( 1.0 ), handTone, step( 0.5, kind.x ) );');
    f = f.replace('#include <normal_fragment_maps>', RELIEF + (o.folds ? FOLDED : ''));
    if (o.folds) f = FOLDS + f.replace('#include <map_fragment>', `#include <map_fragment>
      foldHigh = folds( atRest ) * ( 1.0 - step( 0.5, kind.x ) ) * ( 1.0 - smoothstep( 0.005, 0.014, length( fwidth( atRest ) ) ) );
      // Less of the room gets into the bottom of a fold.
      diffuseColor.rgb *= 1.0 + 95.0 * min( foldHigh, 0.0005 );`);
    // Where the lashes grow, a lid that is down ends in a dark line.
    if (o.skin) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n      diffuseColor.rgb *= 1.0 - 0.80 * smoothstep( 0.62, 0.95, kind.w ) * vec3( 0.92, 1.0, 1.0 );');
    // The bottom of a pore neither shines nor sees much sky.
    f = f.replace('#include <roughnessmap_fragment>', `cavity = ( texture2D( fineMap, vNormalMapUv * fineScale ).b * 2.0 - 1.0 ) * kind.x;
      float roughnessFactor = saturate( texture2D( normalMap, vNormalMapUv ).b - 0.10 * cavity ); diffuseColor.rgb *= 1.0 + 0.10 * cavity;`);
    // It is dark up a sleeve. A crease turned over by a bent knee is not the inside, whichever way its triangles face.
    f = f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ?', `( gl_FrontFacing || dot( vNormal, vViewPosition ) > ${o.skin ? '( 0.36 * cheek - 0.4 ) * length( vNormal ) * length( vViewPosition )' : '0.0'} ) ?`));
    // The inside of a cheek is as dark a red as the rest of a mouth. Where the face only just turns away it is still its outside, or it would have a dark line round it. Not beside the mouth, though: past the teeth one looks at the inside of the far cheek.
    f = f.replace('#include <opaque_fragment>', `if ( faceDirection < 0.0 ) outgoingLight = ${o.skin ? 'vec3( 0.034, 0.008, 0.007 )' : 'outgoingLight * 0.4 + vec3( 0.006, 0.007, 0.009 )'};\n#include <opaque_fragment>`);
    // No lamp shines on the side of a lip that lies against the teeth, only what comes in by the mouth.
    if (o.skin) f = 'varying float within; varying float cheek;\n' + f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n      reflectedLight.directDiffuse *= 1.0 - 0.85 * within; reflectedLight.directSpecular *= 1.0 - within; reflectedLight.indirectSpecular *= 1.0 - 0.8 * within; reflectedLight.indirectDiffuse *= mix( vec3( 1.0 ), vec3( 0.75, 0.45, 0.45 ), within );');
    // And where a shadow ends on skin, it ends in red.
    f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/g, 'directLight.color *= ( directLight.visible && receiveShadow ) ? bleed( $1 ) : vec3( 1.0 );'));
    const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
    const a = chunk.indexOf('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );');
    const b = chunk.indexOf('void RE_IndirectDiffuse_Physical');
    if (a < 0 || b < 0) throw new Error('shader changed: RE_Direct_Physical');
    f = swap(f, '#include <lights_physical_pars_fragment>', chunk.slice(0, a) + SKIN_DIRECT + chunk.slice(b));
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'person' + (o.skin ? 1 : 0) + (o.dye ? 'd' : '') + (o.tone ? 't' : '') + (o.folds ? 'f' : '');
  return m;
}

export interface EyeUniforms {
  /** Middle of each ball in the head at rest; the fourth number is unused. */
  balls: { value: THREE.Vector4[] };
  /** How far each has turned: right and up, in radians. */
  gaze: { value: THREE.Vector2[] };
  /** For each: how high the upper and the lower lid are over the middle, now, in metres. */
  lids: { value: THREE.Vector2[] };
}

/** Wet, round, and in the shade of its own lids. */
export function eyeMaterial(map: THREE.Texture, u: EyeUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.09, metalness: 0 });
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform vec4 balls[2]; uniform vec2 gaze[2]; uniform vec2 lids[2]; varying vec4 under;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      int side = position.x > 0.0 ? 0 : 1;
      vec3 d = position - balls[side].xyz;
      float cy = cos( gaze[side].x ), sy = sin( gaze[side].x ), cp = cos( gaze[side].y ), sp = sin( gaze[side].y );
      d.yz = vec2( d.y * cp + d.z * sp, d.z * cp - d.y * sp );
      d.xz = vec2( d.x * cy + d.z * sy, d.z * cy - d.x * sy );
      under = vec4( d.xy, lids[side] );
      // Under the lids the ball draws back a little, or its edge would come out beside them. Under lids that meet, all of it does.
      float out_ = max( d.y - lids[side].x, lids[side].y - d.y ) + 0.0035 * smoothstep( 0.0125, 0.0165, abs( d.x ) ) + 0.0060 * smoothstep( 0.0014, 0.0, lids[side].x - lids[side].y );
      transformed = balls[side].xyz + ( position - balls[side].xyz ) * ( 1.0 - 0.16 * smoothstep( 0.0008, 0.0050, out_ ) );`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 under; float shade; float tide;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      float along = under.x / 0.0160; float arch = sqrt( max( 0.0, 1.0 - along * along ) );
      float mid = mix( under.w, under.z, 0.35 );
      float top = mid + ( under.z - mid ) * arch, low = mid + ( under.w - mid ) * arch; tide = low;
      shade = 1.0 - 0.72 * smoothstep( -0.0050, 0.0004, under.y - top );
      shade *= 1.0 - 0.45 * smoothstep( -0.0024, 0.0004, low - under.y );
      shade *= 1.0 - 0.40 * smoothstep( 0.55, 1.0, abs( along ) );
      diffuseColor.rgb *= mix( vec3( 1.0, 0.86, 0.80 ), vec3( 1.0 ), shade ) * shade;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectSpecular *= shade * shade;
      reflectedLight.directSpecular *= smoothstep( 0.25, 0.6, shade );
      // Whatever lights the room, there is a window somewhere to be seen in it.
      vec3 bounce = reflect( - geometryViewDir, geometryNormal );
      float window = smoothstep( 0.972, 0.990, dot( bounce, normalize( vec3( -0.42, 0.62, 0.66 ) ) ) );
      vec3 around = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / max( material.diffuseColor, vec3( 0.03 ) );
      reflectedLight.indirectSpecular += window * around * 0.55 * smoothstep( 0.35, 0.7, shade );
      // Water stands along the lower lid.
      float tear = under.y - tide; reflectedLight.indirectSpecular += around * 0.30 * smoothstep( -0.0003, 0.0001, tear ) * ( 1.0 - smoothstep( 0.0004, 0.0009, tear ) ) * ( 1.0 - smoothstep( 0.8, 1.0, abs( along ) ) );`);
  };
  return m;
}

/** Brows and lashes: soft edged, so drawn after the skin. */
export function furMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (s: Shader) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 extra; varying vec4 dye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ndye = extra;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 dye;')
      .replace('#include <map_fragment>', `vec4 tuft = texture2D( map, vMapUv ); diffuseColor = vec4( dye.rgb * ( 0.5 + tuft.g ), tuft.a * dye.a );
        // The lashes are the last picture of the second row. They are thin and black, and do not shine.
        float lash = step( 0.75, vMapUv.x ) * step( 0.3334, vMapUv.y ) * step( vMapUv.y, 0.6666 ); diffuseColor.a = mix( diffuseColor.a, 1.0 - pow( 1.0 - saturate( diffuseColor.a ), 1.45 ), lash * smoothstep( 0.32, 0.5, dye.a ) );`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n      reflectedLight.directSpecular *= 1.0 - 0.9 * lash; reflectedLight.indirectSpecular *= 1.0 - 0.9 * lash;');
  };
  return m;
}

const HAIR_DIRECT = /* glsl */`
  // Light runs along a strand in two bands: a white one off its surface, and a coloured one from inside it.
  float nl = dot( geometryNormal, directLight.direction );
  float lit = saturate( nl * 0.72 + 0.28 );
  vec3 h = normalize( directLight.direction + geometryViewDir );
  float th1 = dot( normalize( strand + geometryNormal * ( 0.10 + jitter ) ), h ), th2 = dot( normalize( strand - geometryNormal * ( 0.16 - jitter ) ), h );
  float s1 = pow( sqrt( max( 0.0, 1.0 - th1 * th1 ) ), 70.0 ), s2 = pow( sqrt( max( 0.0, 1.0 - th2 * th2 ) ), 18.0 );
  float gate = smoothstep( -0.25, 0.45, nl ) * depthIn;
  reflectedLight.directDiffuse += directLight.color * lit * BRDF_Lambert( material.diffuseContribution );
  reflectedLight.directSpecular += directLight.color * gate * ( vec3( 0.030 ) * s1 * ( 0.4 + 1.2 * shine ) + material.diffuseContribution * s2 * 0.42 ) * gloss;
}
`;

export interface HairLook { tone: number[]; light: number[]; gloss: number }

/** How solid a strand is before it hides what is behind it. */
const HAIR_CUT = 0.55;

/**
 * Ribbons of strands. `extra`: how bright, how many of its strands are the light colour, nothing, and how deep in the hair it lies.
 *
 * Drawn twice: first what is solid, into the depth, then with `soft` the thin ends over it, blended. Cut off at one
 * number, hair has stairs for an edge, on a computer that takes one sample a pixel most of all.
 */
export function hairMaterial(map: THREE.Texture, look: HairLook, soft = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, ...(soft ? { transparent: true, depthWrite: false, forceSinglePass: true } : { alphaTest: HAIR_CUT }) });
  m.alphaToCoverage = !soft;
  m.onBeforeCompile = (s: Shader) => {
    s.uniforms.gloss = { value: look.gloss }; s.uniforms.toneOf = { value: new THREE.Color().setRGB(look.tone[0], look.tone[1], look.tone[2], THREE.LinearSRGBColorSpace) }; s.uniforms.lightOf = { value: new THREE.Color().setRGB(look.light[0], look.light[1], look.light[2], THREE.LinearSRGBColorSpace) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 extra; attribute vec4 along; varying vec4 dye; varying vec3 vAlong;')
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        vec4 runs = vec4( along.xyz, 0.0 );
        #ifdef USE_SKINNING
        runs = skinMatrix * runs;
        #endif
        vAlong = ( modelViewMatrix * vec4( runs.xyz, 0.0 ) ).xyz;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ndye = extra;');
    // Looked up a little way out from the head, or every lock would throw a hard shadow on the next.
    s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replaceAll('shadowWorldNormal *', 'shadowWorldNormal * 0.028 + shadowWorldNormal *'));
    let f = s.fragmentShader;
    f = f.replace('#include <common>', '#include <common>\nvarying vec4 dye; varying vec3 vAlong; uniform float gloss; uniform vec3 toneOf; uniform vec3 lightOf; vec3 strand; float jitter; float shine; float depthIn;')
      .replace('#include <map_fragment>', `vec4 lock_ = texture2D( map, vMapUv );
        // Small on the screen, a lock is thinner than it should be; this keeps it as full as it is close up.
        float px = max( length( dFdx( vMapUv * vec2( 1024.0, 512.0 ) ) ), length( dFdy( vMapUv * vec2( 1024.0, 512.0 ) ) ) );
        diffuseColor.a = saturate( lock_.a * ( 1.0 + 0.30 * clamp( log2( max( px, 1.0 ) ), 0.0, 3.0 ) ) );${soft ? `
        if ( diffuseColor.a < 0.03 || diffuseColor.a > ${(HAIR_CUT + 0.25).toFixed(2)} ) discard;
        diffuseColor.a = saturate( diffuseColor.a / ${HAIR_CUT.toFixed(2)} );` : ''}
        depthIn = dye.a; jitter = ( lock_.g - 0.6 ) * 0.24; shine = lock_.g;
        // Grey comes strand by strand; far off, where they run together, as a mean.
        float pale = mix( smoothstep( lock_.r - 0.10, lock_.r + 0.10, dye.g ), dye.g, saturate( ( px - 1.5 ) * 0.4 ) );
        diffuseColor.rgb = mix( toneOf, lightOf, pale ) * ( 0.4 + 1.2 * dye.r ) * ( 0.34 + 1.05 * lock_.g ) * ( 0.25 + 0.75 * depthIn );`)
      // The ribbons are flat but the hair is not: they are lit as the round thing they make up.
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
        vec3 normal = normalize( vNormal );
        if ( dot( normal, normalize( vViewPosition ) ) < 0.0 ) normal = normalize( normal + normalize( vViewPosition ) * 0.6 );
        vec3 nonPerturbedNormal = normal;
        strand = normalize( vAlong + vec3( 0.0, 1e-4, 0.0 ) );`);
    const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
    const a = chunk.indexOf('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );');
    const b = chunk.indexOf('void RE_IndirectDiffuse_Physical');
    if (a < 0 || b < 0) throw new Error('shader changed: RE_Direct_Physical');
    f = swap(f, '#include <lights_physical_pars_fragment>', chunk.slice(0, a) + HAIR_DIRECT + chunk.slice(b));
    f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 0.35 * depthIn; reflectedLight.indirectDiffuse *= 0.4 + 0.6 * depthIn;');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'hair' + (soft ? 1 : 0);
  return m;
}

export function mouthMaterial(): THREE.MeshStandardMaterial {
  // A tooth has a front and no back, and in a mouth that is open the far row is seen from behind: without its inside it is a black hole with splinters in it.
  // Light goes through a cheek. Quite black, the gap beside the tongue looks like a tooth knocked out.
  const m = new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0, side: THREE.DoubleSide, emissive: new THREE.Color(0.034, 0.008, 0.007) });
  m.onBeforeCompile = (s: Shader) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 extra; varying vec3 tooth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntooth = extra.rgb;\n// The bag of the cheeks, by its colour: a wide smile pulls the face in further than it hangs.\nif ( extra.g < 0.25 * extra.r ) { transformed.x *= 0.95; transformed.z -= 0.004; }\n// And the tongue, which lies lower and further back than one that is stuck out.\nelse if ( extra.g < 0.31 * extra.r ) { transformed.y -= 0.0025; transformed.z -= 0.003; tooth *= 0.75; }\nif ( extra.g > 0.25 * extra.r ) tooth *= extra.a;')
      // Four millimetres further off than it is, for the depth only: a cheek pulled in by a word stays in front of it.
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 behind = projectionMatrix * vec4( mvPosition.xy, mvPosition.z - 0.004, 1.0 ); gl_Position.z = behind.z / behind.w * gl_Position.w;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 tooth;')
      // Teeth and gums only, by their colour. The bag of the cheeks would otherwise shut the mouth from outside.
      .replace('#include <map_fragment>', 'if ( ! gl_FrontFacing && tooth.g < 0.31 * tooth.r ) discard; diffuseColor.rgb *= tooth;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat wet = smoothstep( 0.0, 0.35, tooth.r ); wet *= mix( 0.35, 1.0, smoothstep( 0.5, 0.8, tooth.g / max( tooth.r, 0.01 ) ) ); reflectedLight.directSpecular *= wet * 0.4; reflectedLight.indirectSpecular *= wet * 0.4; reflectedLight.directDiffuse *= 0.42; reflectedLight.indirectDiffuse *= 0.8;');
  };
  return m;
}
