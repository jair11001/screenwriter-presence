import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const html = await readFile(new URL('../screenwriter-ui.html', import.meta.url), 'utf8')
const worker = await readFile(new URL('../worker/index.ts', import.meta.url), 'utf8')
const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8')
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
assert.ok(html.includes('<body class="app-boot">') && html.includes('id="app-boot"'), 'session validation must complete behind a neutral boot screen')
assert.ok(html.includes('<section id="s-auth" hidden>') && html.includes('#s-auth[hidden]{display:none!important}'), 'login must not flash before session validation')
assert.ok(html.includes('WORKSPACE_ROUTE_KEY="sw_route_state_v1"') && html.includes('sessionStorage.getItem(WORKSPACE_ROUTE_KEY)'), 'the current workspace route must survive a page refresh')
assert.ok(html.includes('async function restoreWorkspaceRoute()') && html.includes('await restoreWorkspaceRoute()'), 'a validated session must reopen the last page after login or refresh');
assert.ok(html.includes('function showAuthenticatedWorkspace()') && html.includes('showAuthenticatedWorkspace();'), 'successful login must leave the auth screen before restoring a prior route');
assert.ok(html.includes('上次页面恢复失败') && html.includes('登录成功'), 'a failed route restore must fall back to the project archive instead of trapping the user on login');
assert.ok(html.includes('__sw_storage_probe__') && html.includes('window.localStorage'), 'mobile browsers with blocked persistent storage must retain an in-memory session fallback');
assert.ok(html.includes('controller.abort()') && html.includes('连接超时'), 'stalled mobile API requests must time out with a visible retryable error')
assert.ok(html.includes('@media(max-width:760px){#admin-nav{display:none!important}') && !html.includes('@media(max-width:1000px){#admin-nav'), 'admin console navigation must remain visible on desktop and be hidden only on mobile');
assert.ok(html.includes('festival-archive-filter') && html.includes('archiveSelect.addEventListener("change",renderCards)'), 'festival catalogue must filter entries by archive coverage');
assert.ok(html.includes('检索节展、获奖影片与年份') && html.includes('archiveText'), 'festival search must include archived film titles, awards, credits and years');
assert.ok(html.includes('暂无获奖届次数据') && html.includes('不设竞赛奖项的展映单元'), 'festival archive gaps must be described without assuming every festival has competitive awards');
assert.ok(html.includes('e.otherAwards.map') && html.includes('festival-other-awards'), 'non-feature awards such as OTT awards must be rendered separately from film awards');
assert.ok(html.includes('f.archiveStatus') && html.includes('archive==="pending"') && html.includes('archive==="noncompetitive"'), 'festival filters and cards must distinguish verified, pending and non-competitive archives');
assert.ok(html.includes('officialAudienceSourceUrl') && html.includes('officialArchiveUrl') && html.includes('官方观众奖公告'), 'festival edition detail must separate official award, audience and programme archive sources');
assert.ok(html.includes('CURATED NON-COMPETITIVE FESTIVAL') && html.includes('不设可归档的年度竞赛获奖名单'), 'non-competitive festival detail must explain its curation model rather than appear incomplete');
assert.ok(!html.includes('A().auth.me().then(function(u){if(u){ST.user=u;$("s-auth").hidden=true;toHome()}else{go("s-auth")}})'), 'legacy startup must not force every refresh to the home page')
assert.ok(html.includes('saveWorkspaceRoute("s-edit")') && html.includes('route.materialId||null'), 'editor project and selected material must be restored together')
assert.ok(html.includes('saveWorkspaceRoute("s-storyboard")') && html.includes('route.storyboardDocId'), 'storyboard document must be restored after refresh')
assert.ok(html.includes('route.festivalId') && html.includes('renderFestivalDetail(route.festivalId)'), 'festival detail pages must be restorable')
assert.ok(html.includes('@media(max-width:760px)') && html.includes('height:calc(66px + env(safe-area-inset-bottom))'), 'mobile workspace must use a safe-area-aware bottom navigation')
assert.ok(html.includes('#s-storyboard .sb-shot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'), 'mobile storyboard rows must reflow into cards instead of a desktop-width table')
assert.ok(html.includes('.rail button.on::before{border-color:#8f2525;background:#8f2525;') && !html.includes('.rail button.on::before{background:var(--gold);border-color:var(--gold);'), 'the active navigation lamp must remain dark red')
console.log('UI source test passed: inline JavaScript parses and production auth, import, export, drafts, deletion and admin workflows are present.')

assert.ok(!html.includes('function renderWorkspaceSections(') && !html.includes('function latestSubmissionItems('), 'unused legacy presentation and submission helpers must stay removed');

for (const path of ['/data/film-festivals.json','/data/screenwriting-library.json','/data/submissions-weekly.json']) {
  assert.ok(headers.includes(path + '\n  Cache-Control:'), 'active Pages headers must cache ' + path)
}
