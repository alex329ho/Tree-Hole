import '@fontsource-variable/dm-sans'
import '@fontsource/instrument-serif/latin-400.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LocaleProvider } from './locale'
import { App } from './App'
import './styles.css'
import './reflection.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleProvider><App /></LocaleProvider>
  </StrictMode>,
)
