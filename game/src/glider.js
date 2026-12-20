// The Moth: a solar glider with a dead engine. Long tapered wings skinned in
// solar cells, a glass canopy, aurora stripes on the tail and lit wingtips.
// Built nose toward -Z, wings along X, up is +Y.
import { hexColor, mixColor } from './math3d.js';
import { MeshBuilder } from './renderer.js';

const HULL = hexColor('#e8eef4'), HULL_SHADE = hexColor('#b9c9d9');
const SOLAR = hexColor('#16356e'), SOLAR_LINE = hexColor('#2b6cb8');
const AURORA_GREEN = hexColor('#17d977'), AURORA_VIOLET = hexColor('#7a3ffc');
const CANOPY = hexColor('#7fd4e8'), DARK = hexColor('#232a36');

function taperedBody(builder, stations, colorTop, colorSide) {
  // stations: [z, halfWidth, halfHeight, centreY]
  const ring = (s) => {
    const [z, w, h, cy] = s;
    return [[-w, cy, z], [-w * 0.62, cy + h, z], [w * 0.62, cy + h, z], [w, cy, z],
            [w * 0.62, cy - h, z], [-w * 0.62, cy - h, z]];
  };
  for (let i = 0; i < stations.length - 1; i++) {
    const a = ring(stations[i]), b = ring(stations[i + 1]);
    for (let k = 0; k < 6; k++) {
      const k2 = (k + 1) % 6;
      builder.quad(a[k], b[k], b[k2], a[k2], k === 1 ? colorTop : colorSide);
    }
  }
}

export function buildGliderMesh() {
  const b = new MeshBuilder();
  // Fuselage, nose to tail.
  taperedBody(b, [
    [-4.6, 0.06, 0.08, 0.15], [-3.9, 0.42, 0.5, 0.12], [-2.6, 0.62, 0.72, 0.1],
    [-0.8, 0.68, 0.78, 0.12], [1.2, 0.55, 0.62, 0.22], [3.0, 0.34, 0.42, 0.4],
    [4.6, 0.16, 0.26, 0.55], [5.2, 0.05, 0.1, 0.62],
  ], HULL, HULL_SHADE);
  // Canopy glass.
  taperedBody(b, [
    [-2.9, 0.05, 0.05, 0.72], [-2.2, 0.44, 0.4, 0.78], [-1.1, 0.5, 0.46, 0.8],
    [0.1, 0.38, 0.34, 0.76], [0.7, 0.05, 0.06, 0.7],
  ], CANOPY, mixColor(CANOPY, DARK, 0.35));
  // Aurora cheatline along the hull.
  for (const side of [-1, 1]) {
    b.quad([side * 0.64, 0.28, -2.4], [side * 0.58, 0.42, 1.4], [side * 0.36, 0.55, 3.4], [side * 0.62, 0.05, -2.4],
      side < 0 ? AURORA_GREEN : AURORA_VIOLET, 0.55);
  }
  // Long solar wings with dihedral, panel lines and glowing tips.
  for (const side of [-1, 1]) {
    const root = [side * 0.55, 0.52, -0.55], tip = [side * 10.6, 1.55, 0.55];
    const rootBack = [side * 0.55, 0.52, 1.05], tipBack = [side * 10.6, 1.55, 1.35];
    const thick = 0.09;
    const under = (p) => [p[0], p[1] - thick, p[2]];
    b.quad(root, tip, tipBack, rootBack, SOLAR);                       // top skin
    b.quad(under(rootBack), under(tipBack), under(tip), under(root), HULL_SHADE); // underside
    b.quad(root, under(root), under(tip), tip, HULL);                  // leading edge
    b.quad(tipBack, under(tipBack), under(rootBack), rootBack, HULL);  // trailing edge
    b.quad(tip, under(tip), under(tipBack), tipBack,
      side < 0 ? hexColor('#ff3b30') : hexColor('#2bff88'), 1);         // tip light
    // Solar cell seams.
    for (let i = 1; i <= 7; i++) {
      const t = i / 8;
      const front = [root[0] + (tip[0] - root[0]) * t, root[1] + (tip[1] - root[1]) * t + 0.012,
                     root[2] + (tip[2] - root[2]) * t];
      const back = [rootBack[0] + (tipBack[0] - rootBack[0]) * t,
                    rootBack[1] + (tipBack[1] - rootBack[1]) * t + 0.012,
                    rootBack[2] + (tipBack[2] - rootBack[2]) * t];
      const w = 0.05;
      b.quad([front[0] - w, front[1], front[2]], [front[0] + w, front[1], front[2]],
             [back[0] + w, back[1], back[2]], [back[0] - w, back[1], back[2]], SOLAR_LINE, 0.3);
    }
    // Winglet sweeping up at each tip.
    b.quad(tip, [side * 11.15, 2.75, 1.15], [side * 11.15, 2.75, 1.7], tipBack,
      side < 0 ? AURORA_GREEN : AURORA_VIOLET, 0.5);
  }
  // T-tail: fin with aurora stripes, stabiliser on top.
  b.quad([-0.07, 0.6, 3.5], [-0.07, 2.5, 4.75], [-0.07, 2.5, 5.35], [-0.07, 0.6, 5.2], HULL);
  b.quad([0.07, 0.6, 5.2], [0.07, 2.5, 5.35], [0.07, 2.5, 4.75], [0.07, 0.6, 3.5], HULL_SHADE);
  for (const side of [-1, 1]) {
    const x = side * 0.085;
    b.quad([x, 1.15, 4.05], [x, 2.42, 4.95], [x, 2.42, 5.28], [x, 1.15, 4.85], AURORA_GREEN, 0.7);
    b.quad([x, 0.72, 4.35], [x, 1.1, 4.9], [x, 1.1, 5.12], [x, 0.72, 5.05], AURORA_VIOLET, 0.7);
  }
  for (const side of [-1, 1]) {
    b.quad([0, 2.52, 4.62], [side * 3.1, 2.72, 5.05], [side * 3.1, 2.72, 5.62], [0, 2.52, 5.42], SOLAR);
    b.quad([0, 2.44, 5.42], [side * 3.1, 2.64, 5.62], [side * 3.1, 2.64, 5.05], [0, 2.44, 4.62], HULL_SHADE);
  }
  // Skid and tail beacon: she lands on ice, not wheels.
  b.box(0, -0.78, -0.6, 0.16, 0.1, 2.5, DARK);
  b.box(0, -0.62, -2.2, 0.1, 0.28, 0.3, DARK);
  b.box(0, -0.58, 1.1, 0.1, 0.3, 0.3, DARK);
  b.box(0, 2.85, 5.05, 0.14, 0.14, 0.14, hexColor('#ffffff'), 1);
  b.box(0, 0.1, -4.62, 0.12, 0.12, 0.12, hexColor('#ffe9a8'), 1); // nose lamp
  return b;
}

