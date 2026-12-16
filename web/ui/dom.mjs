export const $ = selector => document.querySelector(selector)
export const $$ = selector => Array.from(document.querySelectorAll(selector))
export const pressed = (el, on) => el.setAttribute('aria-pressed', String(on))
export const hex = rgb => '#' + rgb.toString(16).padStart(6, '0').toUpperCase()

let toastTimer
export function notify(text, duration = 3000) {
  const el = $('#toast')
  el.textContent = text
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.hidden = true }, duration)
}

let current
export function closeMenu(returnFocus = false) {
  if (!current) return false
  current.list.hidden = true
  current.trigger.setAttribute('aria-expanded', 'false')
  if (returnFocus) current.trigger.focus()
  current = null
  return true
}

export function attachMenu(trigger, list) {
  trigger.addEventListener('click', () => {
    const wasOpen = !list.hidden
    closeMenu()
    if (wasOpen) return
    const box = trigger.getBoundingClientRect()
    const width = Math.min(innerWidth - 24, Math.max(218, box.width))
    list.style.width = width + 'px'
    list.style.left = Math.max(12, Math.min(innerWidth - width - 12, box.right - width)) + 'px'
    const above = box.top - 20
    const below = innerHeight - box.bottom - 20
    const up = below < 325 && above > below
    list.style.maxHeight = (up ? above : below) + 'px'
    list.style.top = up ? 'auto' : box.bottom + 6 + 'px'
    list.style.bottom = up ? innerHeight - box.top + 6 + 'px' : 'auto'
    trigger.setAttribute('aria-expanded', 'true')
    current = { trigger, list }
    list.hidden = false
    list.querySelector('[aria-pressed="true"]:not([hidden])')?.focus({ preventScroll: true })
  })
  list.addEventListener('click', () => closeMenu())
  list.addEventListener('keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const items = [...list.querySelectorAll('a,button:not(:disabled)')].filter(el => el.offsetWidth)
    const i = items.indexOf(document.activeElement)
    items[(i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  })
}

export function setupDialogs() {
  for (const button of $$('[data-close]')) button.onclick = () => button.closest('dialog').close()
  for (const d of $$('dialog')) {
    d.addEventListener('click', e => {
      if (e.target !== d) return
      const r = d.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close()
    })
  }
  const outside = e => {
    if (current && !current.trigger.contains(e.target) && !current.list.contains(e.target)) closeMenu()
  }
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
  window.addEventListener('resize', () => closeMenu())
  for (const el of $$('aside')) el.addEventListener('scroll', () => closeMenu())
  for (const el of $$('[data-help]')) el.onclick = () => $('#shortcuts').showModal()
  for (const el of $$('[data-storage]')) el.onclick = () => $('#storage').showModal()
}
