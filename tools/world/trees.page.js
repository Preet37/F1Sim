// Runs in a browser page, driven by trees.mjs. Turns one tree of millions of
// triangles into two pictures and a few hundred triangles:
//   far:  the whole tree from eight sides and three heights, colour and normals;
//   near: its trunk, and its crown cut into a hundred or so cards, each a
//         picture of the leaves that were really there.
// Both have the light the sky gets into the crown baked into their colour.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from '/meshopt/meshopt_simplifier.js';
import { palm } from './palm.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.autoClear = false;
let seed = 5;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

/** [{ geo, map, cut, solid }] in metres, standing on y = 0, trunk at the origin. */
let parts = [], box = new THREE.Box3(), crown = V(), crownR = V();

const gbuffer = (map, cut, tint) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
  uniforms: { map: { value: map }, cut: { value: cut }, tint: { value: new THREE.Color(...(tint ?? [1, 1, 1])) } },
  vertexShader: `precision highp float; in vec3 position; in vec3 normal; in vec2 uv; uniform mat4 viewMatrix, projectionMatrix;
    out vec3 P, N; out vec2 U; void main() { P = position; N = normal; U = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `precision highp float; in vec3 P, N; in vec2 U; uniform sampler2D map; uniform float cut; uniform vec3 tint;
    layout(location = 0) out vec4 C; layout(location = 1) out vec4 Q; layout(location = 2) out vec4 W;
    void main() { vec4 t = texture(map, U); if (t.a < cut) discard; C = vec4(t.rgb * tint, 1.0); Q = vec4(normalize(N), 1.0); W = vec4(P, 1.0); }`,
});
const depthOnly = (map, cut) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { map: { value: map }, cut: { value: cut } },
  vertexShader: `precision highp float; in vec3 position; in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; out vec2 U;
    void main() { U = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `precision highp float; in vec2 U; uniform sampler2D map; uniform float cut; out vec4 C;
    void main() { if (texture(map, U).a < cut) discard; C = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0); }`,
});

