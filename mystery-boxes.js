var MysteryBoxes = {
  active: false,
  picked: false,
  overlay: null,
  resultEl: null,
  boxEls: null,
  outcomes: null,
  onComplete: null,

  WIN_POOL: [50, 75, 100, 125, 150, 200],
  LOSE_POOL: [40, 50, 60, 75],

  init: function() {
    this.overlay = document.getElementById('mystery-overlay');
    this.resultEl = document.getElementById('mystery-result');
    this.boxEls = document.querySelectorAll('.mystery-box');
    var this_ = this;
    for (var i = 0; i < this.boxEls.length; i++) {
      (function(idx) {
        this_.boxEls[idx].addEventListener('click', function() {
          this_.pick(idx);
        });
      })(i);
    }
  },

  pickRandom: function(pool) {
    return pool[Math.floor(Math.random() * pool.length)];
  },

  shuffleOutcomes: function() {
    var win1 = this.pickRandom(this.WIN_POOL);
    var win2 = this.pickRandom(this.WIN_POOL);
    while (win2 === win1 && this.WIN_POOL.length > 1) {
      win2 = this.pickRandom(this.WIN_POOL);
    }
    var lose = -this.pickRandom(this.LOSE_POOL);
    var outcomes = [win1, win2, lose];
    for (var i = outcomes.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = outcomes[i];
      outcomes[i] = outcomes[j];
      outcomes[j] = tmp;
    }
    return outcomes;
  },

  formatDelta: function(value) {
    return value >= 0 ? '+' + value : String(value);
  },

  resetBoxes: function() {
    for (var i = 0; i < this.boxEls.length; i++) {
      var el = this.boxEls[i];
      el.className = 'mystery-box';
      el.querySelector('.mystery-box-mark').textContent = '?';
      el.querySelector('.mystery-box-label').textContent = 'Box ' + (i + 1);
    }
    if (this.resultEl) {
      this.resultEl.textContent = '';
      this.resultEl.className = 'mystery-result';
    }
  },

  open: function(onComplete) {
    if (!this.boxEls || !this.boxEls.length) this.init();
    this.outcomes = this.shuffleOutcomes();
    this.onComplete = onComplete;
    this.picked = false;
    this.active = true;
    this.resetBoxes();
    if (this.overlay) this.overlay.classList.remove('hidden');
  },

  pick: function(index) {
    if (!this.active || this.picked) return;
    this.picked = true;
    var delta = this.outcomes[index];

    for (var i = 0; i < this.boxEls.length; i++) {
      var el = this.boxEls[i];
      var value = this.outcomes[i];
      var mark = el.querySelector('.mystery-box-mark');
      var label = el.querySelector('.mystery-box-label');
      el.classList.add('revealed', 'disabled');
      if (value >= 0) {
        el.classList.add('win');
        label.textContent = 'WIN';
      } else {
        el.classList.add('lose');
        label.textContent = 'OOPS';
      }
      mark.textContent = this.formatDelta(value);
      if (i === index) el.classList.add('picked');
    }

    if (this.resultEl) {
      this.resultEl.textContent = this.formatDelta(delta) + ' BONUS';
      this.resultEl.className = 'mystery-result' + (delta >= 0 ? ' win' : ' lose');
    }

    if (typeof GameSFX !== 'undefined') {
      if (delta >= 0) GameSFX.playBoxWin();
      else GameSFX.playBoxLose();
    }

    var cb = this.onComplete;
    var this_ = this;
    setTimeout(function() {
      this_.close();
      if (cb) cb(delta);
    }, 2200);
  },

  close: function() {
    this.active = false;
    this.picked = false;
    if (this.overlay) this.overlay.classList.add('hidden');
  }
};
