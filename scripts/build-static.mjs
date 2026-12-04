import { cp, mkdir, rm } from 'node:fs/promises'

await rm('dist', { recursive: true, force: true })
await mkdir('dist', { recursive: true })
await cp('screenwriter-ui.html', 'dist/index.html')
await cp('public', 'dist', { recursive: true })
console.log('Static build created from the sole screenwriter-ui.html source.')
