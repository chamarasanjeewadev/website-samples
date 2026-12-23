import { calm, clamp, fillWords, lerp, riseWords, scrub, smooth } from '../shared/motion.js'
import { drawRing } from './ring.js'
import { RingView, pencil, project } from './ring3d.js'
import { previewMessage } from '../shared/sample.js'

const $ = (s) => document.querySelector(s)
const form = $('#design')
const svg = $('#drawing')

document.documentElement.classList.add('staged')
riseWords('[data-rise]')
fillWords('[data-fill]')

/* ---------- The opening: a pencil drawing that becomes the ring ---------- */

const SAMPLE = { stone: 'blue', cut: 'oval', setting: 'halo', metal: 'yellow', length: 9, inside: 16.9 }
const FRONT = { yaw: 0, pitch: 0, zoom: 1.02, y: 3 }
const POSES = [
  { yaw: 0.62, pitch: 0.5, zoom: 1.12, y: 2.5 },
  { yaw: 0.12, pitch: 1.34, zoom: 2.3, y: 14 },
  { yaw: 1.05, pitch: 0.12, zoom: 2.05, y: 12 },
  { yaw: 2.55, pitch: 0.42, zoom: 1.12, y: 2.5 },
]
const stops = [...document.querySelectorAll('[data-stop]')].map((el) => ({ el, title: el.querySelector('h1, h2'), words: el.querySelector('.words') }))
const ring = new RingView($('#ring'), { pose: FRONT, drift: 0.1, frame: $('#pencil') })
ring.set(SAMPLE)

const lines = pencil(SAMPLE)
$('#pencil').innerHTML = lines
  .map(({ kind, points }, i) => {
    const d = points.map((p) => project(p, FRONT).map((v, k) => (k ? -v : v).toFixed(4)).join(' ')).join('L')
    return `<path class="${kind}" pathLength="1" style="--i:${i / lines.length}" d="M${d}"/>`
  })
  .join('')

let made = calm ? 1 : 0 // 0 is the drawing, 1 the finished ring in its pose
let place = 0
function pose() {
  const i = Math.min(POSES.length - 2, Math.floor(place))
  const t = smooth(0.12, 0.88, place - i)
  const turn = ring.ok ? smooth(0.35, 1, made) : 0
  ring.aim(Object.fromEntries(Object.keys(FRONT).map((k) => [k, lerp(FRONT[k], lerp(POSES[i][k], POSES[i + 1][k], t), turn)])))
  $('#ring').style.opacity = smooth(0, 0.4, made)
  $('#pencil').style.opacity = ring.ok ? 1 - smooth(0.2, 0.42, made) : 1
}
if (calm) $('#pencil').classList.add('drawn')
else {
  const began = performance.now()
  requestAnimationFrame(() => $('#pencil').classList.add('drawn'))
  const grow = (now) => {
    made = clamp((now - began - 2500) / 2600)
    pose()
    if (made < 1) requestAnimationFrame(grow)
  }
  requestAnimationFrame(grow)
}

scrub($('#making'), (t) => {
  place = t * (stops.length - 1)
  pose()
  stops.forEach(({ el, title, words }, i) => {
    const away = place - i
    const gone = clamp((Math.abs(away) - 0.22) / 0.3)
    title.style.opacity = words.style.opacity = 1 - gone
    title.style.transform = calm ? '' : `translateY(${-Math.sign(away) * gone * 60}px)`
    words.style.transform = calm ? '' : `translateY(${-Math.sign(away) * gone * 30}px)`
    el.inert = gone > 0.5
    el.classList.toggle('away', gone >= 1)
  })
})

/* ---------- The designer ---------- */

const model = new RingView($('#model'), { pose: { yaw: 0.55, pitch: 0.52, zoom: 1.12, y: 3 }, drift: 0.45 })
const views = [...document.querySelectorAll('[data-view]')]
function setView(name) {
  $('#model').toggleAttribute('hidden', name !== 'model')
  svg.toggleAttribute('hidden', name !== 'drawing')
  views.forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === name))
}
for (const b of views) b.addEventListener('click', () => setView(b.dataset.view))
if (!model.ok) {
  setView('drawing')
  $('.views').hidden = true
}

