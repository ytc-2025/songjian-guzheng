(() => {
  'use strict';
  const offsets = [0, 2, 4, 7, 9];
  const names = ['D', 'E', 'F♯', 'A', 'B'];
  const strings = Object.freeze(Array.from({ length: 21 }, (_, i) => {
    const degree = i % 5;
    const midi = 38 + 12 * Math.floor(i / 5) + offsets[degree];
    return Object.freeze({ number: 21 - i, midi, hz: 440 * 2 ** ((midi - 69) / 12), name: names[degree] + (Math.floor(midi / 12) - 1), green: degree === 3 });
  }));

  function renderString(hz, rate, seed) {
    const tilt = Math.min(1, Math.log2(hz / strings[0].hz) / 4);
    const size = Math.round(rate * (2.7 - 1.35 * tilt));
    const samples = new Float32Array(size);
    const stiffness = 0.000052 + 0.000028 * tilt;
    for (let k = 1; k <= 17; k++) {
      const f = hz * k * Math.sqrt((1 + stiffness * k * k) / (1 + stiffness));
      if (f >= rate * .43) break;
      const step = 2 * Math.PI * f / rate;
      const c = Math.cos(step), s = Math.sin(step);
      const amplitude = Math.sin(k * .19 * Math.PI) / k ** 1.12;
      const decay = Math.exp(-(2.0 + 1.65 * tilt + .21 * k ** 1.43) / rate);
      let sin = 0, cos = amplitude;
      for (let j = 0; j < size; j++) {
        samples[j] += sin;
        const next = (sin * c + cos * s) * decay;
        cos = (cos * c - sin * s) * decay;
        sin = next;
      }
    }
    // Short nail attack and two damped soundboard resonances.
    let state = seed | 1, lastNoise = 0;
    for (let j = 0; j < Math.round(rate * .16); j++) {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      const noise = (state >>> 0) / 2147483648 - 1;
      const t = j / rate;
      samples[j] += .07 * (noise - .7 * lastNoise) * Math.exp(-t * 245) + .08 * Math.sin(2 * Math.PI * 227 * t) * Math.exp(-t * 58) + .05 * Math.sin(2 * Math.PI * 593 * t) * Math.exp(-t * 96);
      lastNoise = noise;
    }
    let peak = 0;
    for (let j = 0; j < size; j++) {
      samples[j] *= Math.min(1, j / (rate * .002), (size - 1 - j) / (rate * .055));
      peak = Math.max(peak, Math.abs(samples[j]));
    }
    for (let j = 0; j < size; j++) samples[j] *= .8 / peak;
    return samples;
  }

  class Instrument {
    constructor() {
      this.level = .72;
      this.buffers = new Map();
      this.voices = new Set();
    }
    async unlock() {
      if (!this.context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) throw new Error('Web Audio unavailable');
        this.context = new Audio();
        this.master = this.context.createGain();
        this.master.gain.value = this.level * .72;
        const compressor = this.context.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 15;
        compressor.ratio.value = 9;
        compressor.attack.value = .003;
        compressor.release.value = .18;
        const limiter = this.context.createWaveShaper();
        limiter.curve = Float32Array.from({ length: 1025 }, (_, i) => {
          const x = (i - 512) / 512;
          return Math.abs(x) <= .78 ? x : Math.sign(x) * (.78 + .2 * Math.tanh((Math.abs(x) - .78) / .2));
        });
        this.master.connect(compressor);
        compressor.connect(limiter);
        limiter.connect(this.context.destination);
      }
      if (this.context.state !== 'running') await this.context.resume();
    }
    setVolume(level) {
      this.level = level;
      if (this.master) this.master.gain.setTargetAtTime(level * .72, this.context.currentTime, .015);
    }
    pluck(index, delay = 0, strength = .86) {
      if (this.context?.state !== 'running') return false;
      const ctx = this.context;
      const now = ctx.currentTime;
      if (this.voices.size >= 24) {
        const old = this.voices.values().next().value;
        old.gain.gain.setTargetAtTime(0, now, .005);
        old.source.stop(now + .024);
        this.voices.delete(old);
      }
      if (!this.buffers.has(index)) {
        const samples = renderString(strings[index].hz, ctx.sampleRate, 17 + index * 9731);
        const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffer.getChannelData(0).set(samples);
        this.buffers.set(index, buffer);
      }
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = this.buffers.get(index);
      gain.gain.value = .38 * strength;
      source.connect(gain);
      gain.connect(this.master);
      const voice = { source, gain };
      this.voices.add(voice);
      source.onended = () => { this.voices.delete(voice); source.disconnect(); gain.disconnect(); };
      source.start(ctx.currentTime + delay);
      return true;
    }
  }

  globalThis.GuzhengAudio = Object.freeze({ strings, renderString, Instrument });
})();
