// Hand-written WebGL renderer: a procedural aurora sky, flat-shaded lit meshes
// with moonlight and fog, additive glow geometry and soft round particles.
// No library, no textures: every colour is computed or baked into vertices.
import { vsub, vcross, vnorm, transformPoint } from './math3d.js';

const SKY_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = aPos; gl_Position = vec4(aPos, 0.9999, 1.0); }`;

// The sky is where the game lives: deep arctic night, stars, a low moon and
// curtains of aurora that ripple with time and flare during a solar storm.
const SKY_FRAG = `
precision highp float;
varying vec2 vUv;
uniform mat4 uInvViewProj;
uniform float uTime;
uniform float uStorm;
uniform vec3 uMoonDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
void main(){
  vec4 far4 = uInvViewProj * vec4(vUv, 1.0, 1.0);
  vec3 dir = normalize(far4.xyz / far4.w);
  float h = clamp(dir.y, -0.12, 1.0);
  vec3 horizon = mix(vec3(0.08, 0.19, 0.29), vec3(0.13, 0.08, 0.26), uStorm);
  vec3 zenith  = mix(vec3(0.012, 0.05, 0.13), vec3(0.05, 0.02, 0.16), uStorm);
  vec3 col = mix(horizon, zenith, pow(max(h, 0.0), 0.55));
  // Last light of dusk on the western rim.
  float dusk = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), vec3(-0.85, 0.0, -0.53)), 0.0), 3.0)
             * exp(-max(h, 0.0) * 5.5);
  col += vec3(0.85, 0.38, 0.16) * dusk * 0.55;
  // Stars, twinkling, denser overhead.
  vec2 sp = dir.xz / (0.35 + abs(dir.y)) * 60.0;
  vec2 cell = floor(sp);
  float star = step(0.992, hash(cell));
  float tw = 0.6 + 0.4 * sin(uTime * 2.0 + hash(cell + 7.0) * 40.0);
  col += vec3(0.9, 0.95, 1.0) * star * tw * smoothstep(0.02, 0.35, h) * 0.85;
  // Moon disc with a halo.
  float md = dot(dir, uMoonDir);
  col += vec3(0.95, 0.97, 1.0) * smoothstep(0.9993, 0.9997, md) * 1.6;
  col += vec3(0.45, 0.55, 0.75) * pow(max(md, 0.0), 90.0) * 0.35;
  // Aurora curtains: two rippling bands wrapped around the sky.
  float az = atan(dir.z, dir.x);
  for (int band = 0; band < 2; band++) {
    float fb = float(band);
    float wave = sin(az * 3.0 + fb * 2.1 + uTime * 0.05) * 0.10
               + sin(az * 7.0 - uTime * 0.08 + fb) * 0.045;
    float centre = 0.42 + fb * 0.30 + wave;
    float dist = (h - centre) * (5.2 - fb * 1.4);
    float curtain = exp(-dist * dist);
    float rays = 0.55 + 0.45 * noise(vec2(az * 26.0 + uTime * 0.35, fb * 9.0 + h * 3.0));
    float fade = smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.85, 1.0, h) * 0.4);
    vec3 green = vec3(0.04, 0.72, 0.32);
    vec3 violet = vec3(0.38, 0.13, 0.72);
    vec3 acol = mix(green, violet, clamp((h - centre) * 2.2 + fb * 0.55 + uStorm * 0.35, 0.0, 1.0));
    col += acol * curtain * rays * fade * (0.10 + uStorm * 0.16);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const MESH_VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec4 aColor;
uniform mat4 uMVP;
uniform mat4 uModel;
varying vec3 vNormal;
varying vec4 vColor;
varying vec3 vWorld;
void main(){
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const MESH_FRAG = `
precision highp float;
varying vec3 vNormal;
varying vec4 vColor;
varying vec3 vWorld;
uniform vec3 uCamPos;
uniform vec3 uMoonDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
void main(){
  vec3 n = normalize(vNormal);
  float moon = max(dot(n, uMoonDir), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 lit = vColor.rgb * (0.30 + 0.34 * sky + 0.72 * moon * vec3(0.75, 0.85, 1.0));
  // Aurora wash from above: snow and ice catch the green light of the sky.
  lit += vColor.rgb * vec3(0.02, 0.13, 0.07) * pow(max(n.y, 0.0), 2.0);
  vec3 emissive = vColor.rgb * vColor.a * 1.55;
  vec3 col = lit * (1.0 - vColor.a) + emissive;
  float dist = length(vWorld - uCamPos);
  float fog = 1.0 - exp(-dist * uFogDensity);
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}`;

const GLOW_VERT = `
attribute vec3 aPos;
attribute vec4 aColor;
uniform mat4 uMVP;
varying vec4 vColor;
varying float vDist;
uniform vec3 uCamPos;
void main(){
  vColor = aColor;
  vDist = length(aPos - uCamPos);
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;
const GLOW_FRAG = `
precision highp float;
varying vec4 vColor;
varying float vDist;
uniform float uFogDensity;
void main(){
  float fade = exp(-vDist * uFogDensity * 7.0);
  gl_FragColor = vec4(vColor.rgb * vColor.a * fade, vColor.a * fade);
}`;

const POINT_VERT = `
attribute vec3 aPos;
attribute vec4 aColor;
attribute float aSize;
uniform mat4 uMVP;
varying vec4 vColor;
void main(){
  vColor = aColor;
  vec4 clip = uMVP * vec4(aPos, 1.0);
  gl_PointSize = clamp(aSize * 165.0 / max(clip.w, 1.0), 1.0, 13.0);
  gl_Position = clip;
}`;
const POINT_FRAG = `
precision highp float;
varying vec4 vColor;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.05, length(d));
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(shader));
  }
  return shader;
}
function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const uniforms = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(p, i);
    uniforms[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { program: p, uniforms };
}

