// HM Drycleaners: the four playable 3D scenes (kurta, suit, bridal, teddy).
// One WebGL canvas, procedural geometry only (no model or texture downloads).
// Built to site/js/scene.js with `npm run build`; index.html loads it after first paint.
import { Renderer, Camera, Transform, Program, Mesh, Geometry, Texture } from 'ogl';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
const TAU = Math.PI * 2;

/* ---------- geometry ---------- */

// Collects parametric patches into one buffer, so a garment and its hanger are one draw call.
class Shape {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  // f(u, v) -> [x, y, z]; info(u, v) -> { uv, c }
  patch(nu, nv, f, info) {
    const base = this.p.length / 3, e = 1e-3;
    for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
      const u = a / nu, v = b / nv, P = f(u, v), k = info(u, v);
      const A = f(u - e, v), B = f(u + e, v), C = f(u, Math.max(0, v - e)), D = f(u, Math.min(1, v + e));
      const x1 = B[0] - A[0], y1 = B[1] - A[1], z1 = B[2] - A[2];
      const x2 = D[0] - C[0], y2 = D[1] - C[1], z2 = D[2] - C[2];
      let n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
      const l = Math.hypot(...n) || 1;
      this.p.push(...P); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(...k.uv); this.c.push(...k.c);
    }
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) {
      const q = base + b * (nu + 1) + a, r = q + nu + 1;
      this.i.push(q, r, q + 1, q + 1, r, r + 1);
    }
    return this;
  }
  // tube along path(v) with radius(v) -> [r1, r2]; `up` is the second cross-section axis
  tube(nu, nv, path, radius, up, info) {
    return this.patch(nu, nv, (u, v) => {
      const o = path(v), a = path(Math.max(0, v - .004)), b = path(Math.min(1, v + .004));
      let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map(x => x / l);
      const s = [up[1] * t[2] - up[2] * t[1], up[2] * t[0] - up[0] * t[2], up[0] * t[1] - up[1] * t[0]];
      const [r1, r2] = radius(v, u), c = Math.cos(u * TAU) * r1, d = Math.sin(u * TAU) * r2;
      return [o[0] + s[0] * c + up[0] * d, o[1] + s[1] * c + up[1] * d, o[2] + s[2] * c + up[2] * d];
    }, info);
  }
  geometry(gl) {
    return new Geometry(gl, {
      position: { size: 3, data: new Float32Array(this.p) },
      normal: { size: 3, data: new Float32Array(this.n) },
      uv: { size: 2, data: new Float32Array(this.u) },
      color: { size: 3, data: new Float32Array(this.c) },
      index: { data: new Uint16Array(this.i) },
    });
  }
}

const METAL = () => ({ uv: [-2, -2], c: [.86, .89, .95] });
const WOOD = () => ({ uv: [-3, -3], c: [.72, .5, .32] });

function hanger(s) {
  const a = .9, ca = Math.cos(a), sa = Math.sin(a); // the hook swivels, as on a real hanger
  s.tube(8, 26, v => {
    if (v < .3) return [0, mix(.98, 1.2, v / .3), 0];
    const t = (v - .3) / .7, g = -Math.PI / 2 + t * 4.2, x = Math.cos(g) * .1, y = 1.3 + Math.sin(g) * .1;
    return [x * ca, y, x * sa];
  }, () => [.011, .011], [sa, 0, -ca], METAL);
  s.tube(8, 20, v => { const x = mix(-.37, .37, v); return [x, .95 - Math.abs(x) * .36 - x * x * .35, 0]; }, () => [.02, .03], [0, 0, 1], WOOD);
  return s;
}

/* A garment body is a flattened loft: a width profile, plus hanging folds that deepen to the hem. */
function garment(gl, o) {
  const s = hanger(new Shape());
  const prof = (t) => { // piecewise-smooth width
    const k = o.profile; let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++;
    return mix(k[i][1], k[i + 1][1], smooth(k[i][0], k[i + 1][0], t));
  };
  const fold = (x, t, back) => {
    const a = o.fold * Math.pow(t, 1.25);
    return a * (Math.sin(x * o.freq + o.ph + t * 1.1 + (back ? 1.3 : 0)) + .45 * Math.sin(x * o.freq * 1.9 - o.ph * 2 + t * 2.3));
  };
  const body = (u, v) => {
    const th = u * TAU, t = Math.pow(v, 1.25), w = prof(t), c = Math.cos(th), q = Math.sin(th);
    const x = Math.sign(c) * Math.pow(Math.abs(c), .72) * w;
    const d = mix(.07, o.depth, smooth(0, .18, t)) + (o.flare || 0) * Math.pow(smooth(.3, 1, t), 1.2);
    const slant = Math.abs(x) * o.slope * (1 - smooth(.0, .3, t)); // shoulders fall away from the neck
    return [x, mix(1.02, o.hem, t) - slant, Math.sign(q) * Math.pow(Math.abs(q), .55) * d * (1 - .25 * Math.abs(c)) + fold(x, t, q < 0)];
  };
  const shade = (u, v) => {
    const P = body(u, v), t = Math.pow(v, 1.25), f = fold(P[0], t, u > .5) / (o.fold * 1.45 + 1e-5);
    const ao = clamp(.9 + (u <= .5 ? f : -f) * .2 * t, .6, 1);
    return { uv: [u, v], c: [ao, ao, ao] };
  };
  s.patch(o.seg || 72, o.rows || 44, body, shade);
  if (o.sleeve) for (const m of [-1, 1]) {
    const { len, r0, r1, out } = o.sleeve, W = o.shoulder;
    s.tube(24, 30, v => [m * (W - .115 + (out + .045) * Math.pow(v, .5) + .015 * Math.sin(v * 7)), .8 - o.slope * W * .55 - (len - .04) * v, .012 * Math.sin(v * 9 + m)],
      (v, u) => { const r = mix(r0, r1, v) * (1 + .05 * Math.sin(v * 17 + u * 12)) * mix(.42, 1, smooth(0, .17, v)); return [r, r * mix(.5, .62, v)]; }, [0, 0, 1],
      (u, v) => { const k = v > .93 ? 1 : .8 + .17 * Math.abs(Math.cos(u * Math.PI)) + .03 * Math.sin(v * 17); return { uv: [-1, v], c: [k, k, k] }; });
  }
  // collar
  if (o.collar) s.tube(8, 30, v => { const a = -Math.PI * 1.5 + mix(.1, TAU - .1, v); return [Math.cos(a) * .135, .995 + .03 * Math.sin(a + Math.PI), -Math.sin(a) * .09]; },
    () => [.016, o.collar], [0, 1, 0], () => ({ uv: [-1, 0], c: [1, 1, 1] }));
  if (o.points) for (const m of [-1, 1]) // folded shirt-collar points
    s.patch(6, 6, (u, v) => { const x = m * mix(.012, .135, u); return [x, 1.0 - v * mix(.15, .05, u) + u * .03, .098 + .03 * (1 - v) * (1 - u) + .018 - u * .05]; }, (u, v) => ({ uv: [-1, 0], c: [1 - .12 * v * u, 1 - .12 * v * u, 1] }));
  return s.geometry(gl);
}

