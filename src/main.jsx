import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './ui/menu.css'
import App from './App.jsx'
import { ErrorBoundary } from './ui/ErrorBoundary.jsx'
import { startTv } from './tv.js'
import './typingBar.js'

startTv()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
)
