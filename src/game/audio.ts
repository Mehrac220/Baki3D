export class BakuAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private hornGain: GainNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private muted = false;
  private initialized = false;
  private hornActive = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.36;
      this.masterGain.connect(this.ctx.destination);

      // Engine: classic 4-cylinder Lada rumble
      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 260;
      this.engFilter.Q.value = 2.2;

      this.engGain = this.ctx.createGain();
      this.engGain.gain.value = 0.0;

      this.engOsc1 = this.ctx.createOscillator();
      this.engOsc1.type = 'sawtooth';
      this.engOsc1.frequency.value = 54;

      this.engOsc2 = this.ctx.createOscillator();
      this.engOsc2.type = 'triangle';
      this.engOsc2.frequency.value = 108;

      this.engOsc1.connect(this.engFilter);
      this.engOsc2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.masterGain);
      this.engOsc1.start();
      this.engOsc2.start();

      // Tire screech noise loop
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1150;
      this.screechFilter.Q.value = 4.6;

      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;

      noiseSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      noiseSrc.start();

      // Dual-tone classic VAZ horn
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0;
      const hornFilter = this.ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.frequency.value = 1400;

      this.hornOsc1 = this.ctx.createOscillator();
      this.hornOsc1.type = 'sawtooth';
      this.hornOsc1.frequency.value = 392; // G4
      this.hornOsc2 = this.ctx.createOscillator();
      this.hornOsc2.type = 'sawtooth';
      this.hornOsc2.frequency.value = 493.88; // B4

      this.hornOsc1.connect(hornFilter);
      this.hornOsc2.connect(hornFilter);
      hornFilter.connect(this.hornGain);
      this.hornGain.connect(this.masterGain);
      this.hornOsc1.start();
      this.hornOsc2.start();

      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(rpmNorm: number, throttleOn: boolean, slipNorm: number, active: boolean): void {
    if (!this.initialized || !this.ctx || !this.engOsc1 || !this.engOsc2 || !this.engFilter || !this.engGain || !this.screechGain || !this.screechFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.engGain.gain.setTargetAtTime(0.03, now, 0.12);
      this.engOsc1.frequency.setTargetAtTime(48, now, 0.15);
      this.engOsc2.frequency.setTargetAtTime(96, now, 0.15);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const baseFreq = 46 + rpmNorm * 116;
    this.engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engOsc2.frequency.setTargetAtTime(baseFreq * 2.02, now, 0.05);
    this.engFilter.frequency.setTargetAtTime(throttleOn ? 240 + rpmNorm * 680 : 180 + rpmNorm * 320, now, 0.06);
    this.engGain.gain.setTargetAtTime(throttleOn ? 0.16 + rpmNorm * 0.14 : 0.08 + rpmNorm * 0.04, now, 0.06);

    const screechAmt = Math.min(1, Math.max(0, slipNorm)) * 0.18;
    this.screechFilter.frequency.setTargetAtTime(960 + slipNorm * 420, now, 0.05);
    this.screechGain.gain.setTargetAtTime(screechAmt, now, 0.04);
  }

  public setHorn(on: boolean): void {
    if (this.hornActive === on) return;
    this.hornActive = on;
    if (!this.initialized || !this.ctx || !this.hornGain) return;
    this.hornGain.gain.setTargetAtTime(on ? 0.22 : 0, this.ctx.currentTime, 0.025);
  }

  public playBump(strength: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const now = this.ctx.currentTime;
      const vol = Math.min(0.45, Math.max(0.08, strength * 0.3));
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {
      // Ignore transient audio errors
    }
  }

  public dispose(): void {
    this.setHorn(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
