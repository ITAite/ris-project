import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ConfigProvider, theme as antdTheme } from 'antd'
import { ThemeProvider, useTheme } from './theme/ThemeProvider'
import App from './App'
import './i18n'
import './index.css'

function ThemedConfigProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme()
  return (
    <ConfigProvider
      theme={{
        algorithm: theme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: '#2563eb',
          colorBgBase: theme === 'dark' ? '#161b22' : '#ffffff',
          colorTextBase: theme === 'dark' ? '#e6edf3' : '#0f172a',
        },
      }}
    >
      {children}
    </ConfigProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ThemedConfigProvider>
          <App />
        </ThemedConfigProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
