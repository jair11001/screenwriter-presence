import { readFile, writeFile } from 'node:fs/promises'

const fallback = 'https://screenwriter-presence-api.shanshifilm.workers.dev'
const apiBase = (process.env.VITE_API_BASE_URL || fallback).replace(/\\/$/, '')
if (!/^https:\\/\\//.test(apiBase)) throw new Error('VITE_API_BASE_URL must be an absolute HTTP(S) URL.')
const path = 'screenwriter-ui.html'
const html = await readFile(path, 'utf8')
if (!html.includes('__SCREENWRITER_API_BASE__')) throw new Error('Canonical writer UI API placeholder is missing.')
await writeFile(path, html.replaceAll('__SCREENWRITER_API_BASE__', apiBase))
console.log('Configured original writer UI API endpoint:', apiBase)
