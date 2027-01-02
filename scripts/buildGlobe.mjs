/**
 * The land on the globe for picking a track, from Natural Earth (public domain) as packed by
 * the npm package world-atlas. Writes public/assets/world/globe.json.
 *
 *   npm pack world-atlas@2.0.2, unpack it, then
 *   node scripts/buildGlobe.mjs <folder>/package/countries-50m.json
 *
 * Land is cut into squares of ten degrees. A small piece can be drawn at the edge of a globe by
 * pushing what is behind it out to the rim; a whole continent cannot.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const HOME = ['Italy', 'Belgium', 'United Kingdom', 'Monaco', 'Japan', 'Brazil', 'Bahrain', 'Netherlands', 'United States of America', 'Saudi Arabia', 'Austria'];
const TOLERANCE = 0.07, UNIT = 0.02, TILE = 10, STEP = 2;

const topo = JSON.parse(readFileSync(process.argv[2], 'utf8')), { scale, translate } = topo.transform;
const thin = (p) => {
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  // A ring that starts where it ends has no length to measure from, so its far side is kept first.
  const split = (a, b) => {
    let far = 0, at = -1; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], n = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      const x = p[i][0] - p[a][0], y = p[i][1] - p[a][1], d = n < 1e-9 ? Math.hypot(x, y) : Math.abs(x * dy - y * dx) / n;
      if (d > far) { far = d; at = i; }
    }
    if (at > 0 && far > (n < 1e-9 ? 0.02 : TOLERANCE)) { keep[at] = 1; split(a, at); split(at, b); }
  };
  split(0, p.length - 1);
  return p.filter((_, i) => keep[i]);
};
/** Across the date line a coast goes on past 180 instead of starting again at the other end of the map. */
const onward = (p) => { let turn = 0; return p.map(([x, y], i) => { if (i) turn -= Math.round((x - p[i - 1][0]) / 360) * 360; return [x + turn, y]; }); };
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return thin(onward(arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]))); });
const ringOf = (ids) => {
  const ring = onward(ids.flatMap((id, n) => { const a = id < 0 ? [...arcs[~id]].reverse() : arcs[id]; return n ? a.slice(1) : a; })), a = ring[0], b = ring.at(-1);
  // One that comes back a whole turn further on goes round a pole, and is closed there.
  return Math.abs(b[0] - a[0]) > 180 ? [...ring, [b[0], -90], [a[0], -90], a] : ring;
};
const polysOf = (g) => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []);

const cut = (ring, axis, at, sign) => {
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], ina = (a[axis] - at) * sign >= 0, inb = (b[axis] - at) * sign >= 0;
    if (ina) out.push(a);
    if (ina !== inb) { const t = (at - a[axis]) / (b[axis] - a[axis]), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; q[axis] = at; out.push(q); }
  }
  return out;
};
/** A long straight edge is a bend on a ball. */
const bend = (ring) => ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length], n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / STEP); return Array.from({ length: Math.max(1, n) }, (_, k) => [a[0] + (b[0] - a[0]) * k / n || a[0], a[1] + (b[1] - a[1]) * k / n || a[1]]); });
const pack = (p) => { let x = 0, y = 0; const out = []; for (const [a, b] of p) { const u = Math.round(a / UNIT), v = Math.round(b / UNIT); if (out.length && u === x && v === y) continue; out.push(u - x, v - y); x = u; y = v; } return out; };

const tiles = (geometries) => {
  const out = new Map();
  for (const ids of geometries.flatMap(polysOf).flat()) {
    const ring = ringOf(ids).slice(0, -1); if (ring.length < 3) continue;
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    for (let x = Math.floor(Math.min(...xs) / TILE) * TILE; x < Math.max(...xs); x += TILE) for (let y = Math.floor(Math.min(...ys) / TILE) * TILE; y < Math.max(...ys); y += TILE) {
      const piece = cut(cut(cut(cut(ring, 0, x, 1), 0, x + TILE, -1), 1, y, 1), 1, y + TILE, -1);
      if (piece.length < 3) continue;
      const packed = pack(bend(piece)); if (packed.length >= 6) { const k = x + ',' + y; out.set(k, [...(out.get(k) ?? []), packed]); }
    }
  }
  return [...out.values()];
};

const countries = topo.objects.countries.geometries, uses = new Map();
for (const g of countries) for (const ids of polysOf(g).flat()) for (const id of ids) { const k = id < 0 ? ~id : id; uses.set(k, (uses.get(k) ?? 0) + 1); }
const edge = (a, b) => (Math.abs(a[0]) > 179.9 && Math.abs(b[0]) > 179.9) || (a[1] < -89.9 && b[1] < -89.9);
const lines = (n) => [...uses].filter(([, u]) => (n === 1 ? u === 1 : u > 1)).flatMap(([k]) => {
  const runs = [[]];
  arcs[k].forEach((p, i, all) => { if (i && edge(all[i - 1], p)) runs.push([]); runs.at(-1).push(p); });
  return runs.filter((r) => r.length > 1).map(pack).filter((r) => r.length > 2);
});
const home = Object.fromEntries(HOME.map((name) => { const g = countries.find((c) => c.properties.name === name); if (!g) throw new Error('no ' + name); return [name === 'United States of America' ? 'United States' : name, tiles([g])]; }));

const out = JSON.stringify({ unit: UNIT, land: tiles(topo.objects.land.geometries), home, coast: lines(1), borders: lines(2) });
writeFileSync(new URL('../public/assets/world/globe.json', import.meta.url), out);
console.log((out.length / 1024).toFixed(0) + ' KB');
