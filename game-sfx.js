var GameSFX = {
  ctx: null,
  master: null,
  warmed: false,

  ensureContext: function() {
    if (!this.ctx) {
      var AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = 1.65;
        this.master.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  },

  warmup: function() {
    if (this.warmed) return;
    this.warmed = true;
    this.ensureContext();
  },

  playPickleCrunch: function(size) {
    var ctx = this.ensureContext();
    if (!ctx || !this.master) return;

    var when = ctx.currentTime;
    var power = 0.75 + Math.min(1, (size || 0.2) * 1.2);
    var dur = 0.42 + power * 0.12;

    this.playCrunchNoise(when, power, dur, 1400, 1.0);
    this.playCrunchNoise(when + 0.04, power * 0.85, dur * 0.75, 650, 0.9);
    this.playCrunchNoise(when + 0.08, power * 0.6, dur * 0.55, 320, 0.7);
    this.playSnap(when, power);
    this.playSnap(when + 0.06, power * 0.55, 160);
  },

  playCrunchNoise: function(when, power, duration, centerFreq, vol) {
    var ctx = this.ctx;
    var bufferSize = Math.floor(ctx.sampleRate * duration);
    var buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < bufferSize; i++) {
      var t = i / bufferSize;
      var env = Math.pow(1 - t, 1.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    var noise = ctx.createBufferSource();
    noise.buffer = buffer;

    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerFreq;
    filter.Q.value = 0.85;

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.min(1.4, vol * power), when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(when);
    noise.stop(when + duration + 0.02);
  },

  playSnap: function(when, power, startFreq) {
    var ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    when = when != null ? when : ctx.currentTime;
    power = power != null ? power : 1;
    startFreq = startFreq || 280;

    var snap = ctx.createOscillator();
    var snapGain = ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(startFreq, when);
    snap.frequency.exponentialRampToValueAtTime(45, when + 0.08);
    snapGain.gain.setValueAtTime(0.0001, when);
    snapGain.gain.exponentialRampToValueAtTime(0.45 * power, when + 0.008);
    snapGain.gain.exponentialRampToValueAtTime(0.001, when + 0.1);
    snap.connect(snapGain);
    snapGain.connect(this.master);
    snap.start(when);
    snap.stop(when + 0.11);
  },

  playScratch: function() {
    var ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    var when = ctx.currentTime;
    this.playCrunchNoise(when, 0.35, 0.04, 2200, 0.35);
  },

  playBoxWin: function() {
    var ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    var when = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(440, when);
    osc.frequency.setValueAtTime(660, when + 0.08);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.2, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(when);
    osc.stop(when + 0.22);
  },

  playBoxLose: function() {
    var ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    var when = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, when);
    osc.frequency.exponentialRampToValueAtTime(90, when + 0.25);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.18, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.28);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(when);
    osc.stop(when + 0.3);
  }
};
