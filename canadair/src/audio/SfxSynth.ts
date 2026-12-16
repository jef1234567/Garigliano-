import { tuning } from '../config/tuning';

// Effets sonores générés par le code avec Web Audio : aucun fichier, aucun problème de licence.
// Le contexte audio est créé au premier toucher (bouton « Jouer »), obligatoire sur iPhone.
// Tout est tolérant : sans audio disponible, les fonctions ne font rien.

type NavigatorWithAudioSession = Navigator & { audioSession?: { type: string } };
type Voice = { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode };

export class SfxSynth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private engine: Voice | null = null;
  private scoopGain: GainNode | null = null;
  private scoopSource: AudioBufferSourceNode | null = null;
  private lastHissMs = 0;
  private muted = false;

  /** À appeler depuis un geste de l'utilisateur. */
  unlock(): void {
    try {
      const nav = navigator as NavigatorWithAudioSession;
      // Safari : jouer même si le bouton « silencieux » est activé.
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch {
      // Sans conséquence.
    }
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = tuning.audio.master;
      this.master.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume().catch(() => undefined);
  }

  /** Coupe ou rétablit tous les sons (pause, réglage). */
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : tuning.audio.master, this.ctx.currentTime, 0.05);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  private get ready(): { ctx: AudioContext; master: GainNode; noise: AudioBuffer } | null {
    return this.ctx && this.master && this.noise ? { ctx: this.ctx, master: this.master, noise: this.noise } : null;
  }

  private noiseSource(loop = false): AudioBufferSourceNode | null {
    const r = this.ready;
    if (!r) return null;
    const src = r.ctx.createBufferSource();
    src.buffer = r.noise;
    src.loop = loop;
    return src;
  }

  private envelope(peak: number, attackS: number, releaseS: number): GainNode | null {
    const r = this.ready;
    if (!r) return null;
    const g = r.ctx.createGain();
    const now = r.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), now + attackS);
    g.gain.exponentialRampToValueAtTime(0.0001, now + attackS + releaseS);
    return g;
  }

  private tone(freq: number, startS: number, durS: number, peak: number, type: OscillatorType = 'sine'): void {
    const r = this.ready;
    if (!r) return;
    const osc = r.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = r.ctx.createGain();
    const t0 = r.ctx.currentTime + startS;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durS);
    osc.connect(g).connect(r.master);
    osc.start(t0);
    osc.stop(t0 + durS + 0.05);
  }

  private burst(filterType: BiquadFilterType, freq: number, peak: number, attackS: number, releaseS: number, delayS = 0): void {
    const r = this.ready;
    const src = this.noiseSource();
    const g = this.envelope(peak, attackS, releaseS);
    if (!r || !src || !g) return;
    const filter = r.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    src.connect(filter).connect(g).connect(r.master);
    const t0 = r.ctx.currentTime + delayS;
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + attackS + releaseS + 0.1);
  }

  startEngine(): void {
    const r = this.ready;
    if (!r || this.engine) return;
    const filter = r.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const gain = r.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, r.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(tuning.audio.engine, r.ctx.currentTime + 0.8);
    // Deux oscillateurs légèrement désaccordés : ronronnement des moteurs à pistons.
    const osc = [0, 1].map((k) => {
      const o = r.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = tuning.audio.engineBaseHz * (1 + k * 0.012);
      o.connect(filter);
      o.start();
      return o;
    });
    filter.connect(gain).connect(r.master);
    this.engine = { osc, gain, filter };
  }

  /** `speedRatio` : vitesse / croisière ; `load` : charge de 0 à 1. */
  updateEngine(speedRatio: number, load: number): void {
    const r = this.ready;
    if (!r || !this.engine) return;
    const a = tuning.audio;
    const freq = a.engineBaseHz + a.engineSpeedHz * (speedRatio - 1) - a.engineLoadDropHz * load;
    this.engine.osc.forEach((o, k) => o.frequency.setTargetAtTime(Math.max(30, freq) * (1 + k * 0.012), r.ctx.currentTime, 0.2));
    this.engine.filter.frequency.setTargetAtTime(400 + 250 * speedRatio, r.ctx.currentTime, 0.2);
  }

  stopEngine(): void {
    const r = this.ready;
    if (!r || !this.engine) return;
    this.engine.gain.gain.setTargetAtTime(0.0001, r.ctx.currentTime, 0.15);
    this.engine.osc.forEach((o) => o.stop(r.ctx.currentTime + 0.6));
    this.engine = null;
    this.setScooping(false);
  }

  setScooping(on: boolean): void {
    const r = this.ready;
    if (!r) return;
    if (on && !this.scoopSource) {
      const src = this.noiseSource(true);
      if (!src) return;
      const filter = r.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.7;
      const g = r.ctx.createGain();
      g.gain.setValueAtTime(0.0001, r.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(tuning.audio.scoop, r.ctx.currentTime + 0.15);
      src.connect(filter).connect(g).connect(r.master);
      src.start();
      this.scoopSource = src;
      this.scoopGain = g;
    } else if (!on && this.scoopSource && this.scoopGain) {
      this.scoopGain.gain.setTargetAtTime(0.0001, r.ctx.currentTime, 0.08);
      this.scoopSource.stop(r.ctx.currentTime + 0.4);
      this.scoopSource = null;
      this.scoopGain = null;
    }
  }

  /** Largage : grand souffle qui descend pendant l'écoulement. */
  drop(durationS: number): void {
    const r = this.ready;
    const src = this.noiseSource(true);
    const g = this.envelope(tuning.audio.drop, 0.05, durationS + 0.4);
    if (!r || !src || !g) return;
    const filter = r.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2500, r.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(300, r.ctx.currentTime + durationS + 0.4);
    src.connect(filter).connect(g).connect(r.master);
    src.start();
    src.stop(r.ctx.currentTime + durationS + 0.6);
  }

  /** Crépitement : petits claquements aléatoires, plus nombreux quand le feu visible est fort. */
  crackle(dtS: number, visibleHeat: number): void {
    if (!this.ready) return;
    const rate = (tuning.audio.crackleRate * visibleHeat) / 30;
    let count = Math.floor(rate * dtS);
    if (Math.random() < rate * dtS - count) count++;
    for (let k = 0; k < count; k++) this.burst('highpass', 1500 + Math.random() * 2500, tuning.audio.crackle * (0.3 + Math.random() * 0.7), 0.002, 0.03 + Math.random() * 0.05);
  }

  hiss(nowMs: number): void {
    if (nowMs - this.lastHissMs < tuning.audio.hissMinGapMs) return;
    this.lastHissMs = nowMs;
    this.burst('highpass', 4000, tuning.audio.hiss, 0.02, 0.5);
  }

  thump(): void {
    const r = this.ready;
    if (!r) return;
    const osc = r.ctx.createOscillator();
    osc.frequency.setValueAtTime(140, r.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(50, r.ctx.currentTime + 0.25);
    const g = this.envelope(tuning.audio.effects * 1.5, 0.005, 0.3);
    if (!g) return;
    osc.connect(g).connect(r.master);
    osc.start();
    osc.stop(r.ctx.currentTime + 0.35);
    this.burst('lowpass', 900, tuning.audio.effects, 0.005, 0.2);
  }

  full(): void {
    this.tone(784, 0, 0.35, tuning.audio.effects);
    this.tone(1175, 0.12, 0.5, tuning.audio.effects);
  }

  warning(): void {
    this.tone(880, 0, 0.12, tuning.audio.effects * 0.7, 'square');
    this.tone(880, 0.18, 0.12, tuning.audio.effects * 0.7, 'square');
  }

  click(): void {
    this.tone(660, 0, 0.08, tuning.audio.effects * 0.6, 'triangle');
  }

  win(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.14, 0.4, tuning.audio.effects, 'triangle'));
    for (let k = 0; k < 40; k++) this.burst('bandpass', 1200 + Math.random() * 1500, tuning.audio.effects * 0.5, 0.003, 0.06, 0.6 + Math.random() * 1.8);
  }

  retry(): void {
    this.tone(523, 0, 0.3, tuning.audio.effects * 0.8, 'triangle');
    this.tone(392, 0.2, 0.45, tuning.audio.effects * 0.8, 'triangle');
  }

  star(index: number): void {
    this.tone(880 * Math.pow(1.26, index), 0, 0.3, tuning.audio.effects, 'triangle');
  }
}

/** Synthétiseur partagé par toute l'application. */
export const sfx = new SfxSynth();
