import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'

// react se monta en el root del html. StrictMode ayuda a detectar problemas con los efectos cuando trabajamos en desarrollo
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