// Cockpit interior for the first-person camera: glareshield, lit panel, frame.
export function buildCockpitMesh() {
  const b = new MeshBuilder();
  const panel = hexColor('#141a24'), trim = hexColor('#2b3648');
  b.box(0, -0.05, -1.95, 0.95, 0.38, 0.30, panel);         // instrument panel
  b.box(0, 0.38, -2.1, 1.0, 0.07, 0.42, trim);             // glareshield
  b.box(0, -0.85, -0.9, 0.34, 0.42, 0.9, panel);           // centre console
  for (const side of [-1, 1]) {
    b.box(side * 0.92, -0.5, -0.9, 0.14, 0.55, 1.15, trim); // side walls
    // Canopy frame pillars.
    b.quad([side * 0.86, -0.3, -1.85], [side * 0.62, 0.95, -0.55],
           [side * 0.78, 0.98, -0.5], [side * 1.0, -0.28, -1.8], trim);
    b.quad([side * 1.0, -0.28, -1.8], [side * 0.78, 0.98, -0.5],
           [side * 0.86, -0.3, -1.85], [side * 0.62, 0.95, -0.55], panel);
  }
    // Backlit gauges on the panel face.
  const gaugeCols = ['#1d6d8a', '#128a52', '#a87a24', '#1d6d8a', '#a85a34', '#5f439e'].map(hexColor);
  gaugeCols.forEach((col, i) => {
    const x = -0.60 + (i % 3) * 0.60, y = 0.14 - Math.floor(i / 3) * 0.38;
    b.box(x, y, -1.63, 0.16, 0.12, 0.025, col, 0.7);
  });
  b.box(0, 0.14, -1.60, 0.035, 0.13, 0.03, hexColor('#ffffff'), 0.9); // needle
  // Nose stretching ahead below the glareshield, lamp lit.
  taperedBody(b, [[-2.2, 0.55, 0.5, -0.35], [-3.6, 0.42, 0.4, -0.42], [-4.8, 0.08, 0.1, -0.35]],
    hexColor('#e8eef4'), hexColor('#b9c9d9'));
  b.box(0, -0.32, -4.85, 0.1, 0.1, 0.1, hexColor('#ffe9a8'), 1);
  return b;
}
