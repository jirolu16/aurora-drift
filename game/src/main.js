// AURORA DRIFT — a solar glider with a dead engine over five arctic fjords.
// The aurora ribbons are the road: solar wind inside them is the only lift,
// stored as charge and spent on boost. Twelve flights, star-gates, lantern
// drops, a lighthouse photograph, precision ice landings and a solar storm.
import {
  clamp, lerp, DEG, matIdentity, matMultiply, matPerspective, matLookAt,
  matTranslate, matRotateX, matRotateY, matRotateZ, hexColor, vadd, vscale, vnorm, vsub,
} from './math3d.js';
import { Renderer, GlowBuilder, invertMatrix } from './renderer.js';
import {
  buildTerrainMesh, buildPropsMesh, buildRibbonGlow, buildGateMesh,
  RUNWAYS, LIGHTHOUSES, HOT_SPRINGS, terrainHeight,
} from './world.js';
import { buildGliderMesh, buildCockpitMesh } from './glider.js';
import { GliderState } from './flight-model.js';
import { FLIGHTS, flightDestination } from './missions.js';
import { Input } from './input.js';
import { FlightAudio } from './audio.js';
import { drawFlightHud, drawMenu, drawEndCard } from './hud.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const renderer = new Renderer(glCanvas);
const input = new Input(glCanvas);
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const demo = params.get('demo');

const terrainMesh = renderer.uploadMesh(buildTerrainMesh());
const props = buildPropsMesh();
const propsMesh = renderer.uploadMesh(props.builder);
const ribbonGlowCalm = renderer.uploadGlow(buildRibbonGlow(0));
const ribbonGlowStorm = renderer.uploadGlow(buildRibbonGlow(1));
const gliderMesh = renderer.uploadMesh(buildGliderMesh());
const cockpitMesh = renderer.uploadMesh(buildCockpitMesh());
const gateGoldMesh = renderer.uploadMesh(buildGateMesh(1, hexColor('#ffc65c'), 0.95));
const gateTealMesh = renderer.uploadMesh(buildGateMesh(1, hexColor('#1fd8c8'), 0.55));
const gateDoneMesh = renderer.uploadMesh(buildGateMesh(1, hexColor('#2bff88'), 0.35));

const state = new GliderState();
let mode = 'menu';            // menu | flying | ended
let selectedFlight = 0;
let flight = null;
let gateIndex = 0;
let objectiveDone = false;
let elapsed = 0;
let score = 0;
let combo = 1;
let lastGateTime = -99;
let message = '';
let messageTime = 0;
let cameraMode = 'chase';     // chase | cockpit | orbit
let storm = 0;
let wind = [2.5, 1.2];
let result = null;
let crate = null;             // falling lantern crate {pos, vel}
let progress = {};
try { progress = JSON.parse(localStorage.getItem('aurora-drift-progress') || '{}'); } catch { progress = {}; }

const particles = [];
function spawnParticle(pos, vel, life, color, size) {
  if (particles.length > 1400) particles.shift();
  particles.push({ pos: pos.slice(), vel: vel.slice(), life, maxLife: life, color, size });
}
function burst(pos, color, count = 42, speed = 26) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * Math.PI;
    spawnParticle(pos,
      [Math.cos(a) * Math.cos(e) * speed, Math.sin(e) * speed, Math.sin(a) * Math.cos(e) * speed],
      0.9 + Math.random() * 0.7, color, 2.6);
  }
}

function say(text) { message = text; messageTime = 3.2; }

function startFlight(index) {
  flight = index >= 0 ? FLIGHTS[index] : null;
  selectedFlight = index >= 0 ? index : selectedFlight;
  gateIndex = 0;
  objectiveDone = !flight || flight.kind === 'gates' || flight.kind === 'storm' || flight.kind === 'landing';
  elapsed = 0; score = 0; combo = 1; lastGateTime = -99;
  crate = null; result = null;
  storm = flight ? flight.storm : 0.25;
  wind = [2 + storm * 7, 1 - storm * 4];
  if (flight) state.reset(flight.start, flight.heading, 46);
  else state.reset([-900, 820, -4200], 20, 48);
  state.charge = 62;
  cameraMode = 'chase';
  mode = 'flying';
  audio.ensure();
  say(flight ? flight.name : 'Free flight — ride the ribbons');
}

