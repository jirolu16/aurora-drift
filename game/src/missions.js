// Twelve flights across the five fjords. Every route is built to cross aurora
// ribbons, because with a dead engine the ribbon is the road: leave it and you
// spend altitude, stay in it and the solar wind pays you back in charge.
import { VILLAGES, RUNWAYS, LIGHTHOUSES, ribbonPoint, RIBBONS } from './world.js';
import { lerp } from './math3d.js';

function routeGates(waypoints, count, radius = 62) {
  // Evenly spaced gates along a waypoint polyline, each facing its direction.
  const lengths = [];
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i], b = waypoints[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    lengths.push(len); total += len;
  }
  const gates = [];
  for (let g = 0; g < count; g++) {
    let want = total * (g + 0.5) / count;
    let seg = 0;
    while (seg < lengths.length - 1 && want > lengths[seg]) { want -= lengths[seg]; seg++; }
    const a = waypoints[seg], b = waypoints[seg + 1];
    const t = lengths[seg] ? want / lengths[seg] : 0;
    gates.push({
      pos: [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
      yaw: Math.atan2(b[0] - a[0], -(b[2] - a[2])),
      radius,
    });
  }
  return gates;
}
function ribbonWaypoints(index, t0, t1, steps = 5) {
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push(ribbonPoint(RIBBONS[index], lerp(t0, t1, i / steps)));
  return pts;
}
const runway = (i) => RUNWAYS[i];
const village = (i) => VILLAGES[i];