const SOLID = (c, soft) => () => ({ uv: [soft ? -1 : -3, soft || 0], c });
function ball(s, [cx, cy, cz], [rx, ry, rz], c, soft) {
  return s.patch(26, 18, (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI; return [cx + Math.cos(a) * Math.cos(b) * rx, cy + Math.sin(b) * ry, cz + Math.sin(a) * Math.cos(b) * rz]; }, SOLID(c, soft));
}

function teddy(gl) { // soft = 1 is fur, 2 is ribbon
  const s = new Shape(), F = [.86, .56, .28], P = [1, .84, .62], K = [.16, .1, .09], R = [.84, .1, .13], W = [1, 1, 1];
  ball(s, [0, -.42, 0], [.5, .55, .42], F, 1); ball(s, [0, -.4, .2], [.33, .38, .26], P, 1);
  ball(s, [0, .42, .04], [.46, .42, .4], F, 1); ball(s, [0, .3, .36], [.2, .155, .17], P, 1);
  for (const m of [-1, 1]) {
    ball(s, [m * .36, .77, 0], [.165, .165, .1], F, 1); ball(s, [m * .36, .77, .065], [.1, .1, .06], P, 1);
    ball(s, [m * .5, -.2, .12], [.155, .32, .17], F, 1); ball(s, [m * .3, -.9, .26], [.2, .19, .34], F, 1); ball(s, [m * .31, -.89, .565], [.135, .135, .05], P, 1);
    ball(s, [m * .165, .5, .405], [.045, .055, .03], K); ball(s, [m * .165 - .012, .522, .432], [.013, .015, .008], W);
    ball(s, [m * .15, .0, .43], [.145, .1, .055], R, 2);
  }
  ball(s, [0, .375, .53], [.072, .05, .04], K); ball(s, [0, 0, .46], [.052, .06, .05], R, 2);
  s.tube(6, 14, v => { const a = mix(-2.4, -.74, v); return [Math.cos(a) * .085, .3 + Math.sin(a) * .07, .53]; }, () => [.011, .011], [0, 0, 1], SOLID(K));
  return s.geometry(gl);
}

function iron(gl) { // lies flat against the cloth, tip up, handle towards you
  const s = new Shape(), R = [.98, .97, .94], B = [.13, .27, .72], D = [1, .76, .2];
  const out = (u, k) => { const a = u * TAU, n = Math.sin(a), h = Math.max(0, n * .5 + .5); return [Math.cos(a) * .25 * Math.pow(1 - Math.pow(h, 3.2), .8) * k, (n * .36 + .03) * k]; };
  s.patch(48, 5, (u, v) => { const [x, y] = out(u, v < .5 ? 1 : mix(1, .78, (v - .5) * 2)); return [x, y, Math.min(1, v * 2) * .05]; }, METAL);
  s.patch(48, 14, (u, v) => { const k = v < .1 ? .86 : Math.pow(Math.cos((v - .1) / .9 * Math.PI / 2), .7) * .86, [x, y] = out(u, Math.max(.001, k)); return [x, y, .05 + .2 * Math.pow(Math.sin(Math.min(1, v * 1.05) * Math.PI / 2), .8)]; }, (u, v) => ({ uv: [-3, 0], c: v < .34 ? B : R }));
  s.tube(14, 30, v => { const a = v * Math.PI; return [0, -Math.cos(a) * .2 - .05, .19 + Math.pow(Math.sin(a), .6) * .25]; }, () => [.046, .056], [1, 0, 0], SOLID(D));
  ball(s, [0, .2, .19], [.04, .04, .03], [.84, .1, .13]);
  return s.geometry(gl);
}

/* ---------- shaders ---------- */

