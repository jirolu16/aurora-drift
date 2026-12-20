// Energy flight model for a glider with a dead engine. Altitude and speed are
// one bank account: diving buys speed, climbing spends it, drag taxes both,
// and only aurora lift or stored charge puts energy back. Stall, banked turns,
// ground effect, ice landings and hull damage all read from this state.
import { clamp, lerp, DEG } from './math3d.js';
import { terrainHeight, auroraLiftAt } from './world.js';

export class GliderState {
  constructor() { this.reset([0, 800, 0], 0, 42); }
  reset(pos, headingDeg, speed) {
    this.pos = pos.slice();
    this.heading = headingDeg * DEG;   // radians, 0 = north (-Z), clockwise
    this.pitch = 0;                    // radians, positive = nose up
    this.bank = 0;                     // radians, positive = right wing down
    this.speed = speed;                // metres per second
    this.verticalSpeed = 0;
    this.charge = 55;                  // aurora charge, 0..100
    this.hull = 100;
    this.lift = 0;                     // current aurora lift, m/s
    this.ribbon = '';
    this.stalled = false;
    this.onGround = false;
    this.boosting = false;
    this.crashed = false;
    this.landed = false;
    this.touchdownSink = 0;
  }
  get altitudeFt() { return Math.max(0, this.pos[1]) * 3.28084; }
  get speedKt() { return this.speed * 1.94384; }
  get headingDeg() { return ((this.heading / DEG) % 360 + 360) % 360; }
  forward() {
    const cp = Math.cos(this.pitch);
    return [Math.sin(this.heading) * cp, Math.sin(this.pitch), -Math.cos(this.heading) * cp];
  }
  right() {
    // Right wing direction, banked around the forward axis.
    const f = this.forward();
    const flatRight = [Math.cos(this.heading), 0, Math.sin(this.heading)];
    const up = [f[1] * flatRight[2] - f[2] * flatRight[1],
                f[2] * flatRight[0] - f[0] * flatRight[2],
                f[0] * flatRight[1] - f[1] * flatRight[0]];
    const cb = Math.cos(this.bank), sb = Math.sin(this.bank);
    return [flatRight[0] * cb - up[0] * sb, flatRight[1] * cb - up[1] * sb, flatRight[2] * cb - up[2] * sb];
  }
  up() {
    const f = this.forward(), r = this.right();
    return [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  }

  // controls: {pitch -1..1, bank -1..1, rudder -1..1, brake 0..1, boost bool}
  step(dt, controls, storm, wind) {
    if (this.crashed) return;
    const groundY = Math.max(terrainHeight(this.pos[0], this.pos[2]), 0);
    const heightAboveGround = this.pos[1] - groundY;

    if (this.onGround) {
      // Rolling on the ice: steering works, brakes bite, speed bleeds off.
      this.heading += controls.rudder * dt * clamp(this.speed / 18, 0, 1) * 0.5;
      this.speed = Math.max(0, this.speed - dt * (2.2 + controls.brake * 9));
      this.pitch = lerp(this.pitch, 0, dt * 3);
      this.bank = lerp(this.bank, 0, dt * 3);
      const f = this.forward();
      this.pos[0] += f[0] * this.speed * dt;
      this.pos[2] += f[2] * this.speed * dt;
      this.pos[1] = Math.max(terrainHeight(this.pos[0], this.pos[2]), 0) + 1.1;
      this.verticalSpeed = 0;
      this.lift = 0; this.ribbon = '';
      if (controls.pitch > 0.45 && this.speed > 24) {
        this.onGround = false; this.landed = false; this.pitch = 0.14;
      }
      return;
    }

    // Attitude: controls answer faster with airspeed, mushy near the stall.
    const authority = clamp(this.speed / 34, 0.35, 1.25);
    const targetBank = controls.bank * 1.15;
    this.bank = lerp(this.bank, targetBank, clamp(dt * 3.4 * authority, 0, 1));
    this.pitch = clamp(this.pitch + controls.pitch * dt * 0.85 * authority, -0.95, 0.75);
    if (Math.abs(controls.pitch) < 0.05) this.pitch = lerp(this.pitch, -0.03, dt * 0.35);

    // Stall: below flying speed the nose drops and the wing stops answering.
    const stallSpeed = 17 + Math.abs(this.bank) * 7;
    this.stalled = this.speed < stallSpeed;
    if (this.stalled) this.pitch = lerp(this.pitch, -0.42, dt * 2.2);

    // Banked turns: turn rate grows with bank, shrinks with speed.
    const turnRate = Math.tan(clamp(this.bank, -1.2, 1.2)) * 9.81 / Math.max(this.speed, 14);
    this.heading += (turnRate + controls.rudder * 0.22 * authority) * dt;

    // Aurora lift and charge: inside a ribbon the solar wind carries you up
    // and refills the battery; boosting spends charge for a burst of climb.
    const aurora = auroraLiftAt(this.pos, storm);
    this.lift = aurora.lift;
    this.ribbon = aurora.ribbon;
    if (this.lift > 0.4) this.charge = clamp(this.charge + dt * (3.2 + this.lift * 1.5), 0, 100);
    this.boosting = controls.boost && this.charge > 0.5;
    if (this.boosting) this.charge = clamp(this.charge - dt * 11, 0, 100);

    // Energy: gravity along the flight path, drag, brake, boost thrust.
    const gravityAlongPath = -Math.sin(this.pitch) * 9.81;
    const drag = 0.0016 * this.speed * this.speed + 0.55 + controls.brake * 4.5
      + Math.abs(this.bank) * 0.7 + (this.stalled ? 2.4 : 0);
    const thrust = this.boosting ? 5.2 : 0;
    this.speed = clamp(this.speed + (gravityAlongPath - drag + thrust) * dt, 6, 92);

    const f = this.forward();
    const sink = this.stalled ? 7.5 : 1.15 + controls.brake * 2.2;
    const climb = f[1] * this.speed + this.lift - sink + (this.boosting ? 2.6 : 0);
    this.verticalSpeed = climb;
    this.pos[0] += (f[0] * this.speed + wind[0]) * dt;
    this.pos[2] += (f[2] * this.speed + wind[1]) * dt;
    this.pos[1] += climb * dt;
    // Keep the glider inside the fjord world.
    this.pos[0] = clamp(this.pos[0], -7900, 7900);
    this.pos[2] = clamp(this.pos[2], -7900, 7900);
    this.pos[1] = Math.min(this.pos[1], 2400);

    // Ground contact: a gentle arrival on ice or snow is a landing; anything
    // steep, fast-sinking or banked hard is a crash that bends the hull.
    const floor = Math.max(terrainHeight(this.pos[0], this.pos[2]), 0) + 1.1;
    if (this.pos[1] <= floor) {
      this.pos[1] = floor;
      this.touchdownSink = -this.verticalSpeed;
      const gentle = this.touchdownSink < 4.2 && Math.abs(this.bank) < 0.42 && this.pitch > -0.22;
      if (gentle && this.speed < 58) {
        this.onGround = true;
        this.landed = true;
        if (this.touchdownSink > 2.6) this.hull = clamp(this.hull - (this.touchdownSink - 2.6) * 9, 0, 100);
      } else {
        this.crashed = true;
        this.hull = clamp(this.hull - 45 - this.touchdownSink * 4, 0, 100);
      }
      this.verticalSpeed = 0;
    }
    void heightAboveGround;
  }
}
