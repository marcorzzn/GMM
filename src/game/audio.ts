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
  | 'scream'
  | 'glass'
  | 'bodyfall'
  | 'v_cops'
  | 'v_watch'
  | 'v_mycar'
  | 'v_pursuit'
  | 'v_shots'
  | 'v_freeze'
  | 'v_help'
  | 'v_grunt';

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
  step: ['/sfx/step.ogg', '/sfx/step_2.ogg', '/sfx/step_3.ogg', '/sfx/step_4.ogg'],
  door: ['/sfx/door.ogg'],
  pickup: ['/sfx/pickup.ogg'],
  cash: ['/sfx/cash.ogg'],
  ui: ['/sfx/ui.ogg'],
  scream: ['/sfx/scream.ogg', '/sfx/scream_2.ogg', '/sfx/scream_3.ogg'],
  glass: ['/sfx/glass.ogg'],
  bodyfall: ['/sfx/bodyfall.ogg'],
  v_cops: ['/sfx/v_cops.ogg'],
  v_watch: ['/sfx/v_watch.ogg', '/sfx/v_watch_2.ogg'],
  v_mycar: ['/sfx/v_mycar.ogg', '/sfx/v_mycar_2.ogg'],
  v_pursuit: ['/sfx/v_pursuit.ogg', '/sfx/v_pullover.ogg'],
  v_shots: ['/sfx/v_shots.ogg'],
  v_freeze: ['/sfx/v_freeze.ogg', '/sfx/v_hands.ogg'],
  v_help: ['/sfx/v_help.ogg', '/sfx/v_help_2.ogg'],
  v_grunt: ['/sfx/v_grunt.ogg', '/sfx/v_grunt_2.ogg', '/sfx/v_grunt_3.ogg'],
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

  // Multi-harmonic engine (primary + sub-octave + gear shift + tire screech)
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private screechNode: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  // Continuous environmental soundscape (Mediterranean sea surf + city murmur + rain patter)
  private seaGain: GainNode | null = null;
  private seaFilter: BiquadFilterNode | null = null;
  private cityGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private ambientPhase = 0;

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
        this.masterGain.gain.value = this.muted ? 0 : 0.7;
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

  private createNoiseBuffer(seconds = 3): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Pink-ish noise weighting for natural ocean, urban bed, and rain
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.09) * 0.6;
    }
    return buf;
  }

  private initContinuousChannels(): void {
    if (!this.ctx || !this.masterGain) return;

    // 1) Multi-harmonic realistic engine channel
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 52;
    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 26;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;
    this.engineFilter.Q.value = 2.1;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // 2) Spatial Ambient Noise Beds (Sea Surf + Naples City Murmur + Rain + Tire Screech)
    const noiseBuf = this.createNoiseBuffer(4);
    if (noiseBuf) {
      // Sea waves
      const seaSrc = this.ctx.createBufferSource();
      seaSrc.buffer = noiseBuf;
      seaSrc.loop = true;
      this.seaFilter = this.ctx.createBiquadFilter();
      this.seaFilter.type = 'lowpass';
      this.seaFilter.frequency.value = 340;
      this.seaGain = this.ctx.createGain();
      this.seaGain.gain.value = 0;
      seaSrc.connect(this.seaFilter);
      this.seaFilter.connect(this.seaGain);
      this.seaGain.connect(this.masterGain);
      seaSrc.start();

      // City urban murmur
      const citySrc = this.ctx.createBufferSource();
      citySrc.buffer = noiseBuf;
      citySrc.loop = true;
      const cityFilter = this.ctx.createBiquadFilter();
      cityFilter.type = 'bandpass';
      cityFilter.frequency.value = 180;
      cityFilter.Q.value = 0.8;
      this.cityGain = this.ctx.createGain();
      this.cityGain.gain.value = 0;
      citySrc.connect(cityFilter);
      cityFilter.connect(this.cityGain);
      this.cityGain.connect(this.masterGain);
      citySrc.start();

      // Rain patter
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 950;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Tire drift screech
      this.screechNode = this.ctx.createBufferSource();
      this.screechNode.buffer = noiseBuf;
      this.screechNode.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1850;
      this.screechFilter.Q.value = 7.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      this.screechNode.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      this.screechNode.start();
    }

    // 3) Italian two-tone police siren (Polizia / Carabinieri alternating 466 Hz / 622 Hz)
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 466;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    // 4) Dual-tone Italian car horn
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
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.03);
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
    env?: {
      seaProximity?: number; // 0..1 near Lungomare/Golfo/Isole
      rainIntensity?: number; // 0..1
      driftSlip?: number; // 0..1 tire screech intensity
      isBus?: boolean;
      isSport?: boolean;
    },
  ): void {
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.engineOsc || !this.engineFilter) return;
    const now = this.ctx.currentTime;

    if (!active || this.muted || this.ctx.state !== 'running') {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.03);
      this.seaGain?.gain.setTargetAtTime(0, now, 0.1);
      this.cityGain?.gain.setTargetAtTime(0, now, 0.1);
      this.rainGain?.gain.setTargetAtTime(0, now, 0.1);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // Spatial ambient beds (Mediterranean Sea Surf + Urban City Bed + Rain)
    this.ambientPhase += dt;
    const seaProx = Math.max(0, Math.min(1, env?.seaProximity ?? 0.35));
    const waveSwell = 0.65 + 0.35 * Math.sin(this.ambientPhase * 0.55);
    if (this.seaGain && this.seaFilter) {
      this.seaGain.gain.setTargetAtTime(seaProx * 0.08 * waveSwell, now, 0.15);
      this.seaFilter.frequency.setTargetAtTime(240 + waveSwell * 220, now, 0.15);
    }
    if (this.cityGain) {
      this.cityGain.gain.setTargetAtTime(0.038 * (1 - seaProx * 0.35), now, 0.2);
    }
    if (this.rainGain) {
      const rain = Math.max(0, Math.min(1, env?.rainIntensity ?? 0));
      this.rainGain.gain.setTargetAtTime(rain * 0.09, now, 0.15);
    }

    // Engine RPM with realistic multi-gear step modulation!
    if (inCar) {
      const clampedSpd = Math.min(1, Math.abs(speedRatio));
      // Simulate 4-speed gearbox sawtooth RPM curve
      const gearFrac = isVespa ? clampedSpd : (clampedSpd * 3.6) % 1;
      const baseHz = isVespa ? 92 : env?.isBus ? 34 : env?.isSport ? 56 : 44;
      const spanHz = isVespa ? 155 : env?.isBus ? 58 : env?.isSport ? 148 : 98;
      const targetFreq = baseHz + (clampedSpd * 0.45 + gearFrac * 0.55) * spanHz;
      this.engineOsc.type = isVespa ? 'square' : 'sawtooth';
      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.055);
      this.engineSubOsc?.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.055);
      this.engineFilter.frequency.setTargetAtTime(
        isVespa ? 540 : (env?.isSport ? 360 : 240) + clampedSpd * 420,
        now,
        0.055,
      );
      this.engineGain.gain.setTargetAtTime(isVespa ? 0.055 : env?.isSport ? 0.105 : 0.085, now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    }

    // Tire screech on handbrake drift / sharp high-speed turn
    if (this.screechGain && this.screechFilter) {
      const slip = inCar ? Math.max(0, Math.min(1, env?.driftSlip ?? 0)) : 0;
      this.screechGain.gain.setTargetAtTime(slip * 0.085, now, 0.04);
      this.screechFilter.frequency.setTargetAtTime(1600 + slip * 500, now, 0.05);
    }

    // Horn
    if (this.hornGain && this.hornOsc1 && this.hornOsc2) {
      const wantHorn = inCar && hornHeld;
      this.hornOsc1.frequency.setTargetAtTime(isVespa ? 580 : env?.isBus ? 260 : 415, now, 0.02);
      this.hornOsc2.frequency.setTargetAtTime(isVespa ? 740 : env?.isBus ? 328 : 523, now, 0.02);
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

    // Subtle procedural Radio Napoli Mediterranean groove when driving with radio on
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
    g.gain.setValueAtTime(0.042, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.screechNode?.stop();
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
