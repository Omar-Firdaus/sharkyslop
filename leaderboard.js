var Leaderboard = {
  STORAGE_KEY: 'sharkGameUsername',
  MAX_NAME: 16,
  MIN_NAME: 3,

  sanitizeUsername: function(name) {
    if (typeof name !== 'string') return null;
    name = name.trim();
    if (name.length < this.MIN_NAME || name.length > this.MAX_NAME) return null;
    if (!/^[a-zA-Z0-9_]+$/.test(name)) return null;
    return name;
  },

  getUsername: function() {
    try {
      return localStorage.getItem(this.STORAGE_KEY) || '';
    } catch (err) {
      return '';
    }
  },

  setUsername: function(name) {
    var clean = this.sanitizeUsername(name);
    if (!clean) return null;
    try {
      localStorage.setItem(this.STORAGE_KEY, clean);
    } catch (err) {
      return null;
    }
    return clean;
  },

  computeScore: function(pickles, bonus) {
    return (pickles || 0) + (bonus || 0);
  },

  fetch: function(mode) {
    var m = mode === 'desktop' ? 'desktop' : 'headset';
    return fetch('/api/leaderboard?mode=' + encodeURIComponent(m))
      .then(function(res) { return res.json(); })
      .catch(function() { return { mode: m, entries: [] }; });
  },

  submit: function(mode, stats) {
    var username = this.getUsername();
    if (!username) {
      return Promise.resolve({ ok: false, reason: 'no_username' });
    }

    var pickles = stats.pickles || 0;
    var bonus = stats.bonus || 0;
    var time = stats.time || 0;
    var score = this.computeScore(pickles, bonus);

    return fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: username,
        mode: mode === 'desktop' ? 'desktop' : 'headset',
        pickles: pickles,
        bonus: bonus,
        time: time,
        score: score
      })
    })
      .then(function(res) { return res.json(); })
      .catch(function() { return { ok: false, reason: 'network' }; });
  },

  bindUsernameInput: function(inputEl, statusEl) {
    if (!inputEl) return;
    var saved = this.getUsername();
    if (saved) inputEl.value = saved;

    var this_ = this;
    function syncStatus() {
      if (!statusEl) return;
      var clean = this_.sanitizeUsername(inputEl.value);
      if (!clean) {
        statusEl.textContent = 'Use 3-16 letters, numbers, or _';
        statusEl.className = 'username-status bad';
      } else {
        statusEl.textContent = 'Playing as ' + clean;
        statusEl.className = 'username-status good';
      }
    }

    inputEl.addEventListener('input', syncStatus);
    syncStatus();
  },

  requireUsername: function(inputEl) {
    var clean = this.sanitizeUsername(inputEl ? inputEl.value : this.getUsername());
    if (!clean) return null;
    this.setUsername(clean);
    return clean;
  }
};
