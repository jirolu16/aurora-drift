// The arctic fjord world: five frozen fjords carved between snow peaks, shore
// villages with lit windows, ice runways, lighthouses, pine forest, hot springs
// and the six aurora ribbons whose solar wind is the glider's only lift.
import { clamp, lerp, smoothstep, mulberry32, fbm, ridged, hexColor, mixColor } from './math3d.js';
import { MeshBuilder, GlowBuilder } from './renderer.js';

export const WORLD_SIZE = 16000;
const HALF = WORLD_SIZE / 2;

// Each fjord is a meandering centreline; terrain rises with distance from all five.
export const FJORDS = [
  { name: 'Sivert Fjord', axis: 'z', base: 0, amp: 1900, freq: 0.00030, phase: 0.4, width: 1500 },
  { name: 'Kaldvik Reach', axis: 'x', base: -2600, amp: 1500, freq: 0.00034, phase: 2.2, width: 1150 },
  { name: 'Maren Sound', axis: 'x', base: 2400, amp: 1700, freq: 0.00027, phase: 4.1, width: 1250 },
  { name: 'Trollgate', axis: 'z', base: -4200, amp: 1200, freq: 0.00038, phase: 1.3, width: 950 },
  { name: 'Vinterhavn', axis: 'z', base: 4300, amp: 1300, freq: 0.00033, phase: 5.0, width: 1000 },
];
function channelCentre(fjord, along) {
  return fjord.base + Math.sin(along * fjord.freq + fjord.phase) * fjord.amp
    + Math.sin(along * fjord.freq * 2.7 + fjord.phase * 2.0) * fjord.amp * 0.28;
}
export function distanceToWater(x, z) {
  let best = 1e9;
  for (const fjord of FJORDS) {
    const along = fjord.axis === 'z' ? z : x;
    const across = fjord.axis === 'z' ? x : z;
    const d = Math.abs(across - channelCentre(fjord, along)) - fjord.width * 0.5;
    if (d < best) best = d;
  }
  return best;
}
export function terrainHeight(x, z) {
  const dWater = distanceToWater(x, z);
  const shore = smoothstep(-350, 2100, dWater);
  const peaks = ridged(x * 0.00016 + 7.3, z * 0.00016 + 2.9, 4);
  const hills = fbm(x * 0.00045, z * 0.00045, 3);
  let h = shore * shore * (140 + peaks * 980 + hills * 220);
  h += smoothstep(2600, 5200, Math.abs(x)) * 260;
  h += smoothstep(5600, 7800, Math.max(Math.abs(x), Math.abs(z))) * 520;
  if (dWater < -120) h = -6; // frozen fjord surface
  return h;
}
export function isOverIce(x, z) { return distanceToWater(x, z) < -80; }

// Shore settlements: name, position picked on a fjord bank, size in houses.
export const VILLAGES = [
  { name: 'Sivertvik', x: -1250, z: -3400, houses: 26 },
  { name: 'Kaldvik', x: -3300, z: -1750, houses: 20 },
  { name: 'Marenhamn', x: 2900, z: 3350, houses: 24 },
  { name: 'Trollnes', x: -5200, z: 900, houses: 14 },
  { name: 'Vinterhavn', x: 5400, z: -2100, houses: 18 },
  { name: 'Aurorabreen', x: 1150, z: 3900, houses: 16 },
  { name: 'Isfjord', x: -900, z: 800, houses: 12 },
  { name: 'Nordlys', x: 800, z: -1200, houses: 15 },
];
// Ice runways frozen into the fjords: centre, heading (radians, 0 = north), length.
export const RUNWAYS = [
  { name: 'Sivertvik Ice', x: -450, z: -3200, heading: 0.24, length: 1150 },
  { name: 'Kaldvik Ice', x: -3100, z: -2550, heading: 1.45, length: 1000 },
  { name: 'Marenhamn Ice', x: 2700, z: 2500, heading: 1.62, length: 1100 },
  { name: 'Trollnes Ice', x: -4350, z: 700, heading: -0.18, length: 950 },
  { name: 'Vinterhavn Ice', x: 4450, z: -1900, heading: 0.15, length: 1050 },
  { name: 'Nordlys Ice', x: 250, z: -900, heading: 0.10, length: 1200 },
];
export const LIGHTHOUSES = [
  { name: 'Sivert Light', x: -1500, z: -4600 },
  { name: 'Maren Light', x: 3900, z: 3600 },
  { name: 'Trollgate Light', x: -5600, z: -600 },
  { name: 'Vinter Light', x: 5600, z: -3200 },
];
export const HOT_SPRINGS = [
  { name: 'Breen Spring', x: 1500, z: 3100 },
  { name: 'Kald Spring', x: -3900, z: -1100 },
  { name: 'Maren Spring', x: 3600, z: 1750 },
];

