var GameHUD = {
  hpFill: null,
  timeEl: null,
  picklesEl: null,
  bonusEl: null,
  sharkyEl: null,
  pausedEl: null,
  gameoverEl: null,
  museStatusEl: null,
  mouthFill: null,
  mouthLabel: null,
  mouthSection: null,
  trainBtn: null,
  hurtTimer: null,

  init: function() {
    this.hpFill = document.getElementById('hud-hp-fill');
    this.timeEl = document.getElementById('hud-time');
    this.picklesEl = document.getElementById('hud-pickles');
    this.bonusEl = document.getElementById('hud-bonus');
    this.sharkyEl = document.querySelector('.hud-sharky');
    this.pausedEl = document.getElementById('hud-paused');
    this.gameoverEl = document.getElementById('hud-gameover');
    this.museStatusEl = document.getElementById('hud-muse-status');
    this.mouthFill = document.getElementById('mouth-score-fill');
    this.mouthLabel = document.getElementById('mouth-score-label');
    this.mouthSection = document.getElementById('hud-muse');
    this.trainBtn = document.getElementById('train-mouth');
    this.desktopSection = document.getElementById('hud-desktop');
  },

  setPlayMode: function(mode) {
    var desktop = mode === 'desktop';
    if (this.mouthSection) {
      this.mouthSection.classList.toggle('hidden', desktop);
    }
    if (this.desktopSection) {
      this.desktopSection.classList.toggle('hidden', !desktop);
    }
  },

  formatTime: function(seconds) {
    var s = Math.floor(seconds);
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  },

  setHealth: function(health, maxHealth) {
    if (!this.hpFill) return;
    var pct = Math.max(0, Math.min(100, (health / maxHealth) * 100));
    this.hpFill.style.width = pct + '%';
    this.hpFill.className = 'hud-bar-fill';
    if (pct <= 30) this.hpFill.classList.add('low');
    else if (pct <= 60) this.hpFill.classList.add('mid');

    if (this.sharkyEl) {
      this.sharkyEl.classList.toggle('dead', health <= 0);
    }
  },

  setPickles: function(count) {
    if (this.picklesEl) this.picklesEl.textContent = String(count);
  },

  setBonus: function(count) {
    if (!this.bonusEl) return;
    this.bonusEl.textContent = count >= 0 ? String(count) : String(count);
    this.bonusEl.style.color = count < 0 ? '#d4000f' : '#d4000f';
  },

  setTime: function(seconds) {
    if (this.timeEl) this.timeEl.textContent = this.formatTime(seconds);
  },

  setMuseStatus: function(state, message) {
    if (!this.museStatusEl) return;
    this.museStatusEl.textContent = 'Muse: ' + (message || state);
    this.museStatusEl.className = 'hud-muse-status muse-' + state;
  },

  setMouthStatus: function(text, score, calibrated, threshold, phase) {
    if (this.mouthSection) {
      this.mouthSection.className = 'hud-section hud-muse' + (calibrated ? ' calibrated' : '');
    }

    var thr = threshold || 1;
    var pct = Math.min(100, Math.max(0, (score / thr) * 100));
    if (this.mouthFill) this.mouthFill.style.width = pct + '%';

    if (this.mouthLabel) {
      if (phase === 'baseline' || phase === 'open') {
        this.mouthLabel.textContent = 'Calibrating (' + phase + ') - ' + score.toFixed(1);
      } else if (calibrated) {
        this.mouthLabel.textContent = score.toFixed(1) + ' / ' + thr.toFixed(1) + ' - open to jump';
      } else {
        this.mouthLabel.textContent = 'EEG ' + score.toFixed(1) + (thr > 1 ? ' - thr ' + thr.toFixed(1) : '');
      }
    }

    if (this.trainBtn) {
      this.trainBtn.disabled = phase === 'baseline' || phase === 'open';
      this.trainBtn.textContent = calibrated ? 'Retrain mouth jump' : 'Train mouth jump';
    }
  },

  onTrainClick: function(callback) {
    if (this.trainBtn) this.trainBtn.onclick = callback;
  },

  setPaused: function(paused) {
    if (this.pausedEl) {
      this.pausedEl.classList.toggle('hidden', !paused);
    }
  },

  showGameOver: function(pickles, time, bonus) {
    if (this.gameoverEl) {
      var sub = this.gameoverEl.querySelector('.hud-sub');
      if (sub) {
        var text = pickles + ' pickles';
        if (bonus !== 0) {
          text += bonus > 0 ? ' - +' + bonus + ' bonus' : ' - ' + bonus + ' bonus';
        }
        text += ' - survived ' + this.formatTime(time);
        sub.textContent = text;
      }
      this.setLeaderboardNote('');
      this.gameoverEl.classList.remove('hidden');
    }
    if (this.pausedEl) this.pausedEl.classList.add('hidden');
  },

  setLeaderboardNote: function(text, isError) {
    var note = document.getElementById('hud-leaderboard-note');
    if (!note) return;
    note.textContent = text || '';
    note.className = 'leaderboard-note' + (isError ? ' error' : '');
  },

  hideGameOver: function() {
    if (this.gameoverEl) this.gameoverEl.classList.add('hidden');
    if (this.sharkyEl) this.sharkyEl.classList.remove('dead');
  },

  onPlayAgain: function(callback) {
    var btn = document.getElementById('hud-play-again');
    if (btn) btn.onclick = callback;
  },

  onMainMenu: function(callback) {
    var btn = document.getElementById('hud-main-menu');
    if (btn) btn.onclick = callback;
  },

  onPickleHit: function() {
    if (!this.sharkyEl) return;
    this.sharkyEl.classList.remove('hurt');
    void this.sharkyEl.offsetWidth;
    this.sharkyEl.classList.add('hurt');
    var this_ = this;
    clearTimeout(this.hurtTimer);
    this.hurtTimer = setTimeout(function() {
      this_.sharkyEl.classList.remove('hurt');
    }, 350);
  },

  update: function(stats) {
    this.setHealth(stats.health, stats.maxHealth);
    this.setPickles(stats.pickles);
    this.setBonus(stats.bonus || 0);
    this.setTime(stats.time);
    this.setPaused(stats.paused && !stats.gameOver);
  }
};
