import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import '@fontsource/unbounded/latin-600.css'
import './index.css'

registerSW({ immediate: true })
// Storage marked persistent is exempt from eviction when the disk runs short.
// WebKit grants it by heuristics, one of which is being opened from the Home Screen.
void navigator.storage?.persist?.()

const render = () =>
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )

// The preview build fills the app with sample history first; the real build has no such module.
if (import.meta.env.VITE_DEMO === '1') void import('./demo/seedDemo').then((m) => m.seedDemo()).finally(render)
else render()
