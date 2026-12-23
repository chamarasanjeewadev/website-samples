/*
 * Draws a ring the way a jeweller would: seen from above, and from the front.
 * All geometry is in millimetres, then scaled to the sheet.
 */
import { cutPlanes, facesOf, scalePlanes } from '../shared/gem.js'

const MM = 18.5

// Each stone from its shadow to its highlight.
const STONE = {
  blue: ['#0a1c5e', '#2450c4', '#8fb4f5'],
  pink: ['#8c1f55', '#e2609a', '#ffd0e2'],
  yellow: ['#a06a05', '#edbb2f', '#fff0b0'],
  red: ['#560313', '#b80f2c', '#f78a8f'],
  spinel: ['#6d0b30', '#cc2d63', '#ffa8c4'],
}
const METAL = {
  yellow: ['#7a5310', '#d9a83a', '#fff0c0'],
  white: ['#5a6268', '#c9cfd2', '#ffffff'],
  rose: ['#7d402c', '#d9977c', '#ffe3d6'],
  silver: ['#4d5a62', '#b6c1c7', '#ffffff'],
}
// Half the width of each cut when half its length is 1.
const HALF_WIDTH = { round: 1, oval: 0.77, cushion: 0.8, pear: 0.68, step: 0.72 }
const HALF_LENGTH = { cushion: 0.88 }

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
function blend(tones, t) {
  const [a, b, k] = t < 0.5 ? [tones[0], tones[1], t * 2] : [tones[1], tones[2], t * 2 - 1]
  const [x, y] = [hex(a), hex(b)]
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * Math.min(1, Math.max(0, k))))})`
}
const f = (n) => n.toFixed(1)
const points = (list) => list.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')
const circle = (x, y, r, attrs) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" ${attrs}/>`

/** Facets of a stone of this length, seen from above or from the front. */
function stoneFacets(cut, length, view) {
  const k = length / 2 / (HALF_LENGTH[cut] ?? 1)
  const spin = view === 'top'
  return facesOf(scalePlanes(cutPlanes(cut), [k, k, k]))
    .filter((face) => (spin ? face.n[1] > 0.02 : face.n[0] > 0.02))
    .map((face) => {
      const flat = face.points.map(([x, y, z]) => (spin ? [z * MM, -x * MM] : [z * MM, -y * MM]))
      const mid = flat.reduce((s, p) => [s[0] + p[0] / flat.length, s[1] + p[1] / flat.length], [0, 0])
      return { flat, mid, n: face.n }
    })
}

function drawStone(cut, length, view, tones, x, y) {
  const reach = (length / 2) * MM
  const facets = stoneFacets(cut, length, view)
  const polys = facets.map(({ flat, mid, n }, i) => {
    // Gouache convention: light enters top left and pools at the lower right.
    const pool = (mid[0] * 0.6 + mid[1] * 0.8) / reach
    const flicker = ((i * 7919) % 13) / 13 - 0.5
    const table = view === 'top' && n[1] > 0.99
    const t = table ? 0.4 : 0.42 + pool * 0.42 + flicker * 0.3
    return `<polygon points="${points(flat)}" fill="${blend(tones, t)}" stroke="#fff" stroke-opacity=".45" stroke-width=".8" stroke-linejoin="round"/>`
  })
  let extra = ''
  const table = view === 'top' && facets.find((q) => q.n[1] > 0.99)
  if (table) {
    const inner = table.flat.map(([a, b]) => [a * 0.42 + reach * 0.03, b * 0.42 + reach * 0.05])
    const lines = table.flat
      .map((p, i) => `<line x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(inner[i][0])}" y2="${f(inner[i][1])}"/>`)
      .join('')
    extra =
      `<polygon points="${points(table.flat)}" fill="url(#pool)"/>` +
      `<g stroke="#fff" stroke-opacity=".28" stroke-width=".8" fill="none">${lines}<polygon points="${points(inner)}"/></g>` +
      `<polygon points="${points(table.flat.map(([a, b]) => [a * 0.8 - reach * 0.03, b * 0.8 - reach * 0.04]))}" fill="url(#glint)"/>`
  }
  return `<g transform="translate(${f(x)} ${f(y)})">${polys.join('')}${extra}</g>`
}

