import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { isStandalone } from './hooks'
import { getSetting } from './store/settings'
import { watchUpdates } from './store/update'
import '@fontsource/outfit/latin-700.css'
import './index.css'

const render = () =>
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )

/**
 * Someone new who opens the address in a browser gets the website (start/index.html), before
 * anything is cached. Its "Im Browser starten" comes back with ?app; the installed app and
 * everyone already set up go straight in. Offline the website could not load, so the app does.
 */
const isVisitor = async () => navigator.onLine && !isStandalone() && !new URLSearchParams(location.search).has('app') && !(await getSetting('onboardingDone'))

function start() {
  registerSW({ immediate: true, onRegisteredSW: (_, registration) => registration && watchUpdates(registration) })
  // Storage marked persistent is exempt from eviction when the disk runs short.
  // WebKit grants it by heuristics, one of which is being opened from the Home Screen.
  void navigator.storage?.persist?.()
  render()
}

// Every page title is set in it, so it should be there before the first screen, not swap in after.
void document.fonts.load('700 1em Outfit')

// The preview build fills the app with sample history first; the real build has no such module.
if (import.meta.env.VITE_DEMO === '1') void import('./demo/seedDemo').then((m) => m.seedDemo()).finally(start)
else
  void isVisitor()
    .catch(() => false)
    .then((visitor) => (visitor ? location.replace(`${import.meta.env.BASE_URL}start/`) : start()))
