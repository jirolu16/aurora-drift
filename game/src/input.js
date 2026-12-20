// Keyboard and mouse flight controls. Arrows or WASD pitch and bank, Q/E or
// A/D rudder, SHIFT spends aurora charge on boost, SPACE drops or photographs.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseSteer = false;
    this.mouseX = 0;
    this.mouseY = 0;
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousedown', (event) => {
      this.mouseSteer = true;
      this.mouseX = event.clientX; this.mouseY = event.clientY;
    });
    window.addEventListener('mouseup', () => { this.mouseSteer = false; });
    window.addEventListener('mousemove', (event) => {
      if (!this.mouseSteer) return;
      this.mouseDX = (event.clientX - this.mouseX) / 140;
      this.mouseDY = (event.clientY - this.mouseY) / 140;
    });
    this.mouseDX = 0; this.mouseDY = 0;
  }
  wasPressed(code) {
    if (this.pressed.has(code)) { this.pressed.delete(code); return true; }
    return false;
  }
  clearPressed() { this.pressed.clear(); }
  controls() {
    const k = this.keys;
    let pitch = 0, bank = 0, rudder = 0;
    if (k.has('ArrowUp') || k.has('KeyW')) pitch += 1;
    if (k.has('ArrowDown') || k.has('KeyS')) pitch -= 1;
    if (k.has('ArrowRight')) bank += 1;
    if (k.has('ArrowLeft')) bank -= 1;
    if (k.has('KeyD') || k.has('KeyE')) rudder += 1;
    if (k.has('KeyA') || k.has('KeyQ')) rudder -= 1;
    if (this.mouseSteer) {
      bank += Math.max(-1, Math.min(1, this.mouseDX));
      pitch += Math.max(-1, Math.min(1, -this.mouseDY));
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      bank: Math.max(-1, Math.min(1, bank)),
      rudder,
      brake: (k.has('KeyB') || k.has('ControlLeft')) ? 1 : 0,
      boost: k.has('ShiftLeft') || k.has('ShiftRight'),
    };
  }
}
