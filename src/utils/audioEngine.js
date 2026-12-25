/**
 * Dreamy romantic instrumental soundscape for "A Garden for You".
 * - Supports dropping your own instrumental track at /public/audio/music.mp3
 * - Falls back seamlessly to a gentle synthesized piano/celesta melody (no vocals)
 * - Starts only after explicit user interaction and supports smooth mute/unmute.
 */

class GardenAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.audioEl = null;
    this.usingFile = false;
    this.isMuted = false;
    this.isStarted = false;
    this.padTimer = null;
    this.melodyTimer = null;
    this.stepIndex = 0;
  }

  init() {
    if (this.isStarted) return;
    this.isStarted = true;

    // Try loading a user-provided local instrumental (/public/audio/music.mp3) first
    const el = new Audio('/audio/music.mp3');
    el.loop = true;
    el.volume = this.isMuted ? 0 : 0.45;
    el.play()
      .then(() => {
        this.audioEl = el;
        this.usingFile = true;
      })
      .catch(() => {
        // Fallback to synthesized romantic instrumental tone
        this._startSynth();
      });
  }

  _startSynth() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    this._fadeMasterTo(this.isMuted ? 0.0001 : 0.42, 1.8);
    this._startRomanticPad();
    this._startRomanticMelody();
  }

  _fadeMasterTo(value, durationSec = 0.8) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.exponentialRampToValueAtTime(Math.max(value, 0.0001), now + durationSec);
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.usingFile && this.audioEl) {
      this.audioEl.volume = this.isMuted ? 0 : 0.45;
      return this.isMuted;
    }
    if (this.isStarted && this.ctx) {
      if (this.ctx.state === 'suspended' && !this.isMuted) {
        this.ctx.resume();
      }
      this._fadeMasterTo(this.isMuted ? 0.0001 : 0.42, 0.5);
    }
    return this.isMuted;
  }

  _startRomanticPad() {
    // Warm, tender progression in E major / C# minor (dreamy Indian-film ballad feel)
    const chords = [
      [164.81, 207.65, 246.94, 311.13], // Emaj7
      [138.59, 164.81, 207.65, 246.94], // C#m7
      [110.0, 164.81, 207.65, 246.94],  // Amaj7
      [123.47, 185.0, 246.94, 311.13],  // Badd9
    ];

    let idx = 0;
    const playChord = () => {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const freqs = chords[idx % chords.length];
      idx += 1;

      freqs.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(480, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.04, now + 1.6);
        gain.gain.linearRampToValueAtTime(0.025, now + 4.8);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 7.2);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 7.3);
      });
    };

    playChord();
    this.padTimer = window.setInterval(playChord, 6400);
  }

  _startRomanticMelody() {
    // Original gentle flowing piano/music-box phrase in E major pentatonic
    // (0 = soft rest for expressive phrasing)
    const phrase = [
      659.25, 0, 739.99, 830.61, 0, 739.99, 659.25, 0,
      622.25, 0, 659.25, 739.99, 0, 554.37, 493.88, 0,
      493.88, 0, 554.37, 659.25, 0, 739.99, 659.25, 0,
      554.37, 0, 493.88, 622.25, 0, 659.25, 0, 0,
    ];

    const playStep = () => {
      if (!this.ctx || !this.masterGain || this.isMuted) return;
      const freq = phrase[this.stepIndex % phrase.length];
      this.stepIndex += 1;
      if (freq > 0) {
        this._playPianoNote(freq, 0.055, 2.4);
      }
    };

    playStep();
    this.melodyTimer = window.setInterval(playStep, 420);
  }

  _playPianoNote(freq, peakGain = 0.055, duration = 2.4) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Layered soft sine + quiet triangle harmonic for warm acoustic-piano / celesta tone
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + duration);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.18, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  dispose() {
    if (this.padTimer) clearInterval(this.padTimer);
    if (this.melodyTimer) clearInterval(this.melodyTimer);
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.isStarted = false;
  }
}

export const audioEngine = new GardenAudioEngine();
