/*
 * Gem geometry and rendering.
 *
 * A cut stone is a convex solid, so it is stored as a list of planes. That one
 * description drives everything: the WebGL view traces light through it, the
 * cutting animation moves its planes in from the rough, and facesOf() turns it
 * into polygons for flat drawings.
 */

const TAU = Math.PI * 2
const GIRDLE = 0.025

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a) => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}

export const STONES = {
  blue: [0.1, 0.27, 0.86],
  pink: [0.96, 0.3, 0.6],
  yellow: [1.0, 0.76, 0.14],
  red: [0.86, 0.05, 0.16],
  spinel: [0.9, 0.12, 0.38],
  green: [0.12, 0.62, 0.36],
  clear: [0.93, 0.95, 0.98],
}

/* ---------- Cuts ---------- */

function outline(cut) {
  const pts = []
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * TAU
    const c = Math.cos(t)
    const s = Math.sin(t)
    if (cut === 'oval') pts.push([c, s * 0.77])
    else if (cut === 'pear') pts.push([c, s * Math.sin(t / 2) * 0.88])
    else if (cut === 'cushion') {
      const k = 1 / Math.pow(Math.pow(Math.abs(c), 3.2) + Math.pow(Math.abs(s), 3.2), 1 / 3.2)
      pts.push([c * k * 0.88, s * k * 0.8])
    } else pts.push([c, s])
  }
  return pts
}

function brilliantPoints(cut) {
  const rim = outline(cut)
  const cx = cut === 'pear' ? -0.16 : 0
  const at = (i, k, y) => {
    const p = rim[(i + 16) % 16]
    return [cx + (p[0] - cx) * k, y, p[1] * k]
  }
  const tableY = 0.33
  const culetY = -0.84
  const cos = Math.cos(TAU / 16)
  const crownSlope = (tableY - GIRDLE) / (1 - 0.56)
  const starY = GIRDLE + (1 - 0.79 * cos) * crownSlope
  const lowerY = culetY + 0.24 * cos * (-GIRDLE - culetY)
  const pts = [[cx, culetY, 0]]
  for (let i = 0; i < 16; i++) {
    pts.push(at(i, 1, GIRDLE), at(i, 1, -GIRDLE))
    if (i % 2 === 0) pts.push(at(i, 0.56, tableY))
    else pts.push(at(i, 0.79, starY), at(i, 0.24, lowerY))
  }
  return pts
}

function stepPoints() {
  const tiers = [
    [0, GIRDLE],
    [0.1, 0.15],
    [0.22, 0.26],
    [0.34, 0.32],
    [0, -GIRDLE],
    [0.2, -0.3],
    [0.44, -0.56],
    [0.7, -0.74],
  ]
  const pts = []
  for (const [inset, y] of tiers) {
    const a = 1 - inset
    const b = 0.72 - inset
    const c = Math.max(0.004, Math.min(0.3 - inset * 0.586, b * 0.9))
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) pts.push([sx * a, y, sz * (b - c)], [sx * (a - c), y, sz * b])
  }
  return pts
}

/** Planes of the convex hull of a point set. */
function hull(pts) {
  const planes = []
  const n = pts.length
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        const c = cross(sub(pts[j], pts[i]), sub(pts[k], pts[i]))
        if (Math.hypot(...c) < 1e-6) continue
        let m = unit(c)
        let d = dot(m, pts[i])
        let above = 0
        let below = 0
        for (let q = 0; q < n && !(above && below); q++) {
          const e = dot(m, pts[q]) - d
          if (e > 1e-5) above++
          else if (e < -1e-5) below++
        }
        if (above && below) continue
        if (above) {
          m = m.map((v) => -v)
          d = -d
        }
        if (!planes.some((p) => dot(p.n, m) > 0.99996 && Math.abs(p.d - d) < 1e-3))
          planes.push({ n: m, d })
      }
  return planes
}

const cache = {}
export function cutPlanes(cut) {
  return (cache[cut] ??= hull(cut === 'step' ? stepPoints() : brilliantPoints(cut)))
}

/** Stretch a set of planes along x, y and z. */
export function scalePlanes(planes, [x, y, z]) {
  return planes.map((p) => {
    const m = [p.n[0] / x, p.n[1] / y, p.n[2] / z]
    const l = Math.hypot(...m)
    return { ...p, n: m.map((v) => v / l), d: p.d / l }
  })
}

