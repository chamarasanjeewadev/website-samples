/* Scroll-linked motion shared by the samples. Everything reads normally without it. */

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const lerp = (a, b, t) => a + (b - a) * t

/**
 * Calls fn(0..1) as a tall section scrolls past its sticky stage, easing
 * toward the scroll position so that wheel steps do not show.
 */
export function scrub(section, fn) {
  let now = -1
  let raf = 0
  const target = () => {
    const box = section.getBoundingClientRect()
    return clamp(-box.top / Math.max(1, box.height - innerHeight))
  }
  const step = () => {
    raf = 0
    const goal = target()
    const next = calm || now < 0 || Math.abs(goal - now) < 0.0004 ? goal : now + (goal - now) * 0.14
    if (next === now) return
    now = next
    fn(now)
    raf = requestAnimationFrame(step)
  }
  const wake = () => (raf ||= requestAnimationFrame(step))
  addEventListener('scroll', wake, { passive: true })
  addEventListener('resize', () => {
    now = -1
    wake()
  })
  step()
}

/** Splits headings into words that rise into place when they come into view. */
export function riseWords(selector) {
  if (calm) return
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          e.target.classList.add('risen')
          seen.unobserve(e.target)
        }
    },
    { rootMargin: '0px 0px -12% 0px' },
  )
  for (const el of document.querySelectorAll(selector)) {
    const words = el.textContent.trim().split(/\s+/)
    el.replaceChildren(
      ...words.flatMap((w, i) => {
        const mask = Object.assign(document.createElement('span'), { className: 'mask' })
        const word = Object.assign(document.createElement('span'), { className: 'word', textContent: w })
        word.style.setProperty('--i', i)
        mask.append(word)
        return i ? [' ', mask] : [mask]
      }),
    )
    el.classList.add('rise')
    seen.observe(el)
  }
}

/** Fills a paragraph with colour word by word as it moves up the screen. */
export function fillWords(selector) {
  if (calm) return
  for (const el of document.querySelectorAll(selector)) {
    const spans = el.textContent.trim().split(/\s+/).map((w) => Object.assign(document.createElement('span'), { textContent: w }))
    el.replaceChildren(...spans.flatMap((s, i) => (i ? [' ', s] : [s])))
    const paint = () => {
      const box = el.getBoundingClientRect()
      if (box.bottom < 0 || box.top > innerHeight) return
      const t = clamp((innerHeight * 0.88 - box.top) / (box.height + innerHeight * 0.32))
      spans.forEach((s, i) => (s.style.opacity = 0.28 + 0.72 * clamp(t * (spans.length + 6) - i, 0, 6) / 6))
    }
    addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true })
    paint()
  }
}
