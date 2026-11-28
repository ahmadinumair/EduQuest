class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.5;
  private lastStepTime = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.15,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const vol = gainPeak * this.volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick() {
    this.playTone(540, 0.07, 'triangle', 0.12);
  }

  public playJump() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.16);
    gain.gain.setValueAtTime(0.12 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playStep(running: boolean) {
    const nowMs = performance.now();
    const interval = running ? 240 : 380;
    if (nowMs - this.lastStepTime < interval) return;
    this.lastStepTime = nowMs;
    this.playTone(running ? 145 : 115, 0.05, 'triangle', 0.05);
  }

  public playCrystal() {
    this.playTone(659.25, 0.16, 'sine', 0.14, 0);
    this.playTone(880, 0.22, 'sine', 0.14, 0.08);
    this.playTone(1174.66, 0.3, 'triangle', 0.12, 0.16);
  }

  public playSuccess() {
    this.playTone(523.25, 0.16, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.16, 0.1);
    this.playTone(783.99, 0.2, 'triangle', 0.18, 0.2);
    this.playTone(1046.5, 0.38, 'sine', 0.2, 0.3);
  }

  public playHintTap() {
    this.playTone(290, 0.14, 'triangle', 0.12, 0);
    this.playTone(240, 0.18, 'triangle', 0.1, 0.08);
  }

  private rainGain: GainNode | null = null;
  private rainStarted = false;

  public setRainIntensity(intensity: number) {
    if (this.muted || intensity <= 0.03) {
      if (this.rainGain && this.ctx) {
        this.rainGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      }
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    if (!this.rainStarted) {
      this.rainStarted = true;
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.65;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
      this.rainGain = gain;
    }

    if (this.rainGain) {
      const targetGain = Math.max(0.0001, intensity * 0.065 * this.volume);
      this.rainGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.35);
    }
  }

  public playUnlock() {
    this.playTone(440, 0.2, 'sine', 0.15, 0);
    this.playTone(554.37, 0.2, 'sine', 0.15, 0.12);
    this.playTone(659.25, 0.22, 'sine', 0.16, 0.24);
    this.playTone(880, 0.45, 'triangle', 0.18, 0.36);
  }
}

export const soundEngine = new SoundEngine();
