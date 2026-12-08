import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8')
const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8')
const app = await readFile(new URL('../public/js/app.js', import.meta.url), 'utf8')

const bodyStart = html.indexOf('<body')
const bodyEnd = html.indexOf('</body>')
assert.ok(bodyStart >= 0 && bodyEnd > bodyStart, 'main HTML must contain a body')
const body = html.slice(bodyStart, bodyEnd)
const firstElement = body.match(/<body\b[^>]*>\s*(?:<!--[\s\S]*?-->\s*)*(<[^>]+>)/i)?.[1] ?? ''
assert.match(firstElement, /^<canvas\s+id="ambientShaderCanvas"/, 'WebGL canvas must be the first body element')
assert.ok(!/\sstyle=/i.test(firstElement), 'canvas geometry must have one authoritative CSS source')
const canvasRule = css.match(/#ambientShaderCanvas\s*\{([^}]*)\}/)?.[1] ?? ''
for (const declaration of ['position:fixed','inset:0','width:100vw','height:100vh','z-index:0','pointer-events:none','display:block']) assert.ok(canvasRule.includes(declaration), 'canonical canvas CSS must retain ' + declaration)
assert.ok(!/!important/i.test(canvasRule), 'the global canvas must not need important overrides')

const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].trim() && !/\btype=["']importmap["']/i.test(match[1]))
assert.equal(inlineScripts.length, 1, 'the document must contain exactly one inline authoritative background script')
const shader = inlineScripts[0][2]
assert.ok(html.indexOf(inlineScripts[0][0]) > html.lastIndexOf('<canvas id="ambientShaderCanvas"') && html.indexOf(inlineScripts[0][0]) < bodyEnd, 'the shader must initialize after the canvas and before body close')
assert.ok(shader.includes('getContext("webgl"') && shader.includes('gl_FragColor') && shader.includes('window.setAmbientTheme'), 'the background must use WebGL and expose the theme API')
for (const opticalParameter of ['interleavedGradientNoise', 'computeOpticalField', '0.032', '0.000', '-0.028', 'lRoseAmber', 'lVelvetGold', 'lChampagne', 'dSmokyAmber', 'dMoltenGold', 'dSilkRim', '0.007']) {
  assert.ok(shader.includes(opticalParameter), 'shader optical parameter must be preserved: ' + opticalParameter)
}
assert.ok(app.includes('window.setAmbientTheme(skin)'), 'the existing skin switch must synchronize the shader theme')
assert.ok(!html.includes('id="site-intro"') && !html.includes('id="wipe"') && !html.includes('paper-light-background.js'), 'legacy global background layers and external shader source must be absent')
assert.ok(!css.includes('workspace-backdrop') && !css.includes('#site-intro{') && !css.includes('.lb{') && !css.includes('#wipe{') && !css.includes('.beam{'), 'legacy global background CSS must be absent')
assert.ok(css.includes('body{background:transparent!important') && css.includes('background:#0B0C0E') && css.includes('background:#ECEEF3'), 'page shells must be transparent with only the required light/dark fallback colors')
assert.ok(css.includes('--fallback-bg'), 'fallback design tokens must remain in the canonical stylesheet')
assert.ok(!headers.includes('/js/paper-light-background.js'), 'obsolete paper-light shader cache rule must be removed')
new vm.Script(shader, { filename: 'screenwriter-ui.html#ambient-background' })
console.log('Ambient WebGL background integration checks passed.')
