/**
 * Procedural sound: wind, a low drone, geiger clicks, gunfire and radio chirps,
 * all synthesised with WebAudio. Nothing is loaded from disk.
 */
export class Sfx {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private noiseBuf!: AudioBuffer;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private droneGain!: GainNode;
  private humOsc: OscillatorNode | null = null;
  private humGain!: GainNode;
  muted = false;
  private volume = 0.7;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // wind bed
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500;
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.05;
    src.connect(this.windFilter).connect(this.windGain).connect(this.master);
    src.start();

    // low drone
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.035;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    lp.connect(this.droneGain).connect(this.master);
    for (const f of [55, 55.35, 82.4]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = f > 80 ? 0.25 : 0.5;
      o.connect(g).connect(lp);
      o.start();
    }

    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    this.humGain.connect(this.master);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  /** Called every frame. */
  update(t: number, storm: number, geigerRate: number, dt: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const gust = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1);
    this.windGain.gain.setTargetAtTime(0.035 + storm * 0.22 + gust * 0.03, now, 0.3);
    this.windFilter.frequency.setTargetAtTime(380 + gust * 420 + storm * 500, now, 0.4);
    this.droneGain.gain.setTargetAtTime(0.03 + storm * 0.02, now, 0.5);
    if (geigerRate > 0 && Math.random() < geigerRate * dt) this.click();
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, freq: number, freqEnd = freq, q = 1, delay = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t0, Math.random() * Math.max(0, 1.9 - dur), dur + 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, freqEnd = freq, delay = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  click() {
    this.noise(0.012, 0.35, 'highpass', 2500, 2500, 0.5);
  }
  shot() {
    this.noise(0.22, 0.9, 'lowpass', 4000, 300, 0.8);
    this.tone(120, 0.18, 'sine', 0.7, 38);
    this.noise(0.05, 0.4, 'highpass', 3000, 2000, 0.6);
  }
  empty() {
    this.tone(900, 0.04, 'square', 0.12, 700);
  }
  swing() {
    this.noise(0.18, 0.35, 'bandpass', 600, 2200, 2.5);
  }
  hit() {
    this.noise(0.08, 0.6, 'lowpass', 1200, 200, 1);
    this.tone(180, 0.08, 'square', 0.15, 90);
  }
  kill() {
    this.noise(0.4, 0.5, 'lowpass', 900, 80, 1);
    this.tone(160, 0.35, 'sawtooth', 0.18, 40);
  }
  hurt() {
    this.tone(110, 0.25, 'square', 0.25, 55);
    this.noise(0.12, 0.4, 'lowpass', 700, 150, 1);
  }
  growl(pitch = 1) {
    this.tone(70 * pitch, 0.5, 'sawtooth', 0.14, 50 * pitch);
    this.noise(0.4, 0.15, 'bandpass', 300 * pitch, 200 * pitch, 3);
  }
  step(water: boolean) {
    if (water) this.noise(0.12, 0.12, 'bandpass', 900, 400, 2);
    else this.noise(0.05, 0.05, 'lowpass', 600, 300, 1);
  }
  pickup() {
    this.tone(660, 0.09, 'triangle', 0.2);
    this.tone(990, 0.14, 'triangle', 0.2, 990, 0.08);
  }
  radio() {
    this.noise(0.35, 0.18, 'bandpass', 1800, 900, 1.5);
    this.tone(1320, 0.05, 'square', 0.06, 1320, 0.32);
    this.tone(1760, 0.05, 'square', 0.06, 1760, 0.4);
  }
  relayOn() {
    const notes = [392, 523, 659, 784, 1046];
    notes.forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.18, f, i * 0.09));
    this.noise(0.9, 0.18, 'bandpass', 2400, 600, 1.2);
  }
  /** Rising hum while a relay or the tower is being worked on. */
  hum(progress: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (progress <= 0) {
      if (this.humOsc) {
        this.humGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        const o = this.humOsc;
        this.humOsc = null;
        o.stop(ctx.currentTime + 0.3);
      }
      return;
    }
    if (!this.humOsc) {
      this.humOsc = ctx.createOscillator();
      this.humOsc.type = 'square';
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      this.humOsc.connect(f).connect(this.humGain);
      this.humOsc.start();
    }
    this.humOsc.frequency.setTargetAtTime(110 + progress * 330, ctx.currentTime, 0.05);
    this.humGain.gain.setTargetAtTime(0.05, ctx.currentTime, 0.05);
  }
  death() {
    this.tone(220, 1.6, 'sawtooth', 0.25, 30);
    this.noise(1.5, 0.3, 'lowpass', 800, 60, 1);
  }
  win() {
    [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, 2.2, 'triangle', 0.14, f, i * 0.14));
  }
  ui() {
    this.tone(1200, 0.04, 'square', 0.06);
  }

  // ------------------------------------------------------------ weapons
  /** The carbine: lighter and snappier than the rifle. */
  shotLight() {
    this.noise(0.12, 0.55, 'lowpass', 5200, 700, 0.8);
    this.tone(210, 0.08, 'square', 0.16, 90);
    this.noise(0.04, 0.3, 'highpass', 3800, 2600, 0.6);
  }
  swap() {
    this.tone(540, 0.05, 'square', 0.07, 420);
    this.noise(0.06, 0.16, 'highpass', 3200, 2200, 1, 0.05);
  }
  eat() {
    this.noise(0.07, 0.22, 'bandpass', 1400, 900, 2);
    this.noise(0.07, 0.2, 'bandpass', 1200, 800, 2, 0.12);
    this.noise(0.07, 0.18, 'bandpass', 1300, 850, 2, 0.24);
  }
  drink() {
    this.tone(300, 0.12, 'sine', 0.15, 500);
    this.tone(340, 0.12, 'sine', 0.12, 600, 0.15);
  }
  toast() {
    this.tone(880, 0.06, 'triangle', 0.08);
    this.tone(1320, 0.1, 'triangle', 0.08, 1320, 0.07);
  }
  page() {
    this.noise(0.05, 0.08, 'bandpass', 3000, 2000, 2);
    this.tone(1500, 0.03, 'square', 0.035);
  }

  // ----------------------------------------------------------- creatures
  chitter() {
    for (let i = 0; i < 3; i++) this.tone(2300 + Math.random() * 700, 0.03, 'square', 0.035, 1700, i * 0.045);
  }
  screech() {
    this.tone(1900, 0.45, 'sawtooth', 0.06, 700);
    this.noise(0.4, 0.08, 'bandpass', 2600, 1300, 4);
  }
  gurgle() {
    this.tone(90, 0.6, 'sine', 0.18, 170);
    this.noise(0.6, 0.1, 'lowpass', 500, 900, 3);
  }
  spit() {
    this.noise(0.22, 0.28, 'bandpass', 900, 300, 2);
    this.tone(260, 0.15, 'triangle', 0.1, 120);
  }
  splash() {
    this.noise(0.35, 0.3, 'lowpass', 1600, 200, 1);
  }
  hiss() {
    this.noise(1.1, 0.22, 'highpass', 3800, 6500, 0.7);
  }
  boom() {
    this.noise(1.3, 1.0, 'lowpass', 1800, 40, 0.7);
    this.tone(70, 0.9, 'sine', 0.85, 25);
  }
  raiderShot() {
    this.noise(0.14, 0.4, 'bandpass', 2300, 500, 1.2);
    this.tone(160, 0.1, 'square', 0.1, 70);
  }
  roar() {
    this.tone(85, 0.95, 'sawtooth', 0.28, 42);
    this.noise(0.9, 0.28, 'bandpass', 420, 180, 2);
  }
  crash() {
    this.noise(0.5, 0.8, 'lowpass', 2600, 100, 1);
    this.tone(60, 0.4, 'square', 0.28, 30);
  }
  stomp() {
    this.tone(55, 0.25, 'sine', 0.45, 35);
    this.noise(0.2, 0.28, 'lowpass', 400, 100, 1);
  }
  clank() {
    this.tone(1300, 0.12, 'triangle', 0.14, 1100);
    this.tone(1760, 0.1, 'triangle', 0.08, 1500);
  }
  whisper() {
    this.noise(0.9, 0.16, 'bandpass', 1700, 3600, 6);
    this.noise(0.7, 0.1, 'bandpass', 900, 1500, 5, 0.15);
  }
  rumble() {
    this.noise(0.8, 0.32, 'lowpass', 220, 90, 1);
    this.tone(45, 0.6, 'sine', 0.28, 35);
  }
  erupt() {
    this.noise(0.5, 0.7, 'lowpass', 1300, 150, 0.8);
    this.tone(110, 0.4, 'sawtooth', 0.22, 50);
  }

  // ------------------------------------------------------- new arms & gear
  /** The Doorknocker: a deep wide blast, then the pump. */
  shotgun() {
    this.noise(0.34, 1.0, 'lowpass', 2600, 160, 0.7);
    this.tone(85, 0.26, 'sine', 0.85, 30);
    this.noise(0.07, 0.45, 'highpass', 2400, 1600, 0.6);
    this.noise(0.06, 0.22, 'bandpass', 1800, 1200, 3, 0.32);
    this.noise(0.06, 0.22, 'bandpass', 1400, 900, 3, 0.44);
  }
  /** The Lancer: a crisp, tight crack. */
  lancerShot() {
    this.noise(0.1, 0.7, 'lowpass', 6500, 900, 0.9);
    this.tone(260, 0.07, 'square', 0.18, 110);
    this.noise(0.03, 0.35, 'highpass', 4800, 3500, 0.7);
  }
  toss() {
    this.noise(0.22, 0.2, 'bandpass', 500, 1600, 2);
  }
  bounce() {
    this.tone(520 + Math.random() * 200, 0.05, 'triangle', 0.1, 380);
  }
  glass() {
    for (let i = 0; i < 4; i++) this.tone(2600 + Math.random() * 1800, 0.08, 'triangle', 0.06, 1800, i * 0.025);
    this.noise(0.12, 0.25, 'highpass', 3500, 5000, 1);
  }
  ignite() {
    this.noise(0.8, 0.45, 'lowpass', 300, 1400, 0.8);
    this.noise(0.6, 0.2, 'bandpass', 900, 400, 1.5, 0.05);
  }
  crackle() {
    this.noise(0.03, 0.08 + Math.random() * 0.06, 'highpass', 2000 + Math.random() * 2000, 1500, 1);
  }
  armorOn() {
    this.tone(320, 0.08, 'square', 0.1, 260);
    this.noise(0.1, 0.25, 'bandpass', 1600, 900, 2, 0.04);
    this.tone(220, 0.12, 'triangle', 0.12, 200, 0.1);
  }
  armorHit() {
    this.tone(900 + Math.random() * 300, 0.09, 'triangle', 0.1, 600);
    this.noise(0.06, 0.2, 'bandpass', 2400, 1400, 2);
  }
  medal() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.12, f, i * 0.07));
  }
  buy() {
    this.tone(700, 0.06, 'square', 0.08, 900);
    this.tone(1050, 0.12, 'triangle', 0.12, 1400, 0.06);
  }
  deny() {
    this.tone(220, 0.12, 'square', 0.1, 180);
  }
}
