import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ThemeProvider } from './components/layout/ThemeProvider'
import { ToastProvider } from './components/ui/toast'
import { PomodoroProvider } from './features/pomodoro/PomodoroContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <PomodoroProvider>
          <App />
        </PomodoroProvider>
      </ToastProvider>
    </ThemeProvider>
  </StrictMode>,
)
