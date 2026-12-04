import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
assert.equal(scripts.length, 1, 'the product must have exactly one inline application script')
new vm.Script(scripts[0][1], { filename: 'screenwriter-ui.html' })

for (const forbidden of ['MOCK API', 'demo@x.com', '任意邮箱 + 任意密码', 'id="dev"']) {
  assert.ok(!html.includes(forbidden), 'production UI must not contain demo bypass: ' + forbidden)
}
for (const required of ['ScreenwriterAPI', '/api/auth/login', 'parseScriptFile', 'makeDocx', 'sw_draft_', 'project-delete', 'openAdmin']) {
  assert.ok(html.includes(required), 'production UI missing required workflow: ' + required)
}
for (const required of ['materialHint', 'data-storyboard-nav', 'scrollbar-width:none', 'episodeOutline:function', 'crossline:function', 'songlist:function', 'editing:function', 'factcheck:function', 'operaStructure:function', 'audioOutline:function']) {
  assert.ok(html.includes(required), 'production UI missing template or navigation regression guard: ' + required)
}
assert.ok(!html.includes('hint:"填写创作内容，系统自动保存"'), 'material navigation must show template-specific descriptions')
assert.ok(!html.includes('id="s-project-materials"'), 'storyboard must live in the project editor sidebar, not a detached page')
console.log('UI source test passed: inline JavaScript parses and production auth, import, export, drafts, deletion and admin workflows are present.')
