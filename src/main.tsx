import '@fontsource/chakra-petch/latin-400.css'
import '@fontsource/chakra-petch/latin-600.css'
import '@fontsource/chakra-petch/latin-700.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-600.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import './index.css'

// Recover automatically if a stale tab tries to load a deleted chunk after a Vercel deploy.
const CHUNK_RELOAD_KEY = 't-todo-chunk-reload-once'
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (!window.sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
      event.preventDefault()
      window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
      window.location.reload()
    }
  } catch {
    // fall through
  }
})

// Clear the one-shot reload flag once the app boots cleanly.
window.setTimeout(() => {
  try {
    window.sessionStorage.removeItem(CHUNK_RELOAD_KEY)
  } catch {
    // ignore
  }
}, 4000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
