/*
 * WebGL Water
 * http://madebyevan.com/webgl-water/
 *
 * Copyright 2011 Evan Wallace
 * Released under the MIT license
 */

var helperFunctions = '\
  const float IOR_AIR = 1.0;\
  const float IOR_WATER = 1.333;\
  const vec3 abovewaterColor = vec3(0.25, 1.0, 1.25);\
  const vec3 underwaterColor = vec3(0.4, 0.9, 1.0);\
  uniform vec2 poolHalf;\
  uniform float poolHeight;\
  uniform float tilesPerUnit;\
  uniform vec3 light;\
  uniform vec3 sphereCenter;\
  uniform float sphereRadius;\
  uniform float sharkSize;\
  uniform float sharkYaw;\
  uniform sampler2D tiles;\
  uniform sampler2D causticTex;\
  uniform sampler2D water;\
  \
  vec2 worldToWaterUV(vec2 xz) {\
    return xz / (2.0 * poolHalf) + 0.5;\
  }\
  \
  vec2 waterUVToWorld(vec2 uv) {\
    return (uv - 0.5) * 2.0 * poolHalf;\
  }\
  \
  vec3 poolMin() { return vec3(-poolHalf.x, -poolHeight, -poolHalf.y); }\
  vec3 poolMax() { return vec3(poolHalf.x, 2.0, poolHalf.y); }\
  \
  vec2 intersectCube(vec3 origin, vec3 ray, vec3 cubeMin, vec3 cubeMax) {\
    vec3 tMin = (cubeMin - origin) / ray;\
    vec3 tMax = (cubeMax - origin) / ray;\
    vec3 t1 = min(tMin, tMax);\
    vec3 t2 = max(tMin, tMax);\
    float tNear = max(max(t1.x, t1.y), t1.z);\
    float tFar = min(min(t2.x, t2.y), t2.z);\
    return vec2(tNear, tFar);\
  }\
  \
  float intersectSphere(vec3 origin, vec3 ray, vec3 sphereCenter, float sphereRadius) {\
    vec3 toSphere = origin - sphereCenter;\
    float a = dot(ray, ray);\
    float b = 2.0 * dot(toSphere, ray);\
    float c = dot(toSphere, toSphere) - sphereRadius * sphereRadius;\
    float discriminant = b*b - 4.0*a*c;\
    if (discriminant > 0.0) {\
      float t = (-b - sqrt(discriminant)) / (2.0 * a);\
      if (t > 0.0) return t;\
    }\
    return 1.0e6;\
  }\
  \
  vec3 getSphereColor(vec3 point, vec3 localDir) {\
    vec3 color = vec3(0.5);\
    \
    /* orientation marker */\
    if (abs(localDir.z) > 0.82) color *= vec3(1.35, 0.65, 0.45);\
    else if (abs(localDir.x) > 0.82) color *= vec3(0.55, 0.85, 1.25);\
    \
    /* ambient occlusion with walls */\
    color *= 1.0 - 0.9 / pow((poolHalf.x + sphereRadius - abs(point.x)) / sphereRadius, 3.0);\
    color *= 1.0 - 0.9 / pow((poolHalf.y + sphereRadius - abs(point.z)) / sphereRadius, 3.0);\
    color *= 1.0 - 0.9 / pow((point.y + poolHeight + sphereRadius) / sphereRadius, 3.0);\
    \
    /* caustics */\
    vec3 sphereNormal = (point - sphereCenter) / sphereRadius;\
    vec3 refractedLight = refract(-light, vec3(0.0, 1.0, 0.0), IOR_AIR / IOR_WATER);\
    float diffuse = max(0.0, dot(-refractedLight, sphereNormal)) * 0.5;\
    vec4 info = texture2D(water, worldToWaterUV(point.xz));\
    if (point.y < info.r) {\
      vec4 caustic = texture2D(causticTex, 0.75 * worldToWaterUV(point.xz - point.y * refractedLight.xz / refractedLight.y));\
      diffuse *= caustic.r * 4.0;\
    }\
    color += diffuse;\
    \
    return color;\
  }\
  \
  vec3 sharkHalfExtents() {\
    return vec3(sharkSize * 0.22, sharkSize * 0.16, sharkSize * 0.52);\
  }\
  \
  vec3 toSharkLocal(vec3 v) {\
    vec3 p = v - sphereCenter;\
    float c = cos(-sharkYaw), s = sin(-sharkYaw);\
    p.xz = mat2(c, -s, s, c) * p.xz;\
    return p;\
  }\
  \
  vec3 rotateSharkToWorld(vec3 p) {\
    float c = cos(sharkYaw), s = sin(sharkYaw);\
    p.xz = mat2(c, -s, s, c) * p.xz;\
    return p;\
  }\
  \
  float intersectShark(vec3 origin, vec3 ray) {\
    vec3 halfExt = sharkHalfExtents();\
    vec3 o = toSharkLocal(origin);\
    vec3 r = ray;\
    float c = cos(-sharkYaw), s = sin(-sharkYaw);\
    r.xz = mat2(c, -s, s, c) * r.xz;\
    \
    vec3 os = o / halfExt;\
    vec3 rs = r / halfExt;\
    float a = dot(rs, rs);\
    float b = 2.0 * dot(os, rs);\
    float d = dot(os, os) - 1.0;\
    float disc = b * b - 4.0 * a * d;\
    if (disc < 0.0) return 1.0e6;\
    float sqrtDisc = sqrt(disc);\
    float t = (-b - sqrtDisc) / (2.0 * a);\
    if (t > 0.0) return t;\
    t = (-b + sqrtDisc) / (2.0 * a);\
    if (t > 0.0) return t;\
    return 1.0e6;\
  }\
  \
  vec3 getSharkRayColor(vec3 point) {\
    vec3 halfExt = sharkHalfExtents();\
    vec3 p = toSharkLocal(point);\
    vec3 n = normalize(vec3(\
      p.x / (halfExt.x * halfExt.x),\
      p.y / (halfExt.y * halfExt.y),\
      p.z / (halfExt.z * halfExt.z)\
    ));\
    n = rotateSharkToWorld(n);\
    \
    float diffuse = max(0.0, dot(n, normalize(light)));\
    vec3 color = mix(vec3(0.38, 0.46, 0.54), vec3(0.62, 0.68, 0.74), smoothstep(-0.2, 0.35, n.y)) * (0.5 + diffuse * 0.55);\
    \
    color *= 1.0 - 0.9 / pow((poolHalf.x + halfExt.x - abs(point.x)) / halfExt.x, 3.0);\
    color *= 1.0 - 0.9 / pow((poolHalf.y + halfExt.z - abs(point.z)) / halfExt.z, 3.0);\
    \
    vec3 refractedLight = refract(-light, vec3(0.0, 1.0, 0.0), IOR_AIR / IOR_WATER);\
    float causticDiffuse = max(0.0, dot(-refractedLight, n)) * 0.5;\
    vec4 info = texture2D(water, worldToWaterUV(point.xz));\
    if (point.y < info.r) {\
      vec4 caustic = texture2D(causticTex, 0.75 * worldToWaterUV(point.xz - point.y * refractedLight.xz / refractedLight.y));\
      causticDiffuse *= caustic.r * 4.0;\
    }\
    color += causticDiffuse;\
    return color;\
  }\
  \
  vec3 getWallColor(vec3 point) {\
    float scale = 0.5;\
    \
    vec3 wallColor;\
    vec3 normal;\
    if (abs(point.x) > poolHalf.x - 0.001) {\
      wallColor = texture2D(tiles, vec2(point.y * tilesPerUnit * 0.5 + 1.0, point.z * tilesPerUnit * 0.5 + 0.5)).rgb;\
      normal = vec3(-point.x, 0.0, 0.0);\
    } else if (abs(point.z) > poolHalf.y - 0.001) {\
      wallColor = texture2D(tiles, vec2(point.y * tilesPerUnit * 0.5 + 1.0, point.x * tilesPerUnit * 0.5 + 0.5)).rgb;\
      normal = vec3(0.0, 0.0, -point.z);\
    } else {\
      wallColor = texture2D(tiles, point.xz * tilesPerUnit * 0.5 + 0.5).rgb;\
      normal = vec3(0.0, 1.0, 0.0);\
    }\
    \
    scale /= length(point); /* pool ambient occlusion */\
    scale *= 1.0 - 0.9 / pow(length(point - sphereCenter) / sphereRadius, 4.0); /* sphere ambient occlusion */\
    \
    /* caustics */\
    vec3 refractedLight = -refract(-light, vec3(0.0, 1.0, 0.0), IOR_AIR / IOR_WATER);\
    float diffuse = max(0.0, dot(refractedLight, normal));\
    vec4 info = texture2D(water, worldToWaterUV(point.xz));\
    if (point.y < info.r) {\
      vec4 caustic = texture2D(causticTex, 0.75 * worldToWaterUV(point.xz - point.y * refractedLight.xz / refractedLight.y));\
      scale += diffuse * caustic.r * 2.0 * caustic.g;\
    } else {\
      /* shadow for the rim of the pool */\
      vec2 t = intersectCube(point, refractedLight, poolMin(), poolMax());\
      diffuse *= 1.0 / (1.0 + exp(-200.0 / (1.0 + 10.0 * (t.y - t.x)) * (point.y + refractedLight.y * t.y - 2.0 / 12.0)));\
      \
      scale += diffuse * 0.5;\
    }\
    \
    return wallColor * scale;\
  }\
';

