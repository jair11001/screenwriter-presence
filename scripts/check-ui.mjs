import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const worker = await readFile(new URL('../worker/index.ts', import.meta.url), 'utf8')
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
assert.equal(scripts.length, 1, 'the product must have exactly one inline application script')
new vm.Script(scripts[0][1], { filename: 'screenwriter-ui.html' })

for (const forbidden of ['MOCK API', 'demo@x.com', '任意邮箱 + 任意密码', 'id="dev"']) {
  assert.ok(!html.includes(forbidden), 'production UI must not contain demo bypass: ' + forbidden)
}
for (const required of ['ScreenwriterAPI', '/api/auth/login', 'parseScriptFile', 'makeDocx', 'sw_draft_', 'project-delete', 'openAdmin']) {
  assert.ok(html.includes(required), 'production UI missing required workflow: ' + required)
}
for (const required of ['materialHint', 'workbench-storyboard', 's-storyboard', 'sbQueueSave', 'isStoryboardDoc', 'scrollbar-width:none', 'episodeOutline:function', 'crossline:function', 'songlist:function', 'editing:function', 'factcheck:function', 'operaStructure:function', 'audioOutline:function']) {
  assert.ok(html.includes(required), 'production UI missing template or navigation regression guard: ' + required)
}
assert.ok(!html.includes('hint:"填写创作内容，系统自动保存"'), 'material navigation must show template-specific descriptions')
assert.ok(!html.includes('data-storyboard-nav'), 'storyboard must not be embedded in the project editor materials navigation')
assert.ok(html.includes('p.type==="纪录片"?ds:ds.filter(function(d){return!isStoryboardDoc(d)})'), 'only documentary projects may show storyboard in their material navigation')
assert.ok(html.includes('class="rail-brand" href="https://jszc2023.pages.dev/#hero"'), 'workbench signature must be a linked rail footer aligned with logout')
assert.ok(html.includes('>晋师在场出品</a>'), 'workbench signature must only read 晋师在场出品')
assert.ok(!html.includes('class="cred dashboard-brand"'), 'workbench signature must not float independently from the navigation rail')
assert.ok(!worker.includes("'短片':['选题策划','项目创意','一句话故事','故事梗概','人物小传','人物关系表','故事大纲','分场大纲','文学剧本','分镜头脚本']"), 'short-film templates must not include storyboard')
assert.ok(!worker.includes("'动画':['选题策划','项目创意','世界观设定','角色设定','人物关系表','故事大纲','分场大纲','文学剧本','视觉风格设定','分镜头脚本']"), 'animation templates must not include storyboard')
assert.ok(worker.includes("'纪录片':['选题策划','核心议题','拍摄对象','采访提纲','资料与史料','事实核查记录','叙事大纲','场景规划','解说词','拍摄脚本','分镜头脚本','剪辑结构']"), 'documentary templates must retain storyboard')
assert.ok(!html.includes('id="s-project-materials"'), 'detached project materials page must remain absent')
console.log('UI source test passed: inline JavaScript parses and production auth, import, export, drafts, deletion and admin workflows are present.')
