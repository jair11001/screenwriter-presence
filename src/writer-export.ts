import { exportScreenplayDocx } from './lib/exportDocx'

declare global {
  interface Window {
    ScreenwriterDocxExport?: typeof exportScreenplayDocx
  }
}

window.ScreenwriterDocxExport = exportScreenplayDocx