function objectiveText() {
  if (!flight) return 'Free flight — find a ribbon and climb';
  if (gateIndex < flight.gates.length) {
    return `Star-gate ${gateIndex + 1} of ${flight.gates.length} — follow the gold ring`;
  }
  if (!objectiveDone && flight.kind === 'lantern') return `Drop over ${flight.dropName} — SPACE above the lit circle`;
  if (!objectiveDone && flight.kind === 'photo') return `Photograph ${flight.photoName} — SPACE within 900 m`;
  return `Land on ${flightDestination(flight).name}`;
}

function finishFlight(success, title, subtitle) {
  const par = flight ? flight.par : 300;
  let stars = 0;
  if (success) {
    const timeBonus = Math.max(0, Math.round((par - elapsed) * 4));
    score += 600 + timeBonus + Math.round(state.charge * 3) + Math.round(state.hull * 2);
    stars = 1 + (elapsed <= par ? 1 : 0) + (state.hull >= 85 && state.charge >= 25 ? 1 : 0);
    if (flight) {
      progress[flight.name] = Math.max(progress[flight.name] || 0, stars);
      try { localStorage.setItem('aurora-drift-progress', JSON.stringify(progress)); } catch { /* private mode */ }
    }
  }
  result = {
    success, title, subtitle, stars,
    lines: [
      `SCORE ${score}`,
      `TIME ${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')} · PAR ${Math.floor(par / 60)}:${String(par % 60).padStart(2, '0')}`,
      `CHARGE LEFT ${Math.round(state.charge)}% · HULL ${Math.round(state.hull)}%`,
    ],
  };
  mode = 'ended';
}

