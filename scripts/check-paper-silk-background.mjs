import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8')
const renderer = await readFile(new URL('../public/js/paper-light-background.js', import.meta.url), 'utf8')
const tokens = await readFile(new URL('../public/css/design-tokens.css', import.meta.url), 'utf8')

assert.ok(html.includes('<canvas id="paper-light-background" aria-hidden="true" hidden></canvas>'), 'the single app shell must own one persistent background canvas')
assert.ok(html.includes('/js/paper-light-background.js?v=__PAPER_SILK_JS_VERSION__'), 'the WebGL renderer must be loaded as a fingerprinted external runtime')
assert.ok(renderer.includes('const damping = 0.045'), 'pointer follow must use the requested 0.045 damping')
assert.ok(renderer.includes('u_time * 0.65'), 'silk flow must use the requested slow time coefficient')
assert.ok(renderer.includes('noise2d(uv * 1.65') && renderer.includes('noise2d(uv * 2.75') && !renderer.includes('softNoise'), 'exactly two low-frequency smooth noise fields must drive domain distortion')
assert.ok(renderer.includes('smoothstep(0.18, 0.91, wave)'), 'the shader must contain a broad diagonal sinusoidal light ribbon')
assert.ok(renderer.includes('smoothstep(0.78, 1.36, diagonal)'), 'the silk must fade naturally back to paper white toward the lower-right')
assert.ok(renderer.includes('vec3(0.92549, 0.93333, 0.95294)') && renderer.includes('vec3(0.93333, 0.72549, 0.38431)') && renderer.includes('vec3(0.97255, 0.90196, 0.76863)'), 'the shader must use the specified cold-white, amber and champagne colors')
assert.ok(renderer.includes('floor(gl_FragCoord.xy)) - 0.5) * 0.018'), 'the finest paper grain must be static and use amplitude 0.018')
assert.ok(renderer.includes('Math.min(window.devicePixelRatio || 1, 2)'), 'the renderer must cap high-DPI allocation for mobile GPUs')
assert.ok(renderer.includes('prefers-reduced-motion: reduce') && renderer.includes('webglcontextlost') && renderer.includes('webglcontextrestored'), 'the renderer must respect reduced motion and recover from context loss')
assert.ok(css.includes('#paper-light-background{position:fixed') && css.includes('body.paper-silk-active') && css.includes('background:transparent'), 'the WebGL canvas must sit behind transparent light page shells')
assert.ok(tokens.includes('--cold-paper-base: #ECEEF3;'), 'the shared paper base token must match the requested cool white')
assert.ok(!css.includes('coldFilmBreath') && !css.includes('cold-film-leak') && !tokens.includes('--cold-film-leak'), 'the retired CSS film-leak animation must not coexist with WebGL')
console.log('Paper silk background: shader parameters, shared shell, fallback and responsive GPU limits verified.')
