/**
 * Procedural Web Audio API Synthesizer for Leather Whip Cracks & Target Impacts
 * Zero external audio assets required; runs cleanly inside browser user gestures.
 */

export type WhipSoundProfile = 'classic' | 'heavy' | 'arcane' | 'muted';

class WhipAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.6);
      const buf = this.ctx.createBuffer(1, length, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  playCrack(profile: WhipSoundProfile, intensity = 1): void {
    if (profile === 'muted') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const gainScale = Math.min(1.2, Math.max(0.35, intensity));

    // 1. Aerodynamic leather whoosh leading into the crack
    const whooshSrc = ctx.createBufferSource();
    whooshSrc.buffer = this.noiseBuffer;

    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.Q.value = profile === 'heavy' ? 1.8 : 2.6;
    whooshFilter.frequency.setValueAtTime(profile === 'heavy' ? 280 : 420, now);
    whooshFilter.frequency.exponentialRampToValueAtTime(
      profile === 'heavy' ? 1400 : 2800,
      now + 0.085
    );

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.001, now);
    whooshGain.gain.exponentialRampToValueAtTime(0.28 * gainScale, now + 0.06);
    whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    whooshSrc.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(ctx.destination);
    whooshSrc.start(now);
    whooshSrc.stop(now + 0.16);

    // 2. Supersonic Tip Crack (sharp transient impulse at +0.055s)
    const crackTime = now + 0.052;
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(profile === 'heavy' ? 950 : 1900, crackTime);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, crackTime);
    crackGain.gain.linearRampToValueAtTime(0.75 * gainScale, crackTime + 0.003);
    crackGain.gain.exponentialRampToValueAtTime(0.001, crackTime + (profile === 'heavy' ? 0.16 : 0.095));

    crackSrc.connect(hp);
    hp.connect(crackGain);
    crackGain.connect(ctx.destination);
    crackSrc.start(crackTime);
    crackSrc.stop(crackTime + 0.2);

    // 3. Punchy low-end snap body (and arcane resonance if arcane profile)
    const osc = ctx.createOscillator();
    osc.type = profile === 'arcane' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(profile === 'heavy' ? 180 : 290, crackTime);
    osc.frequency.exponentialRampToValueAtTime(profile === 'arcane' ? 68 : 48, crackTime + 0.11);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.45 * gainScale, crackTime);
    oscGain.gain.exponentialRampToValueAtTime(0.001, crackTime + 0.12);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(crackTime);
    osc.stop(crackTime + 0.13);
  }

  playImpact(profile: WhipSoundProfile, kind: 'crate' | 'orb' | 'gong' | 'pillar'): void {
    if (profile === 'muted') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'gong') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(196, now + 0.55);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.62);
    } else if (kind === 'orb') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }
}

export const whipAudio = new WhipAudioEngine();