window.load = async (spec) => {
  seed = spec.seed ?? 5;
  const raw = [];
  if (spec.make === 'palm') raw.push(...palm(spec));
  else {
    const g = await new GLTFLoader().loadAsync(`/dl/ph/${spec.from}/${spec.from}.gltf`);
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh || (spec.only && !new RegExp(spec.only).test(o.name)) || (spec.not && new RegExp(spec.not).test(o.material.name))) return;
      const geo = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) if (o.geometry.attributes[k]) geo.setAttribute(k, o.geometry.attributes[k]);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      geo.setIndex(o.geometry.index);
      geo.applyMatrix4(o.matrixWorld);
      const name = o.material.name, leaf = new RegExp(spec.leaf ?? 'leaves|twig').test(name);
      raw.push({ geo, map: o.material.map, cut: leaf ? 0.4 : 0, solid: new RegExp(spec.solid ?? 'trunk').test(name), leaf, name });
    });
  }
  const all = new THREE.Box3();
  for (const p of raw) { p.geo.computeBoundingBox(); all.union(p.geo.boundingBox); }
  // The foot of the trunk goes to the origin.
  const foot = V(); let n = 0;
  for (const p of raw.filter((q) => q.solid)) {
    const a = p.geo.attributes.position;
    for (let i = 0; i < a.count; i++) if (a.getY(i) < all.min.y + (all.max.y - all.min.y) * 0.06) { foot.x += a.getX(i); foot.z += a.getZ(i); n++; }
  }
  if (n) foot.multiplyScalar(1 / n); else all.getCenter(foot);
  foot.y = all.min.y + (spec.sink ?? 0) * (all.max.y - all.min.y);
  const k = (spec.tall ?? all.max.y - foot.y) / (all.max.y - foot.y);
  const squeeze = spec.slim ?? 1;
  for (const p of raw) p.geo.translate(-foot.x, -foot.y, -foot.z).scale(k * squeeze, k, k * squeeze);
  for (const c of spec.copies ?? []) for (const p of raw.filter((q) => !q.solid && !q.copy)) {
    const geo = p.geo.clone().rotateY(c.turn).scale(c.wide ?? 1, 1, c.wide ?? 1).translate(0, c.up ?? 0, 0); raw.push({ ...p, geo, copy: true });
  }
  if (spec.profile) reshape(raw, spec, all.max.y);
  parts = raw; box = new THREE.Box3();
  const leaves = new THREE.Box3();
  for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); if (p.leaf) leaves.union(p.geo.boundingBox); p.map ??= white(); p.map.anisotropy = 4; p.shade = gbuffer(p.map, p.cut, p.leaf ? spec.leafTint : spec.barkTint); p.depth = depthOnly(p.map, p.cut); }
  box.min.y = 0;
  leaves.getCenter(crown); leaves.getSize(crownR).multiplyScalar(0.5);
  crown.y = Math.max(crown.y - crownR.y * 0.25, 0);
  skylight();
  return { height: box.max.y, radius: reach(), tris: parts.reduce((s, p) => s + p.geo.index.count / 3, 0) };
};
/** Gives the crown another outline: `profile` is its radius, in metres, from the lowest branch to the top. */
function reshape(raw, spec, H) {
  const top = spec.tall, leaf = raw.filter((p) => p.leaf), ys = [], N = 24;
  for (const p of leaf) { const a = p.geo.attributes.position; for (let i = 0; i < a.count; i += 29) ys.push(a.getY(i)); }
  ys.sort((a, b) => a - b);
  const y0 = ys[Math.floor(ys.length * 0.004)], bins = Array.from({ length: N }, () => []);
  for (const p of leaf) { const a = p.geo.attributes.position; for (let i = 0; i < a.count; i += 29) { const t = (a.getY(i) - y0) / (top - y0); if (t >= 0) bins[Math.min(N - 1, Math.floor(t * N))].push(Math.hypot(a.getX(i), a.getZ(i))); } }
  const was = bins.map((b) => { b.sort((x, y) => x - y); return Math.max(0.12, b[Math.floor(b.length * 0.93)] ?? 0.12); });
  const pick = (l, t) => { const f = Math.min(Math.max(t, 0), 1) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(f)); return l[i] + (l[i + 1] - l[i]) * (f - i); };
  for (const p of raw) {
    if (p.solid) continue;
    const a = p.geo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), z = a.getZ(i), t = (a.getY(i) - y0) / (top - y0), k = Math.min(3, pick(spec.profile, t) / pick(was, t));
      a.setXYZ(i, x * k, top * (spec.low + (1 - spec.low) * Math.max(t, 0) ** (spec.crowd ?? 1)) - Math.hypot(x, z) * k * (spec.droop ?? 0), z * k);
    }
  }
}
const white = () => { const t = new THREE.DataTexture(new Uint8Array([120, 105, 88, 255]), 1, 1); t.needsUpdate = true; return t; };

/** Furthest any of it stands from the trunk's axis, ignoring the odd stray twig. */
function reach() {
  const d = [];
  for (const p of parts) { const a = p.geo.attributes.position; for (let i = 0; i < a.count; i += 17) if (a.getY(i) > 0) d.push(Math.hypot(a.getX(i), a.getZ(i))); }
  d.sort((x, y) => x - y);
  return d[Math.floor(d.length * 0.9985)] * 1.03;
}

