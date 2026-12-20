// Canvas HUD: lit instrument tapes for speed and altitude, a compass strip,
// artificial horizon, aurora charge and hull bars, the mission card, a fjord
// minimap with the ribbons drawn in, plus menu and flight-chart screens.
import { clamp, lerp } from './math3d.js';
import { FJORDS, RIBBONS, VILLAGES, RUNWAYS, ribbonPoint } from './world.js';
import { FLIGHTS, TOTAL_GATES } from './missions.js';

const PANEL = 'rgba(8, 18, 30, 0.72)';
const EDGE = 'rgba(127, 232, 255, 0.55)';
const GOLD = '#ffc65c', CYAN = '#7fe8ff', GREEN = '#2bff88', TEXT = '#eaf6ff', DIM = '#9fc3d9';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, str, x, y, size, color = TEXT, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawTape(ctx, x, y, w, h, value, step, label, unit, accent) {
  panel(ctx, x, y, w, h, 10);
  const midY = y + h / 2;
  const pxPerUnit = h / (step * 6);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  const first = Math.floor((value - step * 3.2) / step) * step;
  for (let v = first; v < value + step * 3.4; v += step) {
    if (v < 0) continue;
    const yy = midY - (v - value) * pxPerUnit;
    ctx.strokeStyle = DIM; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + 26, yy); ctx.stroke();
    text(ctx, String(Math.round(v)), x + w - 10, yy, 15, DIM, 'right');
  }
  ctx.restore();
  // Current value window.
  ctx.beginPath(); ctx.roundRect(x - 4, midY - 24, w + 8, 48, 8);
  ctx.fillStyle = 'rgba(6, 24, 38, 0.94)'; ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, String(Math.round(value)), x + w / 2, midY - 6, 27, TEXT, 'center', 800);
  text(ctx, unit, x + w / 2, midY + 15, 12, accent, 'center', 700);
  text(ctx, label, x + w / 2, y - 14, 12, DIM, 'center', 700);
}

