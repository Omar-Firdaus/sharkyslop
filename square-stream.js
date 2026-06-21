/*
 * Floating 3D pickles drifting from the far pool edge toward and past the camera.
 * Model: Google Poly "Pickle" via Poly Pizza (CC BY 3.0)
 * Positions are fixed in world space — they do not follow the sphere or camera.
 */

function SquareStream(options) {
  options = options || {};
  if (!options.mesh) throw new Error('SquareStream requires a loaded mesh');
  this.count = options.count || 6;
  this.speed = options.speed || 0.493;
  this.maxSize = (options.maxSize || 0.55) * POOL.maxHalf;
  this.floatY = options.floatY != null ? options.floatY : SURFACE_Y + 0.35;
  this.hitBoxScale = options.hitBoxScale || 2.0;
  this.hitSpherePad = (options.hitSpherePad != null ? options.hitSpherePad : 0.14) * POOL.maxHalf;
  this.boxes = [];
  this.debris = [];
  this.propMesh = options.mesh;
  this.jackpotChance = options.jackpotChance != null ? options.jackpotChance : 0.28;
  this.laneXs = options.laneXs && options.laneXs.length ? options.laneXs.slice() : null;

  this.shader = new GL.Shader('\
    varying vec3 normal;\
    void main() {\
      normal = gl_Normal;\
      gl_Position = gl_ModelViewProjectionMatrix * vec4(gl_Vertex.xyz, 1.0);\
    }\
  ', '\
    uniform float alpha;\
    uniform vec3 tint;\
    uniform vec3 lightDir;\
    varying vec3 normal;\
    void main() {\
      vec3 n = normalize(normal);\
      float diffuse = max(0.0, dot(n, normalize(lightDir)));\
      float shade = 0.4 + diffuse * 0.6;\
      vec3 dark = tint * 0.75;\
      vec3 light = tint * 1.15;\
      vec3 color = mix(dark, light, smoothstep(-0.3, 0.5, n.y)) * shade;\
      gl_FragColor = vec4(color, alpha);\
    }\
  ');

  this.debrisShader = new GL.Shader('\
    varying vec3 normal;\
    void main() {\
      normal = gl_Normal;\
      gl_Position = gl_ModelViewProjectionMatrix * vec4(gl_Vertex.xyz, 1.0);\
    }\
  ', '\
    uniform float alpha;\
    uniform vec3 tint;\
    uniform vec3 lightDir;\
    varying vec3 normal;\
    void main() {\
      vec3 n = normalize(normal);\
      float diffuse = max(0.0, dot(n, normalize(lightDir)));\
      float shade = 0.4 + diffuse * 0.6;\
      gl_FragColor = vec4(tint * shade, alpha);\
    }\
  ');

  for (var i = 0; i < this.count; i++) {
    var box = this.createBox(i / this.count);
    box.jackpot = Math.random() < this.jackpotChance;
    this.boxes.push(box);
  }
}

SquareStream.prototype.farZ = function() {
  return -POOL.halfZ - 3.5 * POOL.maxHalf;
};

SquareStream.prototype.passZ = function(camera) {
  return camera.z + 2.5 * POOL.maxHalf;
};

SquareStream.prototype.pickLaneX = function() {
  if (!this.laneXs) {
    return (Math.random() * 2 - 1) * POOL.halfX * 0.65;
  }
  return this.laneXs[Math.floor(Math.random() * this.laneXs.length)];
};

SquareStream.prototype.createBox = function(phase, camera) {
  var start = this.farZ();
  var end = camera ? this.passZ(camera) : start + 10 * POOL.maxHalf;
  return {
    x: this.pickLaneX(),
    y: this.floatY,
    z: start + phase * (end - start),
    spin: Math.random() * 6.28,
    wasThreat: false,
    peakSize: 0,
    jackpot: false
  };
};

SquareStream.prototype.rollJackpot = function() {
  return Math.random() < this.jackpotChance;
};

SquareStream.prototype.travelProgress = function(z, camera) {
  var start = this.farZ();
  var end = this.passZ(camera);
  return (z - start) / (end - start);
};

SquareStream.prototype.computeBoxSize = function(box, camera) {
  var t = this.travelProgress(box.z, camera);
  if (t < 0.0) return 0;

  var dx = box.x - camera.x;
  var dy = box.y - camera.y;
  var dz = box.z - camera.z;
  var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

  var size = Math.min((0.10 + t * t * 0.58) * POOL.maxHalf, this.maxSize);
  return Math.min(size, dist * 0.50);
};