function updateFlight(dt) {
  elapsed += dt;
  messageTime = Math.max(0, messageTime - dt);
  const controls = input.controls();
  const wasAirborne = !state.onGround;
  // Screenshot poses hold their staged position; live play always steps physics.
  if (!demo) state.step(dt, controls, storm, wind);
  audio.update(state.speed, state.lift, state.boosting, state.stalled);

  if (input.wasPressed('KeyC')) {
    cameraMode = cameraMode === 'chase' ? 'cockpit' : cameraMode === 'cockpit' ? 'orbit' : 'chase';
    say(`Camera: ${cameraMode}`);
  }
  if (input.wasPressed('KeyM')) say(audio.toggleMute() ? 'Sound off' : 'Sound on');
  if (input.wasPressed('KeyR')) startFlight(flight ? FLIGHTS.indexOf(flight) : -1);
  if (input.wasPressed('Escape')) { mode = 'menu'; flight = null; }

  // Star-gates: fly through the gold ring, chain them for combo score.
  if (flight && gateIndex < flight.gates.length) {
    const gate = flight.gates[gateIndex];
    const dist = Math.hypot(state.pos[0] - gate.pos[0], state.pos[1] - gate.pos[1], state.pos[2] - gate.pos[2]);
    if (dist < gate.radius * 1.02) {
      combo = elapsed - lastGateTime < 26 ? Math.min(combo + 1, 5) : 1;
      lastGateTime = elapsed;
      score += 150 * combo;
      state.charge = clamp(state.charge + 6, 0, 100);
      burst(gate.pos, [1, 0.78, 0.36], 46, 30);
      audio.chime(combo > 2);
      gateIndex++;
      say(gateIndex >= flight.gates.length ? 'All gates clear' : `Gate clear · combo x${combo}`);
    }
  }

  // Lantern drop / rescue flare / mail sack.
  if (flight && flight.kind === 'lantern' && !objectiveDone && !crate && input.wasPressed('Space')) {
    const f = state.forward();
    crate = {
      pos: [state.pos[0], state.pos[1] - 3, state.pos[2]],
      vel: [f[0] * state.speed, f[1] * state.speed, f[2] * state.speed],
    };
    say('Crate away');
  }
  if (crate) {
    crate.vel[1] -= 9.81 * dt;
    crate.vel[0] *= (1 - dt * 0.35); crate.vel[2] *= (1 - dt * 0.35);
    crate.vel[1] = Math.max(crate.vel[1], -17); // parachute
    crate.pos = vadd(crate.pos, vscale(crate.vel, dt));
    spawnParticle(crate.pos, [0, 2, 0], 0.7, [1, 0.72, 0.3], 3.2);
    const floor = Math.max(terrainHeight(crate.pos[0], crate.pos[2]), 0);
    if (crate.pos[1] <= floor + 1) {
      const dist = Math.hypot(crate.pos[0] - flight.dropTarget[0], crate.pos[2] - flight.dropTarget[1]);
      burst(crate.pos, [1, 0.72, 0.3], 30, 16);
      if (dist < 420) {
        objectiveDone = true;
        score += Math.max(150, Math.round(650 - dist));
        say(`Delivered to ${flight.dropName} · ${Math.round(dist)} m from the circle`);
        audio.chime(true);
      } else {
        say(`Missed by ${Math.round(dist)} m — SPACE to drop another`);
      }
      crate = null;
    }
  }

  // Lighthouse photograph.
  if (flight && flight.kind === 'photo' && !objectiveDone && input.wasPressed('Space')) {
    const dist = Math.hypot(state.pos[0] - flight.photoTarget[0], state.pos[2] - flight.photoTarget[1]);
    if (dist < 900) {
      objectiveDone = true;
      score += 500;
      say(`Photograph taken · ${Math.round(dist)} m from the light`);
      audio.chime(true);
    } else say(`Too far for a photograph · ${Math.round(dist)} m`);
  }

  // Landing and crash outcomes.
  if (state.crashed) {
    audio.thud(true);
    finishFlight(false, 'Down in the snow', 'The Moth is bent but you walk away. Dive for speed, flare late, land wings-level.');
    return;
  }
  if (wasAirborne && state.onGround) {
    audio.thud(state.touchdownSink > 2.6);
    if (flight && gateIndex >= flight.gates.length && objectiveDone) {
      const dest = flightDestination(flight);
      const dist = Math.hypot(state.pos[0] - dest.x, state.pos[2] - dest.z);
      const limit = flight.precision ? 330 : 780;
      if (dist < limit) {
        finishFlight(true, 'Flight complete', `Down on ${dest.name} with the aurora still burning overhead.`);
        return;
      }
      say(`Down ${Math.round(dist)} m from ${dest.name} — pull up at speed to fly again`);
    } else if (flight) {
      say('Down early — pull up at speed, the flight is not finished');
    }
  }

  // Ambient particles: aurora motes in the lift, steam over hot springs,
  // snow sparkle around the glider, wingtip trails in a hard bank.
  if (state.lift > 0.6 && Math.random() < 0.75) {
    spawnParticle(
      [state.pos[0] + (Math.random() - 0.5) * 90, state.pos[1] - 40 + Math.random() * 60,
       state.pos[2] + (Math.random() - 0.5) * 90],
      [0, 14 + Math.random() * 12, 0], 1.6, [0.25, 1, 0.55], 2.4);
  }
  if (Math.abs(state.bank) > 0.55 && !state.onGround) {
    const right = state.right();
    for (const side of [-1, 1]) {
      spawnParticle(vadd(state.pos, vscale(right, side * 10.6)), [0, -1.5, 0], 0.85,
        side < 0 ? [1, 0.3, 0.3] : [0.3, 1, 0.55], 2.2);
    }
  }
  for (const spring of HOT_SPRINGS) {
    if (Math.hypot(state.pos[0] - spring.x, state.pos[2] - spring.z) < 2600 && Math.random() < 0.5) {
      spawnParticle([spring.x + (Math.random() - 0.5) * 60, (spring.baseY || 4) + 6, spring.z + (Math.random() - 0.5) * 60],
        [1.5, 11 + Math.random() * 7, 0.5], 3.2, [0.65, 0.95, 0.95], 5.5);
    }
  }
  if (Math.random() < 0.6) {
    spawnParticle(
      [state.pos[0] + (Math.random() - 0.5) * 260, state.pos[1] + (Math.random() - 0.5) * 130,
       state.pos[2] + (Math.random() - 0.5) * 260],
      [wind[0] * 2, -3.5, wind[1] * 2], 2.4, [0.85, 0.92, 1], 1.7);
  }
}