// Six aurora ribbons: long glowing curtains the solar wind pours down.
// Riding inside one is the only way to climb without spending charge.
export const RIBBONS = [
  { name: 'Sivert Ribbon', from: [-900, 640, -5200], to: [500, 780, 4200], bow: 1500, width: 340, lift: 7.5 },
  { name: 'Kaldvik Ribbon', from: [-5600, 700, -3100], to: [600, 620, -1900], bow: -1200, width: 300, lift: 7.0 },
  { name: 'Maren Ribbon', from: [800, 660, 1900], to: [5800, 760, 3100], bow: 1100, width: 320, lift: 7.2 },
  { name: 'Trollgate Ribbon', from: [-5000, 820, -3800], to: [-3800, 700, 3600], bow: 900, width: 280, lift: 8.0 },
  { name: 'Vinter Ribbon', from: [3900, 720, -4600], to: [5100, 840, 2800], bow: -1000, width: 290, lift: 7.8 },
  { name: 'Crown Ribbon', from: [-4600, 980, 4600], to: [4600, 1040, 5200], bow: 700, width: 380, lift: 8.6 },
];
export function ribbonPoint(ribbon, t) {
  const a = ribbon.from, b = ribbon.to;
  const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const len = Math.hypot(dx, dz) || 1;
  const px = -dz / len, pz = dx / len;
  const bow = Math.sin(t * Math.PI) * ribbon.bow;
  return [
    lerp(a[0], b[0], t) + px * bow,
    lerp(a[1], b[1], t) + Math.sin(t * Math.PI * 3 + ribbon.bow) * 55,
    lerp(a[2], b[2], t) + pz * bow,
  ];
}
const ribbonSamples = [];
for (const ribbon of RIBBONS) {
  for (let i = 0; i <= 90; i++) ribbonSamples.push({ ribbon, point: ribbonPoint(ribbon, i / 90) });
}
// Solar-wind lift at a position: strongest ribbon wins, fading at its edges.
export function auroraLiftAt(pos, storm) {
  let best = 0, bestName = '';
  for (const sample of ribbonSamples) {
    const p = sample.point;
    const dx = pos[0] - p[0], dy = pos[1] - p[1], dz = pos[2] - p[2];
    const horizontal = Math.hypot(dx, dz);
    const halfWidth = sample.ribbon.width * 0.5;
    if (horizontal > halfWidth || Math.abs(dy) > 230) continue;
    const strength = sample.ribbon.lift * (1 - horizontal / halfWidth) * (1 - Math.abs(dy) / 230);
    if (strength > best) { best = strength; bestName = sample.ribbon.name; }
  }
  return { lift: best * (1 + storm * 0.45), ribbon: bestName };
}

const SNOW = hexColor('#6d84a3'), SNOW_SHADE = hexColor('#43597a'), ROCK = hexColor('#28283e');
const PINE_DARK = hexColor('#0e2a22'), ICE = hexColor('#2f5a72'), ICE_DEEP = hexColor('#17364a');
const SHORE = hexColor('#3a4656');

function terrainColor(x, z, h, slope) {
  if (h <= 0) {
    const crack = fbm(x * 0.0016 + 3, z * 0.0016, 2);
    return mixColor(ICE_DEEP, ICE, clamp(crack * 1.3, 0, 1));
  }
  let col = mixColor(SHORE, SNOW_SHADE, smoothstep(10, 180, h));
  col = mixColor(col, SNOW, smoothstep(200, 620, h));
  col = mixColor(col, ROCK, smoothstep(0.55, 0.95, slope) * 0.85);
  if (h < 260 && slope < 0.4) col = mixColor(col, PINE_DARK, 0.45 * smoothstep(260, 60, h));
  return col;
}

export function buildTerrainMesh() {
  const builder = new MeshBuilder();
  const cells = 260, step = WORLD_SIZE / cells;
  const heights = [];
  for (let j = 0; j <= cells; j++) {
    heights.push([]);
    for (let i = 0; i <= cells; i++) {
      heights[j].push(terrainHeight(-HALF + i * step, -HALF + j * step));
    }
  }
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const x0 = -HALF + i * step, z0 = -HALF + j * step, x1 = x0 + step, z1 = z0 + step;
    const h00 = heights[j][i], h10 = heights[j][i + 1], h01 = heights[j + 1][i], h11 = heights[j + 1][i + 1];
    const slope = clamp(Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step, 0, 1.4);
    const colA = terrainColor(x0, z0, (h00 + h10 + h01) / 3, slope);
    const colB = terrainColor(x1, z1, (h10 + h01 + h11) / 3, slope);
    builder.triangle([x0, h00, z0], [x0, h01, z1], [x1, h10, z0], colA);
    builder.triangle([x1, h10, z0], [x0, h01, z1], [x1, h11, z1], colB);
  }
  return builder;
}

