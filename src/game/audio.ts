export type SfxKey =
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'empty'
  | 'reload'
  | 'punch'
  | 'hit'
  | 'crash_small'
  | 'crash_big'
  | 'explosion'
  | 'ricochet'
  | 'step'
  | 'door'
  | 'pickup'
  | 'cash'
  | 'ui'
  | 'scream';

const SFX_FILES: Record<SfxKey, string[]> = {
  pistol: ['/sfx/pistol.ogg', '/sfx/pistol_2.ogg'],
  smg: ['/sfx/smg.ogg'],
  shotgun: ['/sfx/shotgun.ogg'],
  empty: ['/sfx/empty.ogg'],
  reload: ['/sfx/reload.ogg'],
  punch: ['/sfx/punch.ogg', '/sfx/punch_2.ogg'],
  hit: ['/sfx/hit.ogg', '/sfx/hit_2.ogg'],
  crash_small: ['/sfx/crash_small.ogg', '/sfx/crash_small_2.ogg'],
  crash_big: ['/sfx/crash_big.ogg'],
  explosion: ['/sfx/explosion.ogg'],
  ricochet: ['/sfx/ricochet.ogg', '/sfx/ricochet_2.ogg'],
  step: ['/sfx/step.ogg', '/sfx/step_2.ogg', '/sfx/step_3.ogg'],
  door: ['/sfx/door.ogg'],
  pickup: ['/sfx/pickup.ogg'],
  cash: ['/sfx/cash.ogg'],
  ui: ['/sfx/ui.ogg'],
  scream: ['/sfx/scream.ogg', '/sfx/scream_2.ogg'],
};

const RADIO_STATIONS = [
  'Radio Spaccanapoli 98.4',
  'Onda Golfo FM 102.1',
  'Radio Caserta Notte 94.7',
];