// Accumulates flat-shaded triangles; colour alpha carries emissive strength.
export class MeshBuilder {
  constructor() { this.pos = []; this.normal = []; this.color = []; }
  triangle(a, b, c, color, emissive = 0) {
    const n = vnorm(vcross(vsub(b, a), vsub(c, a)));
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.normal.push(n[0], n[1], n[2]);
      this.color.push(color[0], color[1], color[2], emissive);
    }
  }
  quad(a, b, c, d, color, emissive = 0) {
    this.triangle(a, b, c, color, emissive);
    this.triangle(a, c, d, color, emissive);
  }
  // Axis-aligned box centred at c with half-extents h, optionally yawed.
  box(cx, cy, cz, hx, hy, hz, color, emissive = 0, yaw = 0) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const corner = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const p = [
      corner(-hx, -hy, -hz), corner(hx, -hy, -hz), corner(hx, hy, -hz), corner(-hx, hy, -hz),
      corner(-hx, -hy, hz), corner(hx, -hy, hz), corner(hx, hy, hz), corner(-hx, hy, hz),
    ];
    const faces = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
    for (const f of faces) this.quad(p[f[0]], p[f[1]], p[f[2]], p[f[3]], color, emissive);
  }
  cone(cx, cy, cz, radius, height, segments, color, emissive = 0) {
    const apex = [cx, cy + height, cz];
    for (let i = 0; i < segments; i++) {
      const a1 = i / segments * Math.PI * 2, a2 = (i + 1) / segments * Math.PI * 2;
      this.triangle(
        [cx + Math.cos(a1) * radius, cy, cz + Math.sin(a1) * radius],
        [cx + Math.cos(a2) * radius, cy, cz + Math.sin(a2) * radius],
        apex, color, emissive);
    }
  }
  cylinder(cx, cy, cz, radius, height, segments, color, emissive = 0) {
    for (let i = 0; i < segments; i++) {
      const a1 = i / segments * Math.PI * 2, a2 = (i + 1) / segments * Math.PI * 2;
      const x1 = cx + Math.cos(a1) * radius, z1 = cz + Math.sin(a1) * radius;
      const x2 = cx + Math.cos(a2) * radius, z2 = cz + Math.sin(a2) * radius;
      this.quad([x1, cy, z1], [x2, cy, z2], [x2, cy + height, z2], [x1, cy + height, z1], color, emissive);
      this.triangle([cx, cy + height, cz], [x1, cy + height, z1], [x2, cy + height, z2], color, emissive);
    }
  }
  get vertexCount() { return this.pos.length / 3; }
}

