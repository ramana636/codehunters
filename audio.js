/**
 * Procedural Web Audio synthesizer for Code Hunter.
 * Zero external audio files required.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem("codehunter_muted") === "true";
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem("codehunter_muted", String(this.muted));
    return this.muted;
  }

  playTone({ freq = 440, endFreq = null, type = "sine", duration = 0.09, volume = 0.08, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  keyTap(slotIndex = 0) {
    const baseFreqs = [360, 420, 490, 560];
    this.playTone({
      freq: baseFreqs[slotIndex % 4],
      endFreq: baseFreqs[slotIndex % 4] * 1.15,
      type: "triangle",
      duration: 0.065,
      volume: 0.075,
    });
  }

  backspace() {
    this.playTone({
      freq: 280,
      endFreq: 170,
      type: "sine",
      duration: 0.07,
      volume: 0.06,
    });
  }

  error() {
    this.playTone({ freq: 180, endFreq: 110, type: "sawtooth", duration: 0.14, volume: 0.06 });
    this.playTone({ freq: 140, endFreq: 95, type: "sawtooth", duration: 0.14, volume: 0.05, delay: 0.09 });
  }

  scan(positions = 0, digits = 0) {
    // Sweeping decode pulse followed by feedback chime
    this.playTone({ freq: 260, endFreq: 520, type: "sine", duration: 0.14, volume: 0.05 });
    const chimeFreq = 380 + positions * 90 + digits * 25;
    this.playTone({ freq: chimeFreq, type: "triangle", duration: 0.16, volume: 0.075, delay: 0.16 });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone({
        freq: n,
        type: "triangle",
        duration: 0.28,
        volume: 0.09,
        delay: idx * 0.085,
      });
    });
  }

  lose() {
    const notes = [330, 277.18, 220];
    notes.forEach((n, idx) => {
      this.playTone({
        freq: n,
        type: "sawtooth",
        duration: 0.24,
        volume: 0.055,
        delay: idx * 0.14,
      });
    });
  }
}

window.soundFX = new SoundEngine();
