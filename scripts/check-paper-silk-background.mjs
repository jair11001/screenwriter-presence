import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
const html=await readFile(new URL('../screenwriter-ui.html',import.meta.url),'utf8')
const js=await readFile(new URL('../public/js/paper-light-background.js',import.meta.url),'utf8')
const css=await readFile(new URL('../public/css/app.css',import.meta.url),'utf8')
const tokens=await readFile(new URL('../public/css/design-tokens.css',import.meta.url),'utf8')
assert.ok(html.includes('<canvas id="ambientShaderCanvas"'),'main HTML must mount the shared background canvas')
assert.ok(html.includes('/js/paper-light-background.js?v=__PAPER_BG_JS_VERSION__'),'main HTML must load the versioned background runtime')
assert.ok(js.includes('getContext("webgl"')&&js.includes('gl_FragColor'),'background must use native WebGL')
assert.ok(js.includes('prefers-reduced-motion')&&js.includes('mousemove')&&js.includes('touchmove'),'background must support reduced motion and pointer/touch interaction')
assert.ok(js.includes('devicePixelRatio')&&js.includes('addEventListener("resize"'),'background must support high-DPI and viewport resizing')
assert.ok(js.includes('pointerEvents')&&js.includes('position = "fixed"'),'background canvas must be fixed and non-interactive')
assert.ok(css.trim()&&tokens.includes('--fallback-bg'),'canonical CSS and fallback design tokens must remain present')
new vm.Script(js,{filename:'public/js/paper-light-background.js'})
console.log('Paper silk background integration checks passed.')
