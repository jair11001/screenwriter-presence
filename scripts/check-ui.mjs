import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const scripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)]
assert.equal(scripts.length, 1, 'the product must have exactly one inline application script')
new vm.Script(scripts[0][1], { filename: 'screenwriter-ui.html' })

for (const forbidden of ['MOCK API', 'demo@x.com', '任意邮箱 + 任意密码', 'id="dev"']) {
  assert.ok(!html.includes(forbidden), 'production UI must not contain demo bypass: ' + forbidden)
}
for (const required of ['ScreenwriterAPI', '/api/auth/login', 'parseScriptFile', 'makeDocx', 'sw_draft_', 'project-delete', 'openAdmin']) {
  assert.ok(html.includes(required), 'production UI missing required workflow: ' + required)
}
console.log('UI source test passed: inline JavaScript parses and production auth, import, export, drafts, deletion and admin workflows are present.')