/** Polygons of a convex solid, one per plane. */
export function facesOf(planes) {
  const faces = []
  for (const p of planes) {
    const ref = Math.abs(p.n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const u = unit(cross(ref, p.n))
    const v = cross(p.n, u)
    const o = p.n.map((c) => c * p.d)
    let poly = [
      [-4, -4],
      [4, -4],
      [4, 4],
      [-4, 4],
    ].map(([a, b]) => o.map((c, i) => c + u[i] * a + v[i] * b))
    for (const q of planes) {
      if (q === p) continue
      const next = []
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]
        const b = poly[(i + 1) % poly.length]
        const da = dot(q.n, a) - q.d
        const db = dot(q.n, b) - q.d
        if (da <= 1e-7) next.push(a)
        if (da < -1e-7 !== db < -1e-7 && Math.abs(da - db) > 1e-9) {
          const t = da / (da - db)
          if (t > 0 && t < 1) next.push(a.map((c, k) => c + (b[k] - c) * t))
        }
      }
      poly = next
      if (poly.length < 3) break
    }
    if (poly.length >= 3) faces.push({ n: p.n, points: poly })
  }
  return faces
}

/* ---------- The rough ---------- */

function random(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

function roughPlanes(planes, opened, seed = 41) {
  const rnd = random(seed)
  const corners = facesOf(planes).flatMap((f) => f.points)
  const out = []
  const count = 20
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count
    const r = Math.sqrt(1 - y * y)
    const a = i * 2.39996 + rnd() * 0.8
    const n = unit([Math.cos(a) * r, y + (rnd() - 0.5) * 0.3, Math.sin(a) * r])
    const reach = Math.max(...corners.map((c) => dot(n, c)))
    out.push({ n, d: Math.max(reach, 0.62) + 0.03 + rnd() * 0.14, rough: 1 })
  }
  // Cutters polish one small window into a rough stone, to see the colour inside.
  if (opened) {
    const face = out.reduce((a, b) => (dot(b.n, opened) > dot(a.n, opened) ? b : a))
    face.rough = 0
    face.d -= 0.1
  }
  return out
}

/**
 * Every plane of the job in cutting order: outline first, then the crown,
 * then the pavilion. `from` and `to` say when each plane is on the lap.
 */
function cuttingPlan(planes, opened) {
  const rough = roughPlanes(planes, opened)
  const corners = facesOf(rough).flatMap((f) => f.points)
  const angle = (p) => Math.atan2(p.n[2], p.n[0]) + Math.PI
  const phases = [
    [planes.filter((p) => Math.abs(p.n[1]) < 0.02), 0.08, 0.32],
    [planes.filter((p) => p.n[1] >= 0.02), 0.34, 0.58],
    [planes.filter((p) => p.n[1] <= -0.02), 0.58, 0.82],
  ]
  const cuts = phases.flatMap(([list, from, to]) => {
    const sorted = [...list].sort((a, b) => b.n[1] ** 2 - a.n[1] ** 2 || angle(a) - angle(b))
    const step = (to - from) / (sorted.length + 3)
    return sorted.map((p, i) => ({
      ...p,
      start: Math.max(...corners.map((c) => dot(p.n, c))),
      from: from + step * i,
      to: from + step * (i + 4),
    }))
  })
  return { rough, cuts }
}

const clamp = (v) => Math.min(1, Math.max(0, v))

function planesAt({ rough, cuts }, progress) {
  const polish = clamp((progress - 0.84) / 0.16)
  const active = cuts
    .filter((p) => progress > p.from)
    .map((p) => {
      const t = clamp((progress - p.from) / (p.to - p.from))
      return { n: p.n, d: p.start + (p.d - p.start) * t, rough: 0.55 * (1 - polish) }
    })
  return progress >= 0.82 ? active : [...rough, ...active]
}

/* ---------- WebGL view ---------- */

const MAX_PLANES = 100

