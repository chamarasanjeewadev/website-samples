/*
 * The ring as a solid object. Metal is a set of small meshes under studio
 * light, and every stone is a real cut whose light is traced facet by facet.
 * Millimetres throughout; the finger hole runs along z and the stone sits at the top.
 */
import { STONES, TRACE, cutPlanes, facesOf, scalePlanes } from '../shared/gem.js'
import { calm, clamp } from '../shared/motion.js'
import { claws, proportions, rim } from './ring.js'

const TAU = Math.PI * 2
const GOLD = { yellow: [1, 0.72, 0.33], white: [0.9, 0.89, 0.86], rose: [0.98, 0.64, 0.5], silver: [0.93, 0.95, 0.97] }

/* ---------- Geometry ---------- */

export function layout({ cut, setting, length, inside }) {
  const p = proportions(cut, length)
  const inner = inside / 2
  const outer = inner + 1.7
  const seat = outer + p.depth + 0.3
  const side = setting === 'trilogy' ? length * 0.62 : 0
  const small = side && proportions(cut, side)
  const stones = [{ at: [0, seat, 0], k: p.k, length, width: p.width }]
  if (side) for (const s of [-1, 1]) stones.push({ at: [s * (p.width / 2 + small.width / 2 + 0.35), seat - 0.9, 0], k: small.k, length: side, width: small.width })
  return { inner, outer, seat, stones, halo: setting === 'halo', cut, length }
}

function mesh() {
  return { pos: [], nor: [], idx: [] }
}
/** Adds a grid of points; at(u, v) returns [position, normal]. */
function grid(m, nu, nv, at) {
  const base = m.pos.length / 3
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const [p, n] = at(i / nu, j / nv)
      m.pos.push(...p)
      m.nor.push(...n)
      if (i < nu && j < nv) {
        const a = base + i * (nv + 1) + j
        m.idx.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1)
      }
    }
}
function band(m, inner, outer) {
  const mid = (inner + outer) / 2
  const h = (outer - inner) / 2
  grid(m, 160, 28, (u, v) => {
    const a = u * TAU
    const b = v * TAU
    // Soft-shouldered section: domed outside, nearly flat inside, and slimmer at the palm.
    const w = 1.2 + 0.22 * Math.sin(a)
    const pow = (x, e) => Math.sign(x) * Math.abs(x) ** e
    const r = mid + h * pow(Math.cos(b), Math.cos(b) > 0 ? 1 : 0.45)
    const z = w * pow(Math.sin(b), 0.75)
    const n = [Math.cos(b) / h, Math.sin(b) / w]
    const l = Math.hypot(...n)
    return [[r * Math.cos(a), r * Math.sin(a), z], [(n[0] / l) * Math.cos(a), (n[0] / l) * Math.sin(a), n[1] / l]]
  })
}
const sub = (a, b) => a.map((v, i) => v - b[i])
const unit = (a) => a.map((v) => v / Math.hypot(...a))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** A rounded wire through a list of points. */
function wire(m, path, radius, closed = false) {
  const n = path.length
  const P = (i) => (closed ? path[(i + n) % n] : path[clamp(i, 0, n - 1)])
  const frames = path.map((p, i) => {
    const t = unit(sub(P(i + 1), P(i - 1)))
    const side = unit(cross(t, Math.abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]))
    return [p, side, cross(side, t)]
  })
  if (closed) frames.push(frames[0])
  grid(m, frames.length - 1, 12, (u, v) => {
    const [p, a, b] = frames[Math.round(u * (frames.length - 1))]
    const c = v * TAU
    const nor = a.map((x, i) => x * Math.cos(c) + b[i] * Math.sin(c))
    return [p.map((x, i) => x + nor[i] * radius), nor]
  })
  if (!closed) for (const end of [path[0], path[n - 1]]) ball(m, end, radius)
}
function ball(m, c, r) {
  grid(m, 12, 10, (u, v) => {
    const n = [Math.sin(v * Math.PI) * Math.cos(u * TAU), Math.cos(v * Math.PI), Math.sin(v * Math.PI) * Math.sin(u * TAU)]
    return [c.map((x, i) => x + n[i] * r), n]
  })
}
/** Smooth curve through control points (Catmull-Rom). */
function curve(points, steps = 6) {
  const out = []
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)))
    }
  }
  return [...out, points.at(-1)]
}

