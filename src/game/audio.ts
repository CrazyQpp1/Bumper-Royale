class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (this.humGain && this.ctx) {
      this.humGain.gain.setTargetAtTime(next ? 0 : 0.015, this.ctx.currentTime, 0.06);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (this.unlocked) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.initHumLoop(this.ctx);
      this.unlocked = true;
    } catch {
      // Ignore audio failures in restricted environments
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private initHumLoop(ctx: AudioContext): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 64;
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    gain.gain.value = 0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.humOsc = osc;
    this.humGain = gain;
  }

  updateMotorHum(speedRatio: number, isBoosting: boolean, active: boolean): void {
    if (!this.ctx || !this.humOsc || !this.humGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.humGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const targetFreq = 58 + speedRatio * 95 + (isBoosting ? 55 : 0);
    const targetGain = 0.012 + speedRatio * 0.025 + (isBoosting ? 0.018 : 0);
    this.humOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
    this.humGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  playBump(intensity: number, isWall = false): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));
    const jitter = 0.92 + Math.random() * 0.16;

    // Rubber bumper low thud
    const thudOsc = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thudOsc.type = 'sine';
    const startFreq = (isWall ? 125 : 155) * jitter;
    thudOsc.frequency.setValueAtTime(startFreq, now);
    thudOsc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    thudGain.gain.setValueAtTime(0.24 * clamped, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thudOsc.connect(thudGain);
    thudGain.connect(this.ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.2);

    // Electric spark crackle burst
    if (this.noiseBuffer && clamped > 0.22) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime((isWall ? 1800 : 2800) * jitter, now);
      bandpass.Q.value = 1.8;

      const sparkGain = this.ctx.createGain();
      sparkGain.gain.setValueAtTime(0.14 * clamped, now);
      sparkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16 + clamped * 0.12);

      noise.connect(bandpass);
      bandpass.connect(sparkGain);
      sparkGain.connect(this.ctx.destination);
      noise.start(now);
      noise.stop(now + 0.3);
    }
  }

  playBoost(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.2);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playKO(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  playMatchEnd(won: boolean): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const seq = won ? [392, 523.25, 659.25, 783.99] : [330, 293.66, 261.63, 196];
    seq.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = won ? 'triangle' : 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = won ? 2200 : 800;
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  dispose(): void {
    try {
      this.humOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.humOsc = null;
    this.humGain = null;
    this.unlocked = false;
  }
}

export const soundEngine = new SoundEngine();