const VERT = `#version 300 es
in vec3 position, normal, color; in vec2 uv;
uniform mat4 modelViewMatrix, projectionMatrix; uniform mat3 normalMatrix;
uniform float uTime, uSway, uFlare, uCloth, uTwist;
out vec3 vP, vN, vV, vC; out vec2 vU;
void main() {
  vec3 p = position, n = normal; float h = max(0., 1. - p.y); float soft = step(-1.5, uv.x) * uCloth;
  float a = uTwist * h * h * .22 * soft, c = cos(a), s = sin(a); p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz;
  float k = max(0., h - .75) * soft; p.xz *= 1. + uFlare * k * .62; p.y += uFlare * k * k * .2; n.y -= uFlare * k * .35;
  p.x += soft * uSway * h * h * .16; p.z += soft * (sin(uTime * 1.4 + h * 2.2 + p.x * 2.4) * .02 * h + uSway * .08 * h * sin(p.x * 4.));
  vec4 mv = modelViewMatrix * vec4(p, 1.); vP = position; vN = normalMatrix * n; vV = -mv.xyz; vC = color; vU = uv; gl_Position = projectionMatrix * mv;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vP, vN, vV, vC; in vec2 vU; out vec4 o;
uniform vec3 uTint; uniform float uKind, uWrinkle, uStain, uHeat; uniform vec2 uHot; uniform sampler2D uMask;
float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ return ns(p)*.55 + ns(p*2.1+7.)*.3 + ns(p*4.3+3.)*.15; }
float cr(vec2 p){ vec2 q = p + 1.2*vec2(ns(p*1.1), ns(p*1.1+9.)); float a = 1.-abs(2.*ns(q*1.6)-1.); float b = 1.-abs(2.*ns(q*3.1+4.)-1.); return a*a*.65 + b*b*.35; }
float ln(float d, float w){ float a = fwidth(d); return 1. - smoothstep(w - a, w + a, abs(d)); }
float fillm(float d){ float a = fwidth(d); return 1. - smoothstep(-a, a, d); }
const vec3 GOLD = vec3(1., .78, .3);
void main() {
  vec3 N = normalize(vN), V = normalize(vV); if (dot(N, V) < 0.) N = -N;
  vec3 base = uTint * vC; float gloss = .0, metal = step(vU.x, -1.5) * step(-2.5, vU.x), hard = step(vU.x, -2.5), fuzz = 0.;
  float ax = abs(vP.x), y = vP.y, front = step(0., vU.x) * step(vU.x, .5), gold = 0.;
  if (metal + hard > .5) { base = vC; gloss = metal > .5 ? 1. : .85; }
  else if (uKind > 4.5) { base = vC; // teddy
    if (vU.y < 1.5) { vec2 q = vP.xy * 21. + vP.z * vec2(13., -9.); float n = ns(q * 2.) * .6 + ns(q * 5.) * .4; N = normalize(N + (vec3(ns(q * 3.), ns(q * 3. + 5.), .5) - .5) * .55); base *= .84 + .3 * n; fuzz = 1.; } else gloss = .5; }
  else {
    float done = smoothstep(.08, .6, texture(uMask, vec2((vP.x + .9) / 1.8, (y + 1.3) / 2.4)).r), w = uWrinkle * (1. - done);
    if (w > .01) { vec2 q = vP.xy * vec2(2.6, 2.2) + vec2(step(.5, vU.x) * 9., 0.); float e = .02, c0 = cr(q);
      vec2 g = vec2(cr(q + vec2(e, 0.)) - c0, cr(q + vec2(0., e)) - c0) / e; N = normalize(N - vec3(g * .3 * w, 0.)); base *= 1. - .22 * w * (1. - c0); }
    if (uKind < .5) { // kurta: half placket, stitched collar edge
      if (front > .5) { float d = ln(ax - .036, .003) * .22 * step(.26, y) + ln(y - .26, .003) * .22 * step(ax, .036); base *= 1. - d;
        float by = mod(y, .145) - .0725; base = mix(base, vec3(.11, .25, .68), fillm(length(vec2(vP.x, by)) - .0155) * step(.3, y) * step(y, .9));
        float z = abs(fract(y * 12.) - .5) * .018; base = mix(base, vec3(.11, .25, .68), fillm(abs(ax - .062 - z) - .0042) * .9 * step(.22, y)); }
      float e1 = vU.y; if (vU.x >= 0. && e1 > .955 && e1 < .968) base = mix(base, vec3(.11, .25, .68), .9);
      if (uStain > .01) { vec2 q = vP.xy; float n = fb(q * 7.);
        float s = 1.05 - 4.4 * length((q - vec2(.13, .2)) * vec2(1.1, .8)); s = max(s, .95 - 7. * length((q - vec2(-.2, -.12)) * vec2(1., .7))); s = max(s, .9 - 10. * length(q - vec2(.27, -.36)));
        s = max(s, .86 - 13. * length(q - vec2(-.16, .42))); s = max(s, .84 - 15. * length(q - vec2(.03, -.34))); s = max(s, .84 - 16. * length(q - vec2(-.29, .18))); s = max(s, .9 - 9. * length(q - vec2(-.08, -.72)));
        float k = s + (n - .5) * 1.15 - done * 1.5, m = smoothstep(.28, .34, k) * front, rim = smoothstep(.28, .33, k) * (1. - smoothstep(.35, .5, k)) * front;
        base = mix(base, base * vec3(1.04, .68, .1), m * uStain * .95); base = mix(base, base * vec3(.9, .6, .3), rim * uStain * .6); }
    } else if (uKind < 2.5) { // suit: shirt, tie, lapels
      if (front > .5) { float d = 0., v = (y - .2) * .27, inV = fillm(ax - v) * step(.2, y), lap = v + .13 * smoothstep(.2, .72, y) * (1. - .55 * smoothstep(.74, .98, y)), L = fillm(ax - lap) * step(.2, y) * (1. - inV);
        base = mix(base, base * 1.5 + .025, L); d += ln(ax - lap, .003) * .5 * step(.2, y) + ln(vP.x, .0022) * .5 * step(y, .2);
        float tw = mix(.05, .024, smoothstep(.3, .9, y)); vec3 tie = mix(vec3(1., .72, .2), vec3(.95, .5, .1), step(.5, fract((vP.x + y) * 9.))); base = mix(base, mix(vec3(.97, .97, 1.), tie, fillm(ax - tw)) * vC, inV); d *= 1. - inV * .6;
        for (float i = 0.; i < 2.; i++) base = mix(base, GOLD * .9, fillm(length(vP.xy - vec2(.035, .1 - i * .17)) - .016));
        vec2 q = abs(vec2(ax, y) - vec2(.25, -.16)) - vec2(.1, .012); d += fillm(max(q.x, q.y)) * .35; vec2 r = abs(vP.xy - vec2(.26, .5)) - vec2(.06, .012); base = mix(base, vec3(1., .78, .3), fillm(max(r.x, r.y))); base *= 1. - d; }
    } else { // bridal: gold worked neckline, scattered motifs, heavy border
      if (vU.x >= 0.) { float nk = length(vec2(vP.x, (y - 1.) * .78)); gold = max(gold, fillm(abs(nk - .24) - .034) * step(.5, fract(atan(vP.x, 1. - y) * 9.) + .32)); gold = max(gold, fillm(abs(nk - .3) - .006)); gold = max(gold, fillm(abs(nk - .19) - .006));
        gold = max(gold, fillm(abs(y - .4) - .032) * step(.3, fract(vU.x * 44.))); gold = max(gold, fillm(abs(abs(y - .4) - .044) - .006));
        float sk = smoothstep(.34, .3, y); vec2 g = vec2(vU.x * 30., vU.y * 13.); g.x += step(.5, fract(g.y * .5)) * .5; vec2 f = fract(g) - .5; float r = length(f * vec2(1., 1.25)), pt = .17 + .07 * cos(atan(f.y, f.x) * 5.); gold = max(gold, fillm(r - pt) * sk * step(vU.y, .83));
        float b = (vU.y - .845) / .155; if (b > 0.) { gold = max(gold, fillm(abs(b - .06) - .035)); gold = max(gold, fillm(abs(b - .92) - .09)); float ar = b - .2 - .5 * abs(sin(vU.x * 88.)); gold = max(gold, fillm(abs(ar) - .07)); float dt = length(vec2(fract(vU.x * 28. + .5) - .5, (b - .3) * .9)); gold = max(gold, fillm(dt - .13)); } }
      else if (vU.y > .8) gold = max(gold, step(.5, fract(vU.y * 22.)));
      base = mix(base, GOLD, gold); gloss = mix(.22, 1.1, gold); N = normalize(N + gold * (vec3(ns(vP.xy * 90.), ns(vP.xy * 90. + 4.), .5) - .5) * .6);
    }
  }
  vec3 L = normalize(vec3(-.5, .8, .85)), R = normalize(vec3(.9, .1, .3)), H = normalize(L + V);
  float nl = clamp(dot(N, L) * .66 + .34, 0., 1.), ndv = clamp(dot(N, V), 0., 1.);
  vec3 lit = vec3(.36, .36, .44) * (.75 + .25 * N.y) + vec3(.82, .77, .7) * nl + vec3(.2, .17, .2) * max(0., dot(N, R));
  vec3 col = base * lit + pow(1. - ndv, 3.) * (.12 + base * .35) * (1. + fuzz);
  float nh = max(0., dot(N, H)); col += gloss * pow(nh, mix(26., 70., metal)) * (.55 + .5 * metal) * mix(vec3(1.), GOLD + .2, gold); if (hard > .5) col += smoothstep(.55, .62, N.y * .7 + N.z * .2 - abs(N.x) * .6) * .12;
  if (metal > .5) col = mix(col, vec3(.62, .68, .78) + .45 * N.y, .45);
  if (uHeat > .01) col += uHeat * smoothstep(.55, .1, length((vP.xy - uHot) * vec2(1., .8))) * vec3(.3, .2, .12) * (1. - metal);
  o = vec4(col, 1.);
}`;
const SHADOW = `#version 300 es
precision mediump float; uniform vec4 uShade; out vec4 o; void main(){ o = uShade; }`;

