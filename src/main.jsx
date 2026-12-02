import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ToastProvider } from './components/ui/toast'
import { initErrorLogger } from './lib/errorLogger'

initErrorLogger()

// The service worker caches the built app shell for offline use. It is only
// registered for production builds: in development it would serve stale
// modules and fight Vite's hot reload. Firestore handles its own offline
// writes, so there is no request queue to manage here.
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    })
    // Hand the worker the files this page already loaded, so a first visit
    // is enough to work offline afterwards.
    navigator.serviceWorker.ready.then((reg) => {
      const urls = performance.getEntriesByType('resource').map((r) => r.name)
      reg.active?.postMessage({ type: 'CACHE_URLS', urls })
    }).catch(() => {})
  } else {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => regs.forEach((r) => { if (r.active?.scriptURL.endsWith('/sw.js')) r.unregister() }))
      .catch(() => {})
  }
}

// Drop the request queue written by older builds. It held raw Firebase
// requests, including authorization headers, in localStorage.
try { localStorage.removeItem('p2_offline_queue') } catch { /* storage unavailable */ }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
)