function Renderer() {
  this.tileTexture = GL.Texture.fromImage(document.getElementById('tiles'), {
    minFilter: gl.LINEAR_MIPMAP_LINEAR,
    wrap: gl.REPEAT,
    format: gl.RGB
  });
  this.lightDir = new GL.Vector(2.0, 2.0, -1.0).unit();
  this.causticTex = new GL.Texture(Math.round(1024 * POOL.maxHalf), Math.round(1024 * POOL.maxHalf));
  this.waterMesh = GL.Mesh.plane({ detail: Math.round(200 * POOL.maxHalf) });
  this.waterShaders = [];
  for (var i = 0; i < 2; i++) {
    this.waterShaders[i] = new GL.Shader('\
      uniform sampler2D water;\
      uniform vec2 poolHalf;\
      varying vec3 position;\
      void main() {\
        vec4 info = texture2D(water, gl_Vertex.xy * 0.5 + 0.5);\
        position = vec3(gl_Vertex.x * poolHalf.x, 0.0, gl_Vertex.y * poolHalf.y);\
        position.y += info.r;\
        gl_Position = gl_ModelViewProjectionMatrix * vec4(position, 1.0);\
      }\
    ', helperFunctions + '\
      uniform vec3 eye;\
      varying vec3 position;\
      uniform samplerCube sky;\
      \
      vec3 getSurfaceRayColor(vec3 origin, vec3 ray, vec3 waterColor) {\
        vec3 color;\
        float q = intersectShark(origin, ray);\
        if (q < 1.0e6) {\
          color = getSharkRayColor(origin + ray * q);\
        } else if (ray.y < 0.0) {\
          vec2 t = intersectCube(origin, ray, poolMin(), poolMax());\
          color = getWallColor(origin + ray * t.y);\
        } else {\
          vec2 t = intersectCube(origin, ray, poolMin(), poolMax());\
          vec3 hit = origin + ray * t.y;\
          if (hit.y < 2.0 / 12.0) {\
            color = getWallColor(hit);\
          } else {\
            color = textureCube(sky, ray).rgb;\
            color += vec3(pow(max(0.0, dot(light, ray)), 5000.0)) * vec3(10.0, 8.0, 6.0);\
          }\
        }\
        if (ray.y < 0.0) color *= waterColor;\
        return color;\
      }\
      \
      void main() {\
        vec2 coord = worldToWaterUV(position.xz);\
        vec4 info = texture2D(water, coord);\
        \
        /* make water look more "peaked" */\
        for (int i = 0; i < 5; i++) {\
          coord += info.ba * 0.005;\
          info = texture2D(water, coord);\
        }\
        \
        vec3 normal = vec3(info.b, sqrt(1.0 - dot(info.ba, info.ba)), info.a);\
        vec3 incomingRay = normalize(position - eye);\
        \
        ' + (i ? /* underwater */ '\
          normal = -normal;\
          vec3 reflectedRay = reflect(incomingRay, normal);\
          vec3 refractedRay = refract(incomingRay, normal, IOR_WATER / IOR_AIR);\
          float fresnel = mix(0.5, 1.0, pow(1.0 - dot(normal, -incomingRay), 3.0));\
          \
          vec3 reflectedColor = getSurfaceRayColor(position, reflectedRay, underwaterColor);\
          vec3 refractedColor = getSurfaceRayColor(position, refractedRay, vec3(1.0)) * vec3(0.8, 1.0, 1.1);\
          \
          gl_FragColor = vec4(mix(reflectedColor, refractedColor, (1.0 - fresnel) * length(refractedRay)), 1.0);\
        ' : /* above water */ '\
          vec3 reflectedRay = reflect(incomingRay, normal);\
          vec3 refractedRay = refract(incomingRay, normal, IOR_AIR / IOR_WATER);\
          float fresnel = mix(0.25, 1.0, pow(1.0 - dot(normal, -incomingRay), 3.0));\
          \
          vec3 reflectedColor = getSurfaceRayColor(position, reflectedRay, abovewaterColor);\
          vec3 refractedColor = getSurfaceRayColor(position, refractedRay, abovewaterColor);\
          \
          gl_FragColor = vec4(mix(refractedColor, reflectedColor, fresnel), 1.0);\
        ') + '\
      }\
    ');
  }
  this.sphereMesh = GL.Mesh.sphere({ detail: 10 });
  this.sharkMesh = null;
  this.sharkYaw = 0;
  this.sharkShader = new GL.Shader(helperFunctions + '\
    uniform vec3 sharkCenter;\
    varying vec3 worldPos;\
    varying vec3 worldNormal;\
    \
    vec3 rotateYVec(vec3 v, float a) {\
      float c = cos(a), s = sin(a);\
      return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);\
    }\
    \
    void main() {\
      vec3 local = gl_Vertex.xyz * sharkSize;\
      worldPos = rotateYVec(local, sharkYaw) + sharkCenter;\
      worldNormal = rotateYVec(gl_Normal, sharkYaw);\
      gl_Position = gl_ModelViewProjectionMatrix * vec4(worldPos, 1.0);\
    }\
  ', helperFunctions + '\
    varying vec3 worldPos;\
    varying vec3 worldNormal;\
    \
    void main() {\
      vec3 n = normalize(worldNormal);\
      float diffuse = max(0.0, dot(n, normalize(light)));\
      vec3 belly = vec3(0.62, 0.68, 0.74);\
      vec3 back = vec3(0.38, 0.46, 0.54);\
      vec3 color = mix(back, belly, smoothstep(-0.2, 0.35, n.y)) * (0.5 + diffuse * 0.55);\
      \
      gl_FragColor = vec4(color, 1.0);\
      vec4 info = texture2D(water, worldToWaterUV(worldPos.xz));\
      if (worldPos.y < info.r) {\
        gl_FragColor.rgb *= underwaterColor * 1.15;\
      }\
    }\
  ');
  this.sphereShader = new GL.Shader(helperFunctions + '\
    varying vec3 position;\
    varying vec3 localDir;\
    void main() {\
      localDir = gl_Vertex.xyz;\
      position = sphereCenter + gl_Vertex.xyz * sphereRadius;\
      gl_Position = gl_ModelViewProjectionMatrix * vec4(position, 1.0);\
    }\
  ', helperFunctions + '\
    varying vec3 position;\
    varying vec3 localDir;\
    void main() {\
      gl_FragColor = vec4(getSphereColor(position, localDir), 1.0);\
      vec4 info = texture2D(water, worldToWaterUV(position.xz));\
      if (position.y < info.r) {\
        gl_FragColor.rgb *= underwaterColor * 1.2;\
      }\
    }\
  ');
  this.cubeMesh = GL.Mesh.cube();
  this.cubeMesh.triangles.splice(4, 2);
  this.cubeMesh.compile();
  this.cubeShader = new GL.Shader(helperFunctions + '\
    varying vec3 position;\
    void main() {\
      position = gl_Vertex.xyz;\
      position.x *= poolHalf.x;\
      position.z *= poolHalf.y;\
      position.y = ((1.0 - position.y) * (7.0 / 12.0) - 1.0) * poolHeight;\
      gl_Position = gl_ModelViewProjectionMatrix * vec4(position, 1.0);\
    }\
  ', helperFunctions + '\
    varying vec3 position;\
    void main() {\
      gl_FragColor = vec4(getWallColor(position), 1.0);\
      vec4 info = texture2D(water, worldToWaterUV(position.xz));\
      if (position.y < info.r) {\
        gl_FragColor.rgb *= underwaterColor * 1.2;\
      }\
    }\
  ');
  this.sphereCenter = new GL.Vector();
  this.sphereRadius = 0;
  var hasDerivatives = !!gl.getExtension('OES_standard_derivatives');
  this.causticsShader = new GL.Shader(helperFunctions + '\
    varying vec3 oldPos;\
    varying vec3 newPos;\
    varying vec3 ray;\
    \
    /* project the ray onto the plane */\
    vec3 project(vec3 origin, vec3 ray, vec3 refractedLight) {\
      vec2 tcube = intersectCube(origin, ray, poolMin(), poolMax());\
      origin += ray * tcube.y;\
      float tplane = (-origin.y - poolHeight) / refractedLight.y;\
      return origin + refractedLight * tplane;\
    }\
    \
    void main() {\
      vec4 info = texture2D(water, gl_Vertex.xy * 0.5 + 0.5);\
      info.ba *= 0.5;\
      vec3 normal = vec3(info.b, sqrt(1.0 - dot(info.ba, info.ba)), info.a);\
      \
      vec3 basePos = vec3(gl_Vertex.x * poolHalf.x, 0.0, gl_Vertex.y * poolHalf.y);\
      \
      /* project the vertices along the refracted vertex ray */\
      vec3 refractedLight = refract(-light, vec3(0.0, 1.0, 0.0), IOR_AIR / IOR_WATER);\
      ray = refract(-light, normal, IOR_AIR / IOR_WATER);\
      oldPos = project(basePos, refractedLight, refractedLight);\
      newPos = project(basePos + vec3(0.0, info.r, 0.0), ray, refractedLight);\
      \
      vec2 projected = (newPos.xz + refractedLight.xz / refractedLight.y) / poolHalf;\
      gl_Position = vec4(0.75 * projected, 0.0, 1.0);\
    }\
  ', (hasDerivatives ? '#extension GL_OES_standard_derivatives : enable\n' : '') + '\
    ' + helperFunctions + '\
    varying vec3 oldPos;\
    varying vec3 newPos;\
    varying vec3 ray;\
    \
    void main() {\
      ' + (hasDerivatives ? '\
        /* if the triangle gets smaller, it gets brighter, and vice versa */\
        float oldArea = length(dFdx(oldPos)) * length(dFdy(oldPos));\
        float newArea = length(dFdx(newPos)) * length(dFdy(newPos));\
        gl_FragColor = vec4(oldArea / newArea * 0.2, 1.0, 0.0, 0.0);\
      ' : '\
        gl_FragColor = vec4(0.2, 0.2, 0.0, 0.0);\
      ' ) + '\
      \
      vec3 refractedLight = refract(-light, vec3(0.0, 1.0, 0.0), IOR_AIR / IOR_WATER);\
      \
      /* compute a blob shadow and make sure we only draw a shadow if the player is blocking the light */\
      vec3 dir = (sphereCenter - newPos) / sharkSize;\
      vec3 area = cross(dir, refractedLight);\
      float shadow = dot(area, area);\
      float dist = dot(dir, -refractedLight);\
      shadow = 1.0 + (shadow - 1.0) / (0.05 + dist * 0.025);\
      shadow = clamp(1.0 / (1.0 + exp(-shadow)), 0.0, 1.0);\
      shadow = mix(1.0, shadow, clamp(dist * 2.0, 0.0, 1.0));\
      gl_FragColor.g = shadow;\
      \
      /* shadow for the rim of the pool */\
      vec2 t = intersectCube(newPos, -refractedLight, poolMin(), poolMax());\
      gl_FragColor.r *= 1.0 / (1.0 + exp(-200.0 / (1.0 + 10.0 * (t.y - t.x)) * (newPos.y - refractedLight.y * t.y - 2.0 / 12.0)));\
    }\
  ');
}

