const STRIDE_FLOATS = 8;
const STRIDE_BYTES = STRIDE_FLOATS * Float32Array.BYTES_PER_ELEMENT;

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aHero;
layout(location=3) in float aReveal;
out vec3 vNormal;
out float vHeight;
flat out float vHero;
flat out float vFacing;
flat out float vVisibility;
uniform sampler2D uElevation;
uniform vec2 uOrigin;
uniform float uWorldSpan;
uniform float uSea;
uniform vec2 uViewport;
uniform float uZoom;
uniform float uRotation;
uniform float uPitch;
uniform vec2 uCameraCenter;
uniform vec2 uSeat;
uniform float uElevationScale;
uniform float uRise;
uniform float uAmount;
uniform float uReadiness;
uniform vec2 uGroundAnchors[6];

void main() {
  // Reveal ranks are normalized through 1.0. Growing from rank to rank+.20
  // leaves every high-rank triangle permanently translucent at settled
  // amount=1 (the diagonal roof splits and late "phantom holes"). Open the
  // ease before the rank so each triangle is fully admitted at its own rank.
  float authored = smoothstep(max(0.0, aReveal - .20), aReveal, uAmount);
  float admitted = smoothstep(max(0.0, aReveal - .20), aReveal, uReadiness);
  int material = int(floor(clamp(aHero, 0.0, 7.99) + .001));
  int hero = min(material, 5);
  vec2 groundAnchor = material >= 6 ? aPosition.xy : uGroundAnchors[hero];
  vec2 uv = vec2(groundAnchor.x / uWorldSpan + .5,
    .5 - groundAnchor.y / uWorldSpan);
  float ground = max(0.0, textureLod(uElevation, uv, 2.0).r - uSea)
    / max(.001, 1.0 - uSea) * uElevationScale * uRise;
  float lift = aPosition.z * authored * admitted * uRise;
  vec2 world = aPosition.xy - uOrigin - uCameraCenter;
  float cr = cos(uRotation), sr = sin(uRotation);
  vec2 turned = vec2(world.x * cr - world.y * sr,
    world.x * sr + world.y * cr);
  float basis = min(uViewport.x, uViewport.y);
  vec2 clip = vec2(
    turned.x / 76000.0 * basis / uViewport.x,
    (turned.y * uPitch + ground + lift) / 76000.0
      * basis / uViewport.y
  ) * uZoom + uSeat;
  float depth = clamp((turned.y - lift * .40) / 240000.0, -.92, .92);
  gl_Position = vec4(clip, depth, 1.0);
  vec3 normal = normalize(aNormal);
  vec3 turnedNormal = vec3(
    normal.x * cr - normal.y * sr,
    normal.x * sr + normal.y * cr,
    normal.z
  );
  vNormal = normal;
  vHeight = max(0.0, aPosition.z * authored * admitted * uRise);
  vHero = aHero;
  vFacing = abs((turnedNormal.y - turnedNormal.z * uPitch)
    * inversesqrt(1.0 + uPitch * uPitch));
  vVisibility = authored * admitted;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in float vHeight;
flat in float vHero;
flat in float vFacing;
flat in float vVisibility;
out vec4 outColor;
uniform float uAlpha;
uniform vec3 uPalette[6];
uniform vec3 uVegetationPalette[2];
uniform vec3 uLight;
uniform float uHeroEmphasis[6];

void main() {
  float alpha = uAlpha * vVisibility;
  if (alpha < .004) discard;
  vec3 normal = normalize(vNormal);
  vec3 light = normalize(vec3(uLight.xy, max(.35, uLight.z)));
  float keyLight = max(0.0, dot(normal, light));
  float skyLight = .5 + .5 * clamp(normal.z, -1.0, 1.0);
  // Broad, graphic planes survive the isometric map scale better than a flat
  // ambient wash. Keep a readable shadow side and reserve the warmest light
  // for the actively narrated building.
  float faceLight = .38 + keyLight * .48 + skyLight * .14;
  int material = int(floor(clamp(vHero, 0.0, 7.99) + .001));
  int hero = min(material, 5);
  bool vegetation = material >= 6;
  float role = vegetation ? 0.0 : fract(vHero);
  vec3 base = vegetation ? uVegetationPalette[material - 6] : uPalette[hero];
  if (!vegetation && hero == 4) {
    if (role > .55) base = vec3(.27, .20, .13);      // quiet bronze facade grid
    else if (role > .35) base = vec3(.72, .70, .62); // warm translucent marble box
    else if (role > .25) base = vec3(.10, .13, .13); // recessed book core
    else if (role > .15) base = vec3(.29, .30, .27); // pyramidal granite supports
    else if (role > .05) base = vec3(.24, .25, .23); // granite plaza
  }
  float wall = 1.0 - smoothstep(.48, .88, abs(normal.z));
  float contact = exp2(-vHeight * .22) * wall;
  vec3 color = base * mix(.70, 1.02, faceLight);
  color *= 1.0 - contact * (vegetation ? .11 : .20);
  float roof = smoothstep(.52, .94, normal.z)
    * smoothstep(.65, 3.6, vHeight);
  vec3 roofColor = color * 1.05;
  if (!vegetation && hero <= 3) {
    vec3 slate = vec3(.14, .20, .21) * mix(.76, 1.08, faceLight);
    roofColor = mix(color, slate, .90);
  } else if (!vegetation && hero == 5) {
    vec3 copper = vec3(.26, .36, .33) * mix(.76, 1.06, faceLight);
    roofColor = mix(color, copper, .76);
  }
  color = mix(color, roofColor, roof);
  float emphasis = vegetation ? 0.0 : uHeroEmphasis[hero];
  float focusActive = max(max(max(uHeroEmphasis[0], uHeroEmphasis[1]),
    max(uHeroEmphasis[2], uHeroEmphasis[3])),
    max(uHeroEmphasis[4], uHeroEmphasis[5]));
  float nonFocus = focusActive * (1.0 - emphasis);
  float rim = pow(clamp(1.0 - vFacing, 0.0, 1.0), 2.4);
  float selectedContrast = mix(.78, 1.20, faceLight);
  color *= vegetation ? 1.0 : mix(1.0, .34, nonFocus);
  color *= mix(1.0, selectedContrast, emphasis * .70);
  color = mix(color, color + vec3(.10, .075, .035), emphasis * .34);
  vec3 edgeLight = mix(base, vec3(.82, .76, .62), .74);
  color += edgeLight * rim * (vegetation ? 0.0 : .022 + emphasis * .15);
  float baseCoverage = vegetation ? mix(.88, .98, roof) : mix(.76, .90, roof);
  float coverage = mix(baseCoverage, .97, emphasis)
    * (vegetation ? 1.0 : mix(1.0, .30, nonFocus));
  outColor = vec4(color, alpha * coverage);
}`;

const DEFAULT_PALETTE = new Float32Array([
  .53, .35, .25, // Old Campus brick and warm sandstone
  .48, .28, .21, // Trumbull weathered brown brick
  .65, .57, .43, // Sterling limestone beneath blue slate
  .69, .59, .41, // Harkness warm carved sandstone
  .74, .72, .64, // Beinecke pale marble
  .62, .59, .47, // Woolsey limestone and aged copper
]);
const DEFAULT_LIGHT = new Float32Array([-.35, .28, .88]);
const VEGETATION_PALETTE = new Float32Array([
  .19, .30, .16, // quiet deciduous canopy
  .30, .21, .13, // warm trunk
]);

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const error = gl.getShaderInfoLog(shader) || 'shader compilation failed';
  gl.deleteShader(shader);
  throw new Error(error);
};

const link = gl => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  const error = gl.getProgramInfoLog(program) || 'program link failed';
  gl.deleteProgram(program);
  throw new Error(error);
};

const packetDraw = (gl, packet) => {
  if (!(packet?.vertices instanceof Float32Array)
    || packet.vertices.length % STRIDE_FLOATS !== 0) {
    throw new TypeError('hero vertices must be Float32Array xyz/norm/material/reveal');
  }
  const vertexCount = packet.vertices.length / STRIDE_FLOATS;
  if (!packet.indices && vertexCount % 3 !== 0) {
    throw new RangeError('hero vertex count must contain complete triangles');
  }
  if (packet.indices && !(packet.indices instanceof Uint16Array)
    && !(packet.indices instanceof Uint32Array)) {
    throw new TypeError('hero indices must be Uint16Array or Uint32Array');
  }
  if (packet.indices && packet.indices.length % 3 !== 0) {
    throw new RangeError('hero index count must contain complete triangles');
  }
  if (!(packet.anchors instanceof Float32Array) || packet.anchors.length !== 12) {
    throw new TypeError('hero anchors must contain six local XY pairs');
  }
  return packet.indices ? {
    count: packet.indices.length,
    indexed: true,
    type: packet.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
  } : { count: vertexCount, indexed: false, type: 0 };
};

const elevationScale = (place, view) => {
  const maxMetres = Math.max(1,
    (place.rangeM || 1182) + Math.min(0, place.minM || 0));
  const geographicScale = Math.max(.38, Math.min(1.10,
    Math.sqrt(maxMetres / 1162)));
  return 4200 * view.elevation * geographicScale;
};

export class HeroMeshLayer {
  #gl;
  #program;
  #vao;
  #vertexBuffer;
  #indexBuffer = null;
  #draw;
  #anchors;
  #emphasis = new Float32Array(6);
  #emphasisTarget = -1;
  #emphasisAt = 0;
  #reducedMotion = false;
  #uniforms = new Map();

  constructor(gl, packet) {
    this.#gl = gl;
    this.#draw = packetDraw(gl, packet);
    this.#anchors = packet.anchors;
    this.#program = link(gl);
    this.#vao = gl.createVertexArray();
    this.#vertexBuffer = gl.createBuffer();
    gl.bindVertexArray(this.#vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, packet.vertices, gl.STATIC_DRAW);
    for (const [location, size, offset] of [
      [0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 1, 28],
    ]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE_BYTES, offset);
    }
    if (this.#draw.indexed) {
      this.#indexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.#indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, packet.indices, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
  }

  #u(name) {
    if (!this.#uniforms.has(name)) {
      this.#uniforms.set(name,
        this.#gl.getUniformLocation(this.#program, name));
    }
    return this.#uniforms.get(name);
  }

  setFocus(index = -1, reducedMotion = false) {
    const target = Number.isInteger(index) && index >= 0 && index < 6 ? index : -1;
    if (target === this.#emphasisTarget
      && Boolean(reducedMotion) === this.#reducedMotion) return;
    this.#emphasisTarget = target;
    this.#reducedMotion = Boolean(reducedMotion);
    this.#emphasisAt = performance.now();
    if (this.#reducedMotion) {
      this.#emphasis.fill(0);
      if (target >= 0) this.#emphasis[target] = 1;
    }
  }

  #updateEmphasis(now = performance.now()) {
    if (this.#reducedMotion) return this.#emphasis;
    const dt = Math.min(64, Math.max(0, now - (this.#emphasisAt || now)));
    this.#emphasisAt = now;
    const blend = 1 - Math.exp(-dt / 62);
    for (let index = 0; index < this.#emphasis.length; index++) {
      const target = index === this.#emphasisTarget ? 1 : 0;
      this.#emphasis[index] += (target - this.#emphasis[index]) * blend;
      if (Math.abs(target - this.#emphasis[index]) < .001) {
        this.#emphasis[index] = target;
      }
    }
    return this.#emphasis;
  }

  draw({
    place, view, viewportWidth, viewportHeight,
    elevationTexture = place?.textures?.elevation,
    amount = 1, readiness = 1, rise = 1, alpha = 1,
    palette = DEFAULT_PALETTE, light = DEFAULT_LIGHT,
  }) {
    if (!place || !view || !viewportWidth || !viewportHeight || !elevationTexture) {
      throw new TypeError('hero draw requires place, view, viewport, and elevation texture');
    }
    const gl = this.#gl;
    gl.enable(gl.DEPTH_TEST);
    // Source windings are normalized offline against their surveyed normals;
    // authored prisms are consistently outward-wound. Culling avoids hidden
    // translucent faces writing depth ahead of the visible Gothic silhouette.
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.useProgram(this.#program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, elevationTexture);
    gl.uniform1i(this.#u('uElevation'), 0);
    gl.uniform2f(this.#u('uOrigin'), ...(place.origin || [0, 0]));
    gl.uniform1f(this.#u('uWorldSpan'), place.span || 100000);
    gl.uniform1f(this.#u('uSea'), place.sea || 0);
    gl.uniform2f(this.#u('uViewport'), viewportWidth, viewportHeight);
    gl.uniform1f(this.#u('uZoom'), view.zoom);
    gl.uniform1f(this.#u('uRotation'), view.rotation);
    gl.uniform1f(this.#u('uPitch'), view.pitch);
    gl.uniform2f(this.#u('uCameraCenter'), view.centerX || 0, view.centerY || 0);
    gl.uniform2f(this.#u('uSeat'), view.seatX || 0, view.seatY || 0);
    gl.uniform1f(this.#u('uElevationScale'), elevationScale(place, view));
    gl.uniform1f(this.#u('uRise'), rise);
    gl.uniform1f(this.#u('uAmount'), amount);
    gl.uniform1f(this.#u('uReadiness'), readiness);
    gl.uniform2fv(this.#u('uGroundAnchors[0]'), this.#anchors);
    gl.uniform1f(this.#u('uAlpha'), alpha);
    gl.uniform3fv(this.#u('uPalette[0]'), palette);
    gl.uniform3fv(this.#u('uVegetationPalette[0]'), VEGETATION_PALETTE);
    gl.uniform3fv(this.#u('uLight'), light);
    gl.uniform1fv(this.#u('uHeroEmphasis[0]'), this.#updateEmphasis());
    gl.bindVertexArray(this.#vao);
    if (this.#draw.indexed) {
      gl.drawElements(gl.TRIANGLES, this.#draw.count, this.#draw.type, 0);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, this.#draw.count);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
  }

  destroy() {
    if (!this.#program) return;
    const gl = this.#gl;
    if (this.#indexBuffer) gl.deleteBuffer(this.#indexBuffer);
    gl.deleteBuffer(this.#vertexBuffer);
    gl.deleteVertexArray(this.#vao);
    gl.deleteProgram(this.#program);
    this.#indexBuffer = null;
    this.#vertexBuffer = null;
    this.#vao = null;
    this.#program = null;
    this.#uniforms.clear();
  }
}