function updateMenu(dt, time) {
  if (input.wasPressed('ArrowDown')) selectedFlight = Math.min(FLIGHTS.length - 1, selectedFlight + 1);
  if (input.wasPressed('ArrowUp')) selectedFlight = Math.max(0, selectedFlight - 1);
  if (input.wasPressed('Enter')) startFlight(selectedFlight);
  if (input.wasPressed('KeyF')) startFlight(-1);
  // The Moth circles Sivertvik under the ribbon while the chart is open.
  const a = time * 0.055;
  state.pos = [-900 + Math.cos(a) * 1500, 690 + Math.sin(time * 0.3) * 45, -2600 + Math.sin(a) * 1500];
  state.heading = -a + Math.PI;
  state.bank = 0.42; state.pitch = 0.02; state.speed = 44;
  storm = 0.3;
  void dt;
}

let camPos = [0, 800, 0];
let camTarget = [0, 700, -100];
function updateCamera(dt, time) {
  const f = state.forward();
  let wantPos, wantTarget;
  if (mode === 'menu' || demo === 'chart') {
    const a = time * 0.03;
    wantPos = [-900 + Math.cos(a) * 2600, 980, -2600 + Math.sin(a) * 2600];
    wantTarget = [-700, 420, -2700];
  } else if (cameraMode === 'cockpit' || demo === 'cockpit') {
    wantPos = vadd(state.pos, vscale(state.up(), 0.88));
    wantTarget = vadd(wantPos, vadd(vscale(f, 120), [0, -4, 0]));
    camPos = wantPos; camTarget = wantTarget;
    return;
  } else if (cameraMode === 'orbit') {
    if (demo === 'storm') {
      wantPos = vadd(state.pos, vadd(vscale(state.right(), -58), vadd(vscale(f, -20), [0, 17, 0])));
      wantTarget = vadd(state.pos, vscale(f, 72));
    } else {
      const a = time * 0.14 + 2.2;
      wantPos = [state.pos[0] + Math.cos(a) * 95, state.pos[1] + 26, state.pos[2] + Math.sin(a) * 95];
      wantTarget = vadd(state.pos, vscale(f, 130));
    }
  } else {
    // Chase: behind, above and a little to the side so the glider reads big
    // in frame with the next gate beyond it.
    const back = demo === 'cover' ? 25 : demo === 'storm' ? 27 : 46;
    const side = demo === 'cover' ? 10 : demo === 'storm' ? -12 : 7;
    wantPos = vadd(state.pos, vadd(vscale(f, -back),
      vadd(vscale(state.right(), side), [0, demo ? 7 : 14, 0])));
    wantTarget = vadd(state.pos, vscale(f, demo === 'cover' ? 58 : demo === 'storm' ? 72 : 150));
  }
  const floorY = Math.max(terrainHeight(wantPos[0], wantPos[2]), 0) + 7;
  wantPos[1] = Math.max(wantPos[1], floorY);
  const blend = demo ? 1 : clamp(dt * 4.2, 0, 1);
  camPos = [lerp(camPos[0], wantPos[0], blend), lerp(camPos[1], wantPos[1], blend), lerp(camPos[2], wantPos[2], blend)];
  camTarget = [lerp(camTarget[0], wantTarget[0], blend), lerp(camTarget[1], wantTarget[1], blend),
               lerp(camTarget[2], wantTarget[2], blend)];
}

function gliderModel() {
  return matMultiply(matTranslate(state.pos[0], state.pos[1], state.pos[2]),
    matMultiply(matRotateY(-state.heading),
      matMultiply(matRotateX(state.pitch), matRotateZ(-state.bank))));
}