const HOUSE_WALLS = ['#b8412f', '#d98e32', '#e8e0cc', '#3f6d8e', '#7a4a63'].map(hexColor);
const ROOF = hexColor('#2c2f3d'), WINDOW = hexColor('#ffc65c'), WOOD = hexColor('#5a4230');

export function buildPropsMesh() {
  const builder = new MeshBuilder();
  const glow = new GlowBuilder();
  const rng = mulberry32(20261220);

  // Pine forest on the lower slopes.
  let pines = 0;
  for (let tries = 0; tries < 9000 && pines < 2400; tries++) {
    const x = (rng() * 2 - 1) * 7600, z = (rng() * 2 - 1) * 7600;
    const h = terrainHeight(x, z);
    if (h < 14 || h > 330) continue;
    const s = 0.75 + rng() * 0.9;
    builder.cylinder(x, h - 2, z, 1.1 * s, 7 * s, 5, WOOD);
    const green = mixColor(PINE_DARK, hexColor('#1f5c46'), rng());
    builder.cone(x, h + 4 * s, z, 7.5 * s, 20 * s, 7, green);
    builder.cone(x, h + 15 * s, z, 5.2 * s, 15 * s, 7, mixColor(green, SNOW, 0.25));
    pines++;
  }

  // Villages: painted houses, snow roofs, windows lit against the night.
  for (const village of VILLAGES) {
    for (let i = 0; i < village.houses; i++) {
      const angle = rng() * Math.PI * 2, radius = Math.pow(rng(), 0.6) * 330;
      const x = village.x + Math.cos(angle) * radius;
      const z = village.z + Math.sin(angle) * radius * 0.75;
      const h = Math.max(terrainHeight(x, z), 2);
      const w = 13 + rng() * 10, d = 11 + rng() * 8, tall = 8 + rng() * 6;
      const yaw = rng() * Math.PI;
      builder.box(x, h + tall / 2, z, w / 2, tall / 2, d / 2, HOUSE_WALLS[(rng() * HOUSE_WALLS.length) | 0], 0, yaw);
      builder.cone(x, h + tall, z, Math.max(w, d) * 0.72, 6 + rng() * 4, 4, mixColor(ROOF, SNOW, 0.55), 0);
      const windows = 2 + ((rng() * 3) | 0);
      for (let k = 0; k < windows; k++) {
        const wx = x + (rng() * 2 - 1) * w * 0.32, wz = z + (rng() * 2 - 1) * d * 0.32;
        builder.box(wx, h + tall * (0.35 + rng() * 0.4), wz, 1.5, 1.9, 1.5, WINDOW, 0.95);
      }
    }
    // Harbour lantern poles along the shore.
    for (let i = 0; i < 7; i++) {
      const x = village.x + (i - 3) * 85, z = village.z + 190 + Math.sin(i * 1.7) * 40;
      const h = Math.max(terrainHeight(x, z), 1);
      builder.cylinder(x, h, z, 0.5, 15, 5, WOOD);
      builder.box(x, h + 16, z, 1.7, 1.7, 1.7, WINDOW, 1);
    }
  }

  // Lighthouses: striped towers; their beams are drawn as glow each frame.
  for (const light of LIGHTHOUSES) {
    const h = Math.max(terrainHeight(light.x, light.z), 4);
    light.baseY = h;
    for (let band = 0; band < 5; band++) {
      builder.cylinder(light.x, h + band * 13, light.z, 8.5 - band * 0.8, 13, 10,
        band % 2 ? hexColor('#e8e4da') : hexColor('#c23b2e'));
    }
    builder.cylinder(light.x, h + 65, light.z, 5.5, 8, 8, ROOF);
    builder.box(light.x, h + 68, light.z, 3.4, 3.2, 3.4, hexColor('#ffe9a8'), 1);
    builder.cone(light.x, h + 73, light.z, 6.5, 7, 8, ROOF);
  }

  // Hot springs: turquoise pools steaming in the snow (steam is particles).
  for (const spring of HOT_SPRINGS) {
    const h = Math.max(terrainHeight(spring.x, spring.z), 3);
    spring.baseY = h;
    builder.cylinder(spring.x, h, spring.z, 46, 3, 18, hexColor('#2fbfae'), 0.35);
    builder.cylinder(spring.x, h + 2, spring.z, 34, 2, 18, hexColor('#7fe8d8'), 0.5);
  }

  // Ice runways: dark ploughed strip, threshold bars, edge lanterns.
  for (const runway of RUNWAYS) {
    const dirX = Math.sin(runway.heading), dirZ = -Math.cos(runway.heading);
    const sideX = Math.cos(runway.heading), sideZ = Math.sin(runway.heading);
    const half = runway.length / 2;
    const corner = (along, side, y) => [
      runway.x + dirX * along + sideX * side, y, runway.z + dirZ * along + sideZ * side];
    builder.quad(corner(-half, -34, 1.2), corner(-half, 34, 1.2), corner(half, 34, 1.2), corner(half, -34, 1.2),
      hexColor('#24313f'));
    for (let i = -4; i <= 4; i++) {
      if (i === 0) continue;
      builder.quad(corner(i * runway.length / 10 - 16, -3, 1.7), corner(i * runway.length / 10 - 16, 3, 1.7),
        corner(i * runway.length / 10 + 16, 3, 1.7), corner(i * runway.length / 10 + 16, -3, 1.7),
        hexColor('#e8f2f8'), 0.25);
    }
    for (let i = 0; i <= 12; i++) {
      const along = -half + i * runway.length / 12;
      for (const side of [-42, 42]) {
        const p = corner(along, side, 0);
        builder.cylinder(p[0], 0, p[2], 0.6, 6, 5, WOOD);
        builder.box(p[0], 7.5, p[2], 1.8, 1.8, 1.8, hexColor('#7fe8ff'), 1);
      }
    }
  }
  return { builder, glow, pineCount: pines };
}

