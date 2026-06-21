var Trivia = {
  active: false,
  answered: false,
  overlay: null,
  questionEl: null,
  optionsEl: null,
  resultEl: null,
  current: null,
  onComplete: null,

  CORRECT_POINTS: 75,
  WRONG_POINTS: -40,

  QUESTIONS: [
    {
      text: "Which marine creature's heart is located inside its head?",
      options: ['Shrimp', 'Penguin', 'Octopus'],
      correct: 0
    },
    {
      text: 'Where is Hack Club HQ?',
      options: ['California', 'Texas', 'Vermont'],
      correct: 2
    }
  ],

  init: function() {
    this.overlay = document.getElementById('trivia-overlay');
    this.questionEl = document.getElementById('trivia-question');
    this.optionsEl = document.getElementById('trivia-options');
    this.resultEl = document.getElementById('trivia-result');
    if (!this.optionsEl) return;

    var this_ = this;
    this.optionsEl.addEventListener('click', function(e) {
      var btn = e.target.closest('.trivia-option');
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-idx'), 10);
      if (!isNaN(idx)) this_.pick(idx);
    });
  },

  pickQuestion: function() {
    var q = this.QUESTIONS[Math.floor(Math.random() * this.QUESTIONS.length)];
    var order = [0, 1, 2];
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
    var options = [];
    var correct = 0;
    for (var k = 0; k < order.length; k++) {
      options.push(q.options[order[k]]);
      if (order[k] === q.correct) correct = k;
    }
    return { text: q.text, options: options, correct: correct };
  },

  formatDelta: function(value) {
    return value >= 0 ? '+' + value : String(value);
  },

  resetUI: function() {
    if (this.resultEl) {
      this.resultEl.textContent = '';
      this.resultEl.className = 'trivia-result';
    }
  },

  renderOptions: function() {
    if (!this.optionsEl || !this.current) return;
    this.optionsEl.innerHTML = '';
    for (var i = 0; i < this.current.options.length; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'trivia-option';
      btn.setAttribute('data-idx', String(i));
      btn.textContent = this.current.options[i];
      this.optionsEl.appendChild(btn);
    }
  },

  open: function(onComplete) {
    if (!this.overlay) this.init();
    this.current = this.pickQuestion();
    this.onComplete = onComplete;
    this.answered = false;
    this.active = true;
    this.resetUI();
    if (this.questionEl) this.questionEl.textContent = this.current.text;
    this.renderOptions();
    if (this.overlay) this.overlay.classList.remove('hidden');
  },

  pick: function(index) {
    if (!this.active || this.answered || !this.current) return;
    this.answered = true;
    var correct = index === this.current.correct;
    var delta = correct ? this.CORRECT_POINTS : this.WRONG_POINTS;

    var buttons = this.optionsEl.querySelectorAll('.trivia-option');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.add('disabled');
      buttons[i].disabled = true;
      if (i === this.current.correct) buttons[i].classList.add('correct');
      if (i === index && !correct) buttons[i].classList.add('wrong');
      if (i === index) buttons[i].classList.add('picked');
    }

    if (this.resultEl) {
      this.resultEl.textContent = correct
        ? 'CORRECT! ' + this.formatDelta(delta) + ' BONUS'
        : 'WRONG! ' + this.formatDelta(delta) + ' BONUS';
      this.resultEl.className = 'trivia-result' + (correct ? ' win' : ' lose');
    }

    if (typeof GameSFX !== 'undefined') {
      if (correct) GameSFX.playBoxWin();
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
    this.answered = false;
    this.current = null;
    if (this.overlay) this.overlay.classList.add('hidden');
  }
};
