import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ErrorBoundary } from './components/layout/ErrorBoundary'
import { ThemeProvider } from './components/layout/ThemeProvider'
import { ToastProvider } from './components/ui/toast'
import { AuthProvider } from './features/auth/AuthContext'
import { DataProvider } from './store/DataContext'
import { PomodoroProvider } from './features/pomodoro/PomodoroContext'
import { registerPushServiceWorker } from './lib/pushNotifications'

// Register Service Worker early for PWA installability & background Web Push
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (document.readyState === 'complete') {
    void registerPushServiceWorker()
  } else {
    window.addEventListener('load', () => void registerPushServiceWorker(), { once: true })
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <DataProvider>
              <PomodoroProvider>
                <App />
              </PomodoroProvider>
            </DataProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
)
