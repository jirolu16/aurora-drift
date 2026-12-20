// Procedural audio: wind that rises with airspeed, a soft aurora shimmer when
// the solar wind is carrying you, gate chimes and a low boost hum. No files.
export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Wind: filtered noise, gain and brightness follow airspeed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer; windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 500; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    windSource.connect(this.windFilter).connect(this.windGain).connect(this.master);
    windSource.start();
    // Aurora shimmer: two detuned sines through a slow tremolo.
    this.shimmerGain = ctx.createGain(); this.shimmerGain.gain.value = 0;
    for (const freq of [880, 1318.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq;
      osc.connect(this.shimmerGain); osc.start();
    }
    this.shimmerGain.connect(this.master);
    // Boost hum.
    this.boostOsc = ctx.createOscillator();
    this.boostOsc.type = 'triangle'; this.boostOsc.frequency.value = 72;
    this.boostGain = ctx.createGain(); this.boostGain.gain.value = 0;
    this.boostOsc.connect(this.boostGain).connect(this.master);
    this.boostOsc.start();
  }
  update(speed, lift, boosting, stalled) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(Math.min(0.34, speed / 260) + (stalled ? 0.08 : 0), t, 0.15);
    this.windFilter.frequency.setTargetAtTime(320 + speed * 11, t, 0.2);
    this.shimmerGain.gain.setTargetAtTime(Math.min(0.05, lift * 0.008), t, 0.4);
    this.boostGain.gain.setTargetAtTime(boosting ? 0.12 : 0, t, 0.1);
  }
  chime(high = false) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const [freq, delay] of [[high ? 1568 : 1046.5, 0], [high ? 2093 : 1568, 0.09]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.16, t + delay);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.7);
      osc.connect(gain).connect(this.master);
      osc.start(t + delay); osc.stop(t + delay + 0.75);
    }
  }
  thud(hard = false) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 58 : 84, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    gain.gain.setValueAtTime(hard ? 0.5 : 0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + 0.5);
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
