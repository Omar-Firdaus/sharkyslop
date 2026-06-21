var PennySlots = {
  active: false,
  spinning: false,
  ready: false,
  overlay: null,
  reelEls: null,
  spinBtn: null,
  resultEl: null,
  onComplete: null,
  spinTimers: [],

  SYMBOLS: ['PICKLE', 'SHARK', 'PENNY', 'BAR', '7'],
  PAYTABLE: {
    PICKLE: 180,
    SHARK: 140,
    PENNY: 220,
    BAR: 110,
    '7': 300
  },
  TWO_MATCH: 45,
  NO_MATCH: -25,

  init: function() {
    if (this.ready) return;
    this.overlay = document.getElementById('slots-overlay');
    this.spinBtn = document.getElementById('slots-spin');
    this.resultEl = document.getElementById('slots-result');
    this.reelEls = [
      document.getElementById('slots-reel-0'),
      document.getElementById('slots-reel-1'),
      document.getElementById('slots-reel-2')
    ];
    if (!this.spinBtn || !this.overlay) return;

    var this_ = this;
    this.spinBtn.addEventListener('click', function() {
      this_.spin();
    });
    this.ready = true;
  },

  clearTimers: function() {
    for (var i = 0; i < this.spinTimers.length; i++) {
      clearInterval(this.spinTimers[i].interval);
      clearTimeout(this.spinTimers[i].timeout);
    }
    this.spinTimers = [];
  },

  pickSymbol: function() {
    return this.SYMBOLS[Math.floor(Math.random() * this.SYMBOLS.length)];
  },

  rollResults: function() {
    return [this.pickSymbol(), this.pickSymbol(), this.pickSymbol()];
  },

  computeDelta: function(results) {
    var a = results[0];
    var b = results[1];
    var c = results[2];
    if (a === b && b === c) return this.PAYTABLE[a] || 100;
    if (a === b || b === c || a === c) return this.TWO_MATCH;
    return this.NO_MATCH;
  },

  formatDelta: function(value) {
    return value >= 0 ? '+' + value : String(value);
  },

  setReelSymbol: function(index, symbol, spinning) {
    if (!this.reelEls) return;
    var reel = this.reelEls[index];
    if (!reel) return;
    var sym = reel.querySelector('.slots-symbol');
    if (sym) sym.textContent = symbol;
    reel.classList.toggle('spinning', !!spinning);
  },

  resetUI: function() {
    this.clearTimers();
    if (this.reelEls) {
      for (var i = 0; i < this.reelEls.length; i++) {
        this.setReelSymbol(i, '?', false);
      }
    }
    if (this.resultEl) {
      this.resultEl.textContent = '';
      this.resultEl.className = 'slots-result';
    }
    if (this.spinBtn) {
      this.spinBtn.disabled = false;
      this.spinBtn.textContent = 'PULL LEVER';
    }
  },

  open: function(onComplete) {
    this.init();
    if (!this.ready) return;
    this.onComplete = onComplete;
    this.spinning = false;
    this.active = true;
    this.resetUI();
    if (this.overlay) this.overlay.classList.remove('hidden');

    var this_ = this;
    setTimeout(function() {
      if (this_.active && !this_.spinning) this_.spin();
    }, 350);
  },

  animateReel: function(index, finalSymbol, stopMs, onStop) {
    var this_ = this;
    this.setReelSymbol(index, this.pickSymbol(), true);

    var interval = setInterval(function() {
      this_.setReelSymbol(index, this_.pickSymbol(), true);
    }, 70);

    var timeout = setTimeout(function() {
      clearInterval(interval);
      this_.setReelSymbol(index, finalSymbol, false);
      if (onStop) onStop();
    }, stopMs);

    this.spinTimers.push({ interval: interval, timeout: timeout });
  },

  spin: function() {
    if (!this.active || this.spinning) return;
    this.spinning = true;
    if (this.spinBtn) {
      this.spinBtn.disabled = true;
      this.spinBtn.textContent = 'SPINNING...';
    }
    if (this.resultEl) {
      this.resultEl.textContent = '';
      this.resultEl.className = 'slots-result';
    }

    var results = this.rollResults();
    var delta = this.computeDelta(results);
    var this_ = this;

    if (typeof GameSFX !== 'undefined') GameSFX.playSnap();

    this.animateReel(0, results[0], 700);
    this.animateReel(1, results[1], 1100);
    this.animateReel(2, results[2], 1500, function() {
      var message;
      if (results[0] === results[1] && results[1] === results[2]) {
        message = 'JACKPOT! ' + this_.formatDelta(delta) + ' BONUS';
      } else if (delta > 0) {
        message = 'WINNER! ' + this_.formatDelta(delta) + ' BONUS';
      } else {
        message = 'NO LUCK! ' + this_.formatDelta(delta) + ' BONUS';
      }

      if (this_.resultEl) {
        this_.resultEl.textContent = message;
        this_.resultEl.className = 'slots-result' + (delta >= 0 ? ' win' : ' lose');
      }

      if (typeof GameSFX !== 'undefined') {
        if (delta >= 0) GameSFX.playBoxWin();
        else GameSFX.playBoxLose();
      }

      var cb = this_.onComplete;
      setTimeout(function() {
        this_.close();
        if (cb) cb(delta);
      }, 2200);
    });
  },

  close: function() {
    this.active = false;
    this.spinning = false;
    this.clearTimers();
    if (this.overlay) this.overlay.classList.add('hidden');
  }
};