export const FLIGHTS = [
  {
    name: 'First Light Over Sivertvik', fjord: 'Sivert Fjord', kind: 'gates', storm: 0,
    brief: 'Learn the road: ride the Sivert Ribbon through 5 star-gates, then land on Sivertvik Ice.',
    start: [-1500, 760, -4700], heading: 18, destination: 0, par: 210,
    gates: routeGates([[-1500, 700, -4700], ...ribbonWaypoints(0, 0.06, 0.3), [-450, 240, -3200]], 5),
  },
  {
    name: 'Lanterns for Kaldvik', fjord: 'Kaldvik Reach', kind: 'lantern', storm: 0,
    brief: 'Drop a crate of storm lanterns over Kaldvik (SPACE over the lit circle), then land on Kaldvik Ice.',
    start: [-5600, 820, -3200], heading: 82, destination: 1, par: 240,
    dropTarget: [village(1).x, village(1).z], dropName: 'Kaldvik',
    gates: routeGates([[-5600, 760, -3200], ...ribbonWaypoints(1, 0.05, 0.55), [-3400, 520, -2100]], 4),
  },
  {
    name: 'Maren Sound Crossing', fjord: 'Maren Sound', kind: 'gates', storm: 0.15,
    brief: 'Cross Maren Sound on its ribbon: 6 gates, a crosswind off the peaks, Marenhamn Ice to finish.',
    start: [700, 780, 1500], heading: 78, destination: 2, par: 260,
    gates: routeGates([[700, 720, 1500], ...ribbonWaypoints(2, 0.08, 0.62), [2700, 260, 2500]], 6),
  },
  {
    name: 'Photograph the Trollgate Light', fjord: 'Trollgate', kind: 'photo', storm: 0,
    brief: 'Thread 4 gates up Trollgate and photograph the lighthouse beam (SPACE within 900 m), then land at Trollnes.',
    start: [-4900, 900, -3600], heading: 6, destination: 3, par: 280,
    photoTarget: [LIGHTHOUSES[2].x, LIGHTHOUSES[2].z], photoName: 'Trollgate Light',
    gates: routeGates([[-4900, 840, -3600], ...ribbonWaypoints(3, 0.08, 0.5), [-4700, 560, 100]], 4),
  },
  {
    name: 'Vinterhavn Mail Run', fjord: 'Vinterhavn', kind: 'lantern', storm: 0.2,
    brief: 'Winter mail for Vinterhavn: 5 gates on the Vinter Ribbon, drop the mail sack, land on the ice.',
    start: [4000, 840, -4500], heading: 12, destination: 4, par: 270,
    dropTarget: [village(4).x, village(4).z], dropName: 'Vinterhavn',
    gates: routeGates([[4000, 780, -4500], ...ribbonWaypoints(4, 0.06, 0.42), [5200, 500, -2300]], 5),
  },
  {
    name: 'The Long Climb to Nordlys', fjord: 'Sivert Fjord', kind: 'gates', storm: 0.1,
    brief: 'No engine, no shortcuts: gain 900 m of height on ribbon lift alone through 6 climbing gates.',
    start: [-700, 420, -2600], heading: 24, destination: 5, par: 300,
    gates: routeGates([[-700, 460, -2600], ...ribbonWaypoints(0, 0.34, 0.62), [250, 300, -900]], 6, 70),
  },
  {
    name: 'Rescue Flare at Aurorabreen', fjord: 'Sivert Fjord', kind: 'lantern', storm: 0.3,
    brief: 'A fishing crew waits on the ice at Aurorabreen. Drop a rescue flare, then bring her home to Nordlys Ice.',
    start: [300, 900, 4600], heading: 196, destination: 5, par: 290,
    dropTarget: [village(5).x, village(5).z], dropName: 'Aurorabreen',
    gates: routeGates([[300, 840, 4600], ...ribbonWaypoints(0, 0.92, 0.66), [900, 560, 3500]], 5),
  },
  {
    name: 'Crown Ribbon Traverse', fjord: 'Maren Sound', kind: 'gates', storm: 0.35,
    brief: 'The high road: 7 gates along the Crown Ribbon at 1,000 m, where the lift is strong and the air is thin.',
    start: [-4400, 1080, 4500], heading: 88, destination: 2, par: 340,
    gates: routeGates([[-4400, 1020, 4500], ...ribbonWaypoints(5, 0.06, 0.8), [3000, 420, 2800]], 7, 72),
  },
  {
    name: 'Two Fjords, One Battery', fjord: 'Kaldvik Reach', kind: 'gates', storm: 0.25,
    brief: 'Kaldvik to Sivert on a single charge: 7 gates, and every boost you spend is altitude you owe.',
    start: [-5200, 800, -2900], heading: 84, destination: 0, par: 360,
    gates: routeGates([[-5200, 740, -2900], ...ribbonWaypoints(1, 0.1, 0.85),
      ...ribbonWaypoints(0, 0.28, 0.12), [-450, 260, -3200]], 7),
  },
  {
    name: 'Night Landing at Trollnes', fjord: 'Trollgate', kind: 'landing', storm: 0.2,
    brief: 'A short hop and a hard finish: 3 gates, then a precision landing inside the lit box at Trollnes Ice.',
    start: [-4200, 640, -1500], heading: 358, destination: 3, par: 200, precision: true,
    gates: routeGates([[-4200, 600, -1500], ...ribbonWaypoints(3, 0.38, 0.52), [-4350, 240, 500]], 3, 58),
  },
  {
    name: 'Solar Storm over Maren', fjord: 'Maren Sound', kind: 'storm', storm: 0.85,
    brief: 'The sky is on fire and the ribbons surge: 8 gates through a solar storm, charge raining from the aurora.',
    start: [900, 820, 1700], heading: 80, destination: 2, par: 330,
    gates: routeGates([[900, 760, 1700], ...ribbonWaypoints(2, 0.1, 0.85), [2700, 300, 2500]], 8, 66),
  },
  {
    name: 'The Whole Night Sky', fjord: 'All five fjords', kind: 'storm', storm: 0.55,
    brief: 'The grand tour: 10 gates from Trollgate to Vinterhavn, every ribbon on the chart, one dead engine.',
    start: [-4800, 960, -3400], heading: 40, destination: 4, par: 540,
    gates: routeGates([[-4800, 900, -3400], ...ribbonWaypoints(3, 0.1, 0.45),
      ...ribbonWaypoints(1, 0.3, 0.8), ...ribbonWaypoints(0, 0.3, 0.55),
      ...ribbonWaypoints(2, 0.25, 0.7), [4450, 320, -1900]], 10, 74),
  },
];

export const TOTAL_GATES = FLIGHTS.reduce((sum, flight) => sum + flight.gates.length, 0);
export function flightDestination(flight) { return runway(flight.destination); }