function lighthouseBeams(time) {
  const glow = new GlowBuilder();
  for (const light of LIGHTHOUSES) {
    const top = [light.x, (light.baseY || 4) + 68, light.z];
    const a = time * 0.45 + light.x * 0.001;
    const dir = [Math.cos(a), -0.045, Math.sin(a)];
    const end = vadd(top, vscale(dir, 1500));
    const side = vnorm([ -dir[2], 0, dir[0] ]);
    const spread = 85;
    glow.triangle(top, vadd(end, vscale(side, spread)), vadd(end, vscale(side, -spread)),
      hexColor('#ffe9a8'), 0.13);
    glow.triangle(top, [end[0], end[1] + spread * 0.5, end[2]], [end[0], end[1] - spread * 0.5, end[2]],
      hexColor('#ffe9a8'), 0.09);
  }
  // Drop-target circle and destination marker.
  if (flight && flight.kind === 'lantern' && !objectiveDone) {
    const [tx, tz] = flight.dropTarget;
    const y = Math.max(terrainHeight(tx, tz), 0) + 4;
    for (let i = 0; i < 28; i++) {
      const a0 = i / 28 * Math.PI * 2, a1 = (i + 1) / 28 * Math.PI * 2;
      glow.quad([tx + Math.cos(a0) * 300, y, tz + Math.sin(a0) * 300],
        [tx + Math.cos(a1) * 300, y, tz + Math.sin(a1) * 300],
        [tx + Math.cos(a1) * 330, y, tz + Math.sin(a1) * 330],
        [tx + Math.cos(a0) * 330, y, tz + Math.sin(a0) * 330], hexColor('#ffc65c'), 0.3);
    }
  }
  return renderer.uploadGlow(glow);
}

function render(time) {
  const width = glCanvas.clientWidth || innerWidth;
  const height = glCanvas.clientHeight || innerHeight;
  const dpr = demo ? 1 : Math.min(devicePixelRatio || 1, 1.6);
  renderer.resize(Math.round(width * dpr), Math.round(height * dpr));
  hudCanvas.width = Math.round(width * dpr);
  hudCanvas.height = Math.round(height * dpr);
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const aspect = width / height;
  const proj = matPerspective(cameraMode === 'cockpit' || demo === 'cockpit' ? 68 : 60, aspect, 0.4, 26000);
  const up = cameraMode === 'cockpit' || demo === 'cockpit' ? state.up() : [0, 1, 0];
  const view = matLookAt(camPos, camTarget, up);
  const viewProj = matMultiply(proj, view);

  renderer.beginScene();
  renderer.drawSky(invertMatrix(viewProj), time, storm);
  const identity = matIdentity();
  renderer.drawMesh(terrainMesh, viewProj, identity, camPos, time);
  renderer.drawMesh(propsMesh, viewProj, identity, camPos, time);

  // Star-gates for the active flight.
  if (flight && mode !== 'menu') {
    flight.gates.forEach((gate, i) => {
      const mesh = i < gateIndex ? gateDoneMesh : i === gateIndex ? gateGoldMesh : gateTealMesh;
      const pulse = i === gateIndex ? 1 + Math.sin(time * 3.4) * 0.045 : 1;
      const model = matMultiply(matTranslate(gate.pos[0], gate.pos[1], gate.pos[2]),
        matMultiply(matRotateY(-gate.yaw), (() => {
          const s = gate.radius * pulse;
          return [s,0,0,0, 0,s,0,0, 0,0,s,0, 0,0,0,1];
        })()));
      renderer.drawMesh(mesh, matMultiply(viewProj, model), model, camPos, time);
    });
  }

  // The glider (hidden in cockpit view, where its interior is drawn instead).
  const cockpit = (cameraMode === 'cockpit' || demo === 'cockpit') && mode !== 'menu';
  if (!cockpit) {
    const model = gliderModel();
    renderer.drawMesh(gliderMesh, matMultiply(viewProj, model), model, camPos, time);
  } else {
    const model = gliderModel();
    renderer.drawMesh(cockpitMesh, matMultiply(viewProj, model), model, camPos, time);
  }

  renderer.drawGlow(storm > 0.45 ? ribbonGlowStorm : ribbonGlowCalm, viewProj, camPos);
  const beams = lighthouseBeams(time);
  renderer.drawGlow(beams, viewProj, camPos);

  // Particles.
  if (particles.length) {
    const pos = new Float32Array(particles.length * 3);
    const col = new Float32Array(particles.length * 4);
    const size = new Float32Array(particles.length);
    particles.forEach((p, i) => {
      pos.set(p.pos, i * 3);
      col.set([p.color[0], p.color[1], p.color[2], clamp(p.life / p.maxLife, 0, 1) * 0.55], i * 4);
      size[i] = p.size;
    });
    renderer.drawPoints(pos, col, size, viewProj);
  }

  // HUD screens.
  if (mode === 'menu' || demo === 'chart') {
    drawMenu(hudCtx, width, height, selectedFlight, progress);
  } else if (mode === 'ended' && result) {
    drawEndCard(hudCtx, width, height, result);
  } else {
    let gateBearing = null, gateDistance = null, nextGate = null;
    if (flight && gateIndex < flight.gates.length) {
      nextGate = flight.gates[gateIndex].pos;
      const dx = nextGate[0] - state.pos[0], dz = nextGate[2] - state.pos[2];
      gateDistance = Math.hypot(dx, dz, nextGate[1] - state.pos[1]);
      gateBearing = Math.atan2(dx, -dz) - state.heading;
      while (gateBearing > Math.PI) gateBearing -= Math.PI * 2;
      while (gateBearing < -Math.PI) gateBearing += Math.PI * 2;
    }
    drawFlightHud(hudCtx, width, height, state, {
      title: flight ? flight.name : 'Free flight',
      objective: objectiveText(),
      elapsed, par: flight ? flight.par : 300, score, combo,
      message, messageTime, nextGate, gateBearing, gateDistance,
    });
  }
}