const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p; gl_Position = vec4(p, 0., 1.); }`


/** GLSL shared by every view of a stone: the light around it, and the path of a ray inside it. */
export const TRACE = `
const float IOR = 1.76;
// A daylight bench: bright window above, pale surroundings, and the dark shape of the viewer.
float env(vec3 d){
  float l = mix(.22, .95, smoothstep(-.5, .75, d.y));
  l += 2.6 * smoothstep(.80, .93, dot(d, normalize(vec3(-.45, .75, .5))));
  l += 1.5 * smoothstep(.90, .97, dot(d, normalize(vec3(.75, .35, .55))));
  l += .9 * smoothstep(.86, .95, dot(d, normalize(vec3(.2, -.55, .8))));
  l *= 1. - .72 * smoothstep(.90, .985, d.z);
  return l;
}
float fresnel(float c, float ior){
  float r = (ior - 1.) / (ior + 1.); r *= r;
  return r + (1. - r) * pow(1. - clamp(c, 0., 1.), 5.);
}
// Follows a ray from a point just inside the stone and collects the light it finds on the way out.
vec3 inside(vec3 p, vec3 d, inout vec3 thru, vec3 absorb){
  vec3 light = vec3(0.);
  for (int b = 0; b < 8; b++){
    float t = 1e9; int k = 0;
    for (int i = 0; i < count; i++){
      float dn = dot(planes[i].xyz, d);
      if (dn > 1e-5) { float s = (planes[i].w - dot(planes[i].xyz, p)) / dn; if (s < t) { t = s; k = i; } }
    }
    t = max(t, 0.);
    p += d * t;
    thru *= exp(-absorb * t);
    vec3 m = planes[k].xyz;
    if (rough[k] > .01) m = bump(m, p, rough[k]);
    // Three slightly different indices at the exit give the stone its fire.
    vec3 o1 = refract(d, -m, IOR - .035), o2 = refract(d, -m, IOR), o3 = refract(d, -m, IOR + .035);
    float back = 1.;
    if (dot(o2, o2) > 0.) {
      back = fresnel(dot(o2, m), IOR);
      vec3 e = vec3(dot(o1, o1) > 0. ? env(rot * o1) : 0., env(rot * o2), dot(o3, o3) > 0. ? env(rot * o3) : 0.);
      light += thru * (1. - back) * e;
    }
    thru *= back;
    if (max(thru.r, max(thru.g, thru.b)) < .015) break;
    d = normalize(reflect(d, m));
    p -= m * 1e-4;
  }
  return light;
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 frag;
uniform vec4 planes[${MAX_PLANES}];
uniform float rough[${MAX_PLANES}];
uniform int count;
uniform mat3 rot;
uniform vec3 stone;
uniform float zoom;

float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 bump(vec3 n, vec3 p, float r){
  return normalize(n + r * .5 * (vec3(noise(p * 9.), noise(p * 9. + 31.), noise(p * 9. + 77.)) - .5));
}

${TRACE}

void main(){
  vec3 ro = vec3(uv * zoom, 3.) * rot;
  vec3 rd = vec3(0., 0., -1.) * rot;
  float tn = -1e9, tf = 1e9; int hit = -1;
  for (int i = 0; i < count; i++){
    float dn = dot(planes[i].xyz, rd), e = planes[i].w - dot(planes[i].xyz, ro);
    if (abs(dn) < 1e-6) { if (e < 0.) { frag = vec4(0.); return; } continue; }
    float t = e / dn;
    if (dn < 0.) { if (t > tn) { tn = t; hit = i; } } else tf = min(tf, t);
  }
  if (tn > tf || hit < 0) { frag = vec4(0.); return; }

  vec3 p = ro + rd * tn;
  float r0 = rough[hit];
  vec3 n = r0 > .01 ? bump(planes[hit].xyz, p, r0) : planes[hit].xyz;
  vec3 wn = rot * n;
  float f = fresnel(-dot(rd, n), IOR);
  vec3 col = vec3(f * env(rot * reflect(rd, n)) * (.36 - .2 * r0));
  vec3 absorb = -log(clamp(stone, .02, .99)) * .62;

  vec3 d = refract(rd, n, 1. / IOR), thru = vec3(1. - f), light;
  light = inside(p, d, thru, absorb);
  light += thru * stone * .5;
  float shade = .32 + .75 * clamp(dot(wn, normalize(vec3(-.45, .8, .6))), 0., 1.);
  // Untouched rough still wears the clay it was dug from.
  float clay = smoothstep(.55, 1., r0) * smoothstep(.25, .7, noise(p * 2.3 + 4.) * .65 + noise(p * 7.) * .35);
  vec3 frosted = mix(mix(stone, vec3(.82), .3), vec3(.47, .35, .26), clay * .8) * shade * (.72 + .5 * noise(p * 14.) * noise(p * 31.) + .15 * noise(p * 60.));
  col += mix(light * 1.15, frosted, r0 * (.72 + .2 * clay));
  col = 1. - exp(-col * 1.35);
  frag = vec4(pow(col, vec3(.88)), 1.);
}`

/* ---------- The light a stone throws ---------- */

const GRID = 60 // rays across the stone
const SPOT = 144 // pixels across the pool of light
const WALL = -1.25
const SUN = unit([0.42, -0.5, -0.76])
export const LIGHT_REACH = 3.2 // half the width of the pool, in stone radii

/**
 * Sends rays of sunlight through the stone and draws where they land on the
 * surface behind it. The pattern is real: it changes with the cut and the turn.
 */
class CastLight {
  constructor(canvas) {
    canvas.width = canvas.height = SPOT
    this.ctx = canvas.getContext('2d')
    // On white paper the stone's own colour carries the light; on a dark page the fire shows.
    this.own = canvas.dataset.on === 'paper' ? 0.8 : 0.45
    this.image = this.ctx.createImageData(SPOT, SPOT)
    this.sum = new Float32Array(SPOT * SPOT * 3)
    this.tick = 0
  }

  update(planes, m, stone) {
    if (!CALM.matches && this.tick++ % 3) return
    const polish = 1 - Math.min(1, Math.max(...planes.map((p) => p.rough)) / 0.55)
    const { sum, image, ctx } = this
    const moving = !CALM.matches && this.tick > 1
    for (let i = 0; i < sum.length; i++) sum[i] *= moving ? 0.6 : 0
    if (polish > 0) this.trace(planes, m, stone, polish * (moving ? 0.4 : 1))
    const px = image.data
    const hue = Math.max(...stone)
    for (let i = 0, j = 0; i < sum.length; i += 3, j += 4) {
      const peak = Math.max(sum[i], sum[i + 1], sum[i + 2])
      const mean = (sum[i] + sum[i + 1] + sum[i + 2]) / 3
      const power = mean + (peak - mean) * (1 - this.own)
      const a = 1 - Math.exp(-Math.max(0, power - 0.05) * 1.9)
      const white = Math.max(0, power - 0.9) * 0.35
      for (let c = 0; c < 3; c++)
        px[j + c] = 255 * Math.min(1, (stone[c] / hue) * this.own + (sum[i + c] / (peak + 1e-6)) * (1 - this.own) + white)
      px[j + 3] = 255 * a
    }
    ctx.putImageData(image, 0, 0)
  }

  trace(planes, m, stone, strength) {
    const n = planes.length
    const P = new Float64Array(n * 4)
    planes.forEach((p, i) => P.set([...p.n, p.d], i * 4))
    const local = ([x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z]
    const across = unit(cross(SUN, [0, 1, 0]))
    const up = cross(across, SUN)
    const [S, A, U] = [local(SUN), local(across), local(up)]
    const soak = stone.map((c) => -Math.log(Math.min(0.99, Math.max(0.02, c))) * 0.5)
    const eta = 1 / 1.76
    for (let gy = 0; gy < GRID; gy++)
      for (let gx = 0; gx < GRID; gx++) {
        const a = ((gx + 0.5) / GRID - 0.5) * 2.5
        const b = ((gy + 0.5) / GRID - 0.5) * 2.5
        let px = A[0] * a + U[0] * b - S[0] * 3
        let py = A[1] * a + U[1] * b - S[1] * 3
        let pz = A[2] * a + U[2] * b - S[2] * 3
        let near = -1e9
        let far = 1e9
        let hit = -1
        for (let i = 0; i < n * 4; i += 4) {
          const dn = P[i] * S[0] + P[i + 1] * S[1] + P[i + 2] * S[2]
          const e = P[i + 3] - P[i] * px - P[i + 1] * py - P[i + 2] * pz
          if (Math.abs(dn) < 1e-7) continue
          const t = e / dn
          if (dn < 0) {
            if (t > near) [near, hit] = [t, i]
          } else if (t < far) far = t
        }
        if (near > far || hit < 0) continue
        px += S[0] * near
        py += S[1] * near
        pz += S[2] * near
        const cos = -(P[hit] * S[0] + P[hit + 1] * S[1] + P[hit + 2] * S[2])
        const bend = eta * cos - Math.sqrt(1 - eta * eta * (1 - cos * cos))
        let dx = eta * S[0] + bend * P[hit]
        let dy = eta * S[1] + bend * P[hit + 1]
        let dz = eta * S[2] + bend * P[hit + 2]
        let path = 0
        for (let bounce = 0; bounce < 5; bounce++) {
          let t = 1e9
          let k = 0
          for (let i = 0; i < n * 4; i += 4) {
            const dn = P[i] * dx + P[i + 1] * dy + P[i + 2] * dz
            if (dn < 1e-6) continue
            const s = (P[i + 3] - P[i] * px - P[i + 1] * py - P[i + 2] * pz) / dn
            if (s < t) [t, k] = [s, i]
          }
          t = Math.max(0, t)
          path += t
          px += dx * t
          py += dy * t
          pz += dz * t
          const c = P[k] * dx + P[k + 1] * dy + P[k + 2] * dz
          if (1.76 * 1.76 * (1 - c * c) < 1) {
            this.land(px, py, pz, dx, dy, dz, c, P, k, m, soak, path, strength)
            break
          }
          dx -= 2 * c * P[k]
          dy -= 2 * c * P[k + 1]
          dz -= 2 * c * P[k + 2]
        }
      }
  }

  /** Refracts one ray out of the stone, red, green and blue slightly apart, and marks where it lands. */
  land(px, py, pz, dx, dy, dz, c, P, k, m, soak, path, strength) {
    const vx = m[0] * px + m[3] * py + m[6] * pz
    const vy = m[1] * px + m[4] * py + m[7] * pz
    const vz = m[2] * px + m[5] * py + m[8] * pz
    for (let ch = 0; ch < 3; ch++) {
      const ior = 1.73 + ch * 0.03
      const s = ior * ior * (1 - c * c)
      if (s >= 1) continue
      const b = Math.sqrt(1 - s) - ior * c
      const ex = ior * dx + b * P[k]
      const ey = ior * dy + b * P[k + 1]
      const ez = ior * dz + b * P[k + 2]
      const z = m[2] * ex + m[5] * ey + m[8] * ez
      if (z > -0.12) continue
      const t = (WALL - vz) / z
      const x = ((vx + (m[0] * ex + m[3] * ey + m[6] * ez) * t) / LIGHT_REACH + 1) * 0.5 * SPOT - 0.5
      const y = (1 - (vy + (m[1] * ex + m[4] * ey + m[7] * ez) * t) / LIGHT_REACH) * 0.5 * SPOT - 0.5
      const [ix, iy] = [Math.floor(x), Math.floor(y)]
      if (ix < 0 || iy < 0 || ix > SPOT - 2 || iy > SPOT - 2) continue
      const edge = Math.min(1, 6 * (1 - Math.hypot(x / SPOT - 0.5, y / SPOT - 0.5) * 2))
      if (edge <= 0) continue
      const power = Math.exp(-soak[ch] * path) * strength * edge
      const [fx, fy] = [x - ix, y - iy]
      const at = (iy * SPOT + ix) * 3 + ch
      this.sum[at] += power * (1 - fx) * (1 - fy)
      this.sum[at + 3] += power * fx * (1 - fy)
      this.sum[at + SPOT * 3] += power * (1 - fx) * fy
      this.sum[at + SPOT * 3 + 3] += power * fx * fy
    }
  }
}

const CALM = matchMedia('(prefers-reduced-motion: reduce)')

function matrix(yaw, tilt) {
  const [cy, sy, cx, sx] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)]
  // Column-major: turn about the stone's own axis, then tip the table toward the viewer.
  return [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]
}

export class GemView {
  constructor(canvas, { cut = 'round', stone = 'blue', scale = [1, 1, 1], progress = 1, zoom = 1.22, tilt = 0.95, light, opened } = {}) {
    this.canvas = canvas
    this.opened = opened && unit(opened)
    this.light = light && new CastLight(light)
    this.zoom = zoom
    this.yaw = 0.35
    this.tilt = tilt
    this.restTilt = tilt
    this.progress = progress
    this.quality = 1
    this.slow = 0
    this.color = [...STONES[stone]]
    this.target = this.color
    this.scale = scale
    this.setCut(cut)
    this.gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
    if (this.gl && !this.initGL()) this.gl = null
    if (!this.gl) this.ctx = canvas.getContext('2d')
    this.bindDrag()
    this.visible = false
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting
      this.wake()
    }).observe(canvas)
    new ResizeObserver(() => this.wake()).observe(canvas)
    document.addEventListener('visibilitychange', () => this.wake())
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
    canvas.addEventListener('webglcontextrestored', () => {
      this.initGL()
      this.wake()
    })
  }

  setCut(cut) {
    this.cut = cut
    this.rebuild()
  }
  setScale(scale) {
    this.scale = scale
    this.rebuild()
  }
  rebuild() {
    this.plan = cuttingPlan(scalePlanes(cutPlanes(this.cut), this.scale), this.opened)
    this.wake()
  }
  setStone(stone) {
    this.target = STONES[stone]
    this.wake()
  }
  setProgress(v) {
    this.progress = clamp(v)
    this.wake()
  }

  initGL() {
    const gl = this.gl
    const prog = gl.createProgram()
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    this.u = Object.fromEntries(
      ['planes', 'rough', 'count', 'rot', 'stone', 'zoom'].map((n) => [n, gl.getUniformLocation(prog, n)]),
    )
    return true
  }

  bindDrag() {
    const c = this.canvas
    c.style.touchAction = 'pan-y'
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId)
      this.drag = [e.clientX, e.clientY]
    })
    c.addEventListener('pointermove', (e) => {
      if (!this.drag) return
      const k = 4 / c.clientWidth
      this.yaw += (e.clientX - this.drag[0]) * k
      this.tilt = Math.min(1.57, Math.max(-0.5, this.tilt + (e.clientY - this.drag[1]) * k))
      this.drag = [e.clientX, e.clientY]
      this.wake()
    })
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => (this.drag = null))
  }

  wake() {
    if (this.raf || !this.visible || document.hidden) return
    this.last = 0
    this.raf = requestAnimationFrame((t) => this.frame(t))
  }

  frame(now) {
    this.raf = 0
    if (!this.visible || document.hidden) return
    const gap = this.last ? now - this.last : 16
    this.last = now
    // Drop the resolution on devices that cannot keep up.
    this.slow = gap > 45 ? this.slow + 1 : Math.max(0, this.slow - 1)
    if (this.slow > 8 && this.quality > 0.5) {
      this.quality *= 0.75
      this.slow = 0
    }
    const dt = Math.min(gap, 50) / 1000
    let easing = false
    this.color = this.color.map((c, i) => {
      const d = this.target[i] - c
      if (Math.abs(d) > 0.004) easing = true
      return Math.abs(d) > 0.004 ? c + d * Math.min(1, dt * 7) : this.target[i]
    })
    if (!CALM.matches && !this.drag) {
      this.yaw += dt * 0.28
      this.tilt += (this.restTilt - this.tilt) * dt * 0.8
    }
    this.draw()
    if (!CALM.matches || easing) this.raf = requestAnimationFrame((t) => this.frame(t))
  }

  draw() {
    const c = this.canvas
    const size = Math.round(Math.min(960, c.clientWidth * Math.min(2, devicePixelRatio || 1)) * this.quality)
    if (!size) return
    if (c.width !== size || c.height !== size) c.width = c.height = size
    const planes = planesAt(this.plan, this.progress).slice(0, MAX_PLANES)
    const rot = matrix(this.yaw, this.tilt)
    this.light?.update(planes, rot, this.color, this.zoom)
    if (!this.gl) return this.drawFlat(planes, rot, size)
    const { gl, u } = this
    gl.viewport(0, 0, size, size)
    gl.uniform4fv(u.planes, new Float32Array(planes.flatMap((p) => [...p.n, p.d])))
    gl.uniform1fv(u.rough, new Float32Array(planes.map((p) => p.rough)))
    gl.uniform1i(u.count, planes.length)
    gl.uniformMatrix3fv(u.rot, false, rot)
    gl.uniform3fv(u.stone, this.color)
    gl.uniform1f(u.zoom, this.zoom)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** Plain shaded facets for browsers without WebGL2. */
  drawFlat(planes, m, size) {
    const ctx = this.ctx
    const turn = ([x, y, z]) => [
      m[0] * x + m[3] * y + m[6] * z,
      m[1] * x + m[4] * y + m[7] * z,
      m[2] * x + m[5] * y + m[8] * z,
    ]
    ctx.clearRect(0, 0, size, size)
    for (const f of facesOf(planes)) {
      const n = turn(f.n)
      if (n[2] <= 0) continue
      const l = 0.35 + 0.8 * clamp(dot(n, [-0.4, 0.7, 0.58]))
      ctx.beginPath()
      f.points.map(turn).forEach(([x, y], i) => {
        const px = (x / this.zoom + 1) * 0.5 * size
        const py = (1 - y / this.zoom) * 0.5 * size
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
      })
      ctx.closePath()
      ctx.fillStyle = ctx.strokeStyle = `rgb(${this.color.map((v) => Math.round(255 * Math.min(1, v * l + (l > 0.95 ? 0.2 : 0))))})`
      ctx.fill()
      ctx.stroke()
    }
  }
}
