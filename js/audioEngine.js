/* Procedural Web Audio Ambient Soundscape Synthesizer */
window.MoodCanvas = window.MoodCanvas || {};

(function (MC) {
  // Semitone intervals for atmospheric scales
  const SCALES = {
    pentatonic: [0, 2, 4, 7, 9, 12, 14, 16, 19],
    lydian:     [0, 2, 4, 6, 7, 9, 11, 12, 14],
    dorian:     [0, 2, 3, 5, 7, 9, 10, 12, 14],
    major7:     [0, 4, 7, 11, 12, 14, 16, 19],
    minor9:     [0, 3, 7, 10, 14, 15, 19, 22],
  };

  function semitoneFreq(root, semi) {
    return root * Math.pow(2, semi / 12);
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.padGain = null;
      this.rainGain = null;
      this.delayNode = null;
      this.padOscs = [];
      this.rainSource = null;
      this.chimeTimer = null;

      this.enabled = false;
      this.volume = 0.55;
      this.musicConfig = {
        scale: 'major7',
        rootFreq: 220,
        tempo: 0.42,
        brightness: 0.56,
        rain: 0.1,
      };
    }

    initContext() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);

      // Dreamy stereo-like feedback echo bus
      this.delayNode = this.ctx.createDelay(1.5);
      this.delayNode.delayTime.value = 0.42;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.36;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1800;

      this.delayNode.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(this.delayNode);
      delayFilter.connect(this.masterGain);

      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = 0.22;
      this.padGain.connect(this.masterGain);
      this.padGain.connect(this.delayNode);

      // Filtered brown/pink rain breeze generator
      this.setupRainNoise();
    }

    setupRainNoise() {
      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.4;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.7;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      src.start();
      this.rainSource = src;
    }

    rebuildPads() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Gracefully release existing pad oscillators
      for (const item of this.padOscs) {
        try {
          item.gain.gain.cancelScheduledValues(now);
          item.gain.gain.setTargetAtTime(0.0001, now, 0.5);
          item.osc.stop(now + 2.2);
        } catch (_) {}
      }
      this.padOscs = [];

      const scale = SCALES[this.musicConfig.scale] || SCALES.major7;
      const root = (this.musicConfig.rootFreq || 220) * 0.5; // Warm bass octave
      const chordIndices = [0, 2, 3, 5];

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420 + (this.musicConfig.brightness || 0.5) * 900;
      filter.connect(this.padGain);

      chordIndices.forEach((idx, i) => {
        const semi = scale[idx % scale.length];
        const freq = semitoneFreq(root, semi);

        const osc = this.ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = (i - 1.5) * 5.5;

        const g = this.ctx.createGain();
        g.gain.value = 0.0001;
        g.gain.setTargetAtTime(0.16 / chordIndices.length, now, 1.2);

        osc.connect(g);
        g.connect(filter);
        osc.start(now);

        this.padOscs.push({ osc, gain: g });
      });

      // Adjust atmospheric rain volume
      if (this.rainGain) {
        const rainLevel = (this.musicConfig.rain || 0) * 0.14;
        this.rainGain.gain.setTargetAtTime(Math.max(0.0001, rainLevel), now, 0.8);
      }
    }

    scheduleChimes() {
      if (this.chimeTimer) clearTimeout(this.chimeTimer);
      if (!this.enabled) return;

      const tempo = this.musicConfig.tempo || 0.45;
      const intervalMs = 1500 + (1 - tempo) * 2600 + Math.random() * 1400;

      this.chimeTimer = setTimeout(() => {
        if (this.enabled && this.ctx && this.ctx.state === 'running') {
          this.playChimeNote(Math.random());
        }
        this.scheduleChimes();
      }, intervalMs);
    }

    playChimeNote(normalizedPitch = 0.5, velocity = 0.18) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const scale = SCALES[this.musicConfig.scale] || SCALES.major7;
      const idx = Math.min(scale.length - 1, Math.max(0, Math.floor(normalizedPitch * scale.length)));
      const freq = semitoneFreq(this.musicConfig.rootFreq || 220, scale[idx]);

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      // Gentle crystalline harmonic overtone
      const overtone = this.ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(velocity, now + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.value = 0.22;

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(this.masterGain);
      env.connect(this.delayNode);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 3.4);
      overtone.stop(now + 3.4);
    }

    playRippleTone(nx, ny) {
      if (!this.enabled) return;
      const pitch = 1 - Math.max(0, Math.min(1, ny));
      this.playChimeNote(pitch, 0.22);
    }

    setMoodMusic(musicConfig) {
      this.musicConfig = { ...this.musicConfig, ...(musicConfig || {}) };
      if (this.enabled && this.ctx) {
        this.rebuildPads();
      }
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, val));
      if (this.enabled && this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.volume * 0.75, this.ctx.currentTime, 0.15);
      }
    }

    async toggle() {
      if (!this.enabled) {
        this.initContext();
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume();
        }
        this.enabled = true;
        this.rebuildPads();
        this.masterGain.gain.setTargetAtTime(this.volume * 0.75, this.ctx.currentTime, 0.6);
        this.scheduleChimes();
        setTimeout(() => this.playChimeNote(0.65, 0.16), 240);
      } else {
        this.enabled = false;
        if (this.chimeTimer) clearTimeout(this.chimeTimer);
        if (this.ctx && this.masterGain) {
          this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.35);
        }
      }
      return this.enabled;
    }
  }

  MC.AudioEngine = AudioEngine;
})(window.MoodCanvas);
