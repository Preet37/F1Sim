// Runs in a browser page, driven by facades.mjs. Each bay of a house front is
// modelled here out of blocks a few centimetres deep, photographed square on,
// and lit by the sky it can see, so that a flat wall in the game carries the
// reveals, sills, shutters and grime of a real one.
//
// A bay is 3.4m wide and one storey, 3.2m, high. z = 0 is the wall.
import * as THREE from 'three';

const W = 3.4, H = 3.2;
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.autoClear = false;
const loader = new THREE.TextureLoader();
const cache = new Map();
/** What a surface is to the game: glass, a thing with its own colour, or the wall's paint. */
const GLASS = 0, FIXED = 0.5, PAINT = 1;

/** name: a downloaded texture; size: metres across. tone: the colour it should average, sRGB; strong: how much of the photograph shows. */
const M = (name, size, tone, kind = FIXED, strong = 0.7, bump = 1) => ({ name, size, tone: tone.map((v) => v ** 2.2), kind, strong, bump });
const stucco = M('plastered_wall_04', 2.4, [0.8, 0.8, 0.8], PAINT, 0.8);
const smoothWall = M('painted_plaster_wall', 2.6, [0.8, 0.8, 0.8], PAINT, 0.7);
const render = M('beige_wall_001', 3.4, [0.78, 0.78, 0.78], PAINT, 0.9);
const trim = M('white_stucco', 1.6, [0.78, 0.76, 0.71], FIXED, 0.6, 0.5);
const ashlar = M('concrete_wall_004', 2.2, [0.7, 0.655, 0.575], FIXED, 0.8);
const concrete = M('concrete_wall_007', 3, [0.62, 0.61, 0.58], FIXED, 0.8);
const wood = (r, g, b) => M('wood_shutter', 1.4, [r, g, b], FIXED, 0.22, 0.12);
const green = wood(0.2, 0.36, 0.27), white = M(null, 1, [0.76, 0.75, 0.72]), dark = M(null, 1, [0.1, 0.1, 0.11]);
const metal = M('concrete_wall_004', 1.2, [0.36, 0.37, 0.39], FIXED, 0.4, 0.15), alu = M(null, 1, [0.5, 0.51, 0.53]);
const glass = M(null, 1, [0.12, 0.13, 0.14], GLASS), cloth = (r, g, b) => M(null, 1, [r, g, b]);

class Bay {
  blocks = []; drips = [];
  /** A block by its edges; `soft` rounds the front edges by that much. */
  b(x0, x1, y0, y1, z0, z1, mat, soft = 0.012) { this.blocks.push({ x0, x1, y0, y1, z0, z1, mat, soft }); return this; }
  /** The wall itself with a hole in it, `deep` metres of reveal. */
  wall(mat, holes = [], deep = 0.22) {
    const xs = [0, W, ...holes.flatMap((h) => [h[0], h[1]])].sort((a, b) => a - b), ys = [0, H, ...holes.flatMap((h) => [h[2], h[3]])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
      if (xs[i + 1] - xs[i] < 1e-6 || ys[j + 1] - ys[j] < 1e-6 || holes.some((h) => cx > h[0] && cx < h[1] && cy > h[2] && cy < h[3])) continue;
      this.b(xs[i], xs[i + 1], ys[j], ys[j + 1], -0.5, 0, mat, 0);
    }
    for (const h of holes) this.b(h[0] - 0.02, h[1] + 0.02, h[2] - 0.02, h[3] + 0.02, -0.6, -deep - 0.08, dark, 0);
    return this;
  }
  /** A framed window of `n` by `m` panes standing in a hole. */
  window([x0, x1, y0, y1], deep, n, m, frame = white, f = 0.055) {
    const z = -deep;
    this.b(x0, x1, y0, y1, z - 0.03, z - 0.02, glass, 0);
    for (const [a, b, c, d] of [[x0, x0 + f, y0, y1], [x1 - f, x1, y0, y1], [x0, x1, y0, y0 + f], [x0, x1, y1 - f, y1]]) this.b(a, b, c, d, z - 0.05, z + 0.02, frame);
    for (let i = 1; i < n; i++) { const x = x0 + ((x1 - x0) * i) / n; this.b(x - f * 0.42, x + f * 0.42, y0, y1, z - 0.05, z + 0.012, frame); }
    for (let i = 1; i < m; i++) { const y = y0 + ((y1 - y0) * i) / m; this.b(x0, x1, y - f * 0.3, y + f * 0.3, z - 0.05, z + 0.006, frame); }
    return this;
  }
  /** A louvred shutter leaf. */
  shutter(x0, x1, y0, y1, z, mat = green) {
    const f = 0.055;
    for (const [a, b, c, d] of [[x0, x0 + f, y0, y1], [x1 - f, x1, y0, y1], [x0, x1, y0, y0 + f * 1.4], [x0, x1, y1 - f, y1], [x0, x1, (y0 + y1) / 2 - 0.04, (y0 + y1) / 2 + 0.04]]) this.b(a, b, c, d, z, z + 0.045, mat, 0.006);
    for (let y = y0 + 0.1; y < y1 - 0.08; y += 0.058) this.b(x0 + f, x1 - f, y, y + 0.03, z, z + 0.03, mat, 0.012);
    this.b(x0 + f, x1 - f, y0, y1, z - 0.01, z + 0.004, mat, 0);
    return this;
  }
  sill(x0, x1, y, mat = trim) { this.b(x0 - 0.1, x1 + 0.1, y - 0.09, y, -0.1, 0.11, mat, 0.02); this.drips.push([x0 - 0.08, x1 + 0.08, y - 0.09, 0.9]); return this; }
  surround([x0, x1, y0, y1], w, z, mat = trim) {
    this.b(x0 - w, x0, y0, y1 + w, -0.05, z, mat); this.b(x1, x1 + w, y0, y1 + w, -0.05, z, mat); this.b(x0, x1, y1, y1 + w, -0.05, z, mat); return this;
  }
}

