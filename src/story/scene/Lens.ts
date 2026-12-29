import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * The glass between a scene and the screen: focus, glow, grade and grain.
 *
 * The scene is drawn once, with four samples a pixel, or two on a slow computer. Everything out of focus is
 * worked out at half size, where it costs a quarter and is going to be blurred
 * anyway, and laid back over the sharp picture by how far out of focus it is.
 */

const VERT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }';
const LEVELS = 4;

const COC = `
uniform sampler2D tDepth; uniform vec2 uClip; uniform vec3 uFocus; // metres, blur at infinity, most
float metres( vec2 uv ) { float d = texture2D( tDepth, uv ).r; return uClip.x * uClip.y / ( uClip.y - d * ( uClip.y - uClip.x ) ); }
float coc( float z ) { return clamp( uFocus.y * ( z - uFocus.x ) / z, -uFocus.z, uFocus.z ); }`;

const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, screen = false): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: screen });

export interface Look { vignette: number; warmth: number; contrast: number; saturation: number; lift: number }

export class Lens {
  private readonly full: THREE.WebGLRenderTarget;
  private readonly half: THREE.WebGLRenderTarget;
  private readonly soft: THREE.WebGLRenderTarget;
  private readonly glow: THREE.WebGLRenderTarget[];
  private readonly fsq = new FullScreenQuad();
  private readonly take: THREE.ShaderMaterial;
  private readonly spread: THREE.ShaderMaterial;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly print: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer, samples: number) {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false } as const;
    this.full = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.full.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.half = new THREE.WebGLRenderTarget(4, 4, opts);
    this.soft = new THREE.WebGLRenderTarget(4, 4, opts);
    this.glow = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, opts));

    const tDepth = { value: this.full.depthTexture }, uClip = { value: new THREE.Vector2() }, uFocus = { value: new THREE.Vector3(2, 0, 0) };
    const scene = { value: this.full.texture };
    this.take = quad(`uniform sampler2D tScene; uniform vec2 uPx;${COC}
      void main() {
        vec3 sum = vec3( 0.0 ); float weight = 0.0; float c = 0.0;
        for ( int i = 0; i < 4; i ++ ) {
          vec2 at = vUv + ( vec2( float( i % 2 ), float( i / 2 ) ) - 0.5 ) * uPx;
          vec3 s = texture2D( tScene, at ).rgb;
          float k = coc( metres( at ) ), w = 1.0 / ( 1.0 + max( s.r, max( s.g, s.b ) ) );
          // A pixel that is no colour at all is left out. Blurred, a single one is a black disc.
          if ( ! ( s.r + s.g + s.b >= 0.0 ) ) { s = vec3( 0.0 ); w = 0.0; }
          s = min( s, vec3( 40.0 ) );
          sum += s * w; weight += w;
          // The nearest thing in the block decides: a blurred edge must not eat a sharp one.
          c = i == 0 ? k : min( c, k );
        }
        gl_FragColor = vec4( sum / max( weight, 1e-4 ), c );
      }`, { tScene: scene, uPx: { value: new THREE.Vector2() }, tDepth, uClip, uFocus });
    this.spread = quad(`uniform sampler2D tHalf; uniform float uShape; uniform float uMost;
      void main() {
        vec4 here = texture2D( tHalf, vUv );
        vec3 sum = here.rgb; float weight = 1.0; float near = 0.0;
        float turn = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 6.2832;
        for ( int i = 1; i < 34; i ++ ) {
          float r = sqrt( float( i ) / 33.0 ) * uMost, a = float( i ) * 2.39996 + turn * 0.16;
          vec4 s = texture2D( tHalf, vUv + vec2( cos( a ) * uShape, sin( a ) ) * r );
          // Something behind does not spill over something sharp in front of it.
          float reach = s.a > here.a ? min( abs( s.a ), max( abs( here.a ), 0.0 ) + 0.0008 ) : abs( s.a );
          float w = smoothstep( r - 0.0022, r + 0.0006, reach );
          sum += s.rgb * w; weight += w;
          near += s.a < 0.0 ? smoothstep( r - 0.0022, r + 0.0006, -s.a ) : 0.0;
        }
        gl_FragColor = vec4( sum / weight, max( abs( here.a ), clamp( near / 14.0, 0.0, 1.0 ) * uMost ) );
      }`, { tHalf: { value: this.half.texture }, uShape: { value: 1 }, uMost: { value: 0.01 } });
    this.down = quad(`uniform sampler2D tFrom; uniform vec2 uPx; uniform float uCut;
      void main() {
        vec3 c = texture2D( tFrom, vUv ).rgb * 0.5;
        for ( int i = 0; i < 4; i ++ ) c += texture2D( tFrom, vUv + ( vec2( float( i % 2 ), float( i / 2 ) ) * 2.0 - 1.0 ) * uPx ).rgb * 0.125;
        float l = max( c.r, max( c.g, c.b ) );
        gl_FragColor = vec4( uCut > 0.0 ? c * smoothstep( uCut, uCut * 2.4, l ) : c, 1.0 );
      }`, { tFrom: { value: null }, uPx: { value: new THREE.Vector2() }, uCut: { value: 0 } });
    this.up = quad(`uniform sampler2D tFrom; uniform vec2 uPx;
      void main() {
        vec3 c = texture2D( tFrom, vUv ).rgb * 0.25;
        for ( int i = 0; i < 4; i ++ ) {
          vec2 d = vec2( float( i % 2 ), float( i / 2 ) ) * 2.0 - 1.0;
          c += texture2D( tFrom, vUv + d * uPx ).rgb * 0.0625;
          c += texture2D( tFrom, vUv + vec2( i < 2 ? d.x : 0.0, i < 2 ? 0.0 : d.x ) * uPx ).rgb * 0.125;
        }
        gl_FragColor = vec4( c, 0.62 );
      }`, { tFrom: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.up.blending = THREE.CustomBlending;
    this.up.blendSrc = THREE.OneFactor; this.up.blendDst = THREE.OneFactor;
    this.up.transparent = true;
    this.print = quad(`uniform sampler2D tScene; uniform sampler2D tSoft; uniform sampler2D tGlow; uniform float uGlow; uniform float uTime; uniform float uFade; uniform float uShape;
      uniform float uVignette; uniform float uWarmth; uniform float uContrast; uniform float uSaturation; uniform float uLift; uniform vec2 uPx;${COC}
      void main() {
        vec4 sharp = texture2D( tScene, vUv ), soft = texture2D( tSoft, vUv );
        if ( ! ( sharp.r + sharp.g + sharp.b >= 0.0 ) ) sharp.rgb = soft.rgb;
        float own = abs( coc( metres( vUv ) ) ), c = max( own, soft.a );
        vec3 col = mix( min( sharp.rgb, vec3( 40.0 ) ), soft.rgb, smoothstep( 0.0009, 0.0026, c ) );
        // The outermost pixel of somebody in focus is part them and part what is far behind, and its depth is that of what is behind.
        // Blurred with the rest it would leave a stair, so how much of it is them is worked out from its colour.
        if ( own > 0.0009 ) {
          float least = own; vec2 at = vUv;
          for ( int i = 0; i < 4; i ++ ) {
            vec2 to = vUv + vec2( i < 2 ? float( i ) * 2.0 - 1.0 : 0.0, i < 2 ? 0.0 : float( i ) * 2.0 - 5.0 ) * uPx; float k = abs( coc( metres( to ) ) );
            if ( k < least ) { least = k; at = to; }
          }
          if ( least < 0.0009 ) {
            vec3 they = texture2D( tScene, at ).rgb;
            vec3 them = they.r + they.g + they.b >= 0.0 ? min( they, vec3( 40.0 ) ) - col : vec3( 0.0 );
            col += them * clamp( dot( min( sharp.rgb, vec3( 40.0 ) ) - col, them ) / max( dot( them, them ), 1e-5 ), 0.0, 1.0 );
          }
        }
        col += texture2D( tGlow, vUv ).rgb * uGlow;
        vec2 p = ( vUv - 0.5 ) * vec2( uShape, 1.0 );
        col *= mix( 1.0, smoothstep( 1.25, 0.25, length( p ) ), uVignette );
        col *= vec3( 1.0 + uWarmth, 1.0, 1.0 - uWarmth );
        gl_FragColor = vec4( col, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 g = gl_FragColor.rgb;
        g = mix( g, g * g * ( 3.0 - 2.0 * g ), uContrast );
        g = mix( vec3( dot( g, vec3( 0.2126, 0.7152, 0.0722 ) ) ), g, uSaturation );
        // Film never goes quite black, and what is left of the shadows is cool.
        g = g * ( 1.0 - uLift ) + uLift * vec3( 0.62, 0.78, 1.0 );
        float n = fract( sin( dot( gl_FragCoord.xy + fract( uTime ) * 971.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
        g += n * 0.022 * ( 1.0 - 0.6 * dot( g, vec3( 0.333 ) ) );
        gl_FragColor = vec4( g * uFade, 1.0 );
      }`, {
      tScene: scene, tSoft: { value: this.soft.texture }, tGlow: { value: this.glow[0].texture }, uGlow: { value: 0.16 }, uTime: { value: 0 }, uFade: { value: 1 }, uShape: { value: 1.78 },
      uVignette: { value: 0.35 }, uWarmth: { value: 0 }, uContrast: { value: 0.3 }, uSaturation: { value: 1 }, uLift: { value: 0.01 }, uPx: { value: new THREE.Vector2() }, tDepth, uClip, uFocus,
    }, true);
  }

  look(l: Look): void {
    const u = this.print.uniforms;
    u.uVignette.value = l.vignette; u.uWarmth.value = l.warmth; u.uContrast.value = l.contrast; u.uSaturation.value = l.saturation; u.uLift.value = l.lift;
  }

  setSize(w: number, h: number): void {
    this.full.setSize(w, h);
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    this.half.setSize(hw, hh);
    this.soft.setSize(hw, hh);
    this.glow.forEach((g, i) => g.setSize(Math.max(2, hw >> (i + 1)), Math.max(2, hh >> (i + 1))));
    for (const m of [this.take, this.print]) (m.uniforms.uPx.value as THREE.Vector2).set(1 / w, 1 / h);
    this.spread.uniforms.uShape.value = h / w;
    this.print.uniforms.uShape.value = w / h;
  }

  /** `focus` in metres; `stop` is the f-number, for a picture 24 millimetres high. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: number, stop: number, fade: number, time: number): void {
    const r = this.renderer;
    const f = 0.012 / Math.tan((camera.fov * Math.PI) / 360);
    const wide = (f * f) / (stop * Math.max(0.05, focus - f)) / 0.024 / 2;
    (this.take.uniforms.uClip.value as THREE.Vector2).set(camera.near, camera.far);
    (this.take.uniforms.uFocus.value as THREE.Vector3).set(focus, wide, 0.015);
    this.spread.uniforms.uMost.value = Math.min(0.015, Math.max(0.002, wide));
    this.print.uniforms.uTime.value = time;
    this.print.uniforms.uFade.value = fade;

    r.setRenderTarget(this.full);
    r.clear();
    r.render(scene, camera);
    this.pass(this.take, this.half);
    this.pass(this.spread, this.soft);
    let from: THREE.WebGLRenderTarget = this.half;
    this.glow.forEach((to, i) => {
      this.down.uniforms.tFrom.value = from.texture;
      (this.down.uniforms.uPx.value as THREE.Vector2).set(1 / from.width, 1 / from.height);
      this.down.uniforms.uCut.value = i === 0 ? 1.1 : 0;
      this.pass(this.down, to);
      from = to;
    });
    for (let i = LEVELS - 1; i > 0; i--) {
      this.up.uniforms.tFrom.value = this.glow[i].texture;
      (this.up.uniforms.uPx.value as THREE.Vector2).set(1 / this.glow[i].width, 1 / this.glow[i].height);
      this.pass(this.up, this.glow[i - 1], true);
    }
    this.pass(this.print, null);
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, keep = false): void {
    const r = this.renderer, was = r.autoClear;
    r.autoClear = !keep;
    r.setRenderTarget(to);
    this.fsq.material = m;
    this.fsq.render(r);
    r.autoClear = was;
  }

  dispose(): void {
    this.full.depthTexture?.dispose();
    for (const t of [this.full, this.half, this.soft, ...this.glow]) t.dispose();
    for (const m of [this.take, this.spread, this.down, this.up, this.print]) m.dispose();
    this.fsq.dispose();
  }
}