Renderer.prototype.getSharkUniforms = function() {
  return {
    sharkSize: this.sphereRadius * 2.35,
    sharkYaw: this.sharkYaw || 0
  };
};

Renderer.prototype.getPoolUniforms = function() {
  return {
    poolHalf: [POOL.halfX, POOL.halfZ],
    poolHeight: POOL.height,
    tilesPerUnit: POOL.tilesPerUnit
  };
};

Renderer.prototype.updateCaustics = function(water) {
  if (!this.causticsShader) return;
  var this_ = this;
  this.causticTex.drawTo(function() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    water.textureA.bind(0);
    this_.causticsShader.uniforms({
      light: this_.lightDir,
      water: 0,
      sphereCenter: this_.sphereCenter,
      sphereRadius: this_.sphereRadius,
      sharkSize: this_.sphereRadius * 2.35,
      sharkYaw: this_.sharkYaw || 0,
      poolHalf: [POOL.halfX, POOL.halfZ],
      poolHeight: POOL.height,
      tilesPerUnit: POOL.tilesPerUnit
    }).draw(this_.waterMesh);
  });
};

Renderer.prototype.renderWater = function(water, sky) {
  var tracer = new GL.Raytracer();
  water.textureA.bind(0);
  this.tileTexture.bind(1);
  sky.bind(2);
  this.causticTex.bind(3);
  gl.enable(gl.CULL_FACE);
  for (var i = 0; i < 2; i++) {
    gl.cullFace(i ? gl.BACK : gl.FRONT);
    this.waterShaders[i].uniforms({
      light: this.lightDir,
      water: 0,
      tiles: 1,
      sky: 2,
      causticTex: 3,
      eye: tracer.eye,
      sphereCenter: this.sphereCenter,
      sphereRadius: this.sphereRadius,
      sharkSize: this.sphereRadius * 2.35,
      sharkYaw: this.sharkYaw || 0,
      poolHalf: [POOL.halfX, POOL.halfZ],
      poolHeight: POOL.height,
      tilesPerUnit: POOL.tilesPerUnit
    }).draw(this.waterMesh);
  }
  gl.disable(gl.CULL_FACE);
};

