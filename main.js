/*
 * WebGL Water
 * http://madebyevan.com/webgl-water/
 *
 * Copyright 2011 Evan Wallace
 * Released under the MIT license
 */

function text2html(text) {
  return String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

var FILE_PROTOCOL_MSG =
  'This game cannot run from a file on your computer.<br><br>' +
  '1. Open Terminal in the webgl-water folder<br>' +
  '2. Run: <b>npm start</b><br>' +
  '3. In Safari, open: <a href="http://localhost:8080" style="color:#d4000f">http://localhost:8080</a>';

function handleError(text) {
  var msg = String(text == null ? '' : text);
  if ((msg === 'Script error.' || msg.indexOf('security reasons') !== -1 ||
       msg.indexOf('serve this page over') !== -1) &&
      window.location.protocol === 'file:') {
    msg = FILE_PROTOCOL_MSG;
  }
  var html = text2html(msg);
  if (html == 'WebGL not supported') {
    html = 'Your browser does not support WebGL.<br>Please see\
    <a href="http://www.khronos.org/webgl/wiki/Getting_a_WebGL_Implementation">\
    Getting a WebGL Implementation</a>.';
  }
  var loading = document.getElementById('loading');
  if (!loading) {
    console.error(msg);
    return;
  }
  loading.innerHTML = html;
  loading.style.zIndex = 1;
  loading.style.padding = '0 24px';
  loading.style.lineHeight = '1.5';
  loading.style.fontSize = '14px';
}

window.onerror = function(message) {
  handleError(message);
  return false;
};

if (window.location.protocol === 'file:' || window.__STOP_GAME__) {
  handleError(FILE_PROTOCOL_MSG);
  throw new Error('Open http://localhost:8080 after running npm start');
}

var gl = GL.create();
var water;
var cubemap;
var renderer;
var squareStream;
var CAMERA_HEIGHT = 0.72 * POOL.maxHalf;
var CAMERA_DISTANCE = 1.95 * POOL.maxHalf;
var CAMERA_LOOK_OFFSET = 0.1;
var cameraShake = 0;
var shakePhase = 0;
var CAMERA_SHAKE_DECAY = 4.5;
var sharkYaw = 0;

// Sphere physics info
var useSpherePhysics = false;
var center;
var oldCenter;
var velocity;
var gravity;
var radius;
var paused = false;

function getPlayMode() {
  var match = window.location.search.match(/[?&]mode=(desktop|headset)/);
  return match && match[1] === 'desktop' ? 'desktop' : 'headset';
}

var playMode = getPlayMode();
var desktopMode = playMode === 'desktop';
var useMuseIMU = !desktopMode;
var MAX_HEALTH = 100;
var gameHealth = MAX_HEALTH;
var pickleHits = 0;
var bonusPoints = 0;
var gameTime = 0;
var gameOver = false;
var scratchMode = false;
var jackpotRewardIndex = 2;
var IMU_TILT_RANGE = 0.85;
var imuTargetX = 0;
var imuTargetZ = 0;
var imuTargetDepth = 0;
var imuCurrentDepth = 0;
var IMU_DEPTH_RANGE = 0.55;
var desktopLane = 1;

function getDesktopLaneXs() {
  var spread = POOL.halfX * 0.55;
  return [-spread, 0, spread];
}
var SURFACE_Y = 0;
var SURFACE_SINK = -0.16;
var JUMP_VELOCITY = 3.8;
var JUMP_GRAVITY = -8;
var isJumping = false;
var isSplashing = false;
var splashVelocity = 0;
var SPLASH_SINK = 0.1;
var SPLASH_SPRING = 50;
var SPLASH_DAMPING = 9;

function getSurfaceY() {
  var extraSink = useMuseIMU ? imuCurrentDepth : 0;
  return SURFACE_Y + radius - SURFACE_SINK - extraSink;
}

function clampSphereXZ() {
  center.x = Math.max(-POOL.halfX + radius, Math.min(POOL.halfX - radius, center.x));
  center.z = Math.max(-POOL.halfZ + radius, Math.min(POOL.halfZ - radius, center.z));
}

function applySphereHeight() {
  center.y = getSurfaceY();
}

function isOnSurface() {
  return !isJumping && !isSplashing &&
    Math.abs(center.y - getSurfaceY()) < 0.04 && velocity.y <= 0.05 && Math.abs(splashVelocity) < 0.05;
}

function tryJump() {
  if (scratchMode) return;
  if (isOnSurface()) {
    velocity.y = JUMP_VELOCITY;
    isJumping = true;
  }
}

function startSplash(impact) {
  var surface = getSurfaceY();
  var power = Math.min(1.2, Math.max(0.25, impact));
  water.addDrop(center.x, center.z, 0.03 + power * 0.05, 0.02 + power * 0.06);
  water.addDrop(center.x, center.z, 0.015 + power * 0.025, -0.01 - power * 0.02);
  center.y = surface;
  splashVelocity = -Math.min(2.2, power * 2.0);
  isJumping = false;
  isSplashing = true;
  velocity.y = 0;
}

function updateSplash(seconds) {
  var surface = getSurfaceY();
  var displacement = center.y - surface;
  splashVelocity += (-displacement * SPLASH_SPRING - splashVelocity * SPLASH_DAMPING) * seconds;
  center.y += splashVelocity * seconds;

  if (center.y < surface - SPLASH_SINK * 1.5) {
    center.y = surface - SPLASH_SINK * 1.5;
    splashVelocity *= 0.3;
  }

  if (Math.abs(displacement) < 0.006 && Math.abs(splashVelocity) < 0.04) {
    isSplashing = false;
    splashVelocity = 0;
    center.y = surface;
  }
}

function triggerCameraShake(strength) {
  cameraShake = Math.min(1.2, cameraShake + strength);
}

function getCameraPosition() {
  return {
    x: center.x,
    y: center.y + CAMERA_HEIGHT,
    z: center.z + CAMERA_DISTANCE
  };
}

function setupCamera() {
  var shakeAmount = cameraShake * POOL.maxHalf * 0.12;
  var camX = center.x + Math.sin(shakePhase * 19.7) * shakeAmount;
  var camY = center.y + CAMERA_HEIGHT + Math.cos(shakePhase * 23.1) * shakeAmount * 0.7;
  var camZ = center.z + CAMERA_DISTANCE + Math.sin(shakePhase * 15.3) * shakeAmount * 0.5;
  var targetY = center.y + CAMERA_LOOK_OFFSET + Math.cos(shakePhase * 17.9) * shakeAmount * 0.25;
  var targetX = center.x + Math.sin(shakePhase * 13.7) * shakeAmount * 0.2;
  gl.matrixMode(gl.MODELVIEW);
  gl.loadIdentity();
  gl.lookAt(camX, camY, camZ, targetX, targetY, center.z, 0, 1, 0);
}

window.onload = function() {
  var ratio = window.devicePixelRatio || 1;

  document.body.appendChild(gl.canvas);
  gl.clearColor(0, 0, 0, 1);

  water = new Water();
  renderer = new Renderer();
  cubemap = new Cubemap({
    xneg: document.getElementById('xneg'),
    xpos: document.getElementById('xpos'),
    yneg: document.getElementById('ypos'),
    ypos: document.getElementById('ypos'),
    zneg: document.getElementById('zneg'),
    zpos: document.getElementById('zpos')
  });

  if (!water.textureA.canDrawTo() || !water.textureB.canDrawTo()) {
    throw new Error('Rendering to floating-point textures is required but not supported');
  }

  document.getElementById('loading').innerHTML = 'Loading shark...';
  SharkModel.load('models/shark.obj', function(shark) {
    renderer.setShark(shark);
    document.getElementById('loading').innerHTML = 'Loading pickles...';
    PropModel.load('models/pickle.obj', function(pickle) {
      squareStream = new SquareStream({
        mesh: pickle.mesh,
        laneXs: desktopMode ? getDesktopLaneXs() : null
      });
      startApp(ratio);
    }, handleError, { yawRotation: -Math.PI * 0.5 });
  }, function(err) {
    handleError(err);
  });
};

function startApp(ratio) {
  radius = 0.12;
  center = new GL.Vector(0, getSurfaceY(), 0);
  oldCenter = new GL.Vector(center.x, center.y, center.z);
  velocity = new GL.Vector();
  gravity = new GL.Vector(0, -4, 0);

  function onresize() {
    var width = innerWidth;
    var height = innerHeight;
    gl.canvas.width = width * ratio;
    gl.canvas.height = height * ratio;
    gl.canvas.style.width = width + 'px';
    gl.canvas.style.height = height + 'px';
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.matrixMode(gl.PROJECTION);
    gl.loadIdentity();
    gl.perspective(45, gl.canvas.width / gl.canvas.height, 0.01, 100);
    gl.matrixMode(gl.MODELVIEW);
    draw();
  }

  for (var i = 0; i < 20; i++) {
    water.addDrop(
      Math.random() * POOL.halfX * 2 - POOL.halfX,
      Math.random() * POOL.halfZ * 2 - POOL.halfZ,
      0.03, (i & 1) ? 0.01 : -0.01
    );
  }

  document.getElementById('loading').innerHTML = '';
  onresize();

  GameHUD.init();
  GameHUD.setPlayMode(playMode);
  if (desktopMode) document.body.classList.add('desktop-mode');
  ScratchTicket.init();
  MysteryBoxes.init();
  Trivia.init();
  PennySlots.init();
  GameHUD.update({
    health: gameHealth,
    maxHealth: MAX_HEALTH,
    pickles: pickleHits,
    bonus: bonusPoints,
    time: gameTime,
    paused: paused,
    gameOver: gameOver
  });

  function finishJackpotReward() {
    scratchMode = false;
    GameHUD.update(hudStats());
  }

  function openJackpotReward() {
    scratchMode = true;
    var kind = jackpotRewardIndex % 4;
    if (kind === 0) {
      ScratchTicket.open(function(earned) {
        bonusPoints += earned;
        jackpotRewardIndex++;
        finishJackpotReward();
      });
    } else if (kind === 1) {
      MysteryBoxes.open(function(delta) {
        bonusPoints += delta;
        jackpotRewardIndex++;
        finishJackpotReward();
      });
    } else if (kind === 2) {
      Trivia.open(function(delta) {
        bonusPoints += delta;
        jackpotRewardIndex++;
        finishJackpotReward();
      });
    } else {
      PennySlots.open(function(delta) {
        bonusPoints += delta;
        jackpotRewardIndex++;
        finishJackpotReward();
      });
    }
  }

  function onPickleCrunch(box, size) {
    triggerCameraShake(0.45 + size * 0.8);
    water.addDrop(box.x, box.z, 0.02 + size * 0.04, 0.012);
    pickleHits++;
    GameSFX.playPickleCrunch(size);

    if (box.jackpot) {
      openJackpotReward();
      return;
    }
  }

  function submitRunToLeaderboard() {
    if (typeof Leaderboard === 'undefined') return;
    Leaderboard.submit(playMode, {
      pickles: pickleHits,
      bonus: bonusPoints,
      time: gameTime
    }).then(function(result) {
      if (!result || !result.ok) {
        if (result && result.reason === 'no_username') {
          GameHUD.setLeaderboardNote('Set a username on the main menu to save your score.', true);
        }
        return;
      }
      var modeLabel = playMode === 'desktop' ? 'Desktop' : 'Headset';
      GameHUD.setLeaderboardNote('Saved to ' + modeLabel + ' leaderboard - rank #' + result.rank + '!');
    });
  }

  function onRunEnded() {
    gameOver = true;
    paused = true;
    JawsMusic.pause();
    GameHUD.showGameOver(pickleHits, gameTime, bonusPoints);
    submitRunToLeaderboard();
  }

  function hudStats() {
    return {
      health: gameHealth,
      maxHealth: MAX_HEALTH,
      pickles: pickleHits,
      bonus: bonusPoints,
      time: gameTime,
      paused: paused,
      gameOver: gameOver
    };
  }

  function resetRound() {
    gameHealth = MAX_HEALTH;
    pickleHits = 0;
    bonusPoints = 0;
    gameTime = 0;
    gameOver = false;
    paused = false;
    scratchMode = false;
    jackpotRewardIndex = 2;
    if (typeof Trivia !== 'undefined') Trivia.resetSession();
    cameraShake = 0;
    isJumping = false;
    isSplashing = false;
    splashVelocity = 0;
    imuTargetX = 0;
    imuTargetZ = 0;
    imuTargetDepth = 0;
    imuCurrentDepth = 0;
    desktopLane = 1;

    center.x = 0;
    center.z = 0;
    applySphereHeight();
    oldCenter.x = center.x;
    oldCenter.y = center.y;
    oldCenter.z = center.z;
    velocity = new GL.Vector();
    sharkYaw = 0;
    renderer.sharkYaw = 0;

    if (squareStream) squareStream.reset(getCameraPosition());
    if (typeof ScratchTicket !== 'undefined') ScratchTicket.close();
    if (typeof MysteryBoxes !== 'undefined') MysteryBoxes.close();
    if (typeof Trivia !== 'undefined') Trivia.close();
    if (typeof PennySlots !== 'undefined') PennySlots.close();

    GameHUD.hideGameOver();
    GameHUD.update(hudStats());

    JawsMusic.resume();
  }

  GameHUD.onPlayAgain(resetRound);
  GameHUD.onMainMenu(function() {
    window.location.href = 'index.html';
  });

  JawsMusic.bindStartOnInteraction();
  if (typeof GameSFX !== 'undefined') {
    var warmSfx = function() { GameSFX.warmup(); };
    document.addEventListener('mousedown', warmSfx, { once: true });
    document.addEventListener('touchstart', warmSfx, { once: true });
    document.addEventListener('keydown', warmSfx, { once: true });
  }

  if (useMuseIMU && typeof MuseIMU !== 'undefined') {
    MuseIMU.onStatus = function(state, message) {
      GameHUD.setMuseStatus(state, message);
    };
    MuseIMU.onUpdate = function(tilt) {
      imuTargetX = -tilt.roll * IMU_TILT_RANGE;
      imuTargetZ = tilt.pitch * IMU_TILT_RANGE;
      imuTargetDepth = tilt.depth * IMU_DEPTH_RANGE;
    };
    MuseIMU.onMouthOpen = tryJump;
    MuseIMU.onMouthStatus = function(text, score, calibrated, threshold, phase) {
      GameHUD.setMouthStatus(text, score, calibrated, threshold, phase);
    };
    GameHUD.onTrainClick(function() {
      MuseIMU.startMouthTraining();
    });
    MuseIMU.connect();
  }

  var requestAnimationFrame =
    window.requestAnimationFrame ||
    window.webkitRequestAnimationFrame ||
    function(callback) { setTimeout(callback, 0); };

  var prevTime = new Date().getTime();
  function animate() {
    var nextTime = new Date().getTime();
    if (!paused) {
      update((nextTime - prevTime) / 1000);
      draw();
    }
    prevTime = nextTime;
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  window.onresize = onresize;

  var prevHit;
  var planeNormal;
  var mode = -1;
  var MODE_ADD_DROPS = 0;
  var MODE_MOVE_SPHERE = 1;

  var oldX, oldY;

  function startDrag(x, y) {
    if (scratchMode) return;
    if (desktopMode) return;
    oldX = x;
    oldY = y;
    setupCamera();
    var tracer = new GL.Raytracer();
    var ray = tracer.getRayForPixel(x * ratio, y * ratio);
    var pointOnPlane = tracer.eye.add(ray.multiply(-tracer.eye.y / ray.y));
    var sphereHitTest = GL.Raytracer.hitTestSphere(tracer.eye, ray, center, radius);
    if (sphereHitTest) {
      mode = MODE_MOVE_SPHERE;
      prevHit = sphereHitTest.hit;
      planeNormal = tracer.getRayForPixel(gl.canvas.width / 2, gl.canvas.height / 2).negative();
    } else if (Math.abs(pointOnPlane.x) < POOL.halfX && Math.abs(pointOnPlane.z) < POOL.halfZ) {
      mode = MODE_ADD_DROPS;
      duringDrag(x, y);
    } else {
      mode = -1;
    }
  }

  function duringDrag(x, y) {
    if (desktopMode) return;
    switch (mode) {
      case MODE_ADD_DROPS: {
        var tracer = new GL.Raytracer();
        var ray = tracer.getRayForPixel(x * ratio, y * ratio);
        var pointOnPlane = tracer.eye.add(ray.multiply(-tracer.eye.y / ray.y));
        water.addDrop(pointOnPlane.x, pointOnPlane.z, 0.03, 0.01);
        if (paused) {
          water.updateNormals();
          renderer.updateCaustics(water);
        }
        break;
      }
      case MODE_MOVE_SPHERE: {
        setupCamera();
        var tracer = new GL.Raytracer();
        var ray = tracer.getRayForPixel(x * ratio, y * ratio);
        var t = -planeNormal.dot(tracer.eye.subtract(prevHit)) / planeNormal.dot(ray);
        var nextHit = tracer.eye.add(ray.multiply(t));
        center = center.add(nextHit.subtract(prevHit));
        center.x = Math.max(-POOL.halfX + radius, Math.min(POOL.halfX - radius, center.x));
        center.z = Math.max(-POOL.halfZ + radius, Math.min(POOL.halfZ - radius, center.z));
        applySphereHeight();
        prevHit = nextHit;
        if (paused) renderer.updateCaustics(water);
        break;
      }
    }
    oldX = x;
    oldY = y;
    if (paused) draw();
  }

  function stopDrag() {
    mode = -1;
  }

  document.onmousedown = function(e) {
    if (e.target !== gl.canvas) return;
    e.preventDefault();
    startDrag(e.pageX, e.pageY);
  };

  document.onmousemove = function(e) {
    if (e.target !== gl.canvas && mode === -1) return;
    duringDrag(e.pageX, e.pageY);
  };

  document.onmouseup = function() {
    stopDrag();
  };

  document.ontouchstart = function(e) {
    if (e.touches.length === 1 && e.target === gl.canvas) {
      e.preventDefault();
      startDrag(e.touches[0].pageX, e.touches[0].pageY);
    }
  };

  document.ontouchmove = function(e) {
    if (e.touches.length === 1) {
      duringDrag(e.touches[0].pageX, e.touches[0].pageY);
    }
  };

  document.ontouchend = function(e) {
    if (e.touches.length == 0) {
      stopDrag();
    }
  };

  document.onkeydown = function(e) {
    if (desktopMode && !scratchMode && !gameOver && !e.repeat) {
      if (e.which === 37 || e.which === 'A'.charCodeAt(0)) {
        desktopLane = Math.max(0, desktopLane - 1);
      } else if (e.which === 39 || e.which === 'D'.charCodeAt(0)) {
        desktopLane = Math.min(2, desktopLane + 1);
      }
    }
    if (e.which == ' '.charCodeAt(0)) {
      e.preventDefault();
      tryJump();
    } else if (e.which == 'P'.charCodeAt(0)) {
      if (gameOver || scratchMode) return;
      paused = !paused;
      if (paused) JawsMusic.pause();
      else JawsMusic.resume();
      GameHUD.setPaused(paused);
    } else if (e.which == 'G'.charCodeAt(0)) useSpherePhysics = !useSpherePhysics;
    else if (e.which == 'L'.charCodeAt(0) && paused) draw();
    else if (e.which == 'R'.charCodeAt(0) && typeof MuseIMU !== 'undefined') MuseIMU.reset();
  };

  var frame = 0;

  function update(seconds) {
    if (seconds > 1) return;
    if (gameOver) return;
    frame += seconds * 2;

    if (scratchMode) {
      if (ScratchTicket.active) {
        var roll = 0;
        var pitch = 0;
        if (typeof MuseIMU !== 'undefined') {
          roll = MuseIMU.tilt.roll;
          pitch = MuseIMU.tilt.pitch;
        }
        ScratchTicket.update(seconds, roll, pitch);
      }
      GameHUD.update(hudStats());
      return;
    }

    if (!paused) gameTime += seconds;

    if (desktopMode && !scratchMode) {
      var targetX = getDesktopLaneXs()[desktopLane];
      var laneBlend = Math.min(1, seconds * 16);
      center.x += (targetX - center.x) * laneBlend;
      var moveSpeed = 1.35 * POOL.maxHalf * seconds;
      if (GL.keys.UP || GL.keys.W) center.z -= moveSpeed;
      if (GL.keys.DOWN || GL.keys.S) center.z += moveSpeed;
      clampSphereXZ();
      if (isOnSurface()) velocity.x = 0, velocity.z = 0;
    } else if (useMuseIMU && mode != MODE_MOVE_SPHERE) {
      var blend = Math.min(1, seconds * 12);
      center.x += (imuTargetX - center.x) * blend;
      center.z += (imuTargetZ - center.z) * blend;
      imuCurrentDepth += (imuTargetDepth - imuCurrentDepth) * blend;
      clampSphereXZ();
      if (isOnSurface()) velocity.x = 0, velocity.z = 0;
    } else if (mode == MODE_MOVE_SPHERE) {
      if (isOnSurface()) velocity = new GL.Vector();
    } else if (useSpherePhysics) {
      var percentUnderWater = Math.max(0, Math.min(1, (radius - center.y) / (2 * radius)));
      velocity = velocity.add(gravity.multiply(seconds - 1.1 * seconds * percentUnderWater));
      velocity = velocity.subtract(velocity.unit().multiply(percentUnderWater * seconds * velocity.dot(velocity)));
      center = center.add(velocity.multiply(seconds));

      if (center.y < radius - POOL.height) {
        center.y = radius - POOL.height;
        velocity.y = Math.abs(velocity.y) * 0.7;
      }
    }

    if (isSplashing) {
      updateSplash(seconds);
    } else if (isJumping || center.y > getSurfaceY() + 0.001 || velocity.y > 0.02) {
      velocity.y += JUMP_GRAVITY * seconds;
      center.y += velocity.y * seconds;
      var surface = getSurfaceY();
      if (center.y <= surface && velocity.y <= 0) {
        startSplash(-velocity.y / 3.5);
      }
    } else {
      applySphereHeight();
    }

    var moveX = center.x - oldCenter.x;
    var moveZ = center.z - oldCenter.z;
    if (moveX * moveX + moveZ * moveZ > 1e-6) {
      sharkYaw = Math.atan2(moveX, moveZ);
    }
    renderer.sharkYaw = sharkYaw;

    water.moveSphere(oldCenter, center, radius);
    oldCenter.x = center.x;
    oldCenter.y = center.y;
    oldCenter.z = center.z;

    // Update the water simulation and graphics
    water.stepSimulation();
    water.stepSimulation();
    water.updateNormals();
    renderer.updateCaustics(water);
    shakePhase += seconds * 28;
    cameraShake = Math.max(0, cameraShake - seconds * CAMERA_SHAKE_DECAY);
    squareStream.checkCollisions(center.x, center.y, center.z, radius, getCameraPosition(), onPickleCrunch);
    if (JawsMusic.playing && squareStream) {
      var nearest = squareStream.getNearestThreat(center.x, center.y, center.z, getCameraPosition());
      var tension = nearest === Infinity ? 0 : Math.max(0, 1 - nearest / (2.2 * POOL.maxHalf));
      JawsMusic.setTension(tension);
    }
    squareStream.update(seconds, getCameraPosition(), function(box, size) {
      triggerCameraShake(0.35 + size * 0.6);
      water.addDrop(box.x, box.z, 0.015 + size * 0.03, 0.01);
      gameHealth = Math.max(0, gameHealth - (12 + size * 35));
      GameHUD.onPickleHit();
      if (gameHealth <= 0 && !gameOver) {
        onRunEnded();
      }
    });

    GameHUD.update(hudStats());
  }

  function draw() {
    if (GL.keys.L) {
      var camPos = new GL.Vector(center.x, center.y + CAMERA_HEIGHT, center.z + CAMERA_DISTANCE);
      var lookTarget = new GL.Vector(center.x, center.y + CAMERA_LOOK_OFFSET, center.z);
      renderer.lightDir = lookTarget.subtract(camPos).unit();
      if (paused) renderer.updateCaustics(water);
    }

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    setupCamera();

    gl.enable(gl.DEPTH_TEST);
    renderer.sphereCenter = center;
    renderer.sphereRadius = radius;
    renderer.renderCube();
    renderer.renderWater(water, cubemap);
    squareStream.render(getCameraPosition());
    renderer.renderShark();
    gl.disable(gl.DEPTH_TEST);
  }
};