SquareStream.prototype.computeBoxAlpha = function(box, camera, t, dist) {
  var alpha = smoothstep(0.0, 0.12, t) * 0.65;
  alpha *= smoothstep(0.65, 1.4, dist);
  if (box.z > camera.z) {
    alpha *= 1.0 - smoothstep(0.0, 2.0 * POOL.maxHalf, box.z - camera.z);
  }
  return alpha;
};

SquareStream.prototype.spawnBreak = function(box, size) {
  var shardCount = 8;
  for (var i = 0; i < shardCount; i++) {
    var angle = (i / shardCount) * Math.PI * 2 + Math.random() * 0.4;
    var speed = 1.0 + Math.random() * 1.8;
    this.debris.push({
      x: box.x + (Math.random() - 0.5) * size * 0.4,
      y: box.y + (Math.random() - 0.5) * size * 0.4,
      z: box.z + (Math.random() - 0.5) * size * 0.4,
      vx: Math.cos(angle) * speed,
      vy: 0.6 + Math.random() * 1.4,
      vz: Math.sin(angle) * speed,
      rx: Math.random() * 6.28,
      ry: Math.random() * 6.28,
      rz: Math.random() * 6.28,
      spinX: (Math.random() - 0.5) * 10,
      spinY: (Math.random() - 0.5) * 10,
      spinZ: (Math.random() - 0.5) * 10,
      life: 0.55 + Math.random() * 0.35,
      maxLife: 0.9,
      size: size * (0.15 + Math.random() * 0.12)
    });
  }
};

SquareStream.prototype.reset = function(camera) {
  this.debris = [];
  for (var i = 0; i < this.boxes.length; i++) {
    this.boxes[i] = this.createBox(i / this.count, camera);
    this.boxes[i].jackpot = this.rollJackpot();
  }
};

SquareStream.prototype.respawnBox = function(box, camera) {
  var fresh = this.createBox(Math.random(), camera);
  box.x = fresh.x;
  box.y = fresh.y;
  box.z = this.farZ();
  box.spin = fresh.spin;
  box.wasThreat = false;
  box.peakSize = 0;
  box.jackpot = this.rollJackpot();
};

function sphereBoxHit(sx, sy, sz, sr, bx, by, bz, halfSize) {
  var cx = Math.max(bx - halfSize, Math.min(sx, bx + halfSize));
  var cy = Math.max(by - halfSize, Math.min(sy, by + halfSize));
  var cz = Math.max(bz - halfSize, Math.min(sz, bz + halfSize));
  var dx = sx - cx;
  var dy = sy - cy;
  var dz = sz - cz;
  return dx * dx + dy * dy + dz * dz < sr * sr;
}

function rayHitSphere(eye, ray, cx, cy, cz, radius) {
  var ox = eye.x - cx;
  var oy = eye.y - cy;
  var oz = eye.z - cz;
  var b = ox * ray.x + oy * ray.y + oz * ray.z;
  var c = ox * ox + oy * oy + oz * oz - radius * radius;
  var disc = b * b - c;
  if (disc < 0) return null;
  var t = -b - Math.sqrt(disc);
  if (t < 0) t = -b + Math.sqrt(disc);
  if (t < 0) return null;
  return t;
}

SquareStream.prototype.tryRayHit = function(eye, ray, camera, onHit) {
  var bestT = Infinity;
  var bestBox = null;
  var bestSize = 0;

  for (var i = 0; i < this.boxes.length; i++) {
    var box = this.boxes[i];
    var size = this.computeBoxSize(box, camera);
    if (size < 0.01) continue;

    var t = this.travelProgress(box.z, camera);
    var dx = box.x - camera.x;
    var dy = box.y - camera.y;
    var dz = box.z - camera.z;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (this.computeBoxAlpha(box, camera, t, dist) < 0.02) continue;

    var hitR = size * 0.5 * this.hitBoxScale * 1.2;
    var hitT = rayHitSphere(eye, ray, box.x, box.y, box.z, hitR);
    if (hitT != null && hitT < bestT) {
      bestT = hitT;
      bestBox = box;
      bestSize = size;
    }
  }

  if (bestBox) {
    this.spawnBreak(bestBox, bestSize);
    this.respawnBox(bestBox, camera);
    if (onHit) onHit(bestBox, bestSize);
    return true;
  }
  return false;
};