export function clawPaths(plan) {
  return plan.stones.flatMap((s) => {
    const low = Math.sqrt(plan.outer ** 2 - Math.min(plan.outer, Math.abs(s.at[0]) * 0.8) ** 2) - 0.4
    return claws(plan.cut, s.length, s.width).map(([x, z]) =>
      curve([
        [s.at[0] * 0.8 + x * 0.3, low, z * 0.22],
        [s.at[0] + x * 0.78, (low + s.at[1] * 2) / 3, z * 0.74],
        [s.at[0] + x * 1.06, s.at[1], z * 1.06],
        [s.at[0] + x * 0.9, s.at[1] + 0.27 * s.k * 0.8 + 0.12, z * 0.9],
      ]),
    )
  })
}

export function haloSpots(plan) {
  if (!plan.halo) return []
  return rim(plan.cut, plan.length, 0.86, 1.3).map(([x, y]) => [x, plan.seat - 0.06, y])
}

function buildMetal(plan) {
  const m = mesh()
  band(m, plan.inner, plan.outer)
  for (const path of clawPaths(plan)) wire(m, path, 0.36)
  for (const s of plan.stones) {
    const drop = s.k * 0.46
    wire(m, rim(plan.cut, s.length * 0.55, 0.12, 0.5).map(([x, y]) => [s.at[0] + x, s.at[1] - drop, y]), 0.26, true)
  }
  if (plan.halo) {
    wire(m, rim(plan.cut, plan.length, 0.86, 0.5).map(([x, y]) => [x, plan.seat - 0.52, y]), 0.56, true)
    for (const [x, y] of rim(plan.cut, plan.length, 1.4, 0.65)) ball(m, [x, plan.seat - 0.08, y], 0.17)
    for (const [x, y] of rim(plan.cut, plan.length, 0.24, 0.65)) ball(m, [x, plan.seat - 0.08, y], 0.13)
  }
  return m
}

function buildStone(planes) {
  const m = mesh()
  for (const face of facesOf(planes)) {
    const base = m.pos.length / 3
    for (const p of face.points) {
      m.pos.push(...p)
      m.nor.push(...face.n)
    }
    for (let i = 2; i < face.points.length; i++) m.idx.push(base, base + i - 1, base + i)
  }
  return m
}

/* ---------- Shaders ---------- */

const VERT = `#version 300 es
in vec3 pos, nor; out vec3 p, eye, n;
uniform mat3 rot; uniform vec3 at, view; uniform vec2 focal, shift; uniform float size;
void main(){
  p = pos; n = nor;
  eye = rot * (pos * size + at) - view;
  // Depth covers 40 mm either side of the ring.
  gl_Position = vec4(eye.xy * focal - eye.z * shift, (-eye.z - view.z) / 40. * -eye.z, -eye.z);
}`

