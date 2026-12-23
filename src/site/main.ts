// The website: the training example, the moving exercise, and the shortest way to install on this device.

import { deviceOf, isInApp, type Device } from './device'
import { example, MAX_REPS, MIN_REPS } from './example'
import { setUpFigure } from './figure'

interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const $ = (id: string) => document.getElementById(id) as HTMLElement
const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]

// Someone who opens the website inside the installed app wants the app.
if (matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone) location.replace('../')

// ---- the example ----------------------------------------------------

const steppers = all('.stepper')
const reps = steppers.map((s) => Number(s.querySelector('output')?.textContent))

function draw() {
  steppers.forEach((s, i) => {
    ;(s.querySelector('output') as HTMLElement).textContent = String(reps[i])
    const [less, more] = s.querySelectorAll('button')
    less.disabled = reps[i] <= MIN_REPS
    more.disabled = reps[i] >= MAX_REPS
  })
  const next = example(reps)
  $('next-kg').textContent = next.kg
  $('next-reps').textContent = next.reps
  $('next-why').textContent = next.why
}

steppers.forEach((s, i) =>
  s.addEventListener('click', (e) => {
    const step = Number((e.target as HTMLElement).dataset.step)
    if (!step) return
    reps[i] += step
    draw()
  }),
)
draw()
setUpFigure($('figure'), all<HTMLButtonElement>('.moves button'))

// ---- installing -----------------------------------------------------

const DEVICES: Device[] = ['ios', 'android', 'desktop']
const device = deviceOf(navigator.userAgent, navigator.maxTouchPoints)

function show(d: Device, focus = false) {
  for (const x of DEVICES) {
    const tab = $(`tab-${x}`)
    tab.setAttribute('aria-selected', String(x === d))
    tab.tabIndex = x === d ? 0 : -1
    $(`panel-${x}`).hidden = x !== d
    if (focus && x === d) tab.focus()
  }
}
DEVICES.forEach((d, i) => {
  $(`tab-${d}`).addEventListener('click', () => show(d))
  $(`tab-${d}`).addEventListener('keydown', (e) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (by) show(DEVICES[(i + by + DEVICES.length) % DEVICES.length], true)
  })
})
show(device)

// On the iPhone the app only starts from its icon, so there is nothing to open here.
if (device === 'ios') for (const a of all('[data-browser]')) a.hidden = true

if (isInApp(navigator.userAgent)) {
  $('inapp').hidden = false
  $('inapp-target').textContent = device === 'ios' ? 'Safari' : 'Chrome'
  $('copy').addEventListener('click', () => {
    const url = new URL('../', location.href).href
    void navigator.clipboard.writeText(url).then(
      () => ($('copy').textContent = 'Kopiert'),
      () => ($('copy').textContent = url),
    )
  })
}

// Chrome and Edge hand over their install dialog; every install button then opens it.
let prompt: InstallPrompt | null = null
const install = async (e: Event) => {
  if (!prompt) return
  e.preventDefault()
  const p = prompt
  prompt = null
  await p.prompt()
  // A prompt works once. After a "no" the steps below the button still lead there.
  for (const b of all('[data-prompt]')) b.hidden = true
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  prompt = e as InstallPrompt
  for (const b of all('[data-prompt]')) b.hidden = false
})
addEventListener('appinstalled', () => {
  for (const b of all('[data-prompt]')) b.hidden = true
  $('installed').hidden = false
  $('installieren').scrollIntoView()
})
for (const b of all('[data-install], [data-prompt]')) b.addEventListener('click', (e) => void install(e))
