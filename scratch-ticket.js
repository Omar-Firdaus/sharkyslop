var ScratchTicket = {
  active: false,
  finishing: false,
  overlay: null,
  canvas: null,
  ctx: null,
  prizeEl: null,
  hintEl: null,
  progressFill: null,
  progressLabel: null,
  cursorEl: null,
  toastEl: null,
  prize: 0,
  prizeLabel: '',
  onComplete: null,
  elapsed: 0,
  brushRadius: 22,
  prevHeadX: null,
  prevHeadY: null,
  pointerDown: false,
  lastPointerX: null,
  lastPointerY: null,
  clearedPct: 0,
  sampleCanvas: null,
  sampleCtx: null,
  scratchSfxCooldown: 0,

  PRIZE_POOL: [
    { value: 25, weight: 35 },
    { value: 50, weight: 30 },
    { value: 100, weight: 20 },
    { value: 250, weight: 10 },
    { value: 500, weight: 5 }
  ],

  REVEAL_THRESHOLD: 0.55,
  TIMEOUT_SEC: 12,
  WIDTH: 320,
  HEIGHT: 180,

  init: function() {
    this.overlay = document.getElementById('scratch-overlay');
    this.canvas = document.getElementById('scratch-canvas');
    this.prizeEl = document.getElementById('scratch-prize-text');
    this.hintEl = document.getElementById('scratch-hint');
    this.progressFill = document.getElementById('scratch-progress-fill');
    this.progressLabel = document.getElementById('scratch-progress-label');
    this.cursorEl = document.getElementById('scratch-cursor');
    this.toastEl = document.getElementById('scratch-toast');

    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.sampleCanvas = document.createElement('canvas');
    this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });

    var this_ = this;
    this.canvas.addEventListener('mousedown', function(e) {
      this_.pointerDown = true;
      this_.scratchAtEvent(e);
    });
    this.canvas.addEventListener('mousemove', function(e) {
      if (this_.pointerDown) this_.scratchAtEvent(e);
    });
    window.addEventListener('mouseup', function() {
      this_.pointerDown = false;
      this_.lastPointerX = null;
      this_.lastPointerY = null;
    });
    this.canvas.addEventListener('touchstart', function(e) {
      e.preventDefault();
      this_.pointerDown = true;
      this_.scratchAtEvent(e.touches[0]);
    }, { passive: false });
    this.canvas.addEventListener('touchmove', function(e) {
      e.preventDefault();
      if (this_.pointerDown) this_.scratchAtEvent(e.touches[0]);
    }, { passive: false });
    this.canvas.addEventListener('touchend', function() {
      this_.pointerDown = false;
      this_.lastPointerX = null;
      this_.lastPointerY = null;
    });
  },

  rollPrize: function() {
    var total = 0;
    var i;
    for (i = 0; i < this.PRIZE_POOL.length; i++) total += this.PRIZE_POOL[i].weight;
    var r = Math.random() * total;
    for (i = 0; i < this.PRIZE_POOL.length; i++) {
      r -= this.PRIZE_POOL[i].weight;
      if (r <= 0) {
        this.prize = this.PRIZE_POOL[i].value;
        break;
      }
    }
    this.prizeLabel = this.prize >= 500 ? 'JACKPOT +' + this.prize : '+' + this.prize;
  },

  fillScratchLayer: function() {
    var w = this.WIDTH;
    var h = this.HEIGHT;
    var ctx = this.ctx;
    ctx.globalCompositeOperation = 'source-over';
    var grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c8c8c8');
    grad.addColorStop(0.5, '#a8a8a8');
    grad.addColorStop(1, '#909090');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    for (var i = 0; i < 40; i++) {
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 1);
    }
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillStyle = 'rgba(80,80,80,0.5)';
    ctx.textAlign = 'center';
    ctx.fillText('SCRATCH HERE', w / 2, h / 2);
  },

  open: function(onComplete) {
    if (!this.canvas) this.init();
    if (!this.canvas) return;

    this.rollPrize();
    this.onComplete = onComplete;
    this.active = true;
    this.finishing = false;
    this.elapsed = 0;
    this.clearedPct = 0;
    this.prevHeadX = null;
    this.prevHeadY = null;
    this.pointerDown = false;
    this.scratchSfxCooldown = 0;

    this.canvas.width = this.WIDTH;
    this.canvas.height = this.HEIGHT;
    this.fillScratchLayer();

    if (this.prizeEl) this.prizeEl.textContent = this.prizeLabel;
    this.updateHint();
    this.updateProgress(0);
    if (this.overlay) this.overlay.classList.remove('hidden');
    if (this.toastEl) this.toastEl.classList.remove('show');
  },

  updateHint: function() {
    if (!this.hintEl) return;
    var museOk = typeof useMuseIMU !== 'undefined' && useMuseIMU &&
      typeof MuseIMU !== 'undefined' && MuseIMU.connected && MuseIMU.museState === 'streaming';
    this.hintEl.textContent = museOk
      ? 'Scratch with your head! (or drag with mouse)'
      : 'Drag to scratch the ticket!';
  },

  headToCanvas: function(roll, pitch) {
    var x = (roll / 0.85 + 1) * 0.5 * this.WIDTH;
    var y = (pitch / 0.85 + 1) * 0.5 * this.HEIGHT;
    x = Math.max(0, Math.min(this.WIDTH, x));
    y = Math.max(0, Math.min(this.HEIGHT, y));
    return { x: x, y: y };
  },

  scratchStroke: function(x1, y1, x2, y2) {
    var ctx = this.ctx;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = this.brushRadius * 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';

    if (typeof GameSFX !== 'undefined' && this.scratchSfxCooldown <= 0) {
      GameSFX.playScratch();
      this.scratchSfxCooldown = 0.08;
    }
  },

  scratchAt: function(x, y) {
    if (this.lastPointerX != null) {
      this.scratchStroke(this.lastPointerX, this.lastPointerY, x, y);
    } else {
      this.scratchStroke(x, y, x, y);
    }
    this.lastPointerX = x;
    this.lastPointerY = y;
  },

  scratchAtEvent: function(e) {
    var rect = this.canvas.getBoundingClientRect();
    var scaleX = this.WIDTH / rect.width;
    var scaleY = this.HEIGHT / rect.height;
    var x = (e.clientX - rect.left) * scaleX;
    var y = (e.clientY - rect.top) * scaleY;
    this.scratchAt(x, y);
    this.measureCleared();
  },

  measureCleared: function() {
    var w = this.WIDTH;
    var h = this.HEIGHT;
    this.sampleCanvas.width = w;
    this.sampleCanvas.height = h;
    this.sampleCtx.drawImage(this.canvas, 0, 0);
    var data = this.sampleCtx.getImageData(0, 0, w, h).data;
    var cleared = 0;
    var total = w * h;
    var step = 4;
    for (var i = 3; i < data.length; i += 4 * step) {
      if (data[i] < 32) cleared++;
    }
    this.clearedPct = cleared / (total / step);
    this.updateProgress(this.clearedPct);
    if (this.clearedPct >= this.REVEAL_THRESHOLD) {
      this.finish(true);
    }
  },

  updateProgress: function(pct) {
    if (this.progressFill) {
      this.progressFill.style.width = Math.min(100, pct * 100 / this.REVEAL_THRESHOLD) + '%';
    }
    if (this.progressLabel) {
      this.progressLabel.textContent = Math.round(pct * 100) + '%';
    }
  },

  update: function(seconds, roll, pitch) {
    if (!this.active) return;

    this.elapsed += seconds;
    this.scratchSfxCooldown = Math.max(0, this.scratchSfxCooldown - seconds);

    var museOk = typeof useMuseIMU !== 'undefined' && useMuseIMU &&
      typeof MuseIMU !== 'undefined' && MuseIMU.connected;
    if (museOk && roll != null && pitch != null) {
      var pos = this.headToCanvas(roll, pitch);
      if (this.cursorEl) {
        this.cursorEl.style.display = 'block';
        this.cursorEl.style.left = (pos.x / this.WIDTH * 100) + '%';
        this.cursorEl.style.top = (pos.y / this.HEIGHT * 100) + '%';
      }
      if (this.prevHeadX != null) {
        var dx = pos.x - this.prevHeadX;
        var dy = pos.y - this.prevHeadY;
        if (dx * dx + dy * dy > 1) {
          this.lastPointerX = null;
          this.lastPointerY = null;
          this.scratchStroke(this.prevHeadX, this.prevHeadY, pos.x, pos.y);
          this.measureCleared();
        }
      }
      this.prevHeadX = pos.x;
      this.prevHeadY = pos.y;
    }

    if (this.elapsed >= this.TIMEOUT_SEC) {
      this.finish(false);
    }
  },

  finish: function(fullReveal) {
    if (!this.active || this.finishing) return;
    this.finishing = true;
    this.active = false;

    var earned = fullReveal ? this.prize : Math.round(this.prize * Math.max(0.25, this.clearedPct));
    if (this.toastEl) {
      this.toastEl.textContent = '+' + earned + ' BONUS!';
      this.toastEl.classList.remove('show');
      void this.toastEl.offsetWidth;
      this.toastEl.classList.add('show');
    }

    var this_ = this;
    var cb = this.onComplete;
    setTimeout(function() {
      if (this_.overlay) this_.overlay.classList.add('hidden');
      if (this_.cursorEl) this_.cursorEl.style.display = 'none';
      if (cb) cb(earned);
    }, fullReveal ? 900 : 1200);
  },

  close: function() {
    this.active = false;
    if (this.overlay) this.overlay.classList.add('hidden');
  }
};