const METAL = `#version 300 es
precision highp float;
in vec3 p, eye, n; out vec4 frag;
uniform mat3 rot; uniform vec3 gold; uniform float inner, sweep;
// A dark studio with one soft window overhead, a strip light at each side and a warm floor.
float studio(vec3 d){
  float l = .10 + .22 * smoothstep(-.3, 1., d.y);
  l += 2.3 * smoothstep(.62, .80, dot(d, normalize(vec3(-.5 + sweep, .85, .45))));
  l += 1.5 * smoothstep(.10, .03, abs(d.x + .62)) * smoothstep(-.5, .0, d.z);
  l += 1.1 * smoothstep(.16, .05, abs(d.x - .74)) * smoothstep(-.4, .1, d.z);
  l += .55 * smoothstep(-.35, -.75, d.y);
  l *= 1. - .6 * smoothstep(.16, .0, abs(d.y - .02));
  return l;
}
void main(){
  vec3 m = normalize(rot * n), v = normalize(eye);
  if (dot(m, v) > 0.) m = -m;
  vec3 r = reflect(v, m);
  float edge = pow(1. - max(0., -dot(v, m)), 5.);
  vec3 tone = mix(gold, vec3(1.), edge * .7);
  // Metal seen in metal: light that bounces inside the ring comes back deeper in colour.
  float hollow = smoothstep(0., -.6, dot(normalize(p.xy), n.xy)) * step(length(p.xy), inner + .6);
  float l = studio(r);
  vec3 col = tone * l * mix(vec3(1.), gold * .75, hollow) + gold * gold * .10;
  col = 1. - exp(-col * 1.5);
  frag = vec4(pow(col, vec3(.85)), 1.);
}`

const GEM = `#version 300 es
precision highp float;
in vec3 p, eye, n; out vec4 frag;
uniform mat3 rot; uniform vec3 stone;
uniform vec4 planes[60]; uniform int count;
const float rough[1] = float[1](0.);
vec3 bump(vec3 a, vec3 b, float c){ return a; }
${TRACE.replaceAll('rough[k]', '0.')}
void main(){
  vec3 rd = normalize(eye) * rot;
  float cosi = -dot(rd, n);
  if (cosi <= 0.) discard;
  float f = fresnel(cosi, IOR);
  vec3 thru = vec3(1. - f), absorb = -log(clamp(stone, .02, .99)) * .62;
  vec3 col = vec3(f * env(rot * reflect(rd, n)) * .8);
  vec3 light = inside(p - n * 1e-4, refract(rd, n, 1. / IOR), thru, absorb);
  col += (light + thru * stone * .5) * 1.2;
  col = 1. - exp(-col * 1.35);
  frag = vec4(pow(col, vec3(.88)), 1.);
}`

/* ---------- View ---------- */

const mul = (a, b) => {
  const o = []
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2])
  return o
}
const rotation = (yaw, pitch) => {
  const [cy, sy, cx, sx] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
  return mul([1, 0, 0, 0, cx, sx, 0, -sx, cx], [cy, 0, -sy, 0, 1, 0, sy, 0, cy])
}
// A stone's length runs along the finger, so its own x axis points along z.
const STONE_TURN = [0, 0, -1, 0, 1, 0, 1, 0, 0]
const toStone = ([x, y, z]) => [-z, y, x]

export const CAMERA = { distance: 95, focal: 6.1 }

