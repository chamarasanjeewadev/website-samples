import { GemView } from '../shared/gem.js'
import { riseWords } from '../shared/motion.js'
import { previewMessage } from '../shared/sample.js'
import { english } from './english.js'

const $ = (s) => document.querySelector(s)
const form = $('#stone')

/* ---------- Language: the page is written in Sinhala, English is swapped in ---------- */

const texts = [...document.querySelectorAll('[data-t]')]
const sinhala = Object.fromEntries(texts.map((el) => [el.dataset.t, el.textContent]))
let lang = 'si'
const word = (key) => (lang === 'si' ? sinhala : english)[key]

function setLanguage(next) {
  lang = next
  document.documentElement.lang = lang
  for (const el of texts) el.textContent = word(el.dataset.t)
  const button = $('#language')
  button.textContent = lang === 'si' ? 'English' : 'සිංහල'
  button.lang = lang === 'si' ? 'en' : 'si'
  $('.pair').setAttribute('aria-label', lang === 'si' ? 'අමු ද කැපූ ද' : 'Rough or cut')
  for (const el of document.querySelectorAll('canvas[role=img]')) el.setAttribute('aria-label', lang === 'si' ? 'ගලේ චිත්‍රයක්' : 'Drawing of the stone')
  update()
}

/* ---------- Weight ---------- */

// Specific gravity. "Not sure" gives a range from moonstone to sapphire.
const DENSITY = {
  unsure: [2.57, 4.0],
  sapphire: [4.0, 4.0],
  spinel: [3.6, 3.6],
  chrysoberyl: [3.73, 3.73],
  garnet: [3.6, 4.2],
  tourmaline: [3.06, 3.06],
  topaz: [3.53, 3.53],
  moonstone: [2.57, 2.57],
}
// Carats per cubic millimetre of the stone's box, at a density of 1.
const FILL = { rough: 0.0026, round: 0.0018, oval: 0.002, cushion: 0.0022, pear: 0.00175, step: 0.0025 }

function carats({ l, w, d, form: shape, kind }) {
  const box = shape === 'oval' || shape === 'round' ? ((l + w) / 2) ** 2 * d : l * w * d
  return DENSITY[kind].map((sg) => box * sg * FILL[shape])
}
const tidy = (n) => (n >= 10 ? n.toFixed(0) : n.toFixed(1))

/* ---------- The stone on the paper ---------- */

for (const canvas of document.querySelectorAll('.stones .gem'))
  new GemView(canvas, { cut: canvas.dataset.cut, stone: canvas.dataset.stone, tilt: 1.05, light: canvas.previousElementSibling })

const gem = new GemView($('#gem'), { cut: 'oval', stone: 'blue', progress: 0, zoom: 1.22, tilt: 0.8, light: $('#light'), opened: [0.1, 0.55, 0.8] })
const HALF_WIDTH = { round: 1, oval: 0.77, cushion: 0.8, pear: 0.68, step: 0.72 }
const HALF_LENGTH = { cushion: 0.88 }
const HEIGHT = { step: 1.06 }

function read() {
  const f = new FormData(form)
  const rough = f.get('state') === 'rough'
  return {
    rough,
    l: Number(f.get('l')),
    w: Number(f.get('w')),
    d: Number(f.get('d')),
    shape: f.get('shape'),
    form: rough ? 'rough' : f.get('shape'),
    colour: f.get('colour'),
    kind: f.get('kind'),
  }
}

let shown = ''
function update() {
  const s = read()
  $('#shape-row').hidden = s.rough
  if (!form.checkValidity()) {
    $('#weight').textContent = '–'
    $('#size').textContent = word('fix') ?? 'මි.මී. 1 සිට 80 දක්වා ගණනක් දාන්න'
    return
  }
  const [low, high] = carats(s)
  const range = tidy(low) === tidy(high) ? tidy(high) : lang === 'si' ? `${tidy(low)} – ${tidy(high)}` : `${tidy(low)} to ${tidy(high)}`
  $('#weight').textContent = lang === 'si' ? `කැරට් ${range} විතර` : `About ${range} carats`
  $('#size').textContent = `${s.l} × ${s.w} × ${s.d} ${word('mm')}`

  const cut = s.rough ? 'oval' : s.shape
  const longest = Math.max(s.l, s.w, s.d) / 2
  const scale = [
    s.l / 2 / longest / (HALF_LENGTH[cut] ?? 1),
    s.d / longest / (HEIGHT[cut] ?? 1.17),
    s.w / 2 / longest / HALF_WIDTH[cut],
  ]
  const key = `${cut} ${scale}`
  if (key !== shown) {
    gem.cut = cut
    gem.setScale(scale)
    shown = key
  }
  gem.setStone(s.colour)
  document.body.dataset.colour = s.colour
  gem.setProgress(s.rough ? 0 : 1)

  // A ruler at the same scale as the drawing.
  const perMm = 50 / (gem.zoom * longest)
  const step = [50, 20, 10, 5, 2, 1, 0.5].find((n) => n * perMm < 32) ?? 0.5
  $('#bar').style.width = `${step * perMm * 0.01 * $('#gem').clientWidth}px`
  $('#bar-text').textContent = `${step} ${word('mm')}`
  return { ...s, range }
}

form.addEventListener('input', update)
new ResizeObserver(() => update()).observe($('#gem'))
$('#language').addEventListener('click', () => setLanguage(lang === 'si' ? 'en' : 'si'))

form.addEventListener('submit', (e) => {
  e.preventDefault()
  const s = update()
  const shape = s.rough ? word('rough') : `${word('cut')}, ${word(s.shape)}`
  const size = `${s.l} × ${s.w} × ${s.d} ${word('mm')}`
  previewMessage(
    lang === 'si' ? 'නලින්' : 'Nalin',
    lang === 'si'
      ? `ආයුබෝවන් නලින්. මගේ ළඟ ගලක් තියෙනවා.\n\n${shape}\nපාට: ${word(s.colour)}\nවර්ගය: ${word(s.kind)}\nප්‍රමාණය: ${size}\nබර: කැරට් ${s.range} විතර\n\nපින්තූර එවන්නම්. බලලා කියන්න පුළුවන්ද?`
      : `Hello Nalin. I have a stone to show you.\n\n${shape}\nColour: ${word(s.colour)}\nType: ${word(s.kind)}\nSize: ${size}\nWeight: about ${s.range} carats\n\nI will send photos. Could you have a look?`,
    lang,
  )
})

$('#ask').addEventListener('click', () =>
  previewMessage(
    lang === 'si' ? 'නලින්' : 'Nalin',
    lang === 'si'
      ? 'ආයුබෝවන් නලින්. මම ගලක් හොයනවා.\n\nවර්ගය:\nපාට:\nප්‍රමාණය:'
      : 'Hello Nalin. I am looking for a stone.\n\nType:\nColour:\nSize:',
    lang,
  ),
)

setLanguage('si')
riseWords('[data-rise]')