const SILK_V = `#version 300 es
in vec3 position; uniform mat4 modelViewMatrix, projectionMatrix; uniform mat3 normalMatrix; uniform float uTime, uTurn; out vec3 vN, vV; out vec2 vU;
vec3 P(float u, float v){ float a = u * 9.2 + uTurn, t = uTime; float r = mix(.72, 1.12, u) + .1 * sin(u * 11. - t * 1.6); float w = .17 * smoothstep(0., .12, u) * smoothstep(1., .86, u), k = sin(u * 13. - t * 1.9) * .8;
  return vec3(cos(a) * (r + (v - .5) * w * 2. * k), mix(.85, -1.05, u) + .09 * sin(u * 17. + t * 1.3) + (v - .5) * 2. * w, sin(a) * (r + (v - .5) * w * 2. * k) * .8); }
void main(){ float u = position.x, v = position.y, e = .004; vec3 p = P(u, v); vec3 n = cross(P(u + e, v) - p, P(u, v + .1) - p); vec4 mv = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * normalize(n); vV = -mv.xyz; vU = vec2(u, v); gl_Position = projectionMatrix * mv; }`;
const SILK_F = `#version 300 es
precision highp float; in vec3 vN, vV; in vec2 vU; out vec4 o; uniform vec3 uTint; uniform float uDraw;
void main(){ if (vU.x > uDraw) discard; vec3 N = normalize(vN), V = normalize(vV); if (dot(N, V) < 0.) N = -N; vec3 L = normalize(vec3(-.5, .8, .85)); float d = dot(N, L) * .6 + .45, s = pow(max(0., dot(N, normalize(L + V))), 14.);
  vec3 c = mix(uTint, vec3(1., .95, .8), step(.88, abs(vU.y - .5) * 2.) * .7); o = vec4(c * (d * .85 + .25) + s * .4, 1.); }`;