const NAMES = {
  stone: { blue: 'blue sapphire', pink: 'pink sapphire', yellow: 'yellow sapphire', red: 'ruby', spinel: 'spinel' },
  cut: { oval: 'Oval', round: 'Round', cushion: 'Cushion', pear: 'Pear', step: 'Emerald-cut' },
  setting: { solitaire: 'on its own', halo: 'in a halo', trilogy: 'with two side stones' },
  metal: { yellow: 'yellow gold', white: 'white gold', rose: 'rose gold', silver: 'silver' },
}

const UK = ['H½', 'I½', 'J½', 'K½', 'L½', 'M½', 'N½', 'O½', 'P½', 'Q½', 'R½', 'S½', 'T½']
function ringSize(us) {
  const round = 36.5 + 2.55 * us // inside circumference in mm, which is also the EU size
  return { us, uk: UK[(us - 4) * 2], eu: Math.round(round), inside: round / Math.PI }
}

let summary = ''
function update() {
  const d = Object.fromEntries(new FormData(form))
  const size = ringSize(Number(d.size))
  const length = Number(d.length)
  const design = { ...d, length, inside: size.inside }
  svg.innerHTML = drawRing(design)
  model.set(design)
  const sizes = `US ${size.us}, UK ${size.uk}, EU ${size.eu}`
  $('#length-out').textContent = `${length} mm`
  $('#size-out').textContent = sizes
  form.size.setAttribute('aria-valuetext', sizes)
  $('#inside').textContent = `This size is ${size.inside.toFixed(1)} mm.`
  summary = `${NAMES.cut[d.cut]} ${NAMES.stone[d.stone]} ${NAMES.setting[d.setting]}, ${NAMES.metal[d.metal]}`
  $('#description').textContent = `${summary}.`
  return { length, sizes }
}
form.addEventListener('input', update)

form.addEventListener('submit', (e) => {
  e.preventDefault()
  const { length, sizes } = update()
  previewMessage(
    'Fazal’s',
    `Hello Faheem. I drew a ring on your website.\n\n${summary}\nStone about ${length} mm long\nFinger size about ${sizes}\n\nCould you tell me the price and how long it takes?`,
  )
})

$('#save').addEventListener('click', async () => {
  const copy = svg.cloneNode(true)
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('width', 1400)
  copy.setAttribute('height', 1800)
  const img = new Image()
  img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
  await img.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: 1400, height: 1800 })
  canvas.getContext('2d').drawImage(img, 0, 0)
  Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: 'my-ring.png' }).click()
})

/* Opening hours, always in Negombo time. Minutes from midnight, Sunday first. */
const FULL = [[570, 1260]]
const HOURS = [FULL, FULL, FULL, FULL, FULL, [[570, 720], [810, 1260]], FULL]
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const clock = (m) => {
  const h = Math.floor(m / 60)
  const min = m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''
  return h === 12 && !min ? 'noon' : `${h % 12 || 12}${min} ${h < 12 ? 'am' : 'pm'}`
}

function showHours() {
  // Sri Lanka is UTC+5:30 all year.
  const there = new Date(Date.now() + 330 * 60000)
  const day = there.getUTCDay()
  const minute = there.getUTCHours() * 60 + there.getUTCMinutes()
  const open = HOURS[day].find(([a, b]) => minute >= a && minute < b)
  const later = HOURS[day].find(([a]) => minute < a)
  const next = open
    ? `Open until ${clock(open[1])}.`
    : later
      ? `Opens at ${clock(later[0])} today.`
      : `Opens at ${clock(HOURS[(day + 1) % 7][0][0])} tomorrow.`
  const time = there.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' })
  $('#now').textContent = `It is ${time} in Negombo. ${next}`
  $('#hours').replaceChildren(
    ...[1, 2, 3, 4, 5, 6, 0].map((d) => {
      const row = document.createElement('tr')
      if (d === day) row.setAttribute('aria-current', 'date')
      const th = Object.assign(document.createElement('th'), { scope: 'row', textContent: DAYS[d] })
      const td = Object.assign(document.createElement('td'), {
        textContent: HOURS[d].map(([a, b]) => `${clock(a)} to ${clock(b)}`).join(', '),
      })
      row.append(th, td)
      return row
    }),
  )
}

update()
showHours()
setInterval(showHours, 30000)
