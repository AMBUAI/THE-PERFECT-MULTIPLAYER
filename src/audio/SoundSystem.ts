/**
 * Procedural Web Audio API Sound System
 * Zero 404 dependencies - all sounds generated via synthesis
 * Supports StereoPanner directional spatial audio, surface-aware footsteps,
 * suppressed fire signatures, flashbang ringing, glass shatter, door hydraulics,
 * tactical ambience bed, and UI feedback.
 */

export type FootstepSurface = 'concrete' | 'wood' | 'metal' | 'grass' | 'snow';

class SoundSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceNodes: { osc1: OscillatorNode; osc2: OscillatorNode; gain: GainNode } | null = null;
  private isMuted: boolean = false;
  private masterVolume: number = 0.8;
  private sfxVolume: number = 0.9;
  private musicVolume: number = 0.35;

  constructor() {
    if (typeof window !== 'undefined' && window.localStorage) {
      const mVol = parseInt(localStorage.getItem('tpm_master_vol') || '80', 10);
      const sVol = parseInt(localStorage.getItem('tpm_sfx_vol') || '90', 10);
      const muVol = parseInt(localStorage.getItem('tpm_music_vol') || '35', 10);
      const muted = localStorage.getItem('tpm_muted') === 'true';
      if (!Number.isNaN(mVol)) this.masterVolume = Math.max(0, Math.min(1, mVol / 100));
      if (!Number.isNaN(sVol)) this.sfxVolume = Math.max(0, Math.min(1, sVol / 100));
      if (!Number.isNaN(muVol)) this.musicVolume = Math.max(0, Math.min(1, muVol / 100));
      this.isMuted = muted;
    }
  }

  private initCtx() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.masterVolume, this.ctx.currentTime);
      this.sfxGain.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);
      this.musicGain.gain.setValueAtTime(this.musicVolume * 0.25, this.ctx.currentTime);

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
    }
  }

  public setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);
    }
  }

  public setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setValueAtTime(this.musicVolume * 0.25, this.ctx.currentTime);
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.masterVolume, this.ctx.currentTime);
    }
  }

  public startAmbience() {
    this.initCtx();
    if (!this.ctx || !this.musicGain || this.ambienceNodes) return;
    const t = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, t);

    const bedGain = this.ctx.createGain();
    bedGain.gain.setValueAtTime(0.08, t);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(55, t); // Low A1 drone

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(82.41, t); // E2 fifth

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(this.musicGain);

    osc1.start(t);
    osc2.start(t);
    this.ambienceNodes = { osc1, osc2, gain: bedGain };
  }

  public stopAmbience() {
    if (!this.ambienceNodes) return;
    try {
      this.ambienceNodes.osc1.stop();
      this.ambienceNodes.osc2.stop();
      this.ambienceNodes.osc1.disconnect();
      this.ambienceNodes.osc2.disconnect();
      this.ambienceNodes.gain.disconnect();
    } catch {
      // Ignore already stopped oscillators
    }
    this.ambienceNodes = null;
  }

  private computeSpatialParams(
    listenerPos: { x: number; y: number; z: number },
    listenerYaw: number,
    sourcePos: { x: number; y: number; z: number },
    maxDist: number = 65
  ): { pan: number; atten: number } {
    const dx = sourcePos.x - listenerPos.x;
    const dy = sourcePos.y - listenerPos.y;
    const dz = sourcePos.z - listenerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= 0.5) return { pan: 0, atten: 1.0 };
    if (dist >= maxDist) return { pan: 0, atten: 0 };

    // Three.js camera right vector for YXZ Euler yaw: (cos(yaw), 0, -sin(yaw))
    const rightX = Math.cos(listenerYaw);
    const rightZ = -Math.sin(listenerYaw);
    const horizDist = Math.hypot(dx, dz) || 1;
    const pan = Math.max(-1, Math.min(1, ((dx * rightX + dz * rightZ) / horizDist) * 0.92));

    const norm = dist / maxDist;
    const atten = Math.max(0.03, Math.pow(1 - norm, 1.8));
    return { pan, atten };
  }

  private createDestinationNode(
    pan: number = 0,
    atten: number = 1.0,
    occluded: boolean = false
  ): AudioNode | null {
    if (!this.ctx || !this.sfxGain) return null;
    if (!occluded && Math.abs(pan) < 0.02 && Math.abs(atten - 1.0) < 0.02) {
      return this.sfxGain;
    }
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    const effectiveAtten = occluded ? atten * 0.55 : atten;
    g.gain.setValueAtTime(Math.max(0, Math.min(1.5, effectiveAtten)), now);

    let tail: AudioNode = g;
    let lpf: BiquadFilterNode | null = null;
    if (occluded) {
      lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(620, now);
      lpf.Q.setValueAtTime(0.7, now);
      g.connect(lpf);
      tail = lpf;
    }

    let panner: StereoPannerNode | null = null;
    if (typeof this.ctx.createStereoPanner === 'function') {
      panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
      tail.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      tail.connect(this.sfxGain);
    }

    setTimeout(() => {
      try {
        g.disconnect();
        lpf?.disconnect();
        panner?.disconnect();
      } catch {
        // Ignore already disconnected audio nodes
      }
    }, 1200);

    return g;
  }

  public playGunshot(category: string, isSuppressed: boolean = false) {
    this.playGunshotInternal(category, isSuppressed, 0, 1.0, false);
  }

  public playSpatialGunshot(
    category: string,
    listenerPos: { x: number; y: number; z: number },
    listenerYaw: number,
    sourcePos: { x: number; y: number; z: number },
    isSuppressed: boolean = false,
    occluded: boolean = false
  ) {
    const maxRange = isSuppressed ? 38 : 75;
    const { pan, atten } = this.computeSpatialParams(listenerPos, listenerYaw, sourcePos, maxRange);
    if (atten <= 0.02) return;
    this.playGunshotInternal(category, isSuppressed, pan, atten * (isSuppressed ? 0.55 : 0.85), occluded);
  }

  private playGunshotInternal(
    category: string,
    isSuppressed: boolean,
    pan: number,
    atten: number,
    occluded: boolean = false
  ) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const dest = this.createDestinationNode(pan, atten, occluded);
    if (!dest) return;

    const t = this.ctx.currentTime;

    if (category === 'rocket_launcher') {
      this.playExplosionInternal(1.0, pan, atten);
      return;
    }

    if (category === 'grenade_launcher') {
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      oscGain.gain.setValueAtTime(0.95, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.22);

      this.playNoiseBurstTo(dest, 0.18, 0.75, 720);
      setTimeout(() => {
        this.playExplosionInternal(0.68, pan, atten * 0.85);
      }, 150);
      return;
    }

    if (isSuppressed) {
      // Muted tactical suppressed snap + mechanical bolt cycle
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(65, t + 0.075);
      oscGain.gain.setValueAtTime(0.32, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.08);

      this.playNoiseBurstTo(dest, 0.065, 0.28, 760);
      return;
    }

    if (category === 'sniper' || category === 'dmr') {
      const isDmr = category === 'dmr';
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isDmr ? 330 : 380, t);
      osc.frequency.exponentialRampToValueAtTime(40, t + (isDmr ? 0.26 : 0.35));
      oscGain.gain.setValueAtTime(isDmr ? 0.72 : 0.8, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + (isDmr ? 0.32 : 0.45));
      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(t);
      osc.stop(t + (isDmr ? 0.32 : 0.45));

      this.playNoiseBurstTo(dest, isDmr ? 0.28 : 0.4, isDmr ? 0.8 : 0.9, isDmr ? 1400 : 1200);
      return;
    }

    if (category === 'shotgun') {
      this.playNoiseBurstTo(dest, 0.35, 1.0, 900);
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.25);
      oscGain.gain.setValueAtTime(0.9, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.25);
      return;
    }

    const isPistol = category === 'pistol';
    const isSmg = category === 'smg';
    const isLmg = category === 'lmg';
    const duration = isSmg ? 0.12 : isPistol ? 0.14 : isLmg ? 0.21 : 0.18;
    const baseFreq = isPistol ? 450 : isSmg ? 320 : isLmg ? 210 : 260;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(isLmg ? 38 : 45, t + duration);

    oscGain.gain.setValueAtTime(isSmg ? 0.45 : isLmg ? 0.72 : 0.6, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(t);
    osc.stop(t + duration);

    this.playNoiseBurstTo(dest, duration * 0.9, isLmg ? 0.72 : 0.6, isPistol ? 2400 : isLmg ? 1500 : 1800);
  }

  private playNoiseBurst(duration: number, volume: number, cutoff: number) {
    if (!this.sfxGain) return;
    this.playNoiseBurstTo(this.sfxGain, duration, volume, cutoff);
  }

  private playNoiseBurstTo(
    dest: AudioNode,
    duration: number,
    volume: number,
    cutoff: number,
    filterType: BiquadFilterType = 'lowpass'
  ) {
    if (!this.ctx) return;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoff, this.ctx.currentTime);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(volume, this.ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    whiteNoise.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(dest);

    whiteNoise.start();
  }

  public playExplosion(intensity: number = 1.0) {
    this.playExplosionInternal(intensity, 0, 1.0);
  }

  public playSpatialExplosion(
    intensity: number,
    listenerPos: { x: number; y: number; z: number },
    listenerYaw: number,
    sourcePos: { x: number; y: number; z: number }
  ) {
    const { pan, atten } = this.computeSpatialParams(listenerPos, listenerYaw, sourcePos, 95);
    if (atten <= 0.02) return;
    this.playExplosionInternal(intensity, pan, atten);
  }

  private playExplosionInternal(intensity: number, pan: number, atten: number) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const dest = this.createDestinationNode(pan, atten);
    if (!dest) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(20, t + 0.8);
    oscGain.gain.setValueAtTime(0.9 * intensity, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(t);
    osc.stop(t + 0.8);

    this.playNoiseBurstTo(dest, 0.7, 0.85 * intensity, 650);
  }

  public playFlashbangRing(intensity: number = 1.0) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    const dur = 2.6 * Math.max(0.4, intensity);

    this.playExplosionInternal(0.55 * intensity, 0, 0.85);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3850, t);
    osc.frequency.linearRampToValueAtTime(3400, t + dur);
    g.gain.setValueAtTime(0.24 * Math.min(1, intensity), t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur);
  }

  public playSmokeHiss() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    this.playNoiseBurstTo(this.sfxGain, 0.95, 0.34, 2400, 'bandpass');
  }

  public playGlassShatter() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurstTo(this.sfxGain, 0.24, 0.46, 3800, 'highpass');
    const pitches = [2150, 2790, 3420, 4120];
    pitches.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.025);
      g.gain.setValueAtTime(0.14, t + i * 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.025 + 0.09);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t + i * 0.025);
      osc.stop(t + i * 0.025 + 0.09);
    });
  }

  public playDoorToggle(isOpen: boolean) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOpen ? 180 : 250, t);
    osc.frequency.exponentialRampToValueAtTime(isOpen ? 95 : 110, t + 0.16);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playSlide() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    this.playNoiseBurstTo(this.sfxGain, 0.36, 0.26, 980, 'bandpass');
  }

  public playMantle() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.1);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.1);
    this.playNoiseBurstTo(this.sfxGain, 0.09, 0.18, 850);
  }

  public playLadderStep() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.05);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public playReload() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(800, t);
    osc1.frequency.exponentialRampToValueAtTime(300, t + 0.08);
    g1.gain.setValueAtTime(0.3, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc1.connect(g1);
    g1.connect(this.sfxGain);
    osc1.start(t);
    osc1.stop(t + 0.08);

    setTimeout(() => {
      if (!this.ctx || !this.sfxGain || this.isMuted) return;
      const t2 = this.ctx.currentTime;
      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(1200, t2);
      osc2.frequency.setValueAtTime(900, t2 + 0.04);
      g2.gain.setValueAtTime(0.35, t2);
      g2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.1);
      osc2.connect(g2);
      g2.connect(this.sfxGain);
      osc2.start(t2);
      osc2.stop(t2 + 0.1);
    }, 450);
  }

  public playHitMarker(isHeadshot: boolean = false) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isHeadshot ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isHeadshot ? 1760 : 1320, t);
    osc.frequency.setValueAtTime(isHeadshot ? 2200 : 1560, t + 0.04);

    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  public playFootstep(surface: FootstepSurface = 'concrete') {
    this.playFootstepInternal(surface, 0, 1.0, false);
  }

  public playSpatialFootstep(
    surface: FootstepSurface,
    listenerPos: { x: number; y: number; z: number },
    listenerYaw: number,
    sourcePos: { x: number; y: number; z: number },
    occluded: boolean = false
  ) {
    const { pan, atten } = this.computeSpatialParams(listenerPos, listenerYaw, sourcePos, 28);
    if (atten <= 0.04) return;
    this.playFootstepInternal(surface, pan, atten * 0.75, occluded);
  }

  private playFootstepInternal(
    surface: FootstepSurface,
    pan: number,
    atten: number,
    occluded: boolean = false
  ) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const dest = this.createDestinationNode(pan, atten, occluded);
    if (!dest) return;
    const t = this.ctx.currentTime;

    if (surface === 'metal') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.075);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.075);
      return;
    }

    if (surface === 'wood') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.065);
      g.gain.setValueAtTime(0.19, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.065);
      return;
    }

    if (surface === 'snow') {
      this.playNoiseBurstTo(dest, 0.085, 0.16, 1600, 'bandpass');
      return;
    }

    if (surface === 'grass') {
      this.playNoiseBurstTo(dest, 0.065, 0.14, 1250, 'bandpass');
      return;
    }

    // Default concrete thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(88, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.07);

    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  public playMeleeSwing() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(400, t);
    osc.frequency.exponentialRampToValueAtTime(100, t + 0.12);

    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playPickup() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(587.33, t);
    osc.frequency.setValueAtTime(880, t + 0.06);

    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playUIClick() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, t);
    osc.frequency.exponentialRampToValueAtTime(400, t + 0.04);

    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  public playKeypadBeep(digit: number = 5) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const freq = 1200 + digit * 80;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playKeypadError() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.setValueAtTime(140, t + 0.12);
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  public playKeypadSuccess() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;
    const freqs = [659.25, 880, 1174.66];
    freqs.forEach((freq, idx) => {
      const startT = t + idx * 0.08;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startT);
      g.gain.setValueAtTime(0.3, startT);
      g.gain.exponentialRampToValueAtTime(0.001, startT + 0.12);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(startT);
      osc.stop(startT + 0.12);
    });
  }

  public playBunkerDoorOpen() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.linearRampToValueAtTime(55, t + 1.2);
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.2);

    this.playNoiseBurst(1.0, 0.4, 450);
  }

  public playChestOpen() {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(1400, t);
    osc1.frequency.exponentialRampToValueAtTime(350, t + 0.07);
    g1.gain.setValueAtTime(0.4, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc1.connect(g1);
    g1.connect(this.sfxGain);
    osc1.start(t);
    osc1.stop(t + 0.07);

    setTimeout(() => {
      if (!this.ctx || !this.sfxGain || this.isMuted) return;
      const t2 = this.ctx.currentTime;
      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(220, t2);
      osc2.frequency.exponentialRampToValueAtTime(80, t2 + 0.25);
      g2.gain.setValueAtTime(0.35, t2);
      g2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.25);
      osc2.connect(g2);
      g2.connect(this.sfxGain);
      osc2.start(t2);
      osc2.stop(t2 + 0.25);
    }, 90);
  }

  public playEatFood(isDrink: boolean = false) {
    this.initCtx();
    if (!this.ctx || !this.sfxGain || this.isMuted) return;
    const t = this.ctx.currentTime;

    if (isDrink) {
      this.playNoiseBurst(0.16, 0.22, 3600);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.14);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    } else {
      this.playNoiseBurst(0.07, 0.28, 1900);
      setTimeout(() => {
        this.playNoiseBurst(0.08, 0.24, 1500);
      }, 95);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, t + 0.08);
      osc.frequency.setValueAtTime(659.25, t + 0.16);
      g.gain.setValueAtTime(0.18, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + 0.08);
      osc.stop(t + 0.26);
    }
  }
}

export const soundEngine = new SoundSystem();
