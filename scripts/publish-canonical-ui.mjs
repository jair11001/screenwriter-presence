import { copyFile, readFile } from 'node:fs/promises'

const canonical = await readFile('dist/screenwriter-ui.html', 'utf8')
for (const marker of ['id="s-auth"', 'id="s-home"', 'id="s-edit"']) {
  if (!canonical.includes(marker)) throw new Error('screenwriter-ui.html is missing canonical view: '+marker)
}
await copyFile('dist/screenwriter-ui.html', 'dist/index.html')
console.log('Published screenwriter-ui.html as the production root entry.')