SquareStream.prototype.checkCollisions = function(sx, sy, sz, sr, camera, onHit) {
  for (var i = 0; i < this.boxes.length; i++) {
    var box = this.boxes[i];
    var size = this.computeBoxSize(box, camera);
    if (size < 0.01) continue;

    var t = this.travelProgress(box.z, camera);
    var dx = box.x - camera.x;
    var dy = box.y - camera.y;
    var dz = box.z - camera.z;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (this.computeBoxAlpha(box, camera, t, dist) < 0.02) continue;

    var half = size * 0.5 * this.hitBoxScale;
    if (!sphereBoxHit(sx, sy, sz, sr + this.hitSpherePad, box.x, box.y, box.z, half)) continue;

    this.spawnBreak(box, size);
    this.respawnBox(box, camera);
    if (onHit) onHit(box, size);
  }
};

SquareStream.prototype.update = function(seconds, camera, onMiss) {
  var end = this.passZ(camera);
  var threatSize = 0.06 * POOL.maxHalf;

  for (var i = 0; i < this.boxes.length; i++) {
    var box = this.boxes[i];
    box.z += this.speed * seconds * POOL.maxHalf;
    box.spin += seconds * (box.jackpot ? 1.2 : 0.6);

    var size = this.computeBoxSize(box, camera);
    if (size > box.peakSize) box.peakSize = size;
    if (size > threatSize) box.wasThreat = true;

    if (box.z > end) {
      if (box.wasThreat && onMiss) {
        onMiss(box, box.peakSize);
      }
      this.respawnBox(box, camera);
    }
  }

  for (var j = this.debris.length - 1; j >= 0; j--) {
    var d = this.debris[j];
    d.life -= seconds;
    if (d.life <= 0) {
      this.debris.splice(j, 1);
      continue;
    }
    d.x += d.vx * seconds;
    d.y += d.vy * seconds;
    d.z += d.vz * seconds;
    d.vy -= 2.8 * seconds;
    d.rx += d.spinX * seconds;
    d.ry += d.spinY * seconds;
    d.rz += d.spinZ * seconds;
  }
};

SquareStream.prototype.getNearestThreat = function(sharkX, sharkY, sharkZ, camera) {
  var best = Infinity;
  for (var i = 0; i < this.boxes.length; i++) {
    var box = this.boxes[i];
    var t = this.travelProgress(box.z, camera);
    if (t < 0.15) continue;

    var size = this.computeBoxSize(box, camera);
    if (size < 0.04 * POOL.maxHalf) continue;

    var dx = box.x - sharkX;
    var dy = box.y - sharkY;
    var dz = box.z - sharkZ;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < best) best = dist;
  }
  return best;
};

SquareStream.prototype.render = function(camera) {
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.CULL_FACE);

  for (var i = 0; i < this.boxes.length; i++) {
    var box = this.boxes[i];
    var t = this.travelProgress(box.z, camera);
    if (t < 0.0) continue;

    var dx = box.x - camera.x;
    var dy = box.y - camera.y;
    var dz = box.z - camera.z;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

    var size = this.computeBoxSize(box, camera);
    var alpha = this.computeBoxAlpha(box, camera, t, dist);

    if (alpha < 0.01 || size < 0.005) continue;

    var drawSize = box.jackpot ? size * 1.15 : size;
    var tint = box.jackpot ? [0.95, 0.78, 0.15] : [0.42, 0.58, 0.22];

    gl.pushMatrix();
    gl.translate(box.x, box.y, box.z);
    gl.rotate(box.spin * 57.2958, 0, 1, 0);
    gl.scale(drawSize, drawSize, drawSize);
    this.shader.uniforms({
      alpha: alpha,
      tint: tint,
      lightDir: [0.35, 0.85, -0.4]
    }).draw(this.propMesh);
    gl.popMatrix();
  }

  for (var k = 0; k < this.debris.length; k++) {
    var shard = this.debris[k];
    var shardAlpha = (shard.life / shard.maxLife) * 0.75;
    if (shardAlpha < 0.01) continue;

    gl.pushMatrix();
    gl.translate(shard.x, shard.y, shard.z);
    gl.rotate(shard.rx * 57.2958, 1, 0, 0);
    gl.rotate(shard.ry * 57.2958, 0, 1, 0);
    gl.rotate(shard.rz * 57.2958, 0, 0, 1);
    gl.scale(shard.size, shard.size, shard.size);
    this.debrisShader.uniforms({
      alpha: shardAlpha,
      tint: [0.45, 0.62, 0.24],
      lightDir: [0.35, 0.85, -0.4]
    }).draw(this.propMesh);
    gl.popMatrix();
  }

  gl.disable(gl.BLEND);
};

function smoothstep(edge0, edge1, x) {
  var t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
