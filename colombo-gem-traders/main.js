import { GemView, cutPlanes } from '../shared/gem.js'
import { previewMessage } from '../shared/sample.js'

const $ = (s) => document.querySelector(s)
const slider = $('#cutting')
const caption = $('#caption')
const stages = [...document.querySelectorAll('#stages button')]
const shapes = [...document.querySelectorAll('input[name=shape]')]
const booking = $('#booking')

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const gem = new GemView($('#gem'), { cut: 'round', stone: 'spinel', progress: calm ? 1 : 0 })
let cut = 'round'
let motion = 0

const words = [
  () => 'A rough stone wears a frosted skin. Most of its colour is hidden inside.',
  () => 'The outline comes first. It fixes how big the finished gem can be.',
  () => `Then the faces, one at a time. This design has ${cutPlanes(cut).length} of them.`,
  () => 'A finer wheel clears each face. Light goes in, bounces, and comes back out.',
]

/** The slider's four even stages, mapped onto the cutting animation. */
function progressAt(value) {
  if (value <= 33) return (value / 33) * 0.33
  if (value <= 67) return 0.33 + ((value - 33) / 34) * 0.5
  return 0.83 + ((value - 67) / 33) * 0.17
}

function show(value) {
  slider.value = value
  gem.setProgress(progressAt(value))
  const stage = value < 8 ? 0 : value <= 33 ? 1 : value <= 67 ? 2 : 3
  stages.forEach((b, i) => b.setAttribute('aria-current', i === stage))
  const text = words[stage]()
  if (caption.textContent !== text) caption.textContent = text
  slider.setAttribute('aria-valuetext', stages[stage].textContent)
}

function glide(to, ms) {
  cancelAnimationFrame(motion)
  if (calm) return show(to)
  const from = Number(slider.value)
  let start
  const step = (now) => {
    start ??= now
    const t = Math.min(1, (now - start) / ms)
    show(from + (to - from) * t)
    if (t < 1) motion = requestAnimationFrame(step)
  }
  motion = requestAnimationFrame(step)
}

slider.addEventListener('input', () => {
  cancelAnimationFrame(motion)
  show(Number(slider.value))
})
for (const b of stages) b.addEventListener('click', () => glide(Number(b.dataset.at), 1400))

function setShape(value) {
  cut = value
  gem.setCut(value)
  shapes.forEach((r) => (r.checked = r.value === value))
  booking.shape.value = value
  show(Number(slider.value))
}
for (const r of shapes) r.addEventListener('change', () => setShape(r.value))
booking.shape.addEventListener('change', () => setShape(booking.shape.value))

if (calm) show(100)
else {
  show(0)
  setTimeout(() => slider.value === '0' && glide(100, 7000), 900)
}

// Dates are counted in Sri Lanka, wherever the visitor is.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date())
booking.day.min = today

booking.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = new FormData(booking)
  const day = new Date(`${f.get('day')}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  const people = f.get('people') === '1' ? '1 person' : `${f.get('people')} people`
  const shape = booking.shape.selectedOptions[0].text.toLowerCase()
  const stay = f.get('stay').trim()
  previewMessage(
    'Colombo Gem Traders',
    `Hello Lafir and Ismath. We would like to join the gem workshop on ${day}, ${f.get('time')}, for ${people}. Preferred shape: ${shape}.${stay ? ` We are staying at ${stay}.` : ''} Is that possible, and what is the price?`,
  )
})