/** Outline of the stone from above in millimetres, evenly resampled and pushed outward. */
export function rim(cut, length, offset, spacing) {
  const k = length / 2 / (HALF_LENGTH[cut] ?? 1)
  const girdle = facesOf(scalePlanes(cutPlanes(cut), [k, k, k])).filter((q) => Math.abs(q.n[1]) < 0.02)
  const seen = new Map()
  for (const face of girdle)
    for (const [x, , z] of face.points) seen.set(`${x.toFixed(2)},${z.toFixed(2)}`, [z, -x])
  const ring = [...seen.values()].sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]))
  const pushed = ring.map(([x, y]) => {
    const l = Math.hypot(x, y)
    return [x * (1 + offset / l), y * (1 + offset / l)]
  })
  const edges = pushed.map((p, i) => {
    const q = pushed[(i + 1) % pushed.length]
    return { p, q, l: Math.hypot(q[0] - p[0], q[1] - p[1]) }
  })
  const total = edges.reduce((s, e) => s + e.l, 0)
  const count = Math.round(total / spacing)
  const out = []
  for (let i = 0; i < count; i++) {
    let at = (i / count) * total
    for (const e of edges) {
      if (at <= e.l) {
        const t = at / e.l
        out.push([e.p[0] + (e.q[0] - e.p[0]) * t, e.p[1] + (e.q[1] - e.p[1]) * t])
        break
      }
      at -= e.l
    }
  }
  return out
}

const accent = (x, y, r) =>
  circle(x, y, r, 'fill="#e9f1f5" stroke="#5f7480" stroke-width=".9"') +
  circle(x + r * 0.25, y + r * 0.25, r * 0.45, 'fill="#fff"') +
  `<path d="M${f(x - r * 0.6)} ${f(y)}A${f(r * 0.6)} ${f(r * 0.6)} 0 0 1 ${f(x)} ${f(y - r * 0.6)}" stroke="#8fa5b0" fill="none"/>`

/** Where the claws hold the stone, seen from above, in millimetres. */
export function claws(cut, length, width) {
  const l = length / 2
  const w = width / 2
  if (cut === 'pear') return [[0, -l], [w * 0.98, l * 0.35], [-w * 0.98, l * 0.35], [w * 0.55, l * 0.9], [-w * 0.55, l * 0.9]]
  const k = cut === 'cushion' || cut === 'step' ? 0.86 : 0.72
  return [[w * k, -l * k], [w * k, l * k], [-w * k, -l * k], [-w * k, l * k]]
}

/** Size of a cut stone of this length: `k` scales the unit cut, `depth` is below the girdle. */
export function proportions(cut, length) {
  const k = length / 2 / (HALF_LENGTH[cut] ?? 1)
  return { k, width: 2 * k * HALF_WIDTH[cut], depth: k * 0.84 }
}

