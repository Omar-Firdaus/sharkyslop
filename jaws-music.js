/*
 * Background music: "Horror Chase Chapter 1" (Faster Version) by David Fesliyan
 * https://www.fesliyanstudios.com/royalty-free-music/download/horror-chase-chapter-1/1703
 * Free for use in video games (Fesliyan Studios special license for this track).
 */

var JawsMusic = {
  src: 'audio/shark-bgm.mp3',
  audio: null,
  playing: false,
  bound: false,
  baseVolume: 0.78,
  tension: 0,

  bindStartOnInteraction: function() {
    if (this.bound) return;
    this.bound = true;
    var start = this.start.bind(this);
    document.addEventListener('mousedown', start, { once: true });
    document.addEventListener('touchstart', start, { once: true });
    document.addEventListener('keydown', start, { once: true });
  },

  start: function() {
    if (this.playing && this.audio) return;

    if (typeof GameSFX !== 'undefined') GameSFX.warmup();

    this.audio = new Audio(this.src);
    this.audio.loop = true;
    this.audio.preload = 'auto';
    this.applyMix();

    var this_ = this;
    this.audio.play().then(function() {
      this_.playing = true;
    }).catch(function() {
      this_.playing = false;
    });
  },

  applyMix: function() {
    if (!this.audio) return;
    this.audio.volume = Math.min(1, this.baseVolume + this.tension * 0.14);
    this.audio.playbackRate = 1.0 + this.tension * 0.1;
  },

  setTension: function(t) {
    this.tension = Math.max(0, Math.min(1, t));
    this.applyMix();
  },

  stop: function() {
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
    this.playing = false;
  },

  pause: function() {
    if (this.audio) this.audio.pause();
  },

  resume: function() {
    if (this.audio) {
      var this_ = this;
      this.audio.play().then(function() {
        this_.playing = true;
      }).catch(function() {});
    } else if (!this.playing) {
      this.start();
    }
  }
};