export class GmmAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loadingStarted = false;
  private muted = false;

  // Continuous synthesized channels (engine, Italian two-tone siren, horn, radio)
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenTimer = 0;

  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  private radioOn = false;
  private radioIdx = 0;
  private radioBeatTimer = 0;
  private radioStep = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.65;
        this.masterGain.connect(this.ctx.destination);
        this.initContinuousChannels();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      this.preloadSamples();
    }
  }

  private initContinuousChannels(): void {
    if (!this.ctx || !this.masterGain) return;

    // Engine channel
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    // Italian two-tone police siren (Polizia / Carabinieri alternating 466 Hz / 622 Hz)
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 466;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    // Dual-tone Italian car horn
    this.hornOsc1 = this.ctx.createOscillator();
    this.hornOsc2 = this.ctx.createOscillator();
    this.hornOsc1.type = 'sawtooth';
    this.hornOsc2.type = 'sawtooth';
    this.hornOsc1.frequency.value = 415;
    this.hornOsc2.frequency.value = 523;
    const hornFilter = this.ctx.createBiquadFilter();
    hornFilter.type = 'lowpass';
    hornFilter.frequency.value = 1400;
    this.hornGain = this.ctx.createGain();
    this.hornGain.gain.value = 0;
    this.hornOsc1.connect(hornFilter);
    this.hornOsc2.connect(hornFilter);
    hornFilter.connect(this.hornGain);
    this.hornGain.connect(this.masterGain);
    this.hornOsc1.start();
    this.hornOsc2.start();
  }

  private async preloadSamples(): Promise<void> {
    if (!this.ctx) return;
    const urls = Object.values(SFX_FILES).flat();
    await Promise.allSettled(
      urls.map(async (url) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const ab = await res.arrayBuffer();
          if (!this.ctx) return;
          const decoded = await this.ctx.decodeAudioData(ab);
          this.buffers.set(url, decoded);
        } catch {
          // Graceful fallback to procedural synth if decode fails
        }
      }),
    );
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  public toggleRadio(): { on: boolean; station: string } {
    if (!this.radioOn) {
      this.radioOn = true;
    } else {
      this.radioIdx = (this.radioIdx + 1) % (RADIO_STATIONS.length + 1);
      if (this.radioIdx === RADIO_STATIONS.length) {
        this.radioOn = false;
        this.radioIdx = 0;
      }
    }
    this.play('ui', 0.45, 1.15);
    return { on: this.radioOn, station: RADIO_STATIONS[this.radioIdx] };
  }

  public getRadioState(): { on: boolean; station: string } {
    return { on: this.radioOn, station: RADIO_STATIONS[this.radioIdx] };
  }

  public play(key: SfxKey, volume = 0.7, pitch = 1): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const list = SFX_FILES[key];
    const url = list[Math.floor(Math.random() * list.length)];
    const buf = this.buffers.get(url);

    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = pitch * (0.94 + Math.random() * 0.12);
      const gain = this.ctx.createGain();
      gain.gain.value = Math.min(1, volume);
      src.connect(gain);
      gain.connect(this.masterGain);
      src.start();
      return;
    }

    // Lightweight procedural fallback if sample hasn't decoded yet
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = key === 'explosion' || key === 'shotgun' ? 'sawtooth' : 'triangle';
    const baseFreq =
      key === 'cash' || key === 'pickup'
        ? 680
        : key === 'ui'
          ? 520
          : key === 'explosion'
            ? 85
            : 180;
    osc.frequency.setValueAtTime(baseFreq * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, baseFreq * 0.35), now + 0.14);
    g.gain.setValueAtTime(volume * 0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public updateContinuous(
    dt: number,
    active: boolean,
    inCar: boolean,
    speedRatio: number,
    isVespa: boolean,
    hornHeld: boolean,
    sirenIntensity: number,
  ): void {
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.engineOsc || !this.engineFilter) return;
    const now = this.ctx.currentTime;

    if (!active || this.muted || this.ctx.state !== 'running') {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.03);
      return;
    }

    // Engine RPM (Vespa has higher buzzing 2-stroke pitch!)
    if (inCar) {
      const baseHz = isVespa ? 92 : 44;
      const spanHz = isVespa ? 150 : 105;
      const targetFreq = baseHz + Math.min(1, Math.abs(speedRatio)) * spanHz;
      this.engineOsc.type = isVespa ? 'square' : 'sawtooth';
      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(isVespa ? 520 : 260 + speedRatio * 340, now, 0.06);
      this.engineGain.gain.setTargetAtTime(isVespa ? 0.055 : 0.09, now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    // Horn
    if (this.hornGain && this.hornOsc1 && this.hornOsc2) {
      const wantHorn = inCar && hornHeld;
      this.hornOsc1.frequency.setTargetAtTime(isVespa ? 580 : 415, now, 0.02);
      this.hornOsc2.frequency.setTargetAtTime(isVespa ? 740 : 523, now, 0.02);
      this.hornGain.gain.setTargetAtTime(wantHorn ? 0.11 : 0, now, 0.02);
    }

    // Italian two-tone siren (bi-tu bi-tu)
    if (this.sirenGain && this.sirenOsc) {
      if (sirenIntensity > 0.02) {
        this.sirenTimer += dt;
        const tone = Math.floor(this.sirenTimer * 2.2) % 2 === 0 ? 466 : 622;
        this.sirenOsc.frequency.setTargetAtTime(tone, now, 0.015);
        this.sirenGain.gain.setTargetAtTime(Math.min(0.11, sirenIntensity * 0.11), now, 0.06);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    // Subtle procedural Radio Napoli Mediterranean chord pulse when driving with radio on
    if (inCar && this.radioOn) {
      this.radioBeatTimer -= dt;
      if (this.radioBeatTimer <= 0) {
        this.radioBeatTimer = 0.42;
        this.playRadioNote(this.radioStep++);
      }
    }
  }

  private playRadioNote(step: number): void {
    if (!this.ctx || !this.masterGain) return;
    // Warm Neapolitan minor-key synth groove (D minor / A7 / G minor / C)
    const chords = [
      [146.83, 220.0, 261.63],
      [130.81, 196.0, 246.94],
      [116.54, 174.61, 220.0],
      [110.0, 164.81, 220.0],
    ];
    const chord = chords[Math.floor(step / 4) % chords.length];
    const freq = chord[step % chord.length] * (step % 2 === 0 ? 1 : 2);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = this.radioIdx === 1 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.sirenOsc?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