const SETS = {
  /** Cream and ochre fronts on the Mediterranean, and with other colours any European street. */
  riviera: {
    blank: (b) => b.wall(stucco),
    open: (b) => { const h = [1.15, 2.25, 0.8, 2.65]; b.wall(stucco, [h]).window(h, 0.16, 2, 3).sill(1.15, 2.25, 0.8).surround(h, 0.11, 0.025).shutter(0.55, 1.12, 0.8, 2.65, 0.03).shutter(2.28, 2.85, 0.8, 2.65, 0.03); },
    closed: (b) => { const h = [1.15, 2.25, 0.8, 2.65]; b.wall(stucco, [h]).sill(1.15, 2.25, 0.8).surround(h, 0.11, 0.025).shutter(1.16, 1.695, 0.82, 2.64, -0.06).shutter(1.705, 2.24, 0.82, 2.64, -0.06); },
    ajar: (b) => { const h = [1.15, 2.25, 0.8, 2.65]; b.wall(stucco, [h]).window(h, 0.16, 2, 3).sill(1.15, 2.25, 0.8).surround(h, 0.11, 0.025).shutter(1.16, 1.695, 0.82, 2.64, -0.06).shutter(2.28, 2.85, 0.8, 2.65, 0.03); b.b(1.2, 2.2, 0.8, 0.98, -0.02, 0.16, M(null, 1, [0.45, 0.2, 0.12]), 0.02); for (let i = 0; i < 16; i++) b.b(1.2 + i * 0.06, 1.28 + i * 0.06, 0.95, 1.06 + (i * 7 % 5) * 0.035, 0.0, 0.14 + (i % 3) * 0.02, M(null, 1, i % 4 === 1 ? [0.6, 0.12, 0.15] : [0.12, 0.26, 0.08]), 0.03); },
    door: (b) => { const h = [1.0, 2.4, 0.02, 2.62]; b.wall(stucco, [h]).window(h, 0.16, 2, 4).surround(h, 0.12, 0.03).shutter(0.28, 0.97, 0.06, 2.62, 0.03).shutter(2.43, 3.12, 0.06, 2.62, 0.03); },
    ornate: (b) => { const h = [1.1, 2.3, 0.75, 2.45]; b.wall(smoothWall, [h]).window(h, 0.2, 2, 2).sill(1.0, 2.4, 0.75).surround(h, 0.2, 0.05); b.b(0.82, 2.58, 2.66, 2.76, -0.02, 0.16, trim, 0.03).b(0.92, 2.48, 2.76, 2.83, -0.02, 0.12, trim, 0.02); for (let i = 0; i < 9; i++) { const k = i / 9; b.b(0.95 + k * 0.68, 2.45 - k * 0.68, 2.83 + i * 0.022, 2.856 + i * 0.022, -0.02, 0.1, trim, 0.004); } b.b(1.58, 1.82, 2.4, 2.68, 0, 0.1, trim, 0.03); b.b(0, 3.4, 0, 0.1, 0, 0.05, trim, 0.02); b.b(0.98, 1.1, 0.42, 0.66, 0, 0.1, trim, 0.03).b(2.3, 2.42, 0.42, 0.66, 0, 0.1, trim, 0.03); },
    shop: (b) => { const g = [0.25, 3.15, 0.55, 2.45]; b.wall(ashlar, [[0.18, 3.22, 0.02, 2.95]], 0.25); b.window([0.25, 2.1, 0.55, 2.45], 0.14, 2, 1, green, 0.06).window([2.2, 3.15, 0.12, 2.45], 0.2, 1, 1, green, 0.08); b.b(0.2, 2.15, 0.02, 0.55, -0.2, -0.04, green, 0.02).b(0.35, 1.15, 0.12, 0.44, -0.05, -0.025, wood(0.17, 0.32, 0.24), 0.02).b(1.25, 2.02, 0.12, 0.44, -0.05, -0.025, wood(0.17, 0.32, 0.24), 0.02); b.b(0.18, 3.22, 2.5, 2.92, -0.1, 0.07, wood(0.18, 0.33, 0.25), 0.03).b(0.14, 3.26, 2.92, 2.99, -0.1, 0.13, trim, 0.02); b.b(2.95, 2.98, 1.0, 1.35, -0.18, -0.1, M(null, 1, [0.6, 0.48, 0.2]), 0.01); void g; },
    portal: (b) => { b.wall(ashlar, [[0.95, 2.45, 0.02, 2.55]], 0.3); for (let i = 0; i < 46; i++) { const y = 1.8 + (i / 46) * 0.98, k = (q) => { const t = (y - 1.8) / q; return t < 1 ? Math.sqrt(1 - t * t) * (q + 0.02) : 0; }, out = k(0.98), inn = k(0.75); b.b(1.7 - out, 1.7 - inn, y, y + 0.0215, -0.3, 0.05, trim, 0).b(1.7 + inn, 1.7 + out, y, y + 0.0215, -0.3, 0.05, trim, 0); } b.b(1.58, 1.82, 2.42, 2.86, 0, 0.11, trim, 0.03); const w = wood(0.36, 0.23, 0.15); b.b(0.95, 1.69, 0.04, 1.85, -0.24, -0.16, w, 0.01).b(1.71, 2.45, 0.04, 1.85, -0.24, -0.16, w, 0.01); for (const x of [1.03, 1.79]) for (const [y0, y1] of [[0.15, 0.7], [0.8, 1.72]]) b.b(x, x + 0.58, y0, y1, -0.17, -0.13, w, 0.03); b.window([0.95, 2.45, 1.92, 2.55], 0.2, 5, 1, w, 0.05); b.b(0.72, 0.95, 0.02, 1.8, 0, 0.07, trim, 0.02).b(2.45, 2.68, 0.02, 1.8, 0, 0.07, trim, 0.02); },
    cafe: (b) => { b.wall(ashlar, [[0.12, 3.28, 0.02, 2.75]], 0.25); b.window([0.12, 3.28, 0.06, 2.4], 0.18, 4, 1, wood(0.42, 0.28, 0.17), 0.07); b.b(0.12, 3.28, 0.06, 0.5, -0.22, -0.15, wood(0.42, 0.28, 0.17), 0.02); b.b(0.1, 3.3, 2.42, 2.8, -0.15, 0.09, cloth(0.42, 0.06, 0.06), 0.03); for (let i = 0; i < 8; i += 2) b.b(0.1 + i * 0.4, 0.5 + i * 0.4, 2.4, 2.8, -0.1, 0.095, cloth(0.8, 0.76, 0.68), 0.03); },
    rustic: (b) => { b.b(0, W, 0, H, -0.5, 0.004, M('concrete_wall_004', 2.2, [0.44, 0.4, 0.34]), 0); for (let r = 0; r < 6; r++) { const y = r * (H / 6); for (let i = 0; i < 6; i++) { const x0 = i * 0.85 + (r % 2 ? 0.425 : 0) - 0.85; b.b(x0 + 0.008, x0 + 0.842, y + 0.008, y + H / 6 - 0.008, -0.4, 0.03, ashlar, 0.02); } } b.b(1.1, 2.3, 0.95, 2.55, -0.02, 0.05, trim, 0.02).b(1.2, 2.2, 1.05, 2.45, 0.0, 0.052, dark, 0); b.window([1.2, 2.2, 1.05, 2.45], -0.075, 2, 2); for (let x = 1.28; x < 2.18; x += 0.115) b.b(x, x + 0.018, 1.02, 2.46, 0.1, 0.12, dark, 0.004); for (const y of [1.3, 2.2]) b.b(1.2, 2.2, y, y + 0.03, 0.095, 0.115, dark, 0.004); },
    glazed: (b) => { b.wall(smoothWall, [[0.12, 3.28, 0.1, 2.75]], 0.3); b.window([0.12, 3.28, 0.1, 2.72], 0.25, 3, 1, alu, 0.06); b.b(0, W, 2.78, H, -0.05, 0.1, concrete, 0.02).b(0, W, 0, 0.1, -0.05, 0.1, concrete, 0.02); b.drips.push([0, W, 2.78, 0.35]); },
    loggia: (b) => { b.wall(smoothWall, [[0.2, 3.2, 0.06, 2.72]], 0.42); b.b(0.2, 3.2, 0.06, 2.72, -0.5, -0.42, smoothWall, 0); b.window([0.45, 1.9, 0.1, 2.35], 0.4, 2, 1, white, 0.06).window([2.2, 2.95, 1.0, 2.35], 0.4, 1, 1, white, 0.06); for (let x = 0.24; x < 3.18; x += 0.12) b.b(x, x + 0.022, 0.08, 1.0, -0.03, -0.01, white, 0.004); b.b(0.2, 3.2, 1.0, 1.06, -0.05, 0.02, white, 0.01); },
    tiles: (b) => { b.b(0, W, 0, H, -0.2, 0, { ...M('clay_roof_tiles_02', 2.2, [0.74, 0.74, 0.74], PAINT, 0.9, 1.4), own: true }, 0); },
    small: (b) => { const h = [1.35, 2.05, 1.5, 2.45]; b.wall(stucco, [h]).window(h, 0.16, 2, 1); b.b(1.25, 2.15, 1.4, 1.5, -0.1, 0.08, trim); b.drips.push([1.3, 2.1, 1.4, 0.9]);
      b.b(0.42, 0.52, 0, H, 0.02, 0.12, metal, 0.04); for (const y of [0.5, 2.1]) b.b(0.38, 0.56, y, y + 0.05, 0, 0.14, metal); },
    stone: (b) => { b.b(0, W, 0, H, -0.2, 0, { ...M('large_sandstone_blocks_01', 3.4, [0.76, 0.76, 0.76], PAINT, 0.62, 1.3), own: true }, 0); },
    deck: (b) => { b.b(0, W, 0, H, -0.2, 0, M('gravel_concrete', 2.2, [0.6, 0.58, 0.54], FIXED, 0.8), 0); },
  },
  /** Render, concrete and glass: the Gulf, and any modern building elsewhere. */
  gulf: {
    blank: (b) => { b.wall(render); const joint = M(null, 1, [0.5, 0.5, 0.5], PAINT); b.b(0, W, H - 0.02, H, 0, 0.004, joint, 0); b.b(W - 0.02, W, 0, H, 0, 0.004, joint, 0); },
    single: (b) => { const h = [0.95, 2.45, 1.0, 2.45]; b.wall(render, [h]).window(h, 0.16, 2, 1, alu).sill(0.95, 2.45, 1.0, concrete); b.b(1.3, 2.1, 0.32, 0.84, 0, 0.34, white, 0.03); for (let y = 0.4; y < 0.8; y += 0.035) b.b(1.36, 1.86, y, y + 0.015, 0.33, 0.345, alu, 0.004); b.drips.push([1.25, 2.15, 0.34, 0.34]); },
    hood: (b) => { const h = [0.5, 2.9, 0.95, 2.4]; b.wall(render, [h]).window(h, 0.2, 3, 1, alu).sill(0.5, 2.9, 0.95, concrete); b.b(0.3, 3.1, 2.42, 2.56, -0.05, 0.42, concrete, 0.02).b(0.3, 0.44, 0.86, 2.5, -0.05, 0.34, concrete, 0.02).b(2.96, 3.1, 0.86, 2.5, -0.05, 0.34, concrete, 0.02); },
    lattice: (b) => { b.wall(render); const w = wood(0.47, 0.35, 0.24); b.b(0.65, 2.75, 0.7, 2.7, 0, 0.4, w, 0.03); b.b(0.72, 2.68, 0.98, 2.42, 0.38, 0.41, dark, 0); for (let i = 0; i < 17; i++) b.b(0.72 + i * 0.12, 0.76 + i * 0.12, 0.98, 2.42, 0.4, 0.435, w, 0.006); for (let i = 0; i < 13; i++) b.b(0.72, 2.68, 0.96 + i * 0.12, 1.0 + i * 0.12, 0.4, 0.43, w, 0.006); b.b(0.55, 2.85, 2.7, 2.84, 0, 0.5, w, 0.03).b(0.6, 2.8, 0.58, 0.72, 0, 0.44, w, 0.03); for (const x of [0.65, 1.32, 1.99, 2.67]) b.b(x, x + 0.08, 0.7, 2.7, 0.4, 0.46, w, 0.01); b.drips.push([0.6, 2.8, 0.58, 0.5]); },
    loggia: (b) => { b.wall(render, [[0.22, 3.18, 0.0, 2.7]], 0.42); b.b(0.22, 3.18, 0, 2.7, -0.5, -0.42, render, 0); b.window([0.5, 1.75, 0.1, 2.3], 0.4, 2, 1, alu, 0.05).window([2.05, 2.9, 1.0, 2.3], 0.4, 1, 1, alu, 0.05); b.b(0.18, 3.22, 0, 0.95, -0.12, 0.05, render, 0.02).b(0.14, 3.26, 0.95, 1.03, -0.15, 0.08, concrete, 0.02); b.drips.push([0.14, 3.26, 0.95, 0.9]); },
    arches: (b) => { const hs = [[0.55, 1.3, 0.7, 2.5], [2.1, 2.85, 0.7, 2.5]]; b.wall(render, hs, 0.25); for (const h of hs) { b.window(h, 0.18, 1, 3, wood(0.42, 0.32, 0.22)); const cx = (h[0] + h[1]) / 2; for (let i = 0; i < 24; i++) { const y = 2.1 + (i / 24) * 0.42, k = Math.sqrt(Math.max(0, 1 - ((y - 2.1) / 0.42) ** 2)) * 0.375; b.b(h[0] - 0.01, cx - k, y, y + 0.018, -0.24, 0.0, render, 0).b(cx + k, h[1] + 0.01, y, y + 0.018, -0.24, 0.0, render, 0); } b.b(h[0] - 0.14, h[0], 0.6, 2.62, -0.02, 0.06, trim, 0.02).b(h[1], h[1] + 0.14, 0.6, 2.62, -0.02, 0.06, trim, 0.02).b(h[0] - 0.14, h[1] + 0.14, 2.62, 2.78, -0.02, 0.07, trim, 0.02).b(h[0] - 0.18, h[1] + 0.18, 0.58, 0.7, -0.02, 0.12, trim, 0.02); } b.b(0, W, 3.02, 3.14, 0, 0.07, trim, 0.02); },
    curtain: (b) => { b.b(0, W, 0, H, -0.4, -0.06, dark, 0); for (let i = 0; i < 3; i++) { const x = (i * W) / 3; b.b(x + 0.02, x + W / 3 - 0.02, 0.92, H - 0.03, -0.05, -0.03, glass, 0); b.b(x + 0.02, x + W / 3 - 0.02, 0.03, 0.88, -0.05, -0.025, M(null, 1, [0.3, 0.35, 0.38]), 0.004); b.b(x - 0.03, x + 0.03, 0, H, -0.05, 0.07, alu, 0.01); } b.b(W - 0.03, W, 0, H, -0.05, 0.07, alu, 0.01); for (const y of [0, 0.88]) b.b(0, W, y - 0.025, y + 0.035, -0.05, 0.03, alu, 0.008); b.b(0, W, H - 0.025, H, -0.05, 0.03, alu, 0.008); },
    louvres: (b) => { b.wall(smoothWall, [[0, W, 0.9, 2.75]], 0.3); b.window([-0.1, W + 0.1, 0.9, 2.75], 0.25, 3, 1, metal, 0.05); for (let i = 0; i < 6; i++) b.b(0, W, 1.08 + i * 0.3, 1.13 + i * 0.3, -0.02, 0.26, alu, 0.012); for (const x of [0.02, W / 2, W - 0.02]) b.b(x - 0.03, x + 0.03, 0.85, 2.8, -0.05, 0.12, metal, 0.01); b.drips.push([0, W, 0.88, 0.7]); },
    ribbon: (b) => { b.wall(concrete, [[0, W, 1.0, 2.5]], 0.28); b.window([-0.1, W + 0.1, 1.0, 2.5], 0.2, 4, 1, dark, 0.05); b.b(0, W, 0.9, 1.0, -0.1, 0.06, alu, 0.02).b(0, W, 2.5, 2.58, -0.1, 0.1, concrete, 0.02); for (const x of [0, W / 2]) b.b(x - 0.012, x + 0.012, 0, 0.9, -0.01, 0.003, dark, 0).b(x - 0.012, x + 0.012, 2.6, H, -0.01, 0.003, dark, 0); b.drips.push([0, W, 0.9, 0.85]); },
    roller: (b) => { b.wall(render, [[0.25, 3.15, 0.02, 2.35]], 0.2); const s = M(null, 1, [0.5, 0.51, 0.52]); for (let y = 0.02; y < 2.35; y += 0.085) b.b(0.25, 3.15, y, y + 0.078, -0.16, -0.1, s, 0.022); b.b(0.15, 3.25, 2.4, 2.98, -0.05, 0.12, M(null, 1, [0.24, 0.36, 0.46]), 0.02).b(0.24, 3.16, 2.48, 2.9, 0.1, 0.13, M(null, 1, [0.62, 0.62, 0.58]), 0.01); b.drips.push([0.15, 3.25, 2.4, 0.4]); },
    shop: (b) => { b.wall(render, [[0.14, 3.26, 0.02, 2.5]], 0.25); b.window([0.14, 2.2, 0.3, 2.5], 0.12, 2, 1, dark, 0.045).window([2.25, 3.26, 0.04, 2.5], 0.2, 1, 1, alu, 0.06); b.b(0.14, 2.2, 0.02, 0.3, -0.16, -0.05, M('marble_01', 1.2, [0.45, 0.44, 0.43]), 0.01); b.b(0.1, 3.3, 2.52, 3.05, -0.05, 0.16, M(null, 1, [0.5, 0.5, 0.48]), 0.02).b(0.3, 2.4, 2.64, 2.93, 0.15, 0.18, M(null, 1, [0.12, 0.35, 0.33]), 0.01); b.b(2.42, 2.46, 1.0, 1.5, -0.16, -0.1, alu, 0.01); },
    lobby: (b) => { b.b(0, W, 0, H, -0.6, -0.42, dark, 0); b.window([0, W, 0.02, 2.7], 0.38, 3, 1, alu, 0.05); b.b(-0.05, 0.3, 0, 2.72, -0.42, 0.02, ashlar, 0.03).b(3.1, 3.45, 0, 2.72, -0.42, 0.02, ashlar, 0.03); b.b(0, W, 2.7, H, -0.4, 0.05, ashlar, 0.02).b(0.0, W, 2.62, 2.74, -0.1, 0.4, metal, 0.02); },
    panels: (b) => { b.b(0, W, 0, H, -0.2, 0, M('concrete_wall_007', 3.4, [0.76, 0.76, 0.76], PAINT, 0.9), 0); for (const x of [0.01, W / 2]) b.b(x - 0.01, x + 0.01, 0, H, 0, 0.003, dark, 0); b.b(0, W, H - 0.02, H, 0, 0.003, dark, 0); for (const x of [0.25, 1.45, 1.95, 3.15]) for (const y of [0.4, 2.8]) b.b(x - 0.03, x + 0.03, y - 0.03, y + 0.03, 0, 0.002, dark, 0); b.drips.push([0, W, H - 0.02, 1.2]); },
    stone: (b) => { b.b(0, W, 0, H, -0.2, 0, { ...M('large_sandstone_blocks_01', 3.4, [0.76, 0.76, 0.76], PAINT, 0.62, 1.3), own: true }, 0); },
    deck: (b) => { b.b(0, W, 0, H, -0.2, 0, M('gravel_concrete', 2.2, [0.68, 0.63, 0.54], FIXED, 0.8), 0); },
  },
};
window.sets = Object.fromEntries(Object.entries(SETS).map(([k, v]) => [k, Object.keys(v)]));

