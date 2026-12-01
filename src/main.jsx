import React from 'react'
import { createRoot } from 'react-dom/client'
import './i18n.js'
import './theme.css'
import App from './App.jsx'
import { applyTheme, getTheme } from './lib/prefs.js'

applyTheme(getTheme())

createRoot(document.getElementById('root')).render(<App />)
