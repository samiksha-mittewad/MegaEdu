import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/poppins/latin-500.css'
import '@fontsource/poppins/latin-600.css'
import '@fontsource/poppins/latin-700.css'
import '@/styles/index.css'
import { AppProviders } from '@/context/AppProviders'
import { AppRouter } from '@/routes'

createRoot(document.getElementById('root')!).render(
  <StrictMode><AppProviders><AppRouter /></AppProviders></StrictMode>,
)