async function picture(name, what) {
  const key = `${name}/${what}`;
  if (!cache.has(key)) {
    const t = await loader.loadAsync(`/dl/tex/${name}/${what}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = what === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 1024, 1024);
    const d = g.getImageData(0, 0, 1024, 1024).data, sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 28) for (let k = 0; k < 3; k++) sum[k] += (d[i + k] / 255) ** 2.2;
    t.userData.mean = sum.map((v) => (v * 28) / d.length);
    cache.set(key, t);
  }
  return cache.get(key);
}

const VERT = `precision highp float; in vec3 position, normal; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uShift; out vec3 P, N;
  void main() { P = position + uShift; N = normal; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0); }`;
async function material(m) {
  const tex = m.name ? await picture(m.name, 'diff') : null, nor = m.name ? await picture(m.name, 'nor') : null;
  const mean = new THREE.Vector3(...(tex?.userData.mean ?? [1, 1, 1]));
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    uniforms: { map: { value: tex }, nor: { value: nor }, has: { value: tex ? 1 : 0 }, own: { value: m.own ? 0.35 : 1 }, size: { value: new THREE.Vector2(W / Math.max(1, Math.round(W / m.size)), H / Math.max(1, Math.round(H / m.size))) }, tone: { value: new THREE.Color(...m.tone) }, mean: { value: mean }, kind: { value: m.kind }, strong: { value: m.strong }, bump: { value: m.bump }, uShift: { value: new THREE.Vector3() } },
    vertexShader: VERT,
    fragmentShader: `precision highp float; in vec3 P, N; uniform sampler2D map, nor; uniform float has, own, kind, strong, bump; uniform vec2 size; uniform vec3 tone, mean;
      layout(location = 0) out vec4 C; layout(location = 1) out vec4 Q; layout(location = 2) out vec4 W;
      void main() { vec3 n = normalize(N); vec2 u = abs(n.x) > 0.7 ? P.zy : abs(n.y) > 0.7 ? P.xz : P.xy; u /= size;
        vec3 c = tone; if (has > 0.5) { vec3 t = texture(map, u).rgb;
          // Roof tiles are taken as light and dark with a little of their hue: the game says what colour the roof is.
          vec3 q = mix(vec3(dot(t, vec3(0.3, 0.6, 0.1)) / dot(mean, vec3(0.3, 0.6, 0.1))), t / mean, own); c = mix(vec3(1.0), q, strong) * tone;
          vec3 b = texture(nor, u).xyz * 2.0 - 1.0; if (n.z > 0.6) n = normalize(n + vec3(b.xy * bump, 0.0)); }
        C = vec4(c, 1.0); Q = vec4(n, kind); W = vec4(P, 1.0); }`,
  });
}
/** A block with its front edges rounded off, which is what catches the light on a real sill. */
function block({ x0, x1, y0, y1, z0, z1, soft }) {
  const p = [], n = [], q = (a, b, c, d, m) => { for (const v of [a, b, c, a, c, d]) p.push(...v); for (let i = 0; i < 6; i++) n.push(...(Array.isArray(m[0]) ? m[[0, 1, 2, 0, 2, 3][i]] : m)); };
  const s = Math.min(soft, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 1.1), X0 = x0 + s, X1 = x1 - s, Y0 = y0 + s, Y1 = y1 - s, Z = z1 - s;
  const f = [0, 0, 1], l = [-1, 0, 0], r = [1, 0, 0], u = [0, 1, 0], d = [0, -1, 0];
  q([X0, Y0, z1], [X1, Y0, z1], [X1, Y1, z1], [X0, Y1, z1], f);
  if (s > 0) { q([x0, y0, Z], [X0, Y0, z1], [X0, Y1, z1], [x0, y1, Z], [l, f, f, l]); q([X1, Y0, z1], [x1, y0, Z], [x1, y1, Z], [X1, Y1, z1], [f, r, r, f]); q([X0, Y1, z1], [X1, Y1, z1], [x1, y1, Z], [x0, y1, Z], [f, f, u, u]); q([x0, y0, Z], [x1, y0, Z], [X1, Y0, z1], [X0, Y0, z1], [d, d, f, f]); }
  q([x0, y0, z0], [x0, y0, Z], [x0, y1, Z], [x0, y1, z0], l); q([x1, y0, Z], [x1, y0, z0], [x1, y1, z0], [x1, y1, Z], r);
  q([x0, y1, Z], [x1, y1, Z], [x1, y1, z0], [x0, y1, z0], u); q([x0, y0, z0], [x1, y0, z0], [x1, y0, Z], [x0, y0, Z], d);
  return [p, n];
}

const DIRS = 90, MAP = 1024;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };

window.bake = async (set, name, size) => {
  const bay = new Bay(); SETS[set][name](bay);
  const groups = new Map();
  for (const k of bay.blocks) { if (!groups.has(k.mat)) groups.set(k.mat, [[], []]); const [p, n] = block(k), g = groups.get(k.mat); for (const v of p) g[0].push(v); for (const v of n) g[1].push(v); }
  const meshes = [];
  for (const [m, [p, n]] of groups) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    meshes.push([g, await material(m)]);
  }
  const S = 2, N = size * S, scene = new THREE.Scene();
  for (const [g, m] of meshes) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o); }
  const cam = new THREE.OrthographicCamera(0, W, H, 0, 0, 6); cam.position.set(0, 0, 3); cam.updateMatrixWorld();
  const gb = new THREE.WebGLRenderTarget(N, N, { count: 3, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  renderer.setRenderTarget(gb); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  // Its neighbours on every side stand in the light too.
  const plain = (dx, dy) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uShift: { value: new THREE.Vector3(dx, dy, 0) } }, vertexShader: VERT, fragmentShader: 'precision highp float; out vec4 C; void main() { C = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0); }' });
  const crowd = new THREE.Scene();
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const m = plain(i * W, j * H); for (const [g] of meshes) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; crowd.add(o); } }
  let acc = [0, 1].map(() => new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  for (const a of acc) { renderer.setRenderTarget(a); renderer.clear(); }
  const rt = new THREE.WebGLRenderTarget(MAP, MAP, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const lit = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { pos: { value: gb.textures[2] }, nrm: { value: gb.textures[1] }, was: { value: null }, d: { value: rt.texture }, m: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() }, w: { value: 0 } },
    vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D pos, nrm, was, d; uniform mat4 m; uniform vec3 dir; uniform float w; out vec4 C;
      void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec3 P = texelFetch(pos, p, 0).xyz, n = texelFetch(nrm, p, 0).xyz; vec3 q = (m * vec4(P + n * 0.006, 1.0)).xyz * 0.5 + 0.5; float s = 0.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += step(q.z - 0.0012, texture(d, q.xy + vec2(i, j) * 1.5 / ${MAP}.0).r);
        float k = max(dot(n, dir), 0.0) * w; C = texelFetch(was, p, 0) + vec4(s / 9.0 * k, max(dir.z, 0.0) * w, 0.0, 0.0); }` });
  quad.material = lit;
  const sun = new THREE.OrthographicCamera(-4, 4, 4, -4, 0, 24);
  for (let i = 0; i < DIRS; i++) {
    const z = (i + 0.5) / DIRS, a = i * 2.399963, r = Math.sqrt(1 - z * z), dir = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
    sun.position.set(W / 2, H / 2, 0).addScaledVector(dir, 12); sun.up.set(0, 1, 0); sun.lookAt(W / 2, H / 2, 0); sun.updateMatrixWorld();
    renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(crowd, sun);
    lit.uniforms.m.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); lit.uniforms.dir.value.copy(dir); lit.uniforms.w.value = dir.y > 0 ? 1 : 0.45; lit.uniforms.was.value = acc[0].texture;
    renderer.setRenderTarget(acc[1]); renderer.render(quad, flat); acc = [acc[1], acc[0]];
  }
  const read = (t, i = 0) => { const b = new Float32Array(N * N * 4); renderer.readRenderTargetPixels(t, 0, 0, N, N, b, undefined, i); return b; };
  const C = read(gb, 0), Q = read(gb, 1), P = read(gb, 2), A = read(acc[0]);
  const colour = new Uint8Array(size * size * 3), pack = new Uint8Array(size * size * 3);
  const noise = (x, s) => { const f = (k) => { const v = Math.sin((k + s) * 127.1) * 43758.5; return v - Math.floor(v); }, i = Math.floor(x); const t = x - i; return f(i) * (1 - t) + f(i + 1) * t; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, nx = 0, ny = 0, nz = 0, k = 0;
    for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
      const o = ((y * S + v) * N + x * S + u) * 4, a = Math.min(1, (A[o] / Math.max(1e-4, A[o + 1])) * 1.05);
      const px = P[o], py = P[o + 1]; let wet = 0;
      for (const [x0, x1, top, len] of bay.drips) if (px > x0 && px < x1 && py < top && py > top - len) { const t = (top - py) / len; wet = Math.max(wet, (1 - t) * (0.25 + 0.75 * noise(px * 17, x0) ** 2) * Math.min(1, (px - x0) * 12, (x1 - px) * 12)); }
      const e = (0.22 + 0.78 * a) * (1 - 0.34 * wet);
      r += C[o] * e; g += C[o + 1] * e; b += C[o + 2] * e; nx += Q[o]; ny += Q[o + 1]; nz += Q[o + 2]; k += Q[o + 3];
    }
    const o = (y * size + x) * 3, m = S * S, s = (q) => Math.round(255 * Math.min(1, Math.max(0, q / m)) ** (1 / 2.2)), l = Math.hypot(nx, ny, nz) || 1;
    colour[o] = s(r); colour[o + 1] = s(g); colour[o + 2] = s(b); pack[o] = 128 + (nx / l) * 127; pack[o + 1] = 128 + (ny / l) * 127; pack[o + 2] = (k / m) * 255;
  }
  gb.dispose(); rt.dispose(); acc.forEach((q) => q.dispose()); for (const [g, m] of meshes) { g.dispose(); m.dispose(); }
  return { colour: b64(colour), pack: b64(pack) };
};
window.ready = true;
