/**
 * What makes each circuit look like itself: its light, its ground, its trees,
 * its crowd and the country round it.
 *
 * Drawn only. The simulation never reads any of it, so nothing here can move a
 * wall or change a lap. Plan positions are metres in the circuit's own frame:
 * +x is east and -z is north, as surveyed.
 */

type Pt = readonly [x: number, z: number];

export interface Relief {
  /** Rolling ground: height in metres, and metres from one crest to the next. */
  swell?: readonly { amp: number; size: number; sharp?: boolean }[];
  /** Single hills: x, z, radius, height. */
  hills?: readonly (readonly [number, number, number, number])[];
  /** Land climbing away toward a compass bearing, from a distance off the circuit's centre. */
  rise?: readonly { az: number; from: number; grade: number; max: number }[];
}

export interface Water {
  /** Height of the surface. */
  level: number;
  shore: readonly Pt[];
  edge: 'quay' | 'beach' | 'bank';
  colour: number;
}

export interface SkylineLayer {
  kind: 'ridge' | 'blocks';
  /** Compass bearings it covers, clockwise. */
  from: number;
  to: number;
  /** Metres from the circuit's centre. */
  dist: number;
  height: number;
  colour: number;
  /** Colour above this share of the height: snow, or bare rock. */
  cap?: { above: number; colour: number };
  /** How ragged the crest is, 0 to 1. */
  rough?: number;
  /** How far off it should look through the haze, metres. */
  haze?: number;
  seed?: number;
}

export interface StandLook {
  seats: number;
  /** Second colour, for the roof edge and the band round the back. */
  trim: number;
  roof: number;
  /** Colours a share of the crowd wears, and how large that share is. */
  fans: readonly number[];
  loyalty: number;
  /** Share of the trackside stands with a roof. */
  roofed: number;
}

export interface CircuitLook {
  /** Compass bearing and height of the sun, degrees. */
  sun: { az: number; el: number; colour: number; power: number };
  /** One of `SKIES`. Ignored at night. */
  sky: string;
  haze: { colour: number; reachM: number };
  /** Mown grass or open ground, its dry patches, and bare earth on a steep bank. */
  ground: { base: number; dry: number; bank: number; patchM: number };
  /** What the run-off is filled with, and the mat behind the kerb. */
  runoff: number;
  mat: number;
  kerb: readonly [number, number];
  trees: {
    /** Share of the ground under trees, share of them that are conifers, size of a wood. */
    cover: number; conifer: number; grain: number;
    /** Hue, saturation, lightness, and how much the hue wanders. */
    broad: readonly [number, number, number, number];
    fir: readonly [number, number, number, number];
    /** Height of a broadleaf and of a conifer, metres. */
    tall: readonly [number, number];
    /** How close to the road they stand, metres. */
    near: number;
    /** A share in blossom, and its colour. */
    blossom?: { share: number; colour: number };
  };
  stands: StandLook;
  relief: Relief;
  water?: readonly Water[];
  skyline: readonly SkylineLayer[];
  /** Where temporary stands go beside a street circuit's walls: from, to, side (+1 left). */
  streetStands?: readonly (readonly [number, number, 1 | -1])[];
  /** Stretches of a street circuit with nothing built between the wall and the water. */
  open?: readonly (readonly [number, number, 1 | -1])[];
  /** Sky of a night race: overhead, half way down, and the glow along the horizon. */
  nightSky?: readonly [number, number, number];
}

const DAY_SUN = { az: 231, el: 55, colour: 0xfff4e2, power: 2.6 };
const NIGHT_SUN = { az: 124, el: 77, colour: 0xfff4de, power: 1.4 };
const DAY_HAZE = { colour: 0xc6d8e8, reachM: 1700 };
const RED = 0xc8353c, WHITE = 0xe8e8ea;