const PV = `#version 300 es
in vec3 position; in vec3 look; uniform mat4 modelViewMatrix, projectionMatrix; uniform float uPx; out float vA, vM; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = look.x * uPx / -mv.z; vA = look.y; vM = look.z; }`;
const PF = `#version 300 es
precision highp float; in float vA, vM; uniform vec3 uInk; out vec4 o;
void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (vA < .004 || r > 1.) discard; vec3 c = vec3(1.); float a;
  if (vM < .5) { float rim = smoothstep(.6, .96, r) * smoothstep(1., .95, r), hi = smoothstep(.26, .12, length(q - vec2(-.36, -.4))); a = rim * .85 + .3 + hi; c = mix(mix(vec3(.9, .95, 1.), uInk, rim * .6), vec3(1.), hi); a = min(a, 1.); }
  else if (vM < 1.5) { a = pow(1. - r, 1.5) * .5; }
  else { vec2 k = abs(q); float s = k.x * k.y * 34. + r * r * 1.3; a = smoothstep(1., .55, s); c = vec3(1., .9, .55); }
  a *= vA; o = vec4(c * a, a); }`;

/* ---------- scene ---------- */

function start(canvas, opts) {
  const small = Math.min(innerWidth, innerHeight) < 600, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.75);
  const renderer = new Renderer({ canvas, dpr, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  const gl = renderer.gl; if (!renderer.isWebgl2) throw new Error('WebGL2 needed'); gl.clearColor(0, 0, 0, 0);
  const Z = 9.6, T = Math.tan(15 * Math.PI / 180), camera = new Camera(gl, { fov: 30, near: 1, far: 30 }); camera.position.z = Z;
  const world = new Transform();

  // one paint mask, shared by the stain and the creases: where you rub, the cloth is done
  const MW = 64, MH = 86, mask = new Uint8Array(MW * MH);
  const tex = new Texture(gl, { image: mask, width: MW, height: MH, format: gl.RED, internalFormat: gl.R8, type: gl.UNSIGNED_BYTE, generateMipmaps: false, minFilter: gl.LINEAR, magFilter: gl.LINEAR, unpackAlignment: 1, flipY: false });
  const V = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
  const cloth = new Program(gl, { vertex: VERT, fragment: FRAG, cullFace: false, uniforms: V({ uTime: 0, uSway: 0, uFlare: 0, uCloth: 1, uTwist: 0, uTint: [1, 1, 1], uKind: 0, uWrinkle: 0, uStain: 0, uHeat: 0, uHot: [0, 0], uMask: tex }) });
  const shade = new Program(gl, { vertex: VERT, fragment: SHADOW, cullFace: false, depthTest: false, depthWrite: false, uniforms: V({ uTime: 0, uSway: 0, uFlare: 0, uCloth: 1, uTwist: 0, uShade: [.03, .02, .06, .26] }) });

  const G = {
    kurta: garment(gl, { seg: 110, rows: 70, hem: -1.12, shoulder: .46, depth: .14, slope: .3, fold: .046, freq: 9, ph: 1.7, profile: [[0, .13], [.06, .44], [.16, .45], [.45, .45], [1, .62]], sleeve: { len: 1.1, r0: .145, r1: .115, out: .3 }, collar: .042 }),
    suit: garment(gl, { seg: 110, rows: 60, hem: -.62, shoulder: .52, depth: .18, slope: .2, fold: .012, freq: 6, ph: 2.2, profile: [[0, .14], [.07, .51], [.22, .5], [.52, .44], [1, .52]], sleeve: { len: 1.14, r0: .155, r1: .115, out: .2 }, collar: .04 }),
    bridal: garment(gl, { seg: 150, rows: 90, hem: -1.25, shoulder: .4, depth: .2, flare: .62, slope: .28, fold: .07, freq: 11, ph: .9, profile: [[0, .15], [.05, .37], [.13, .38], [.27, .28], [.55, .56], [1, 1.02]], sleeve: { len: .62, r0: .125, r1: .1, out: .2 } }),
    teddy: teddy(gl), iron: iron(gl),
  };
  // top/bottom/width of each object in its own units, used to fit it to the space the page gives it
  const defs = [
    { k: 'kurta', kind: 0, tint: [1, .99, .965], top: 1.42, bot: -1.14, w: 1.75, ry: -.2 },
    { k: 'suit', kind: 2, tint: [.16, .19, .32], top: 1.42, bot: -.64, w: 1.7, ry: .16 },
    { k: 'bridal', kind: 3, tint: [.9, .1, .17], top: 1.42, bot: -1.42, w: 2.5, ry: .2 },
    { k: 'teddy', kind: 5, tint: [1, 1, 1], top: .96, bot: -1.1, w: 1.5, ry: -.22, plush: 1 },
  ];
  const items = defs.map((d, i) => {
    const pivot = new Transform(), body = new Transform(), shPivot = new Transform(), shBody = new Transform(); pivot.setParent(world); body.setParent(pivot); shPivot.setParent(world); shBody.setParent(shPivot);
    const it = { ...d, i, pivot, body, shPivot, shBody, ang: 0, av: 0, a: 0, v: 0, sq: 0, sv: 0, enter: 0, ev: 0, s: 1, wr: 0, st: 0 };
    const pose = (u) => { u.uSway.value = it.a; u.uFlare.value = d.k === 'bridal' ? Math.min(1.1, Math.abs(it.av) * .16) : 0; u.uTwist.value = d.k === 'bridal' ? clamp(it.av * -.35, -2.4, 2.4) : 0; u.uCloth.value = d.plush ? 0 : 1; };
    it.sh = new Mesh(gl, { geometry: G[d.k], program: shade, frustumCulled: false, renderOrder: -1 }); it.sh.setParent(shBody); it.sh.onBeforeRender(() => pose(shade.uniforms));
    it.mesh = new Mesh(gl, { geometry: G[d.k], program: cloth, frustumCulled: false }); it.mesh.setParent(body);
    it.mesh.onBeforeRender(() => { const u = cloth.uniforms; pose(u); u.uTint.value = d.tint; u.uKind.value = d.kind; u.uWrinkle.value = it.wr; u.uStain.value = it.st; u.uHeat.value = i === 1 ? S.heat : 0; });
    return it;
  });
  const ironP = new Transform(); ironP.setParent(world); const ironM = new Mesh(gl, { geometry: G.iron, program: cloth, frustumCulled: false }); ironM.setParent(ironP); ironM.onBeforeRender(() => { const u = cloth.uniforms; u.uCloth.value = 0; u.uKind.value = 9; u.uTint.value = [1, 1, 1]; u.uWrinkle.value = u.uStain.value = u.uHeat.value = u.uFlare.value = u.uTwist.value = 0; });

  const SU = 170, SVN = 6, sp = [], si = []; for (let a = 0; a <= SU; a++) for (let b = 0; b <= SVN; b++) sp.push(a / SU, b / SVN, 0); for (let a = 0; a < SU; a++) for (let b = 0; b < SVN; b++) { const q = a * (SVN + 1) + b; si.push(q, q + 1, q + SVN + 1, q + 1, q + SVN + 2, q + SVN + 1); }
  const silk = new Mesh(gl, { frustumCulled: false, geometry: new Geometry(gl, { position: { size: 3, data: new Float32Array(sp) }, index: { data: new Uint16Array(si) } }), program: new Program(gl, { vertex: SILK_V, fragment: SILK_F, cullFace: false, uniforms: V({ uTime: 0, uTurn: 0, uDraw: 0, uTint: [1, .62, .16] }) }) }); silk.setParent(items[2].pivot);

  // particles: 0 bubble, 1 steam, 2 sparkle
  const N = small ? 70 : 110, pos = new Float32Array(N * 3), look = new Float32Array(N * 3), P = Array.from({ length: N }, () => ({ l: 0 })); let pi = 0;
  const pg = new Geometry(gl, { position: { size: 3, data: pos, usage: gl.DYNAMIC_DRAW }, look: { size: 3, data: look, usage: gl.DYNAMIC_DRAW } });
  const pts = new Mesh(gl, { mode: gl.POINTS, frustumCulled: false, renderOrder: 5, geometry: pg, program: new Program(gl, { vertex: PV, fragment: PF, transparent: true, depthWrite: false, depthTest: false, uniforms: V({ uPx: 1, uInk: [.11, .25, .68] }) }) }); pts.program.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); pts.setParent(world);
  const rnd = (a, b) => a + Math.random() * (b - a);
  function emit(m, n, x, y, z, spread = .2, kick = 1) {
    if (calm) return; for (let k = 0; k < n; k++) { const p = P[pi = (pi + 1) % N], a = rnd(0, TAU), r = Math.sqrt(Math.random()) * spread; Object.assign(p, { m, l: 1, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: z + rnd(0, .2), vx: Math.cos(a) * kick * rnd(.1, .9), vy: Math.sin(a) * kick * rnd(.1, .9) + [.35, .5, 0][m], s: [rnd(.07, .3), rnd(.3, .55), rnd(.14, .4)][m], d: [rnd(.5, .9), rnd(.8, 1.3), rnd(.9, 1.6)][m], w: rnd(0, 9) }); }
  }

  const S = { f: 0, heat: 0, px: 0, py: 0, over: false, auto: null, done: [0, 0, 0, 0], last: null, tx: 0, ty: 0, mx: 0, my: 0, ix: .9, iy: -.2 };
  let M = null, W = 1, H = 1, raf = 0, prev = 0, time = 0, visible = true, slow = 0, frames = 0, down = false;
  function size() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    renderer.dpr = dpr; renderer.setSize(W, H); canvas.style.width = canvas.style.height = ''; camera.perspective({ aspect: W / H }); M = opts.measure();
    const u = 2 * T * Z / H, z = M.zone; // u: world units per pixel
    for (const it of items) { const top = M.wide ? it.top : 1.46; it.s = Math.min(z.h * u / (top - it.bot), z.w * u / it.w); it.hx = (z.x + z.w / 2 - W / 2) * u; it.hy = M.wide ? (H / 2 - z.y - z.h / 2) * u - (top + it.bot) / 2 * it.s : (H / 2 - z.y) * u - top * it.s; }
    pts.program.uniforms.uPx.value = H * dpr / (2 * T);
  }
  const reset = (i) => { S.done[i] = 0; if (i < 2) { mask.fill(0); tex.needsUpdate = true; } opts.state(i, false); };
  const finish = (i) => { if (S.done[i]) return; S.done[i] = 1; const it = items[i]; emit(2, 26, it.hx, it.pivot.position.y + .1, .7, .95 * it.s, .35); it.v += 1.6; opts.state(i, true); };
  function rub(it, lx, ly, r) { // lx, ly in garment units
    const cx = (lx + .9) / 1.8 * MW, cy = (ly + 1.3) / 2.4 * MH, R = r / 1.8 * MW; let n = 0;
    for (let y = Math.max(0, cy - R | 0); y < Math.min(MH, cy + R); y++) for (let x = Math.max(0, cx - R | 0); x < Math.min(MW, cx + R); x++) { const d = Math.hypot(x - cx, y - cy) / R; if (d < 1) { const q = y * MW + x, v = Math.min(255, mask[q] + (1 - d * d) * 190); if (v > mask[q]) { mask[q] = v; n++; } } }
    if (n) tex.needsUpdate = true; return n;
  }
  const spots = { 0: [[.13, .2], [.02, .1], [.2, .05], [-.2, -.12], [.27, -.36], [-.16, .42], [-.08, -.72], [-.29, .18]], 1: [] }; for (let y = -.5; y < .75; y += .22) for (const x of [-.36, 0, .36]) spots[1].push([x, y]);
  const covered = (i) => spots[i].filter(([x, y]) => mask[((y + 1.3) / 2.4 * MH | 0) * MW + ((x + .9) / 1.8 * MW | 0)] > 90).length / spots[i].length;
  const autoPath = (i, t) => i ? [Math.sin(t * Math.PI * 7) * .46, mix(.78, -.58, t)] : [.03 + Math.sin(t * Math.PI * 9) * .34, mix(.52, -.8, t)];
  const local = (it) => { const u = 2 * T * (Z - .3) / H; return [((S.px - W / 2) * u - it.pivot.position.x) / it.s, ((H / 2 - S.py) * u - it.pivot.position.y) / it.s]; };

  function act(i) { const it = items[i]; // the sticker button does the job for you
    if (i < 2) { if (S.done[i]) { reset(i); return; } S.auto = { i, t: 0 }; } else if (i === 2) { it.av += it.av < 0 ? -11 : 11; } else { it.sv -= 9; emit(0, 16, it.hx, it.pivot.position.y, .8, .6 * it.s, 2.2); S.sq = 1; }
    wake();
  }

  function frame(now) {
    raf = 0; const raw = Math.min(.1, (now - prev) / 1000 || .016), dt = Math.min(raw, .04); prev = now; if (!calm) time += dt;
    const f = scrollY / M.step, i0 = clamp(Math.floor(f), 0, 3), tr = clamp((f - i0 - M.hold) / (1 - M.hold)), cur = tr > .5 ? Math.min(3, i0 + 1) : i0, H2 = T * Z;
    S.f = f; S.mx = damp(S.mx, S.tx, 5, dt); S.my = damp(S.my, S.ty, 5, dt);
    for (const it of items) {
      const on = it.i === i0 ? 1 - smooth(.0, .62, tr) : it.i === i0 + 1 ? smooth(.3, 1, tr) : 0, leaving = it.i <= i0 && tr > 0 && it.i !== i0 + 1;
      const vis = on > .001 && f < 4.2; it.pivot.visible = it.shPivot.visible = vis; if (!vis) { it.enter = it.i > i0 ? 0 : 1; it.ev = 0; continue; }
      // springs: pop-in scale, pendulum, squash, spin
      const target = 1; if (calm) it.enter = 1; else { it.ev += ((target - it.enter) * 70 - it.ev * 9) * dt; it.enter += it.ev * dt; }
      it.v += (-it.a * 34 - it.v * 2.4) * dt; it.a += it.v * dt; it.sv += (-it.sq * 190 - it.sv * 9 - (down && cur === 3 && it.i === 3 && S.over ? 60 : 0)) * dt; it.sq = clamp(it.sq + it.sv * dt, -.5, .4);
      const idle = calm ? 0 : it.i === 2 ? .55 : 0; it.av = damp(it.av, idle, it.i === 2 ? .75 : 3, dt); it.ang += it.av * dt; if (it.i !== 2) it.ang = damp(it.ang, 0, 1.6, dt);
      const lift = it.i === i0 && leaving ? smooth(0, .62, tr) : 0, rise = it.i === i0 + 1 ? 1 - smooth(.3, 1, tr) : 0, sc = it.s * mix(.55, 1, clamp(it.enter, 0, 1.3)), bob = calm ? 0 : Math.sin(time * 1.3 + it.i) * .025;
      const y = it.hy + bob + lift * lift * (H2 * 2.1 - it.hy * .2) - rise * H2 * 1.9 + (sc - it.s) * -(it.top + it.bot) / 2;
      it.pivot.position.set(it.hx, y, 0); it.pivot.scale.set(sc);
      const sq = it.sq; it.body.scale.set(1 - sq * .55, 1 + sq, 1 - sq * .55); it.body.position.y = it.plush ? sq * 1.05 : 0;
      it.body.rotation.set(-S.my * .1 * (it.i === 2 ? .3 : 1), it.ry + it.ang + S.mx * (it.i === 2 ? .1 : .3) - rise * 2.2 + lift * 1.6, it.a * .22 + Math.sin(time * 1.1 + it.i * 2) * (calm ? 0 : .02) + lift * .25);
      it.shPivot.position.set(it.hx + .2 * it.s, y - .17 * it.s, -.5); it.shPivot.scale.set(sc * 1.03); it.shBody.scale.copy(it.body.scale); it.shBody.position.copy(it.body.position); it.shBody.rotation.copy(it.body.rotation);
      it.st = it.i === 0 ? 1 : 0; it.wr = it.i === 1 ? 1 : 0;
    }
    // rubbing: pointer, or the automatic pass
    if (cur !== S.cur) { if (S.cur !== undefined && cur < 2) { if (!S.done[cur]) mask.fill(0); else mask.fill(255); tex.needsUpdate = true; } S.cur = cur; S.auto = null; S.last = null; if (!S.done[cur] && cur < 2) opts.state(cur, false); }
    const it = items[cur]; let p = null;
    if (S.auto && S.auto.i === cur) { S.auto.t += dt / (cur ? 2.1 : 1.7); p = autoPath(cur, Math.min(1, S.auto.t)); if (S.auto.t >= 1) { S.auto = null; mask.fill(255); tex.needsUpdate = true; finish(cur); } } else if (S.over && tr < .1) p = local(it);
    let heat = 0;
    if (cur < 2 && p && tr < .3) {
      const inside = Math.abs(p[0]) < .85 && p[1] < 1 && p[1] > it.bot - .1, was = S.last || p, d = Math.hypot(p[0] - was[0], p[1] - was[1]);
      if (inside && !S.done[cur] && (d > .002 || S.auto)) { const steps = Math.min(8, 1 + Math.ceil(d / .1)); let n = 0; for (let k = 1; k <= steps; k++) n += rub(it, mix(was[0], p[0], k / steps), mix(was[1], p[1], k / steps), cur ? .3 : .22);
        const wx = it.pivot.position.x + p[0] * it.s, wy = it.pivot.position.y + p[1] * it.s; if (cur === 0 && Math.random() < dt * 60 * .75) emit(0, 2, wx, wy, .7, .22 * it.s, .5); if (cur === 1 && n && Math.random() < dt * 60 * .5) emit(1, 1, wx, wy + .2 * it.s, .9, .25, .35);
        it.v += clamp((p[0] - was[0]) * 2.5, -.5, .5); if (!S.auto && covered(cur) > .9) { mask.fill(255); tex.needsUpdate = true; finish(cur); } }
      heat = inside ? 1 : 0; S.last = p;
    } else S.last = null;
    S.heat = damp(S.heat, cur === 1 && !S.done[1] ? heat * .8 : 0, 7, dt);
    // the iron rests beside the suit until you take it
    const su = items[1]; ironP.visible = su.pivot.visible; if (ironP.visible) { const rest = M.wide ? [1.16, .12] : [.62, -.4], q = cur === 1 && p && !S.done[1] ? p : rest; S.ix = damp(S.ix, q[0], 13, dt); S.iy = damp(S.iy, q[1], 13, dt); ironP.scale.set(su.pivot.scale.x * 1.02); ironP.position.set(su.pivot.position.x + S.ix * su.s, su.pivot.position.y + S.iy * su.s, .34 * su.s); ironP.rotation.set(-.62, -.5, clamp((q[0] - S.ix) * -1.6, -.7, .7) + (q === rest ? -.3 : 0)); cloth.uniforms.uHot.value = [S.ix, S.iy]; }
    const br = items[2], sk = silk.program.uniforms; silk.visible = br.pivot.visible; sk.uTime.value = time; sk.uTurn.value = -br.ang * .8 + time * .25; S.draw = damp(S.draw || 0, cur === 2 ? 1.02 : 0, 1.6, dt); sk.uDraw.value = calm ? 1 : S.draw;
    if (!calm && br.pivot.visible && Math.random() < dt * 5) emit(2, 1, br.pivot.position.x, br.pivot.position.y - .3 * br.s, .9, .9 * br.s, .05);
    if (!calm && S.done[cur] && cur < 2 && Math.random() < dt * 2.5) emit(2, 1, it.pivot.position.x, it.pivot.position.y, .7, .8 * it.s, .05);

    for (let k = 0; k < N; k++) { const q = P[k], j = k * 3; if (q.l > 0) { q.l -= dt / q.d; const drag = Math.exp(-2.4 * dt); q.vx *= drag; q.vy = q.m === 2 ? q.vy * drag : mix(.45, q.vy, drag); q.x += (q.vx + (q.m < 2 ? Math.sin(time * 3 + q.w) * .12 : 0)) * dt; q.y += q.vy * dt; const t = 1 - q.l; pos[j] = q.x; pos[j + 1] = q.y; pos[j + 2] = q.z; look[j] = q.s * (q.m === 1 ? .5 + t * 1.5 : q.m === 2 ? Math.sin(t * Math.PI) : Math.min(1, t * 8) * (q.l < .08 ? 1.25 : 1)); look[j + 1] = q.m === 1 ? Math.sin(t * Math.PI) * .9 : Math.min(1, q.l * 9); look[j + 2] = q.m; } else look[j + 1] = 0; }
    pg.attributes.position.needsUpdate = pg.attributes.look.needsUpdate = true;
    cloth.uniforms.uTime.value = shade.uniforms.uTime.value = time;
    renderer.render({ scene: world, camera });

    if (++frames > 20 && !document.hidden && !window.HM_LOCK) { slow = raw > .0235 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24 && dpr > .8) { dpr = Math.max(.8, dpr * .8); slow = 0; frames = 0; size(); } }
    if (frames === 2) opts.ready();
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && visible && !document.hidden) { prev = performance.now(); raf = requestAnimationFrame(frame); } };

  const at = (e) => { const r = canvas.getBoundingClientRect(); S.px = e.clientX - r.left; S.py = e.clientY - r.top; };
  for (const z of opts.zones) {
    z.addEventListener('pointerdown', e => { at(e); down = S.over = true; S.auto = null; if (S.cur === 3) { const [x, y] = local(items[3]); if (Math.abs(x) < .8 && Math.abs(y) < 1.1) { items[3].sv -= 5; emit(0, 9, items[3].hx + x * items[3].s, items[3].pivot.position.y + y * items[3].s, .9, .3, 1.8); opts.state(3, true); } else S.over = false; } });
    z.addEventListener('pointermove', e => { const x0 = S.px; at(e); if (e.pointerType === 'mouse' || down) S.over = true; if (S.cur === 2 && (down || e.pointerType === 'mouse')) items[2].av = clamp(items[2].av + (S.px - x0) / W * (down ? 26 : 5), -15, 15); });
    z.addEventListener('pointerleave', () => { S.over = false; });
  }
  addEventListener('pointermove', e => { S.tx = e.clientX / innerWidth * 2 - 1; S.ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  const up = (e) => { down = false; if (e.pointerType !== 'mouse') S.over = false; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  document.addEventListener('visibilitychange', wake);
  const watch = new IntersectionObserver(([en]) => { visible = en.isIntersecting; wake(); }); watch.observe(canvas);
  const ro = new ResizeObserver(() => { size(); wake(); }); ro.observe(canvas);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); visible = false; opts.fail(); });
  size(); wake();
  return { S, items, act };
}

window.HMScene = start;
