/*
 * Muse IMU + EEG client for webgl-water.
 * IMU: head tilt -> sphere position (browser).
 * EEG mouth-open: Python bridge at full sample rate -> jump trigger.
 */

var MuseIMU = {
  ws: null,
  connected: false,
  museState: 'idle',
  message: '',
  tilt: { pitch: 0, roll: 0, depth: 0 },
  onUpdate: null,
  onStatus: null,
  onMouthOpen: null,
  onMouthStatus: null,
  mouthCalibrated: false,
  mouthScore: 0,
  mouthThreshold: 0,
  mouthCalibrationPhase: 'idle',

  _neutralAcc: null,
  _neutralGravityUnit: null,
  _gravityLP: null,
  _lastTimestamp: null,
  _squatVelocity: 0,
  _squatDepth: 0,
  _smoothPitch: 0,
  _smoothRoll: 0,
  _smoothDepth: 0,
  _training: false,

  sendCommand: function(command) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(command));
    }
  },

  startMouthTraining: function() {
    this._training = true;
    this.mouthCalibrated = false;
    this.mouthCalibrationPhase = 'baseline';
    this.sendCommand({ command: 'calibrate', mode: 'mouth_open' });
    this._emitMouthStatus('Starting mouth calibration…', 0, false, 0);
  },

  _applyMouthTelemetry: function(msg) {
    if (msg.mouth_score !== undefined) this.mouthScore = msg.mouth_score;
    if (msg.mouth_threshold !== undefined) this.mouthThreshold = msg.mouth_threshold;
    if (msg.mouth_calibration_phase !== undefined) {
      this.mouthCalibrationPhase = msg.mouth_calibration_phase;
    }
    if (msg.mouth_calibrated !== undefined) {
      this.mouthCalibrated = msg.mouth_calibrated;
      if (msg.mouth_calibrated) this._training = false;
    }
    var text = msg.mouth_status || msg.status || '';
    if (!text && this._training) {
      if (this.mouthCalibrationPhase === 'baseline') {
        text = 'Mouth closed, stay still (2.5s)';
      } else if (this.mouthCalibrationPhase === 'open') {
        text = 'Open mouth firmly 4–5 times (4s)';
      }
    }
    if (!text && this.mouthCalibrated) {
      text = 'Calibrated — open mouth to jump';
    }
    if (text || msg.mouth_score !== undefined) {
      this._emitMouthStatus(
        text || 'Mouth jump',
        this.mouthScore,
        this.mouthCalibrated,
        this.mouthThreshold
      );
    }
  },

  _emitMouthStatus: function(text, score, calibrated, threshold) {
    this.mouthScore = score;
    this.mouthCalibrated = calibrated;
    if (threshold !== undefined) this.mouthThreshold = threshold;
    if (this.onMouthStatus) {
      this.onMouthStatus(text, score, calibrated, this.mouthThreshold, this.mouthCalibrationPhase);
    }
  },

  connect: function(url) {
    var self = this;
    if (this.ws) this.ws.close();

    this.ws = new WebSocket(url || this._defaultUrl());
    this.ws.onopen = function() {
      self.connected = true;
      self._emitStatus('connecting', 'IMU relay connected');
    };
    this.ws.onclose = function() {
      self.connected = false;
      self._emitStatus('idle', 'IMU relay disconnected');
      setTimeout(function() { self.connect(url); }, 2000);
    };
    this.ws.onerror = function() {
      self._emitStatus('error', 'IMU relay error');
    };
    this.ws.onmessage = function(event) {
      self._handleMessage(JSON.parse(event.data));
    };
  },

  _defaultUrl: function() {
    var protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return protocol + '//' + location.host + '/imu';
  },

  _emitStatus: function(state, message) {
    this.museState = state;
    this.message = message;
    if (this.onStatus) this.onStatus(state, message);
  },

  _handleMessage: function(msg) {
    if (msg.type === 'status') {
      this._emitStatus(msg.state || this.museState, msg.message || '');
      return;
    }
    if (msg.type === 'error') {
      this._emitStatus('error', msg.message || 'Unknown error');
      return;
    }
    if (msg.type === 'mouth_open') {
      if (this.mouthCalibrated && this.onMouthOpen) {
        this.onMouthOpen();
      }
      if (msg.status) {
        this._emitMouthStatus(
          msg.status,
          this.mouthScore,
          this.mouthCalibrated,
          this.mouthThreshold
        );
      }
      return;
    }
    if (msg.type === 'calibration' && msg.mode === 'mouth_open') {
      this._applyMouthTelemetry(msg);
      return;
    }
    if (msg.type === 'telemetry' || msg.type === 'imu') {
      if (msg.acc) {
        this._updateTilt(msg.acc, msg.gyro, msg.timestamp || Date.now() / 1000);
      }
      if (msg.mouth_score !== undefined || msg.mouth_status !== undefined) {
        this._applyMouthTelemetry(msg);
      }
      if (msg.acc || msg.eeg) {
        this._emitStatus('streaming', 'Tilt to move - squat to dive - train mouth to jump');
      }
    }
  },

  _normAcc: function(acc) {
    var len = Math.sqrt(acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]) || 1;
    return [acc[0] / len, acc[1] / len, acc[2] / len];
  },

  _tiltFromAcc: function(acc) {
    var pitch = Math.atan2(-acc[0], Math.sqrt(acc[1] * acc[1] + acc[2] * acc[2]));
    var roll = Math.atan2(acc[2], acc[1]);
    return { pitch: pitch, roll: roll };
  },

  _depthFromTilt: function(acc) {
    var n = this._normAcc(acc);
    var n0 = this._neutralGravityUnit;
    var fromY = Math.max(0, n0[1] - n[1]);
    var fromZ = Math.max(0, n[2] - n0[2]);
    var pitch = this._tiltFromAcc(acc).pitch - this._tiltFromAcc(this._neutralAcc).pitch;
    var fromPitch = Math.max(0, pitch) * 0.55;
    return Math.min(1, fromY * 3.0 + fromZ * 2.5 + fromPitch);
  },

  _updateSquatDepth: function(acc, gyro, dt) {
    if (dt <= 0) return;

    var alpha = 0.94;
    this._gravityLP[0] = alpha * this._gravityLP[0] + (1 - alpha) * acc[0];
    this._gravityLP[1] = alpha * this._gravityLP[1] + (1 - alpha) * acc[1];
    this._gravityLP[2] = alpha * this._gravityLP[2] + (1 - alpha) * acc[2];

    var linX = acc[0] - this._gravityLP[0];
    var linY = acc[1] - this._gravityLP[1];
    var linZ = acc[2] - this._gravityLP[2];
    var g0 = this._neutralGravityUnit;
    var linAlongG = linX * g0[0] + linY * g0[1] + linZ * g0[2];

    var accMag = Math.sqrt(acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]);
    var magDrop = Math.max(0, 1.0 - accMag);
    var magRise = Math.max(0, accMag - 1.0);

    var rawDropY = Math.max(0, this._neutralAcc[1] - acc[1]);
    var rawRiseY = Math.max(0, acc[1] - this._neutralAcc[1]);
    var rawDropX = Math.max(0, this._neutralAcc[0] - acc[0]);
    var rawDropZ = Math.max(0, acc[2] - this._neutralAcc[2]);

    var diffX = acc[0] - this._neutralAcc[0];
    var diffY = acc[1] - this._neutralAcc[1];
    var diffZ = acc[2] - this._neutralAcc[2];
    var diffMag = Math.sqrt(diffX * diffX + diffY * diffY + diffZ * diffZ);

    var gyroDown = 0;
    var gyroMotion = 0;
    if (gyro && gyro.length >= 3) {
      gyroDown = Math.max(0, gyro[1]) / 45;
      gyroMotion = (Math.abs(gyro[0]) + Math.abs(gyro[1]) + Math.abs(gyro[2])) / 120;
    }

    var diveSignal =
      magDrop * 18 +
      rawDropY * 14 +
      rawDropX * 6 +
      rawDropZ * 6 +
      diffMag * 10 +
      Math.max(0, -linAlongG) * 12 +
      gyroDown * 0.8 +
      gyroMotion * 0.35;

    var surfaceSignal =
      magRise * 10 +
      rawRiseY * 8 +
      Math.max(0, linAlongG) * 8;

    this._squatDepth += (diveSignal - surfaceSignal) * dt * 2.8;
    this._squatDepth = Math.max(0, Math.min(1, this._squatDepth));
  },

  _updateTilt: function(acc, gyro, timestamp) {
    if (!acc || acc.length < 3) return;

    var dt = this._lastTimestamp ? Math.min(0.15, timestamp - this._lastTimestamp) : 0;
    this._lastTimestamp = timestamp;

    if (!this._neutralAcc) {
      this._neutralAcc = [acc[0], acc[1], acc[2]];
      this._neutralGravityUnit = this._normAcc(this._neutralAcc);
      this._gravityLP = [acc[0], acc[1], acc[2]];
      this._emitStatus('streaming', 'Stand normally — tilt to move, squat to dive (R to recenter)');
      return;
    }

    this._updateSquatDepth(acc, gyro, dt);

    var current = this._tiltFromAcc(acc);
    var neutral = this._tiltFromAcc(this._neutralAcc);
    var pitch = current.pitch - neutral.pitch;
    var roll = current.roll - neutral.roll;
    var tiltDepth = this._depthFromTilt(acc);
    var depth = Math.min(1, Math.max(tiltDepth, this._squatDepth));
    depth = Math.min(1, depth * (1 + this._squatDepth * 0.5));

    this._smoothPitch += (pitch - this._smoothPitch) * 0.25;
    this._smoothRoll += (roll - this._smoothRoll) * 0.25;
    this._smoothDepth += (depth - this._smoothDepth) * 0.5;

    this.tilt.pitch = this._smoothPitch;
    this.tilt.roll = this._smoothRoll;
    this.tilt.depth = this._smoothDepth;

    if (this.onUpdate) this.onUpdate(this.tilt);
  },

  reset: function() {
    this._neutralAcc = null;
    this._neutralGravityUnit = null;
    this._gravityLP = null;
    this._lastTimestamp = null;
    this._squatDepth = 0;
    this._smoothPitch = 0;
    this._smoothRoll = 0;
    this._smoothDepth = 0;
    this.tilt = { pitch: 0, roll: 0, depth: 0 };
    if (this.onUpdate) this.onUpdate(this.tilt);
  }
};
