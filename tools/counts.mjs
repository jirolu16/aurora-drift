// Verifies every number the entry title and README claim, recounted from the
// game's own data modules. Run: node tools/counts.mjs
import { FLIGHTS, TOTAL_GATES } from '../game/src/missions.js';
import { FJORDS, RIBBONS, VILLAGES, RUNWAYS, LIGHTHOUSES, HOT_SPRINGS } from '../game/src/world.js';

const houses = VILLAGES.reduce((sum, village) => sum + village.houses, 0);
const kinds = {};
for (const flight of FLIGHTS) kinds[flight.kind] = (kinds[flight.kind] || 0) + 1;

const claims = [
  ['flights', FLIGHTS.length, 12],
  ['star-gates', TOTAL_GATES, 70],
  ['fjords', FJORDS.length, 5],
  ['aurora ribbons', RIBBONS.length, 6],
  ['villages', VILLAGES.length, 8],
  ['houses', houses, 145],
  ['ice runways', RUNWAYS.length, 6],
  ['lighthouses', LIGHTHOUSES.length, 4],
  ['hot springs', HOT_SPRINGS.length, 3],
];
let failed = false;
for (const [name, actual, claimed] of claims) {
  const ok = actual === claimed;
  if (!ok) failed = true;
  console.log(`${ok ? 'OK ' : 'BAD'} ${name}: ${actual} (claimed ${claimed})`);
}
console.log('flight kinds:', JSON.stringify(kinds));
for (const flight of FLIGHTS) {
  if (!flight.gates.length) { console.log('BAD flight with no gates:', flight.name); failed = true; }
}
if (failed) process.exit(1);
console.log('COUNTS OK');