export class RingView {
  /** `pose`: yaw, pitch, zoom and the height in millimetres to look at. `drift` turns the ring slowly by itself. `frame`: element the ring is centred in. */
  constructor(canvas, { pose = {}, drift = 0, quality = 2, frame = canvas } = {}) {
    this.canvas = canvas
    this.frameBox = frame
    this.pose = { yaw: 0, pitch: 0, zoom: 1, y: 3, ...pose }
    this.hand = [0, 0]
    this.drift = drift
    this.limit = quality
    this.quality = 1
    this.slow = 0
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true }))
    this.ok = !!gl && this.init()
    if (!this.ok) return
    canvas.style.touchAction = 'pan-y'
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      this.drag = [e.clientX, e.clientY]
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return
      this.hand[0] += ((e.clientX - this.drag[0]) * 4) / canvas.clientWidth
      this.hand[1] = clamp(this.hand[1] + ((e.clientY - this.drag[1]) * 4) / canvas.clientWidth, -0.9, 1.3)
      this.drag = [e.clientX, e.clientY]
      this.wake()
    })
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => (this.drag = null))
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting
      this.wake()
    }).observe(canvas)
    new ResizeObserver(() => this.wake()).observe(canvas)
    document.addEventListener('visibilitychange', () => this.wake())
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
    canvas.addEventListener('webglcontextrestored', () => {
      this.init()
      if (this.design) this.set(this.design)
    })
  }

  init() {
    const gl = this.gl
    const program = (fs) => {
      const prog = gl.createProgram()
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type)
        gl.shaderSource(s, src)
        gl.compileShader(s)
        gl.attachShader(prog, s)
      }
      gl.bindAttribLocation(prog, 0, 'pos')
      gl.bindAttribLocation(prog, 1, 'nor')
      gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
      const u = {}
      for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(prog, i).name.replace('[0]', '')
        u[name] = gl.getUniformLocation(prog, name)
      }
      return { prog, u }
    }
    this.metal = program(METAL)
    this.gem = program(GEM)
    this.meshes = {}
    gl.enable(gl.DEPTH_TEST)
    return !!(this.metal && this.gem)
  }

  upload(name, m) {
    const gl = this.gl
    const old = this.meshes[name]
    if (old) {
      gl.deleteVertexArray(old.vao)
      old.buffers.forEach((b) => gl.deleteBuffer(b))
    }
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buffers = [m.pos, m.nor].map((data, i) => {
      const b = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0)
      return b
    })
    const index = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.idx), gl.STATIC_DRAW)
    this.meshes[name] = { vao, count: m.idx.length, buffers: [...buffers, index] }
  }

  set(design) {
    this.design = design
    if (!this.ok) return
    const shape = `${design.cut} ${design.setting} ${design.length} ${design.inside}`
    if (shape !== this.shape || !this.meshes.metal) {
      this.shape = shape
      this.plan = layout(design)
      this.upload('metal', buildMetal(this.plan))
      this.planes = cutPlanes(design.cut)
      this.upload('stone', buildStone(this.planes))
      this.roundPlanes = cutPlanes('round')
      if (this.plan.halo) this.upload('accent', buildStone(this.roundPlanes))
      this.spots = haloSpots(this.plan)
    }
    this.wake()
  }

  aim(pose) {
    Object.assign(this.pose, pose)
    this.wake()
  }

  wake() {
    if (this.raf || !this.visible || document.hidden || !this.plan) return
    this.last = 0
    this.raf = requestAnimationFrame((t) => this.frame(t))
  }

  frame(now) {
    this.raf = 0
    if (!this.visible || document.hidden) return
    const gap = this.last ? now - this.last : 16
    this.last = now
    this.slow = gap > 45 ? this.slow + 1 : Math.max(0, this.slow - 1)
    if (this.slow > 8 && this.quality > 0.5) {
      this.quality *= 0.75
      this.slow = 0
    }
    if (!calm) this.clock = (this.clock ?? 0) + Math.min(gap, 50) / 1000
    this.draw()
    if (!calm) this.raf = requestAnimationFrame((t) => this.frame(t))
  }

  draw() {
    const { gl, canvas: c, pose, plan } = this
    const k = Math.min(this.limit, devicePixelRatio || 1) * this.quality
    const [w, h] = [Math.round(c.clientWidth * k), Math.round(c.clientHeight * k)]
    if (!w || !h) return
    if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h]
    const t = this.clock ?? 0
    const rot = rotation(pose.yaw + this.hand[0] + this.drift * Math.sin(t * 0.45), pose.pitch + this.hand[1])
    const y = pose.y
    const view = [rot[3] * y, rot[4] * y, rot[5] * y + CAMERA.distance]
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    // The ring fills the shorter side of the frame, which may be only part of the canvas.
    const [box, all] = [this.frameBox.getBoundingClientRect(), c.getBoundingClientRect()]
    const short = Math.min(box.width, box.height) * CAMERA.focal * pose.zoom
    const focal = [short / all.width, short / all.height]
    const shift = [(2 * (box.left - all.left) + box.width) / all.width - 1, 1 - (2 * (box.top - all.top) + box.height) / all.height]
    const use = ({ prog, u }, turn) => {
      gl.useProgram(prog)
      gl.uniformMatrix3fv(u.rot, false, turn)
      gl.uniform3fv(u.view, view)
      gl.uniform2fv(u.focal, focal)
      gl.uniform2fv(u.shift, shift)
      return u
    }
    const paint = (name) => {
      gl.bindVertexArray(this.meshes[name].vao)
      gl.drawElements(gl.TRIANGLES, this.meshes[name].count, gl.UNSIGNED_INT, 0)
    }
    let u = use(this.metal, rot)
    gl.uniform3f(u.at, 0, 0, 0)
    gl.uniform1f(u.size, 1)
    gl.uniform3fv(u.gold, GOLD[this.design.metal])
    gl.uniform1f(u.inner, plan.inner)
    gl.uniform1f(u.sweep, 0.35 * Math.sin(t * 0.6))
    paint('metal')

    // Rays are followed in the stone's own frame.
    u = use(this.gem, mul(rot, STONE_TURN))
    const load = (planes, color) => {
      gl.uniform4fv(u.planes, new Float32Array(planes.flatMap((q) => [...q.n, q.d])))
      gl.uniform1i(u.count, planes.length)
      gl.uniform3fv(u.stone, color)
    }
    load(this.planes, STONES[this.design.stone])
    for (const s of plan.stones) {
      gl.uniform3fv(u.at, toStone(s.at))
      gl.uniform1f(u.size, s.k)
      paint('stone')
    }
    if (this.spots.length) {
      load(this.roundPlanes, STONES.clear)
      gl.uniform1f(u.size, 0.6)
      for (const s of this.spots) {
        gl.uniform3fv(u.at, toStone(s))
        paint('accent')
      }
    }
  }
}

