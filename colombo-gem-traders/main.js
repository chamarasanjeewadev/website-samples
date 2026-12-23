import { GemView } from '../shared/gem.js'
import { calm, clamp, fillWords, lerp, riseWords, scrub, smooth } from '../shared/motion.js'
import { previewMessage } from '../shared/sample.js'

const $ = (s) => document.querySelector(s)
const section = $('#cutting')
const stage = $('.stage')
const stops = [...document.querySelectorAll('[data-stop]')].map((el) => ({
  el,
  title: el.querySelector('h1, h2'),
  words: el.querySelector('.words'),
}))
const shapes = [...document.querySelectorAll('input[name=shape]')]
const booking = $('#booking')

document.documentElement.classList.add('staged')
riseWords('[data-rise]')
fillWords('[data-fill]')

const gem = new GemView($('#gem'), { cut: 'round', stone: 'spinel', progress: 0, light: $('#light'), opened: [0.1, 0.55, 0.8] })

/** How far the stone has got when the visitor reaches each stop, and how large it stands. */
const CUT = [0, 0.12, 0.83, 1, 1, 1]
const SIZE = [1, 0.92, 1, 1, 0.72, 1.12]
const along = (list, at) => {
  const i = Math.min(list.length - 2, Math.floor(at))
  return lerp(list[i], list[i + 1], smooth(0.15, 0.85, at - i))
}

scrub(section, (t) => {
  const at = t * (stops.length - 1)
  gem.setProgress(along(CUT, at))
  stage.style.setProperty('--flood', smooth(2.1, 4.6, at))
  stage.style.setProperty('--size', along(SIZE, at))
  stage.style.setProperty('--drop', 1 - smooth(0.2, 0.8, at))
  $('#rail').style.opacity = smooth(0.35, 0.8, at)
  $('#rail').style.setProperty('--at', at < 2 ? at / 4 : at < 3 ? 0.5 + (at - 2) / 2 : 1)
  stops.forEach(({ el, title, words }, i) => {
    const away = at - i // negative before the stop, positive after it
    const gone = clamp((Math.abs(away) - 0.24) / 0.36)
    title.style.opacity = 1 - gone
    title.style.transform = calm ? '' : `translateX(${away < 0 ? gone * gone * 48 : -gone * gone * 26}vw)`
    words.style.opacity = 1 - clamp(gone * 1.8)
    words.style.transform = calm ? '' : `translateY(${Math.sign(-away) * gone * 40}px)`
    el.inert = gone > 0.5
    el.classList.toggle('away', gone >= 1)
  })
})

function setShape(value) {
  gem.setCut(value)
  shapes.forEach((r) => (r.checked = r.value === value))
  booking.shape.value = value
}
for (const r of shapes) r.addEventListener('change', () => setShape(r.value))
booking.shape.addEventListener('change', () => setShape(booking.shape.value))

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
  const shape = booking.shape.selectedOptions[0].text
  const stay = f.get('stay').trim()
  previewMessage(
    'Colombo Gem Traders',
    `Hello Lafir and Ismath. We would like to join the gem workshop on ${day} in the ${f.get('time')}, for ${people}, and make ${shape}.${stay ? ` We are staying at ${stay}.` : ''} Is that possible, and what is the price?`,
  )
})