Renderer.prototype.setShark = function(sharkModel) {
  this.sharkMesh = sharkModel.mesh;
};

Renderer.prototype.renderShark = function() {
  if (this.sharkMesh) {
    water.textureA.bind(0);
    this.causticTex.bind(1);
    this.sharkShader.uniforms({
      light: this.lightDir,
      water: 0,
      causticTex: 1,
      sharkCenter: this.sphereCenter,
      sharkSize: this.sphereRadius * 2.35,
      sharkYaw: this.sharkYaw,
      sphereCenter: this.sphereCenter,
      sphereRadius: this.sphereRadius,
      poolHalf: [POOL.halfX, POOL.halfZ],
      poolHeight: POOL.height,
      tilesPerUnit: POOL.tilesPerUnit
    }).draw(this.sharkMesh);
    return;
  }
  this.renderSphereFallback();
};

Renderer.prototype.renderSphereFallback = function() {
  water.textureA.bind(0);
  this.causticTex.bind(1);
  this.sphereShader.uniforms({
    light: this.lightDir,
    water: 0,
    causticTex: 1,
    sphereCenter: this.sphereCenter,
    sphereRadius: this.sphereRadius,
    poolHalf: [POOL.halfX, POOL.halfZ],
    poolHeight: POOL.height,
    tilesPerUnit: POOL.tilesPerUnit
  }).draw(this.sphereMesh);
};

Renderer.prototype.renderCube = function() {
  gl.enable(gl.CULL_FACE);
  water.textureA.bind(0);
  this.tileTexture.bind(1);
  this.causticTex.bind(2);
  this.cubeShader.uniforms({
    light: this.lightDir,
    water: 0,
    tiles: 1,
    causticTex: 2,
    sphereCenter: this.sphereCenter,
    sphereRadius: this.sphereRadius,
    poolHalf: [POOL.halfX, POOL.halfZ],
    poolHeight: POOL.height,
    tilesPerUnit: POOL.tilesPerUnit
  }).draw(this.cubeMesh);
  gl.disable(gl.CULL_FACE);
};