/** `design`: stone, cut, setting, metal, length (mm), inside (mm across the finger hole). */
export function drawRing({ stone, cut, setting, metal, length, inside }) {
  const tones = STONE[stone]
  const m = METAL[metal]
  const { width, depth } = proportions(cut, length)
  const inner = (inside / 2) * MM
  const outer = inner + 1.7 * MM
  const cx = 350
  const topY = 155
  const ringY = 870 - 12 * MM

  const halo = setting === 'halo'
  const side = setting === 'trilogy' ? length * 0.62 : 0
  const sideW = side * (width / length)
  const sideX = (width / 2 + sideW / 2 + 0.35) * MM
  const claw = (x, y) =>
    circle(x, y, 0.42 * MM, `fill="${m[1]}" stroke="${m[0]}" stroke-width="1"`) + circle(x - 1.5, y - 1.5, 2, `fill="${m[2]}"`)

  /* From above */
  const top = [
    `<rect x="${f(cx - outer)}" y="${f(topY - 1.15 * MM)}" width="${f(outer * 2)}" height="${f(2.3 * MM)}" rx="${f(0.8 * MM)}" fill="url(#along)" stroke="${m[0]}"/>`,
    `<rect x="${f(cx - outer * 0.9)}" y="${f(topY - 0.75 * MM)}" width="${f(outer * 1.8)}" height="${f(0.4 * MM)}" rx="3" fill="${m[2]}" opacity=".75"/>`,
  ]
  if (halo) {
    const plate = rim(cut, length, 1.5, 0.5).map(([x, y]) => [cx + x * MM, topY + y * MM])
    top.push(`<polygon points="${points(plate)}" fill="${m[1]}" stroke="${m[0]}"/>`)
    for (const [x, y] of rim(cut, length, 0.82, 1.32)) top.push(accent(cx + x * MM, topY + y * MM, 0.58 * MM))
  }
  if (side)
    for (const s of [-1, 1]) {
      top.push(drawStone(cut, side, 'top', tones, cx + s * sideX, topY))
      for (const [x, y] of claws(cut, side, sideW)) if (x * s > 0) top.push(claw(cx + s * sideX + x * MM, topY + y * MM))
    }
  top.push(drawStone(cut, length, 'top', tones, cx, topY))
  for (const [x, y] of claws(cut, length, width)) top.push(claw(cx + x * MM, topY + y * MM))

  /* From the front */
  const girdleY = ringY - outer - (depth + 0.3) * MM
  const w = (width / 2) * MM
  const front = [
    `<path fill-rule="evenodd" d="M${f(cx - outer)} ${f(ringY)}a${f(outer)} ${f(outer)} 0 1 0 ${f(outer * 2)} 0a${f(outer)} ${f(outer)} 0 1 0 ${f(-outer * 2)} 0M${f(cx - inner)} ${f(ringY)}a${f(inner)} ${f(inner)} 0 1 0 ${f(inner * 2)} 0a${f(inner)} ${f(inner)} 0 1 0 ${f(-inner * 2)} 0" fill="url(#round)" stroke="${m[0]}"/>`,
    circle(cx, ringY, (inner + outer) / 2, `fill="none" stroke="${m[2]}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${f(outer * 0.9)} ${f(outer * 6)}" transform="rotate(195 ${cx} ${f(ringY)})"`),
  ]
  const leg = (fromX, toX, y) =>
    `<path d="M${f(cx + fromX)} ${f(ringY - Math.sqrt(Math.max(0, outer * outer - fromX * fromX)) + 6)}L${f(cx + toX)} ${f(y + 3)}v${f(-0.75 * MM)}" stroke="${m[0]}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M${f(cx + fromX)} ${f(ringY - Math.sqrt(Math.max(0, outer * outer - fromX * fromX)) + 6)}L${f(cx + toX)} ${f(y + 3)}v${f(-0.75 * MM)}" stroke="${m[1]}" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
  if (side) {
    const y = girdleY + 0.9 * MM
    for (const s of [-1, 1]) {
      front.push(drawStone(cut, side, 'front', tones, cx + s * sideX, y))
      front.push(leg(s * sideX * 0.75, s * (sideX + (sideW / 2) * MM * 0.9), y))
    }
  }
  front.push(drawStone(cut, length, 'front', tones, cx, girdleY))
  if (halo) {
    const span = w + 1.4 * MM
    front.push(`<rect x="${f(cx - span)}" y="${f(girdleY - 2)}" width="${f(span * 2)}" height="${f(0.95 * MM)}" rx="4" fill="${m[1]}" stroke="${m[0]}"/>`)
    const n = Math.round((span * 2) / (1.32 * MM))
    for (let i = 0; i < n; i++) front.push(accent(cx - span + ((i + 0.5) / n) * span * 2, girdleY + 4, 0.42 * MM))
  }
  for (const s of [-1, 1]) front.push(leg(s * w * 0.3, s * w * 0.93, girdleY))

  /* Measurements */
  const note = 'font-family="Figtree, system-ui, sans-serif" font-size="19" fill="#0d3b3c"'
  const right = cx + ((halo ? width / 2 + 1.5 : side ? 0 : width / 2) * MM || sideX + (sideW / 2) * MM) + 26
  const half = (length / 2) * MM
  const marks = `
    <g stroke="#0d3b3c" stroke-width="1.2" fill="none">
      <path d="M${f(right)} ${f(topY - half)}h10m-5 0v${f(half * 2)}m-5 0h10"/>
      <path d="M${f(cx - inner)} ${f(ringY)}h${f(inner * 2)}m0-6v12M${f(cx - inner)} ${f(ringY - 6)}v12"/>
    </g>
    <text ${note} x="${f(right + 18)}" y="${f(topY - half + 14)}">${length} mm</text>
    <text ${note} x="${cx}" y="${f(ringY - 12)}" text-anchor="middle">${inside.toFixed(1)} mm inside</text>`

  return `
    <defs>
      <linearGradient id="along"><stop stop-color="${m[0]}"/><stop offset=".16" stop-color="${m[1]}"/><stop offset=".84" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[0]}"/></linearGradient>
      <linearGradient id="round" x1=".15" y1=".1" x2=".85" y2=".95"><stop stop-color="${m[2]}"/><stop offset=".35" stop-color="${m[1]}"/><stop offset=".7" stop-color="${m[0]}"/><stop offset="1" stop-color="${m[1]}"/></linearGradient>
      <linearGradient id="pool" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="${tones[0]}" stop-opacity=".55"/><stop offset=".55" stop-color="${tones[1]}" stop-opacity=".25"/><stop offset="1" stop-color="${tones[2]}" stop-opacity=".85"/></linearGradient>
      <linearGradient id="glint" x1="0" y1="0" x2=".55" y2=".6"><stop stop-color="#fff" stop-opacity=".62"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="700" height="900" fill="#b7cbc3"/>
    <ellipse cx="${cx + 14}" cy="${f(ringY + outer + 6)}" rx="${f(outer * 0.6)}" ry="7" fill="#0d3b3c" opacity=".18"/>
    ${top.join('')}${front.join('')}${marks}`
}
