var Trivia = {
  active: false,
  answered: false,
  overlay: null,
  questionEl: null,
  subEl: null,
  optionsEl: null,
  resultEl: null,
  cardEl: null,
  current: null,
  onComplete: null,
  askedQuestionIndices: [],
  triviaOpenCount: 0,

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
    },
    {
      text: 'Who is the real Darlene Wu?',
      kind: 'faces',
      sub: 'Pick a face. Everyone wins something.',
      options: [
        { image: 'darlenewu1.jpeg' },
        { image: 'darlenewu2.jpeg' },
        { image: 'darlenewu3.jpeg' },
        { image: 'darlenewu4.jpeg' }
      ],
      correct: 2,
      optionPoints: [25, 25, 150, 25],
      resultMessage: 'We are all Darlene Wu'
    }
  ],

  init: function() {
    this.overlay = document.getElementById('trivia-overlay');
    this.questionEl = document.getElementById('trivia-question');
    this.subEl = document.getElementById('trivia-sub');
    this.optionsEl = document.getElementById('trivia-options');
    this.resultEl = document.getElementById('trivia-result');
    this.cardEl = this.overlay ? this.overlay.querySelector('.trivia-card') : null;
    this.resetSession();
    if (!this.optionsEl) return;

    var this_ = this;
    this.optionsEl.addEventListener('click', function(e) {
      var btn = e.target.closest('.trivia-option');
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-idx'), 10);
      if (!isNaN(idx)) this_.pick(idx);
    });
  },

  DARLENE_QUESTION_INDEX: 2,

  resetSession: function() {
    this.askedQuestionIndices = [];
    this.triviaOpenCount = 0;
  },

  pickQuestion: function() {
    var available = [];
    for (var i = 0; i < this.QUESTIONS.length; i++) {
      if (this.askedQuestionIndices.indexOf(i) === -1) available.push(i);
    }
    if (!available.length) {
      this.askedQuestionIndices = [];
      for (var j = 0; j < this.QUESTIONS.length; j++) available.push(j);
    }

    var qIdx;
    if (this.triviaOpenCount === 0 &&
        available.indexOf(this.DARLENE_QUESTION_INDEX) !== -1) {
      qIdx = this.DARLENE_QUESTION_INDEX;
    } else {
      qIdx = available[Math.floor(Math.random() * available.length)];
    }
    this.askedQuestionIndices.push(qIdx);
    this.triviaOpenCount++;

    var q = this.QUESTIONS[qIdx];
    var count = q.options.length;
    var order = [];
    for (var n = 0; n < count; n++) order.push(n);
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
    var options = [];
    var optionPoints = q.optionPoints ? [] : null;
    var correct = 0;
    for (var k = 0; k < order.length; k++) {
      options.push(q.options[order[k]]);
      if (optionPoints) optionPoints.push(q.optionPoints[order[k]]);
      if (order[k] === q.correct) correct = k;
    }
    return {
      text: q.text,
      kind: q.kind || 'text',
      sub: q.sub,
      options: options,
      correct: correct,
      optionPoints: optionPoints,
      resultMessage: q.resultMessage,
      questionIndex: qIdx
    };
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
    this.optionsEl.className = 'trivia-options' +
      (this.current.kind === 'faces' ? ' trivia-options-faces' : '');
    for (var i = 0; i < this.current.options.length; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'trivia-option' +
        (this.current.kind === 'faces' ? ' trivia-option-face' : '');
      btn.setAttribute('data-idx', String(i));
      if (this.current.kind === 'faces') {
        var img = document.createElement('img');
        img.src = this.current.options[i].image;
        img.alt = 'Darlene Wu candidate ' + (i + 1);
        img.className = 'trivia-face-img';
        btn.appendChild(img);
      } else {
        btn.textContent = this.current.options[i];
      }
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
    if (this.subEl) {
      this.subEl.textContent = this.current.sub ||
        'Right answer earns points. Wrong answer loses points.';
    }
    if (this.cardEl) {
      this.cardEl.classList.toggle('trivia-card-faces', this.current.kind === 'faces');
    }
    this.renderOptions();
    if (this.overlay) this.overlay.classList.remove('hidden');
  },

  pick: function(index) {
    if (!this.active || this.answered || !this.current) return;
    this.answered = true;
    var correct = index === this.current.correct;
    var delta = this.current.optionPoints
      ? this.current.optionPoints[index]
      : (correct ? this.CORRECT_POINTS : this.WRONG_POINTS);
    var alwaysWin = !!this.current.resultMessage;

    var buttons = this.optionsEl.querySelectorAll('.trivia-option');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.add('disabled');
      buttons[i].disabled = true;
      if (i === this.current.correct) buttons[i].classList.add('correct');
      if (i === index && !correct && !alwaysWin) buttons[i].classList.add('wrong');
      if (i === index) buttons[i].classList.add('picked');
    }

    if (this.resultEl) {
      if (this.current.resultMessage) {
        this.resultEl.textContent = this.current.resultMessage + ' ' + this.formatDelta(delta) + ' BONUS';
        this.resultEl.className = 'trivia-result win';
      } else {
        this.resultEl.textContent = correct
          ? 'CORRECT! ' + this.formatDelta(delta) + ' BONUS'
          : 'WRONG! ' + this.formatDelta(delta) + ' BONUS';
        this.resultEl.className = 'trivia-result' + (correct ? ' win' : ' lose');
      }
    }

    if (typeof GameSFX !== 'undefined') {
      if (correct || alwaysWin) GameSFX.playBoxWin();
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
