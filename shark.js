/*
 * Low-poly shark model loader (OBJ).
 * Model: IKEA Blåhaj — jsimmons/narcissus (CC0-style asset, via GitHub)
 */

function parseOBJ(text) {
  var positions = [];
  var triangles = [];
  var lines = text.split('\n');

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line || line.charAt(0) === '#') continue;

    if (line.charAt(0) === 'v' && line.charAt(1) === ' ') {
      var parts = line.slice(2).trim().split(/\s+/);
      positions.push([parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2])]);
    } else if (line.charAt(0) === 'f') {
      var face = line.slice(2).trim().split(/\s+/);
      var indices = [];
      for (var j = 0; j < face.length; j++) {
        indices.push(parseInt(face[j].split('/')[0], 10) - 1);
      }
      for (var k = 1; k + 1 < indices.length; k++) {
        triangles.push([indices[0], indices[k], indices[k + 1]]);
      }
    }
  }

  return { positions: positions, triangles: triangles };
}

function rotateY(point, angle) {
  var c = Math.cos(angle);
  var s = Math.sin(angle);
  return [
    point[0] * c + point[2] * s,
    point[1],
    -point[0] * s + point[2] * c
  ];
}

function computeVertexNormals(positions, triangles) {
  var normals = [];
  for (var i = 0; i < positions.length; i++) {
    normals.push([0, 0, 0]);
  }

  for (var t = 0; t < triangles.length; t++) {
    var tri = triangles[t];
    var a = positions[tri[0]];
    var b = positions[tri[1]];
    var c = positions[tri[2]];
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy;
    var ny = uz * vx - ux * vz;
    var nz = ux * vy - uy * vx;
    for (var k = 0; k < 3; k++) {
      var idx = tri[k];
      normals[idx][0] += nx;
      normals[idx][1] += ny;
      normals[idx][2] += nz;
    }
  }

  for (var n = 0; n < normals.length; n++) {
    var len = Math.sqrt(normals[n][0] * normals[n][0] + normals[n][1] * normals[n][1] + normals[n][2] * normals[n][2]);
    if (len > 1e-8) {
      normals[n][0] /= len;
      normals[n][1] /= len;
      normals[n][2] /= len;
    } else {
      normals[n] = [0, 1, 0];
    }
  }

  return normals;
}

function preparePropMesh(parsed, options) {
  options = options || {};
  var yaw = options.yawRotation != null ? options.yawRotation : -Math.PI * 0.5;
  var positions = parsed.positions;
  var triangles = parsed.triangles;

  var min = [Infinity, Infinity, Infinity];
  var max = [-Infinity, -Infinity, -Infinity];
  for (var i = 0; i < positions.length; i++) {
    for (var j = 0; j < 3; j++) {
      min[j] = Math.min(min[j], positions[i][j]);
      max[j] = Math.max(max[j], positions[i][j]);
    }
  }

  var center = [
    (min[0] + max[0]) * 0.5,
    (min[1] + max[1]) * 0.5,
    (min[2] + max[2]) * 0.5
  ];

  var rotated = [];
  for (var v = 0; v < positions.length; v++) {
    var p = [
      positions[v][0] - center[0],
      positions[v][1] - center[1],
      positions[v][2] - center[2]
    ];
    rotated.push(rotateY(p, yaw));
  }

  min = [Infinity, Infinity, Infinity];
  max = [-Infinity, -Infinity, -Infinity];
  for (var r = 0; r < rotated.length; r++) {
    for (var d = 0; d < 3; d++) {
      min[d] = Math.min(min[d], rotated[r][d]);
      max[d] = Math.max(max[d], rotated[r][d]);
    }
  }

  var extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  var scale = 1.0 / extent;
  var vertices = [];
  for (var s = 0; s < rotated.length; s++) {
    vertices.push([
      rotated[s][0] * scale,
      rotated[s][1] * scale,
      rotated[s][2] * scale
    ]);
  }

  min = [Infinity, Infinity, Infinity];
  max = [-Infinity, -Infinity, -Infinity];
  for (var b = 0; b < vertices.length; b++) {
    for (var d2 = 0; d2 < 3; d2++) {
      min[d2] = Math.min(min[d2], vertices[b][d2]);
      max[d2] = Math.max(max[d2], vertices[b][d2]);
    }
  }
  center = [
    (min[0] + max[0]) * 0.5,
    (min[1] + max[1]) * 0.5,
    (min[2] + max[2]) * 0.5
  ];
  for (var c = 0; c < vertices.length; c++) {
    vertices[c][0] -= center[0];
    vertices[c][1] -= center[1];
    vertices[c][2] -= center[2];
  }

  var normals = computeVertexNormals(vertices, triangles);
  return GL.Mesh.load({
    vertices: vertices,
    normals: normals,
    triangles: triangles
  });
}

function prepareSharkMesh(parsed) {
  return preparePropMesh(parsed, { yawRotation: -Math.PI * 0.5 });
}

function SharkModel(mesh) {
  this.mesh = mesh;
}

SharkModel.load = function(url, callback, onError) {
  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.onload = function() {
    if (xhr.status !== 0 && xhr.status !== 200) {
      if (onError) onError('Failed to load shark model: HTTP ' + xhr.status);
      return;
    }
    try {
      callback(new SharkModel(prepareSharkMesh(parseOBJ(xhr.responseText))));
    } catch (err) {
      if (onError) onError(err.message || String(err));
    }
  };
  xhr.onerror = function() {
    if (onError) onError('Failed to load shark model from ' + url);
  };
  xhr.send();
};

function PropModel(mesh) {
  this.mesh = mesh;
}

PropModel.load = function(url, callback, onError, options) {
  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.onload = function() {
    if (xhr.status !== 0 && xhr.status !== 200) {
      if (onError) onError('Failed to load model: HTTP ' + xhr.status);
      return;
    }
    try {
      callback(new PropModel(preparePropMesh(parseOBJ(xhr.responseText), options)));
    } catch (err) {
      if (onError) onError(err.message || String(err));
    }
  };
  xhr.onerror = function() {
    if (onError) onError('Failed to load model from ' + url);
  };
  xhr.send();
};
