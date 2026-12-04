import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'
import './motion/motion-kit.css'
import { initMotion } from './motion/motion-kit.js'

const motion = initMotion()
if (import.meta.hot) import.meta.hot.dispose(() => motion.destroy())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
)