// Screenshot poses: real renders of the real game, staged mid-flight.
function stageDemo() {
  if (demo === 'cover') {
    startFlight(10); // Solar Storm over Maren
    const gate = flight.gates[2];
    state.pos = [gate.pos[0] - Math.sin(gate.yaw) * 330, gate.pos[1] + 26, gate.pos[2] + Math.cos(gate.yaw) * 330];
    state.heading = gate.yaw; state.bank = 0.38; state.pitch = 0.04; state.speed = 52;
    state.charge = 78; gateIndex = 2; elapsed = 96; score = 1050; combo = 3;
    state.lift = 6.4; state.ribbon = 'Maren Ribbon'; state.verticalSpeed = 5.8;
    say('Gate clear · combo x3');
  } else if (demo === 'cockpit') {
    startFlight(5); // The Long Climb to Nordlys, on final approach
    const dest = RUNWAYS[5];
    state.pos = [dest.x - Math.sin(dest.heading) * 980, 215, dest.z + Math.cos(dest.heading) * 980];
    state.heading = dest.heading; state.bank = 0.05; state.pitch = -0.07; state.speed = 34;
    state.charge = 46; gateIndex = flight.gates.length; elapsed = 264; score = 1500;
    state.verticalSpeed = -2.4;
    cameraMode = 'cockpit';
    message = ''; messageTime = 0;
  } else if (demo === 'storm') {
    startFlight(11); // The Whole Night Sky
    const gate = flight.gates[4];
    state.pos = [gate.pos[0] - Math.sin(gate.yaw) * 420, gate.pos[1] + 40, gate.pos[2] + Math.cos(gate.yaw) * 420];
    state.heading = gate.yaw; state.bank = -0.46; state.pitch = 0.08; state.speed = 57;
    state.charge = 88; gateIndex = 4; elapsed = 231; score = 2100; combo = 4;
    state.lift = 8.1; state.ribbon = 'Crown Ribbon'; state.verticalSpeed = 7.4;
    cameraMode = 'chase';
    say('Riding the Crown Ribbon');
  } else if (demo === 'chart') {
    mode = 'menu';
    selectedFlight = 11;
    progress = { 'First Light Over Sivertvik': 3, 'Lanterns for Kaldvik': 2, 'Maren Sound Crossing': 3,
      'Photograph the Trollgate Light': 2, 'Vinterhavn Mail Run': 3, 'The Long Climb to Nordlys': 2 };
  }
}
stageDemo();

let lastTime = performance.now() / 1000;
function frame() {
  const now = performance.now() / 1000;
  const dt = clamp(now - lastTime, 0, 0.05);
  lastTime = now;
  if (mode === 'menu') updateMenu(dt, now);
  else if (mode === 'flying') updateFlight(dt);
  else if (mode === 'ended') {
    if (input.wasPressed('Enter')) startFlight(flight ? FLIGHTS.indexOf(flight) : -1);
    if (input.wasPressed('Escape')) { mode = 'menu'; flight = null; }
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.pos = vadd(p.pos, vscale(p.vel, dt));
    if (p.life <= 0) particles.splice(i, 1);
  }
  updateCamera(dt, now);
  render(now);
  input.clearPressed();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