// Aurora ribbon curtains: additive vertical sheets with a green-to-violet fall.
export function buildRibbonGlow(storm) {
  const glow = new GlowBuilder();
  const green = hexColor('#1fe87a'), teal = hexColor('#12c8c0'), violet = hexColor('#8a3ffc');
  for (const ribbon of RIBBONS) {
    const segments = 72;
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments, t1 = (i + 0.72) / segments;
      const p0 = ribbonPoint(ribbon, t0), p1 = ribbonPoint(ribbon, t1);
      const sway = Math.sin(t0 * 22 + ribbon.bow) * 26;
      const top0 = [p0[0], p0[1] + 105, p0[2]], top1 = [p1[0], p1[1] + 105, p1[2]];
      const bot0 = [p0[0] + sway, p0[1] - 95, p0[2]];
      const bot1 = [p1[0] + sway, p1[1] - 95, p1[2]];
      const mid0 = [p0[0] + sway * 0.5, p0[1] + 10, p0[2]];
      const mid1 = [p1[0] + sway * 0.5, p1[1] + 10, p1[2]];
      const a = 0.16 + storm * 0.14;
      pushGlowQuad(glow, bot0, bot1, mid1, mid0, teal, green, 0, a);
      pushGlowQuad(glow, mid0, mid1, top1, top0, green, violet, a, 0);
    }
  }
  return glow;
}
function pushGlowQuad(glow, a, b, c, d, colLow, colHigh, alphaLow, alphaHigh) {
  const verts = [[a, colLow, alphaLow], [b, colLow, alphaLow], [c, colHigh, alphaHigh],
                 [a, colLow, alphaLow], [c, colHigh, alphaHigh], [d, colHigh, alphaHigh]];
  for (const [p, col, alpha] of verts) {
    glow.pos.push(p[0], p[1], p[2]);
    glow.color.push(col[0], col[1], col[2], alpha);
  }
}

// A thick glowing star-gate ring, facing along +Z before rotation.
export function buildGateMesh(radius, color, emissive) {
  const builder = new MeshBuilder();
  const segments = 28, tube = radius * 0.045;
  for (let i = 0; i < segments; i++) {
    const a0 = i / segments * Math.PI * 2, a1 = (i + 1) / segments * Math.PI * 2;
    const ring = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
    builder.quad(ring(a0, radius - tube, -tube), ring(a1, radius - tube, -tube),
      ring(a1, radius + tube, -tube), ring(a0, radius + tube, -tube), color, emissive);
    builder.quad(ring(a1, radius - tube, tube), ring(a0, radius - tube, tube),
      ring(a0, radius + tube, tube), ring(a1, radius + tube, tube), color, emissive);
    builder.quad(ring(a0, radius + tube, -tube), ring(a1, radius + tube, -tube),
      ring(a1, radius + tube, tube), ring(a0, radius + tube, tube), color, emissive);
    builder.quad(ring(a1, radius - tube, -tube), ring(a0, radius - tube, -tube),
      ring(a0, radius - tube, tube), ring(a1, radius - tube, tube), color, emissive);
  }
  // Four star spikes so a gate reads at a distance.
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    const tip = [Math.cos(a) * (radius + tube * 4.2), Math.sin(a) * (radius + tube * 4.2), 0];
    const left = [Math.cos(a - 0.07) * radius, Math.sin(a - 0.07) * radius, 0];
    const right = [Math.cos(a + 0.07) * radius, Math.sin(a + 0.07) * radius, 0];
    builder.triangle(left, right, tip, color, emissive);
  }
  return builder;
}