const DIRS = 60, SUN = 1024;
let skies = [];
/** A depth picture of the tree from every part of the sky. */
function skylight() {
  for (const s of skies) s.rt.dispose();
  skies = [];
  const c = box.getCenter(V()), R = box.getSize(V()).length() / 2;
  const scene = new THREE.Scene();
  for (const p of parts) { const m = new THREE.Mesh(p.geo, p.depth); m.frustumCulled = false; scene.add(m); }
  for (let i = 0; i < DIRS; i++) {
    const y = 0.06 + 0.94 * ((i + 0.5) / DIRS), a = i * 2.399963, q = Math.sqrt(1 - y * y);
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0, R * 2);
    cam.position.copy(c).addScaledVector(V(Math.cos(a) * q, y, Math.sin(a) * q), R);
    cam.up.set(0, y > 0.95 ? 0 : 1, y > 0.95 ? 1 : 0); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const rt = new THREE.WebGLRenderTarget(SUN, SUN, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, cam);
    skies.push({ rt, m: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), w: 0.35 + y, bias: 0.045 / (R * 2) * Math.max(1, box.max.y / 9) });
  }
}

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Draws tiles into one sheet at twice its size, then lights and shrinks it. `tiles`: { x, y, w, h, cam, draw } in sheet pixels. */
function sheet(W, H, tiles) {
  const S = 2;
  const rt = new THREE.WebGLRenderTarget(W * S, H * S, { count: 3, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
  const scene = new THREE.Scene();
  for (const t of tiles) {
    rt.viewport.set(t.x * S, t.y * S, t.w * S, t.h * S); rt.scissor.copy(rt.viewport); rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    scene.clear(); for (const m of t.draw()) { m.frustumCulled = false; scene.add(m); }
    renderer.render(scene, t.cam);
  }
  rt.scissorTest = false; rt.viewport.set(0, 0, W * S, H * S);
  let acc = [0, 1].map(() => new THREE.WebGLRenderTarget(W * S, H * S, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  const lit = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { pos: { value: rt.textures[2] }, was: { value: null }, d: { value: null }, m: { value: new THREE.Matrix4() }, w: { value: 0 }, bias: { value: 0 } },
    vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D pos, was, d; uniform mat4 m; uniform float w, bias; out vec4 C;
      void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(pos, p, 0); vec3 q = (m * vec4(P.xyz, 1.0)).xyz * 0.5 + 0.5; float s = 0.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += step(q.z - bias, texture(d, q.xy + vec2(i, j) * 1.5 / ${SUN}.0).r);
        C = texelFetch(was, p, 0) + vec4(s / 9.0 * w, w, 0.0, 0.0); }`,
  });
  quad.material = lit;
  for (const a of acc) { renderer.setRenderTarget(a); renderer.clear(); }
  for (const s of skies) {
    lit.uniforms.was.value = acc[0].texture; lit.uniforms.d.value = s.rt.texture; lit.uniforms.m.value.copy(s.m); lit.uniforms.w.value = s.w; lit.uniforms.bias.value = s.bias;
    renderer.setRenderTarget(acc[1]); renderer.render(quad, flat); acc = [acc[1], acc[0]];
  }
  const read = (t, i = 0) => { const b = new Float32Array(W * S * H * S * 4); renderer.readRenderTargetPixels(t, 0, 0, W * S, H * S, b, undefined, i); return b; };
  const C = read(rt, 0), N = read(rt, 1), P = read(rt, 2), A = read(acc[0]);
  const colour = new Uint8Array(W * H * 4), normal = new Uint8Array(W * H * 4);
  const n = V(), m = V(), basis = new THREE.Matrix4();
  for (const t of tiles) {
    basis.copy(t.cam.matrixWorldInverse);
    for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) {
      let r = 0, g = 0, b = 0, c = 0; n.set(0, 0, 0);
      for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
        const o = ((y * S + v) * W * S + x * S + u) * 4;
        if (C[o + 3] < 0.5) continue;
        // Sky that gets through leaves is not lost, so a crown is never black inside.
        const sky = A[o] / A[o + 1], k = 0.42 + 0.58 * Math.min(1, sky * 1.35);
        r += C[o] * k; g += C[o + 1] * k; b += C[o + 2] * k; c++;
        m.set(N[o], N[o + 1], N[o + 2]);
        if (m.dot(V(P[o], P[o + 1], P[o + 2]).sub(crown)) < 0) m.negate();
        n.addScaledVector(m.normalize(), 0.45);
        // Mostly the shape of the crown, or a tree is lit as noise.
        m.set((P[o] - crown.x) / crownR.x, (P[o + 1] - crown.y) / crownR.y, (P[o + 2] - crown.z) / crownR.z).normalize();
        n.add(m);
      }
      const o = (y * W + x) * 4;
      if (!c) continue;
      const e = (q) => Math.round(255 * Math.min(1, (q / c)) ** (1 / 2.2));
      colour[o] = e(r); colour[o + 1] = e(g); colour[o + 2] = e(b); colour[o + 3] = Math.round((255 * c) / (S * S));
      n.transformDirection(basis);
      normal[o] = 128 + n.x * 127; normal[o + 1] = 128 + n.y * 127; normal[o + 2] = 128 + n.z * 127; normal[o + 3] = 255;
    }
  }
  rt.dispose(); acc.forEach((a) => a.dispose());
  return { W, H, colour, normal };
}

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
const whole = () => parts.map((p) => new THREE.Mesh(p.geo, p.shade));

/** The whole tree from `around` sides at each height, on one sheet. */
window.far = ({ around, heights, tw, th }) => {
  const H = box.max.y, R = reach(), c = V(0, H / 2, 0), tiles = [], frames = [];
  heights.forEach((deg, r) => {
    const e = (deg * Math.PI) / 180, half = (H / 2) * Math.cos(e) + R * Math.sin(e);
    frames.push([R, half]);
    for (let k = 0; k < around; k++) {
      const a = (k / around) * Math.PI * 2, far = H + R * 3;
      const cam = new THREE.OrthographicCamera(-R, R, half, -half, 0, far * 2);
      cam.position.copy(c).add(V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(far)); cam.lookAt(c); cam.updateMatrixWorld();
      tiles.push({ x: k * tw, y: r * th, w: tw, h: th, cam, draw: whole });
    }
  });
  const s = sheet(around * tw, heights.length * th, tiles);
  return { w: s.W, h: s.H, colour: b64(s.colour), normal: b64(s.normal), frames };
};

/** Splits the crown into `clusters` handfuls of leaves. */
function handfuls(clusters) {
  const pts = [];
  const crownParts = parts.filter((p) => !p.solid);
  const at = (a, idx, t, out) => out.set(
    (a.getX(idx.getX(t)) + a.getX(idx.getX(t + 1)) + a.getX(idx.getX(t + 2))) / 3,
    (a.getY(idx.getX(t)) + a.getY(idx.getX(t + 1)) + a.getY(idx.getX(t + 2))) / 3,
    (a.getZ(idx.getX(t)) + a.getZ(idx.getX(t + 1)) + a.getZ(idx.getX(t + 2))) / 3);
  const total = crownParts.filter((p) => p.leaf).reduce((s, p) => s + p.geo.index.count / 3, 0), step = Math.max(1, Math.floor(total / 40000));
  for (const p of crownParts) if (p.leaf) for (let t = 0; t < p.geo.index.count; t += 3 * step) { const v = at(p.geo.attributes.position, p.geo.index, t, V()); if (v.y > 0.05) pts.push(v); }
  let mid = [];
  for (let i = 0; i < clusters; i++) mid.push(pts[Math.floor(rnd() * pts.length)].clone());
  const nearest = (v) => { let b = 0, d = Infinity; for (let i = 0; i < mid.length; i++) { const e = mid[i].distanceToSquared(v); if (e < d) { d = e; b = i; } } return b; };
  for (let it = 0; it < 12; it++) {
    const sum = mid.map(() => V()), n = mid.map(() => 0);
    for (const v of pts) { const b = nearest(v); sum[b].add(v); n[b]++; }
    mid = mid.map((m, i) => (n[i] ? sum[i].multiplyScalar(1 / n[i]) : pts[Math.floor(rnd() * pts.length)].clone()));
  }
  const out = mid.map((c) => ({ c, idx: crownParts.map(() => []), span: [] }));
  const v = V();
  crownParts.forEach((p, k) => {
    const a = p.geo.attributes.position, ix = p.geo.index;
    for (let t = 0; t < ix.count; t += 3) {
      at(a, ix, t, v); if (v.y < 0) continue;
      const g = out[nearest(v)];
      g.idx[k].push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2));
      if (p.leaf && (t % 21 === 0 || total < 60000)) g.span.push(v.clone());
    }
  });
  return { groups: out.filter((g) => g.span.length > 4), crownParts };
}

/** The near tree: trunk and cards, and the sheet they are cut from. */
window.near = async ({ clusters, size, trunkTris, bark }) => {
  await MeshoptSimplifier.ready;
  const { groups, crownParts } = handfuls(clusters);
  const cards = [];
  for (const g of groups) {
    const out = V(g.c.x, 0, g.c.z); if (out.length() < 0.05) out.set(rnd() - 0.5, 0, rnd() - 0.5); out.normalize();
    const turn = (rnd() - 0.5) * 1.1;
    for (const k of [0, 1]) {
      const yaw = Math.atan2(out.x, out.z) + turn + (k * Math.PI) / 2;
      const n = V(Math.sin(yaw), k === 0 ? 0.38 : 0.12, Math.cos(yaw)).normalize();
      const right = V(0, 1, 0).cross(n).normalize(), up = n.clone().cross(right);
      const us = g.span.map((p) => p.clone().sub(g.c).dot(right)).sort((a, b) => a - b), vs = g.span.map((p) => p.clone().sub(g.c).dot(up)).sort((a, b) => a - b);
      const q = (l, t) => l[Math.min(l.length - 1, Math.floor(l.length * t))], pad = 0.03 * box.max.y / 10;
      cards.push({ g, n, right, up, u0: q(us, 0.012) - pad, u1: q(us, 0.988) + pad, v0: q(vs, 0.012) - pad, v1: q(vs, 0.988) + pad });
    }
  }
  // One scale for every card, as large as fits. The first strip is bark.
  const W = size, H = size, BARK = 64, GAP = 3;
  let scale = 400, ok = false;
  const order = [...cards].sort((a, b) => (b.v1 - b.v0) - (a.v1 - a.v0));
  while (!ok) {
    let x = BARK + GAP, y = 0, row = 0; ok = true;
    for (const c of order) {
      c.w = Math.max(6, Math.round((c.u1 - c.u0) * scale)); c.h = Math.max(6, Math.round((c.v1 - c.v0) * scale));
      if (x + c.w > W) { x = BARK + GAP; y += row + GAP; row = 0; }
      if (y + c.h > H || c.w > W - BARK - GAP) { ok = false; break; }
      c.x = x; c.y = y; x += c.w + GAP; row = Math.max(row, c.h);
    }
    if (!ok) scale *= 0.97;
  }
  const tiles = cards.map((c) => {
    const mx = (c.u0 + c.u1) / 2, my = (c.v0 + c.v1) / 2, hw = (c.u1 - c.u0) / 2, hh = (c.v1 - c.v0) / 2, R = 3 * Math.max(hw, hh) + 0.5;
    const o = c.g.c.clone().addScaledVector(c.right, mx).addScaledVector(c.up, my);
    c.o = o; c.hw = hw; c.hh = hh;
    const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0, R * 2);
    cam.position.copy(o).addScaledVector(c.n, R); cam.up.copy(c.up); cam.lookAt(o); cam.updateMatrixWorld();
    return { x: c.x, y: c.y, w: c.w, h: c.h, cam, draw: () => c.g.idx.flatMap((ix, k) => {
      if (!ix.length) return [];
      const geo = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) geo.setAttribute(n, crownParts[k].geo.attributes[n]);
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); c.g.geos = (c.g.geos ?? []).concat(geo); return [new THREE.Mesh(geo, crownParts[k].shade)];
    }) };
  });
  const s = sheet(W, H, tiles);
  // Bark: the trunk's own picture down the left-hand edge.
  const trunk = parts.filter((p) => p.solid), src = trunk[0]?.map?.image;
  if (src && src.width > 1) {
    const cv = document.createElement('canvas'); cv.width = BARK; cv.height = H; const g = cv.getContext('2d');
    for (let y = 0; y < H; y += 512) g.drawImage(src, src.width * (bark?.[0] ?? 0.3), src.height * (bark?.[1] ?? 0.1), src.width * 0.22, src.height * 0.8, 0, y, BARK, 512);
    const d = g.getImageData(0, 0, BARK, H).data;
    for (let y = 0; y < H; y++) for (let x = 0; x < BARK; x++) { const o = (y * W + x) * 4, i = (y * BARK + x) * 4; for (let k = 0; k < 3; k++) s.colour[o + k] = d[i + k]; s.colour[o + 3] = 255; }
  } else for (let y = 0; y < H; y++) for (let x = 0; x < BARK; x++) { const o = (y * W + x) * 4; s.colour[o] = 118; s.colour[o + 1] = 104; s.colour[o + 2] = 86; s.colour[o + 3] = 255; }

  const pos = [], nor = [], uv = [], col = [], index = [];
  for (const p of trunk) {
    // Welded by place, so that seams in the scan do not hold it open.
    const a = p.geo.attributes.position, ix = p.geo.index.array, seen = new Map(), weld = new Uint32Array(a.count), at = [];
    for (let i = 0; i < a.count; i++) {
      const key = `${Math.round(a.getX(i) * 400)},${Math.round(a.getY(i) * 400)},${Math.round(a.getZ(i) * 400)}`;
      if (!seen.has(key)) { seen.set(key, at.length / 3); at.push(a.getX(i), a.getY(i), a.getZ(i)); }
      weld[i] = seen.get(key);
    }
    const tri = []; for (let i = 0; i < ix.length; i += 3) { const [x, y, z] = [weld[ix[i]], weld[ix[i + 1]], weld[ix[i + 2]]]; if (x !== y && y !== z && x !== z && Math.max(at[x * 3 + 1], at[y * 3 + 1], at[z * 3 + 1]) > -0.3) tri.push(x, y, z); }
    const P = new Float32Array(at), want = Math.max(24, Math.round((trunkTris * 3 * tri.length) / trunk.reduce((q, r) => q + r.geo.index.count, 0)));
    const [few] = MeshoptSimplifier.simplifySloppy ? MeshoptSimplifier.simplify(new Uint32Array(tri), P, 3, want - (want % 3), 0.2, ['Prune']) : [new Uint32Array(tri)];
    const base = pos.length / 3, use = new Map();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(few, 1)); g.computeVertexNormals();
    for (const i of few) {
      if (!use.has(i)) {
        use.set(i, base + use.size);
        const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
        pos.push(x, y, z); nor.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
        const round = Math.abs(Math.atan2(g.attributes.normal.getX(i), g.attributes.normal.getZ(i))) / Math.PI;
        uv.push((4 + round * (BARK - 10)) / W, Math.abs((((y * 0.35) % 2) + 2) % 2 - 1));
        const deep = 1 - 0.45 * Math.min(1, Math.max(0, (y - crown.y + crownR.y) / (crownR.y * 0.9)));
        col.push(deep, deep, deep);
      }
      index.push(use.get(i));
    }
  }
  const trunkCount = index.length / 3;
  for (const c of cards) {
    const b = pos.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = c.o.clone().addScaledVector(c.right, x * c.hw).addScaledVector(c.up, y * c.hh);
      pos.push(p.x, p.y, p.z);
      const n = V((p.x - crown.x) / crownR.x, (p.y - crown.y) / crownR.y, (p.z - crown.z) / crownR.z).normalize().multiplyScalar(1.1).add(p.clone().sub(c.g.c).normalize().multiplyScalar(0.6)).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push((c.x + (x > 0 ? c.w : 0)) / W, (c.y + (y > 0 ? c.h : 0)) / H);
      col.push(1, 1, 1);
    }
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  for (const g of groups) g.geos?.forEach((q) => q.dispose());
  return { w: W, h: H, colour: b64(s.colour), normal: b64(s.normal), scale, trunk: trunkCount, cards: cards.length, pos, nor, uv, col, index };
};
window.ready = true;