function drawCompass(ctx, cx, y, headingDeg) {
  const w = 430, h = 40;
  panel(ctx, cx - w / 2, y, w, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, h, 10); ctx.clip();
  const pxPerDeg = w / 110;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -70; d <= 70; d += 5) {
    const heading = Math.round((headingDeg + d) / 5) * 5;
    const shown = ((heading % 360) + 360) % 360;
    const x = cx + (heading - headingDeg) * pxPerDeg;
    if (x < cx - w / 2 + 6 || x > cx + w / 2 - 6) continue;
    const major = shown % 45 === 0;
    ctx.strokeStyle = major ? GOLD : DIM; ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, y + h - 8); ctx.lineTo(x, y + h - (major ? 20 : 14)); ctx.stroke();
    if (major) text(ctx, names[shown], x, y + 14, 16, GOLD, 'center', 800);
    else if (shown % 30 === 0) text(ctx, String(shown / 10), x, y + 14, 13, DIM, 'center');
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y - 2); ctx.lineTo(cx + 8, y - 2); ctx.lineTo(cx, y + 9); ctx.closePath(); ctx.fill();
  panel(ctx, cx + w / 2 + 12, y, 86, h, 10);
  text(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}°`, cx + w / 2 + 55, y + h / 2 + 1, 22, TEXT, 'center', 800);
}

function drawHorizon(ctx, cx, cy, radius, pitch, bank) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-bank);
  const offset = clamp(pitch * radius * 1.7, -radius, radius);
  ctx.fillStyle = '#1d5f86'; ctx.fillRect(-radius * 1.6, -radius * 1.6 + offset, radius * 3.2, radius * 1.6);
  ctx.fillStyle = '#5d4630'; ctx.fillRect(-radius * 1.6, offset, radius * 3.2, radius * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-radius * 1.6, offset); ctx.lineTo(radius * 1.6, offset); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6;
  for (const deg of [-20, -10, 10, 20]) {
    const yy = offset - deg * radius / 34;
    ctx.beginPath(); ctx.moveTo(-radius * 0.34, yy); ctx.lineTo(radius * 0.34, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.62, cy); ctx.lineTo(cx - radius * 0.2, cy); ctx.lineTo(cx - radius * 0.2, cy + 9);
  ctx.moveTo(cx + radius * 0.62, cy); ctx.lineTo(cx + radius * 0.2, cy); ctx.lineTo(cx + radius * 0.2, cy + 9);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
}

function drawBar(ctx, x, y, w, label, value, color) {
  text(ctx, label, x, y, 13, DIM, 'left', 700);
  text(ctx, `${Math.round(value)}%`, x + w, y, 13, TEXT, 'right', 700);
  ctx.beginPath(); ctx.roundRect(x, y + 10, w, 13, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y + 10, w * clamp(value, 0, 100) / 100, 13, 6);
  ctx.fillStyle = color; ctx.fill();
}

export function drawFlightHud(ctx, w, h, state, info) {
  ctx.clearRect(0, 0, w, h);
  const scale = clamp(h / 720, 0.72, 1.25);
  ctx.save();
  ctx.translate(w / 2, h / 2); ctx.scale(scale, scale); ctx.translate(-640, -360);
  const W = 1280, H = 720;

  drawCompass(ctx, W / 2, 18, state.headingDeg);
  drawTape(ctx, 26, 170, 86, 300, state.speedKt, 20, 'SPEED', 'KT', CYAN);
  drawTape(ctx, W - 112, 170, 86, 300, state.altitudeFt, 500, 'ALTITUDE', 'FT', GOLD);

  // Mission card.
  panel(ctx, 24, 18, 352, 118, 12);
  text(ctx, info.title.toUpperCase(), 42, 44, 19, GOLD, 'left', 800);
  text(ctx, info.objective, 42, 72, 16.5, TEXT);
  const mins = Math.floor(info.elapsed / 60), secs = Math.floor(info.elapsed % 60);
  text(ctx, `TIME ${mins}:${String(secs).padStart(2, '0')}   PAR ${Math.floor(info.par / 60)}:${String(info.par % 60).padStart(2, '0')}`,
    42, 98, 15, CYAN, 'left', 700);
  text(ctx, `SCORE ${info.score}`, 42, 121, 15, TEXT, 'left', 700);
  if (info.combo > 1) text(ctx, `COMBO x${info.combo}`, 190, 121, 15, GREEN, 'left', 800);

  // Charge, hull and the variometer: the three numbers that decide a flight.
  panel(ctx, 24, 492, 236, 158, 12);
  drawBar(ctx, 42, 518, 200, 'AURORA CHARGE', state.charge, state.boosting ? GOLD : GREEN);
  drawBar(ctx, 42, 566, 200, 'HULL', state.hull, state.hull > 45 ? CYAN : '#ff6b5c');
  const vario = state.verticalSpeed;
  text(ctx, 'CLIMB', 42, 630, 13, DIM, 'left', 700);
  text(ctx, `${vario >= 0 ? '+' : ''}${vario.toFixed(1)} m/s`, 242, 630, 16,
    vario >= 0 ? GREEN : '#ffb35c', 'right', 800);
  if (state.lift > 0.4) {
    text(ctx, `RIDING ${state.ribbon.toUpperCase()}`, 42, 606, 12.5, GREEN, 'left', 800);
  }

  drawHorizon(ctx, W / 2, 606, 62, state.pitch, state.bank);

  // Minimap: fjords, ribbons, villages, the glider and its next gate.
  const mapX = W - 236, mapY = 492, mapS = 212;
  panel(ctx, mapX - 10, mapY - 10, mapS + 20, mapS + 20, 12);
  const toMap = (x, z) => [mapX + (x / 16000 + 0.5) * mapS, mapY + (z / 16000 + 0.5) * mapS];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(mapX, mapY, mapS, mapS, 8); ctx.clip();
  ctx.fillStyle = '#0d2233'; ctx.fillRect(mapX, mapY, mapS, mapS);
  ctx.strokeStyle = 'rgba(127, 200, 230, 0.5)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const fjord of FJORDS) {
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const along = -7800 + i * 650;
      const centre = fjord.base + Math.sin(along * fjord.freq + fjord.phase) * fjord.amp
        + Math.sin(along * fjord.freq * 2.7 + fjord.phase * 2) * fjord.amp * 0.28;
      const [mx, my] = fjord.axis === 'z' ? toMap(centre, along) : toMap(along, centre);
      if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(43, 255, 136, 0.75)'; ctx.lineWidth = 2.6;
  for (const ribbon of RIBBONS) {
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const p = ribbonPoint(ribbon, i / 20);
      const [mx, my] = toMap(p[0], p[2]);
      if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    }
    ctx.stroke();
  }
  ctx.fillStyle = GOLD;
  for (const village of VILLAGES) {
    const [mx, my] = toMap(village.x, village.z);
    ctx.beginPath(); ctx.arc(mx, my, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  if (info.nextGate) {
    const [gx, gy] = toMap(info.nextGate[0], info.nextGate[2]);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(gx, gy, 7 + Math.sin(info.elapsed * 4) * 1.6, 0, Math.PI * 2); ctx.stroke();
  }
  const [px, py] = toMap(state.pos[0], state.pos[2]);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(state.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', mapX + mapS / 2, mapY - 1, 13, GOLD, 'center', 800);

  // Next-gate pointer at screen centre when the gate is off the nose.
  if (info.gateBearing !== null && info.gateDistance !== null) {
    const rel = info.gateBearing;
    const px2 = W / 2 + clamp(Math.sin(rel), -1, 1) * 300;
    const py2 = 150 + clamp(-Math.cos(rel), -1, 1) * 40;
    ctx.save();
    ctx.translate(px2, py2); ctx.rotate(rel);
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 8); ctx.lineTo(0, 3); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, `${(info.gateDistance / 1000).toFixed(1)} km`, px2, py2 + 26, 14, GOLD, 'center', 700);
  }

  if (state.stalled && !state.onGround) {
    text(ctx, 'STALL — NOSE DOWN, DIVE FOR SPEED', W / 2, 118, 24, '#ff6b5c', 'center', 800);
  }
  if (info.message && info.messageTime > 0) {
    text(ctx, info.message, W / 2, 158, 27, GREEN, 'center', 800);
  }
  ctx.restore();
}

export function drawMenu(ctx, w, h, selected, progress) {
  ctx.clearRect(0, 0, w, h);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(4, 16, 30, 0.25)');
  grad.addColorStop(1, 'rgba(4, 16, 30, 0.78)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  text(ctx, 'AURORA DRIFT', cx, h * 0.16, Math.min(84, w * 0.07), TEXT, 'center', 800);
  text(ctx, 'Your engine is dead. Surf the aurora: solar wind is your only lift.',
    cx, h * 0.16 + 58, 21, CYAN, 'center', 600);
  text(ctx, `12 flights · 5 fjords · ${TOTAL_GATES} star-gates · 6 aurora ribbons`,
    cx, h * 0.16 + 92, 17, GOLD, 'center', 700);

  const listW = Math.min(760, w - 80), listX = cx - listW / 2;
  const rowH = 31, listY = h * 0.30;
  panel(ctx, listX, listY - 16, listW, FLIGHTS.length * rowH + 34, 14);
  FLIGHTS.forEach((flight, i) => {
    const y = listY + 12 + i * rowH;
    if (i === selected) {
      ctx.beginPath(); ctx.roundRect(listX + 10, y - 15, listW - 20, 31, 8);
      ctx.fillStyle = 'rgba(43, 255, 136, 0.18)'; ctx.fill();
      ctx.strokeStyle = GREEN; ctx.lineWidth = 1.6; ctx.stroke();
    }
    const stars = progress[flight.name] || 0;
    text(ctx, `${String(i + 1).padStart(2, '0')}  ${flight.name}`, listX + 30, y, 17,
      i === selected ? TEXT : DIM, 'left', i === selected ? 800 : 600);
    text(ctx, flight.fjord, listX + listW - 190, y, 14.5, DIM, 'left');
    text(ctx, stars ? '★'.repeat(stars) : '···', listX + listW - 34, y, 16, GOLD, 'right');
  });
  const flight = FLIGHTS[selected];
  text(ctx, flight.brief, cx, listY + FLIGHTS.length * rowH + 44, 16, TEXT, 'center');
  text(ctx, '↑ ↓ choose · ENTER fly · F free flight · C camera · M mute',
    cx, h - 64, 16, DIM, 'center', 700);
  text(ctx, 'Arrows pitch and bank · Q/E rudder · SHIFT boost on aurora charge · B brake · SPACE drop / photograph',
    cx, h - 36, 15, DIM, 'center');
}

export function drawEndCard(ctx, w, h, result) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(4, 14, 26, 0.55)'; ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2;
  panel(ctx, cx - 330, cy - 210, 660, 420, 18);
  text(ctx, result.title, cx, cy - 150, 40, result.success ? GREEN : '#ff6b5c', 'center', 800);
  text(ctx, result.subtitle, cx, cy - 102, 18, TEXT, 'center');
  if (result.success) text(ctx, '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars), cx, cy - 52, 44, GOLD, 'center');
  result.lines.forEach((line, i) => text(ctx, line, cx, cy + 6 + i * 34, 19, i === 0 ? CYAN : TEXT, 'center', 700));
  text(ctx, 'ENTER fly again · ESC flight chart', cx, cy + 168, 16, DIM, 'center', 700);
}
export { lerp };