// Glow geometry: positions + RGBA, drawn additively with depth-write off.
export class GlowBuilder {
  constructor() { this.pos = []; this.color = []; }
  triangle(a, b, c, color, alpha) {
    for (const p of [a, b, c]) { this.pos.push(p[0], p[1], p[2]); this.color.push(color[0], color[1], color[2], alpha); }
  }
  quad(a, b, c, d, color, alpha) { this.triangle(a, b, c, color, alpha); this.triangle(a, c, d, color, alpha); }
  get vertexCount() { return this.pos.length / 3; }
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.sky = program(gl, SKY_VERT, SKY_FRAG);
    this.mesh = program(gl, MESH_VERT, MESH_FRAG);
    this.glow = program(gl, GLOW_VERT, GLOW_FRAG);
    this.points = program(gl, POINT_VERT, POINT_FRAG);
    this.moonDir = vnorm([-0.55, 0.62, -0.45]);
    this.fogColor = [0.05, 0.11, 0.18];
    this.fogDensity = 0.000055;
    this.skyQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  }
  resize(width, height) {
    const gl = this.gl;
    if (gl.canvas.width !== width || gl.canvas.height !== height) {
      gl.canvas.width = width; gl.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
  }
  uploadMesh(builder) {
    const gl = this.gl;
    const make = (data) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return buf;
    };
    return { pos: make(builder.pos), normal: make(builder.normal), color: make(builder.color), count: builder.vertexCount };
  }
  uploadGlow(builder) {
    const gl = this.gl;
    const make = (data) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return buf;
    };
    return { pos: make(builder.pos), color: make(builder.color), count: builder.vertexCount };
  }
  drawSky(invViewProj, time, storm) {
    const gl = this.gl, s = this.sky;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(s.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    const loc = gl.getAttribLocation(s.program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(s.uniforms.uInvViewProj, false, invViewProj);
    gl.uniform1f(s.uniforms.uTime, time);
    gl.uniform1f(s.uniforms.uStorm, storm);
    gl.uniform3fv(s.uniforms.uMoonDir, this.moonDir);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(loc);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
  }
  beginScene() {
    const gl = this.gl;
    gl.clearColor(this.fogColor[0], this.fogColor[1], this.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }
  drawMesh(mesh, mvp, model, camPos, time) {
    const gl = this.gl, s = this.mesh;
    gl.useProgram(s.program);
    const bind = (name, buf, size) => {
      const loc = gl.getAttribLocation(s.program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return loc;
    };
    const locs = [bind('aPos', mesh.pos, 3), bind('aNormal', mesh.normal, 3), bind('aColor', mesh.color, 4)];
    gl.uniformMatrix4fv(s.uniforms.uMVP, false, mvp);
    gl.uniformMatrix4fv(s.uniforms.uModel, false, model);
    gl.uniform3fv(s.uniforms.uCamPos, camPos);
    gl.uniform3fv(s.uniforms.uMoonDir, this.moonDir);
    gl.uniform3fv(s.uniforms.uFogColor, this.fogColor);
    gl.uniform1f(s.uniforms.uFogDensity, this.fogDensity);
    gl.uniform1f(s.uniforms.uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    for (const loc of locs) gl.disableVertexAttribArray(loc);
  }
  drawGlow(mesh, mvp, camPos) {
    const gl = this.gl, s = this.glow;
    gl.useProgram(s.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    const bind = (name, buf, size) => {
      const loc = gl.getAttribLocation(s.program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return loc;
    };
    const locs = [bind('aPos', mesh.pos, 3), bind('aColor', mesh.color, 4)];
    gl.uniformMatrix4fv(s.uniforms.uMVP, false, mvp);
    gl.uniform3fv(s.uniforms.uCamPos, camPos);
    gl.uniform1f(s.uniforms.uFogDensity, this.fogDensity);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    for (const loc of locs) gl.disableVertexAttribArray(loc);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }
  drawPoints(positions, colors, sizes, mvp) {
    const count = sizes.length;
    if (!count) return;
    const gl = this.gl, s = this.points;
    gl.useProgram(s.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    const upload = (name, data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      const loc = gl.getAttribLocation(s.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return { buf, loc };
    };
    const parts = [upload('aPos', positions, 3), upload('aColor', colors, 4), upload('aSize', sizes, 1)];
    gl.uniformMatrix4fv(s.uniforms.uMVP, false, mvp);
    gl.drawArrays(gl.POINTS, 0, count);
    for (const part of parts) { gl.disableVertexAttribArray(part.loc); gl.deleteBuffer(part.buf); }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}

export function invertMatrix(m) {
  const a = m;
  const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4];
  const b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
  const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12];
  const b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return m.slice();
  det = 1 / det;
  return [
    (a[5] * b11 - a[6] * b10 + a[7] * b09) * det,
    (a[6] * b08 - a[4] * b11 - a[7] * b07) * det,
    (a[4] * b10 - a[5] * b08 + a[7] * b06) * det,
    (a[5] * b07 - a[4] * b09 - a[6] * b06) * det,
    (a[2] * b10 - a[1] * b11 - a[3] * b09) * det,
    (a[0] * b11 - a[2] * b08 + a[3] * b07) * det,
    (a[1] * b08 - a[0] * b10 - a[3] * b06) * det,
    (a[0] * b09 - a[1] * b07 + a[2] * b06) * det,
    (a[13] * b05 - a[14] * b04 + a[15] * b03) * det,
    (a[14] * b02 - a[12] * b05 - a[15] * b01) * det,
    (a[12] * b04 - a[13] * b02 + a[15] * b00) * det,
    (a[13] * b01 - a[12] * b03 - a[14] * b00) * det,
    (a[10] * b04 - a[9] * b05 - a[11] * b03) * det,
    (a[8] * b05 - a[10] * b02 + a[11] * b01) * det,
    (a[9] * b03 - a[8] * b04 - a[11] * b00) * det,
    (a[8] * b02 - a[9] * b01 + a[10] * b00) * det,
  ];
}
export { transformPoint };