export const LOOKS: Record<string, CircuitLook> = {
  monaco: {
    sun: { az: 168, el: 53, colour: 0xfff6e6, power: 2.8 },
    sky: 'clear',
    haze: { colour: 0xc3d9ea, reachM: 2300 },
    ground: { base: 0x74735c, dry: 0x5f6b43, bank: 0x7d7a5e, patchM: 46 },
    runoff: 0x4a4d52, mat: 0x2c6136, kerb: [RED, WHITE],
    trees: { cover: 0.34, conifer: 0.45, grain: 60, broad: [0.23, 0.3, 0.62, 0.05], fir: [0.27, 0.34, 0.8, 0.04], tall: [7, 13], near: 26 },
    stands: { seats: 0x2b5fa8, trim: 0xc8353c, roof: 0xe9e6de, fans: [0xffffff, 0xc8102e, 0xf4efe6], loyalty: 0.3, roofed: 0 },
    relief: { rise: [{ az: 315, from: 130, grade: 0.42, max: 190 }, { az: 10, from: 430, grade: 0.4, max: 150 }] },
    water: [{
      level: -1.3, edge: 'quay', colour: 0x0f5a78,
      shore: [[-43, 45], [70, 50], [235, 22], [345, -60], [452, -180], [500, -300], [520, -480],
        [660, -760], [3200, -2200], [3400, 3000], [-600, 3000], [-330, 760], [-125, 640], [-112, 590], [-112, 500],
        [-158, 458], [-188, 440], [-216, 390], [-206, 306], [-215, 252], [-250, 182], [-254, 162], [-248, 113],
        [-232, 72], [-205, 68], [-148, 60], [-94, 52]],
    }],
    skyline: [
      { kind: 'ridge', from: 205, to: 55, dist: 1500, height: 620, colour: 0x4c5638, cap: { above: 0.42, colour: 0x8f877a }, rough: 0.75, haze: 620, seed: 3 },
    ],
    streetStands: [[1310, 1420, 1], [1530, 1700, 1], [1800, 1905, 1], [2120, 2240, 1], [2330, 2560, 1], [2790, 2960, 1], [130, 215, 1]],
    open: [[630, 960, 1], [1300, 1990, 1]],
  },
  jeddah: {
    sun: NIGHT_SUN, sky: '',
    haze: { colour: 0x4a5468, reachM: 2400 },
    ground: { base: 0x8f8067, dry: 0x6f7a4c, bank: 0x9c8a6c, patchM: 38 },
    runoff: 0x41454c, mat: 0x0f6b55, kerb: [0x178a5c, WHITE],
    trees: { cover: 0, conifer: 0, grain: 60, broad: [0.25, 0.3, 0.5, 0.04], fir: [0.3, 0.3, 0.6, 0.04], tall: [7, 11], near: 26 },
    stands: { seats: 0x12806a, trim: 0x27d3b0, roof: 0xdfe6e6, fans: [0xffffff, 0x1a8f5c, 0xf2f2f2], loyalty: 0.5, roofed: 0.5 },
    relief: {},
    water: [
      { level: -1.5, edge: 'quay', colour: 0x06202e,
        shore: [[-215, -1750], [-180, -1250], [-123, -1073], [-69, -969], [-72, -868], [-125, -745], [-145, -675], [-241, -533],
          [-227, -386], [-173, -264], [-157, -158], [-147, -13], [-80, 115], [-40, 218], [-37, 333], [-47, 488], [26, 580], [25, 669],
          [-36, 788], [-74, 931], [-51, 1072], [-9, 1205], [61, 1324], [157, 1427], [267, 1505], [430, 1640], [560, 2600], [-3400, 2600], [-3400, -1750]] },
      { level: -1.5, edge: 'quay', colour: 0x06202e,
        shore: [[126, -1290], [76, -1164], [81, -1043], [86, -923], [88, -797], [58, -670], [25, -543], [-63, -486], [-67, -391], [4, -304],
          [-8, -149], [-25, -79], [56, -8], [78, 124], [100, 242], [90, 383], [235, 430], [500, 420], [640, 0], [660, -700], [560, -1290], [300, -1480]] },
    ],
    skyline: [
      { kind: 'blocks', from: 10, to: 172, dist: 1150, height: 95, colour: 0x9a917f, haze: 500, seed: 5 },
      { kind: 'blocks', from: 20, to: 150, dist: 1750, height: 210, colour: 0x8b93a0, haze: 900, seed: 9 },
    ],
    streetStands: [[60, 330, -1], [420, 560, 1], [1180, 1290, -1], [2240, 2420, -1], [2980, 3090, 1], [3900, 4040, 1], [4900, 5060, 1], [5420, 5560, -1]],
    open: [[2540, 5400, -1], [560, 2240, -1]],
    nightSky: [0x0a1330, 0x2a4470, 0x9a9cae],
  },
  bahrain: {
    sun: NIGHT_SUN, sky: '',
    haze: { colour: 0x5a4838, reachM: 2200 },
    ground: { base: 0x94794f, dry: 0x7b6340, bank: 0x6e5a41, patchM: 120 },
    runoff: 0x9c8763, mat: 0x8c2f2a, kerb: [RED, WHITE],
    trees: { cover: 0, conifer: 0, grain: 60, broad: [0.25, 0.3, 0.5, 0.04], fir: [0.3, 0.3, 0.6, 0.04], tall: [7, 11], near: 26 },
    stands: { seats: 0xb9252b, trim: 0xe8e2d4, roof: 0xefe6d2, fans: [0xffffff, 0xc4242b, 0xf3efe6], loyalty: 0.5, roofed: 0.75 },
    relief: {
      swell: [{ amp: 4.5, size: 150 }, { amp: 1.6, size: 46 }],
      hills: [[650, 620, 260, 26], [760, -380, 240, 20], [-900, 300, 300, 18], [120, 960, 260, 22]],
    },
    nightSky: [0x0a1024, 0x343a58, 0xb08a66],
    skyline: [
      { kind: 'ridge', from: 60, to: 215, dist: 2100, height: 120, colour: 0x6b573f, rough: 0.35, haze: 760, seed: 11 },
      { kind: 'blocks', from: 285, to: 40, dist: 1900, height: 46, colour: 0x8a7f6c, haze: 900, seed: 6 },
    ],
  },
  silverstone: {
    sun: { az: 206, el: 43, colour: 0xfff8ee, power: 2.45 },
    sky: 'cumulus',
    haze: { colour: 0xc2d0dc, reachM: 1650 },
    ground: { base: 0x3d5d25, dry: 0x5c6e2f, bank: 0x586933, patchM: 210 },
    runoff: 0x8d8574, mat: 0x24477f, kerb: [RED, WHITE],
    trees: { cover: 0.16, conifer: 0.05, grain: 70, broad: [0.21, 0.27, 0.6, 0.06], fir: [0.3, 0.3, 0.8, 0.05], tall: [11, 14], near: 58 },
    stands: { seats: 0x24477f, trim: 0xd9dde2, roof: 0xd4d9de, fans: [0x1e3f8f, 0xe06a1c, 0x0f7a6a], loyalty: 0.25, roofed: 0.35 },
    relief: { swell: [{ amp: 1.2, size: 260 }] },
    skyline: [
      { kind: 'ridge', from: 0, to: 360, dist: 2300, height: 26, colour: 0x5b7247, rough: 0.3, haze: 820, seed: 21 },
    ],
  },
  redbullring: {
    sun: { az: 158, el: 48, colour: 0xfff4e0, power: 2.7 },
    sky: 'partly_cloudy',
    haze: { colour: 0xbdd3e6, reachM: 2100 },
    ground: { base: 0x3a5e1f, dry: 0x556f28, bank: 0x576d31, patchM: 130 },
    runoff: 0x8b8779, mat: 0x2c6136, kerb: [RED, WHITE],
    trees: { cover: 0.34, conifer: 0.86, grain: 130, broad: [0.24, 0.34, 0.66, 0.05], fir: [0.31, 0.32, 0.8, 0.04], tall: [10, 19], near: 34 },
    stands: { seats: 0x1c2b52, trim: 0xd42a2f, roof: 0xb9c0c8, fans: [0xe8641a, 0x18244c, 0xd42a2f], loyalty: 0.45, roofed: 0.55 },
    relief: {
      swell: [{ amp: 3, size: 170 }],
      rise: [{ az: 325, from: 330, grade: 0.3, max: 210 }, { az: 235, from: 420, grade: 0.24, max: 150 }],
      hills: [[1000, -300, 420, 60], [900, 760, 460, 50]],
    },
    skyline: [
      { kind: 'ridge', from: 0, to: 360, dist: 1500, height: 330, colour: 0x3f6137, rough: 0.55, haze: 640, seed: 31 },
      { kind: 'ridge', from: 200, to: 85, dist: 2150, height: 880, colour: 0x3c5236, cap: { above: 0.5, colour: 0xeef3f8 }, rough: 0.95, haze: 900, seed: 37 },
    ],
  },
  spa: {
    sun: { az: 238, el: 37, colour: 0xfff0d6, power: 2.2 },
    sky: 'broken',
    haze: { colour: 0xb3c1c8, reachM: 1350 },
    ground: { base: 0x355021, dry: 0x485a27, bank: 0x48532e, patchM: 90 },
    runoff: 0x807a6d, mat: 0x2c6136, kerb: [0xd2262d, 0xe9c22c],
    trees: { cover: 0.86, conifer: 0.68, grain: 170, broad: [0.23, 0.36, 0.4, 0.07], fir: [0.32, 0.4, 0.46, 0.05], tall: [13, 23], near: 23 },
    stands: { seats: 0x8d1f24, trim: 0xe9c22c, roof: 0x9aa39c, fans: [0xe8641a, 0xe9c22c, 0xc8102e], loyalty: 0.4, roofed: 0.4 },
    relief: {
      swell: [{ amp: 6, size: 190 }],
      hills: [[950, -350, 460, 95], [-640, -620, 380, 80], [-980, 420, 420, 85], [220, 1250, 460, 70], [980, 780, 420, 80], [60, -1650, 420, 70]],
    },
    skyline: [
      { kind: 'ridge', from: 0, to: 360, dist: 1900, height: 260, colour: 0x2f4a30, rough: 0.4, haze: 760, seed: 41 },
      { kind: 'ridge', from: 0, to: 360, dist: 2500, height: 420, colour: 0x3b5540, rough: 0.35, haze: 1080, seed: 43 },
    ],
  },
  zandvoort: {
    sun: { az: 262, el: 57, colour: 0xfff4e4, power: 2.55 },
    sky: 'streaks',
    haze: { colour: 0xccd9e2, reachM: 1900 },
    ground: { base: 0xb09a6c, dry: 0x7f8a52, bank: 0xc4ad7e, patchM: 34 },
    runoff: 0xa79a80, mat: 0x2c6136, kerb: [RED, WHITE],
    trees: { cover: 0.12, conifer: 0.08, grain: 50, broad: [0.2, 0.24, 0.55, 0.05], fir: [0.26, 0.26, 0.62, 0.04], tall: [3.2, 6], near: 36 },
    stands: { seats: 0xe8641a, trim: 0xe8641a, roof: 0xe4e6e8, fans: [0xf06a14, 0xf47a1e, 0xe85a10, 0xf58a30], loyalty: 0.86, roofed: 0 },
    relief: { swell: [{ amp: 13, size: 105, sharp: true }, { amp: 4, size: 38, sharp: true }] },
    water: [{ level: 0.6, edge: 'beach', colour: 0x3f6d78, shore: [[-900, -2600], [-760, -900], [-800, 200], [-930, 1200], [-1100, 2800], [-3600, 2800], [-3600, -2600]] }],
    skyline: [
      { kind: 'blocks', from: 176, to: 232, dist: 900, height: 44, colour: 0xc9c0b2, haze: 480, seed: 51 },
      { kind: 'ridge', from: 340, to: 160, dist: 1700, height: 42, colour: 0x6d7a55, rough: 0.4, haze: 800, seed: 53 },
    ],
  },
  monza: {
    sun: { az: 246, el: 31, colour: 0xffe6bd, power: 2.65 },
    sky: 'golden',
    haze: { colour: 0xd6d6c8, reachM: 1500 },
    ground: { base: 0x3f6026, dry: 0x616d2f, bank: 0x636937, patchM: 110 },
    runoff: 0x978c76, mat: 0x1f6f3c, kerb: [RED, WHITE],
    trees: { cover: 0.72, conifer: 0, grain: 160, broad: [0.2, 0.36, 0.56, 0.08], fir: [0.3, 0.3, 0.8, 0.05], tall: [17, 18], near: 24 },
    stands: { seats: 0xb51f26, trim: 0x1f7a42, roof: 0xc9c4b6, fans: [0xd0141c, 0xc8102e, 0xdc2a22, 0xf2c81e], loyalty: 0.8, roofed: 0.3 },
    relief: { swell: [{ amp: 1, size: 200 }] },
    skyline: [
      { kind: 'ridge', from: 270, to: 70, dist: 2500, height: 380, colour: 0x4a5c48, cap: { above: 0.62, colour: 0xe9edf2 }, rough: 0.9, haze: 1180, seed: 61 },
      { kind: 'blocks', from: 150, to: 260, dist: 1500, height: 30, colour: 0xc9b89c, haze: 800, seed: 63 },
    ],
  },
  suzuka: {
    sun: { az: 196, el: 50, colour: 0xfff4e4, power: 2.5 },
    sky: 'partly_cloudy',
    haze: { colour: 0xc9d6de, reachM: 1500 },
    ground: { base: 0x3a5c24, dry: 0x5b6d2e, bank: 0x625a35, patchM: 80 },
    runoff: 0x8f8778, mat: 0x1d7a4a, kerb: [RED, WHITE],
    trees: { cover: 0.5, conifer: 0.42, grain: 90, broad: [0.24, 0.34, 0.6, 0.07], fir: [0.33, 0.3, 0.72, 0.05], tall: [9, 15], near: 26, blossom: { share: 0.26, colour: 0xf3b9cd } },
    stands: { seats: 0x2f7fb5, trim: 0xe23b4a, roof: 0xdfe3e6, fans: [0xe23b4a, 0xffffff, 0x2f6fd0, 0xf5c518], loyalty: 0.5, roofed: 0.35 },
    relief: {
      swell: [{ amp: 4.5, size: 150 }],
      hills: [[-500, -760, 380, 60], [-1300, 60, 380, 70], [200, -640, 320, 34]],
    },
    skyline: [
      { kind: 'ridge', from: 215, to: 40, dist: 2200, height: 430, colour: 0x4f6c56, rough: 0.6, haze: 760, seed: 71 },
      { kind: 'blocks', from: 60, to: 160, dist: 1700, height: 34, colour: 0xb9b8b2, haze: 860, seed: 73 },
    ],
  },
  cota: {
    sun: { az: 222, el: 34, colour: 0xffe9c6, power: 2.8 },
    sky: 'golden',
    haze: { colour: 0xd9d7cc, reachM: 2100 },
    ground: { base: 0x646b39, dry: 0x7e7a47, bank: 0x89764b, patchM: 95 },
    runoff: 0x6b6f78, mat: 0x203f86, kerb: [0xc22433, WHITE],
    trees: { cover: 0.26, conifer: 0.1, grain: 60, broad: [0.21, 0.26, 0.44, 0.05], fir: [0.27, 0.24, 0.5, 0.04], tall: [6, 7], near: 40 },
    stands: { seats: 0xb3222e, trim: 0x203f86, roof: 0xe6e3da, fans: [0xc22433, 0xffffff, 0x203f86], loyalty: 0.55, roofed: 0.15 },
    relief: { swell: [{ amp: 5, size: 230 }] },
    skyline: [
      { kind: 'ridge', from: 0, to: 360, dist: 2300, height: 58, colour: 0x7f7f55, rough: 0.3, haze: 900, seed: 81 },
      { kind: 'blocks', from: 318, to: 338, dist: 2300, height: 170, colour: 0xa9b0b8, haze: 1150, seed: 83 },
    ],
  },
  interlagos: {
    sun: { az: 338, el: 58, colour: 0xfff2dc, power: 2.45 },
    sky: 'streaks',
    haze: { colour: 0xcbd0d2, reachM: 1450 },
    ground: { base: 0x3f6323, dry: 0x5b702a, bank: 0x7f5936, patchM: 70 },
    runoff: 0x8f7a63, mat: 0x1d8a4a, kerb: [0x1c5fae, 0xf0d23a],
    trees: { cover: 0.34, conifer: 0, grain: 60, broad: [0.27, 0.42, 0.5, 0.06], fir: [0.3, 0.3, 0.8, 0.05], tall: [10, 12], near: 26 },
    stands: { seats: 0xf0d23a, trim: 0x1d8a4a, roof: 0xb6bbc0, fans: [0xf4dc2e, 0x1d9a50, 0xf4dc2e, 0x1c4fae], loyalty: 0.7, roofed: 0.45 },
    relief: {
      swell: [{ amp: 5, size: 160 }],
      hills: [[-620, 260, 260, 34], [-560, -420, 260, 40], [680, 260, 280, 30], [40, 1000, 260, 26]],
    },
    water: [
      { level: 0.2, edge: 'bank', colour: 0x3b5a4a, shore: [[150, 105], [215, 140], [246, 220], [250, 310], [215, 395], [150, 420], [92, 385], [58, 300], [62, 215], [98, 140]] },
      { level: 0.6, edge: 'bank', colour: 0x3b5a4a, shore: [[-34, -300], [10, -338], [62, -334], [88, -300], [60, -266], [6, -262]] },
    ],
    skyline: [
      { kind: 'blocks', from: 0, to: 360, dist: 980, height: 62, colour: 0xd0c8bc, haze: 520, seed: 91 },
      { kind: 'blocks', from: 300, to: 130, dist: 1500, height: 120, colour: 0xc4c4c2, haze: 820, seed: 93 },
    ],
  },
};

/** What a circuit with no entry of its own looks like. */
const PLAIN: CircuitLook = {
  sun: DAY_SUN, sky: 'partly_cloudy', haze: DAY_HAZE,
  ground: { base: 0x396722, dry: 0x5c7728, bank: 0x5c5a38, patchM: 110 },
  runoff: 0x8d8574, mat: 0x2c6136, kerb: [RED, WHITE],
  trees: { cover: 0.42, conifer: 0.14, grain: 110, broad: [0.22, 0.3, 0.6, 0.06], fir: [0.3, 0.3, 0.8, 0.05], tall: [10, 15], near: 26 },
  stands: { seats: 0x2f6f5a, trim: 0x2f6f5a, roof: 0x9fa5ac, fans: [], loyalty: 0, roofed: 1 },
  relief: {}, skyline: [],
};

export function lookOf(id: string): CircuitLook {
  return LOOKS[id] ?? PLAIN;
}