/** Where a point lands in a front view, in units of half the canvas's shorter side. */
export function project([x, y, z], { zoom = 1, y: look = 3 } = {}) {
  const k = (CAMERA.focal * zoom) / (CAMERA.distance - z)
  return [x * k, (y - look) * k]
}

/** The ring's front view as pencil lines: arrays of points, in drawing order. */
export function pencil(design) {
  const plan = layout(design)
  const circle = (r, from = -90) => Array.from({ length: 97 }, (_, i) => [r * Math.cos((from / 360 + i / 96) * TAU), r * Math.sin((from / 360 + i / 96) * TAU), 1.1])
  const lines = [
    { kind: 'guide', points: [[0, plan.seat + 6, 0], [0, -plan.outer - 4, 0]] },
    { kind: 'guide', points: [[-plan.outer - 5, 0, 0], [plan.outer + 5, 0, 0]] },
    { kind: 'guide', points: [[-plan.outer - 2, plan.seat, 0], [plan.outer + 2, plan.seat, 0]] },
    { kind: 'metal', points: circle(plan.outer) },
    { kind: 'metal', points: circle(plan.inner) },
  ]
  for (const path of clawPaths(plan)) if (path.at(-1)[2] >= -0.01) lines.push({ kind: 'metal', points: path })
  for (const s of plan.stones)
    for (const face of facesOf(scalePlanes(cutPlanes(design.cut), [s.k, s.k, s.k]))) {
      // The stone's x runs along z here, so faces turned to the viewer have a positive x.
      if (face.n[0] < 0.02) continue
      const pts = face.points.map(([x, y, z]) => [s.at[0] + z, s.at[1] + y, x])
      lines.push({ kind: 'stone', points: [...pts, pts[0]] })
    }
  for (const [x, y, z] of haloSpots(plan))
    if (z > 0) lines.push({ kind: 'metal', points: Array.from({ length: 17 }, (_, i) => [x + 0.6 * Math.cos((i / 16) * TAU), y + 0.3 * Math.sin((i / 16) * TAU), z]) })
  return lines
}
