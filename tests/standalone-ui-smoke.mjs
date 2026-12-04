import { chromium } from 'playwright'
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx'

const baseURL=process.env.BASE_URL||'http://127.0.0.1:4173'
const browser=await chromium.launch({headless:true})
const failures=[]
let patchCount=0
let storedContent=null
const projectId='11111111-1111-4111-8111-111111111111'
const pitchId='22222222-2222-4222-8222-222222222222'
const oneLineId='12121212-1212-4212-8212-121212121212'
const synopsisId='33333333-3333-4333-8333-333333333333'
const scriptId='44444444-4444-4444-8444-444444444444'
const storyboardId='55555555-5555-4555-8555-555555555555'
const episodeId='66666666-6666-4666-8666-666666666666'
const submissionSynopsisId='77777777-7777-4777-8777-777777777777'
const docSourcesId='88888888-8888-4888-8888-888888888888'
const docInterviewId='99999999-9999-4999-8999-999999999999'
const docFactCheckId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const docShootPlanId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const visualStyleId='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const updatedAt='2026-12-04T00:00:00.000Z'
const submissionText='主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。'.repeat(5).slice(0,350)

try{
 const context=await browser.newContext({viewport:{width:1440,height:900}})
 const page=await context.newPage()
 page.on('pageerror',error=>failures.push(error.message))
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method()
  const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
  if(path==='/api/auth/register'&&method==='POST')return json({user:{id:'qa-user',email:'writer@example.invalid',role:'admin',project_limit:10,status:'active'},token:'standalone-qa-token'},201)
  if(path==='/api/auth/me')return json({user:{id:'qa-user',email:'writer@example.invalid',role:'admin',project_limit:10,status:'active'}})
  if(path==='/api/projects'&&method==='GET')return json({projects:[{id:projectId,title:'移动端验收项目',project_type:'电影',status:'创作中',updated_at:updatedAt}]})
  if(path===`/api/projects/${projectId}/materials`)return json({materials:[
   {id:pitchId,material_type:'选题策划',title:'选题策划',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:oneLineId,material_type:'一句话简述',title:'一句话简述',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:synopsisId,material_type:'故事梗概',title:'故事梗概',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:scriptId,material_type:'文学剧本',title:'文学剧本',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:storyboardId,material_type:'分镜头脚本',title:'分镜头脚本',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:episodeId,material_type:'分集梗概',title:'分集梗概',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:submissionSynopsisId,material_type:'投稿梗概（300—500字）',title:'投稿梗概（300—500字）',content_json:{v:2,k:'submissionSynopsis',f:[submissionText],l:[]},plain_text:submissionText,updated_at:updatedAt,status:'创作中'},
   {id:docSourcesId,material_type:'资料与史料',title:'资料与史料',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:docInterviewId,material_type:'采访提纲',title:'采访提纲',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:docFactCheckId,material_type:'事实核查记录',title:'事实核查记录',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:docShootPlanId,material_type:'拍摄计划',title:'拍摄计划',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'},
   {id:visualStyleId,material_type:'视觉风格设定',title:'视觉风格设定',content_json:{},plain_text:'',updated_at:updatedAt,status:'创作中'}
  ]})
  if(path===`/api/materials/${pitchId}`&&method==='GET')return json({material:{id:pitchId,material_type:'选题策划',title:'选题策划',content_json:{v:2,k:'pitch',f:[],l:[]},plain_text:'',updated_at:updatedAt}})
  if(path===`/api/materials/${synopsisId}`&&method==='GET')return json({material:{id:synopsisId,material_type:'故事梗概',title:'故事梗概',content_json:{v:2,k:'synopsis',f:[],l:[]},plain_text:'',updated_at:updatedAt}})
  if(path===`/api/materials/${scriptId}`&&method==='GET')return json({material:{id:scriptId,material_type:'文学剧本',title:'文学剧本',content_json:{v:2,k:'script',b:[['s',''],['','']]},plain_text:'',updated_at:updatedAt}})
  if(path===`/api/materials/${storyboardId}`&&method==='GET')return json({material:{id:storyboardId,material_type:'分镜头脚本',title:'分镜头脚本',content_json:{v:3,kind:'storyboard',shots:[]},plain_text:'',updated_at:updatedAt}})
  if(path===`/api/materials/${episodeId}`&&method==='GET')return json({material:{id:episodeId,material_type:'分集梗概',title:'分集梗概',content_json:{v:2,k:'episodeSynopsis',f:[],l:[]},plain_text:'',updated_at:updatedAt}})
  if(path===`/api/materials/${submissionSynopsisId}`&&method==='GET')return json({material:{id:submissionSynopsisId,material_type:'投稿梗概（300—500字）',title:'投稿梗概（300—500字）',content_json:{v:2,k:'submissionSynopsis',f:["主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。"],l:[]},plain_text:"主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。",updated_at:updatedAt}})
  if(path.startsWith('/api/materials/')&&method==='PATCH'){
   patchCount++
   const body=req.postDataJSON()
   if(patchCount===1)return json({error:'QA 模拟断网，云端暂不可用'},503)
   storedContent=body.contentJson
   return json({material:{id:path.split('/').pop(),updated_at:new Date().toISOString(),target_min_words:null,target_max_words:null}})
  }
  if(path==='/api/admin/users'&&method==='GET')return json({users:[
   {id:'qa-user',email:'writer@example.invalid',role:'admin',status:'active',project_limit:10,project_count:1,created_at:updatedAt},
   {id:'other-user',email:'another@example.invalid',role:'user',status:'active',project_limit:10,project_count:2,created_at:updatedAt}
  ]})
  if(path.startsWith('/api/admin/users/')&&method==='PATCH')return json({user:{id:path.split('/').pop(),status:'active',project_limit:10}})
  if(path.endsWith('/revisions')&&method==='GET')return json({revisions:[]})
  return json({error:'Unexpected QA request '+method+' '+path},404)
 })
 await page.goto(baseURL+'/screenwriter-ui.html',{waitUntil:'networkidle'})
 await page.getByRole('button',{name:'注册'}).click()
 await page.locator('#em').fill('writer@example.invalid')
 await page.locator('#pw').fill('qa-password-2026')
 await page.locator('#ab').click()
 await page.locator('#s-home').waitFor({state:'visible'})
 await page.locator('.pj[data-o]').first().click()
 await page.locator('#s-edit').waitFor({state:'visible'})
 await page.locator('#s-edit .side').waitFor({state:'visible'})
 await page.locator('#s-edit .panel').waitFor({state:'visible'})
 if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth))throw new Error('Desktop writer UI overflows horizontally')
 await page.screenshot({path:'artifacts/standalone-desktop.png',fullPage:true})
 await page.setViewportSize({width:390,height:844})
 await page.locator('.fd').filter({hasText:'题材与类型'}).locator('[contenteditable="true"]').fill('刷新恢复验收内容')
 await page.locator('#st[data-s="error"]').waitFor({timeout:7000})
 await page.reload({waitUntil:'networkidle'})
 await page.locator('#s-home').waitFor({state:'visible'})
 await page.locator('.pj[data-o]').first().click()
 await page.locator('#s-edit').waitFor({state:'visible'})
 const pitchField=page.locator('.fd').filter({hasText:'题材与类型'}).locator('[contenteditable="true"]')
 await pitchField.waitFor()
 if((await pitchField.innerText())!=='刷新恢复验收内容')throw new Error('Refresh did not restore the unsynced local draft')
 await page.locator('#st[data-s="synced"]').waitFor({timeout:8000})
 if(!storedContent)throw new Error('Restored local draft was not synchronized to the API')
 await page.locator('[data-mnav="menu"]').click()
 await page.locator('.side.mobile-open').waitFor({state:'visible'})
 await page.locator('.mt[data-id="'+synopsisId+'"]').click()
 await page.waitForFunction(()=>!document.querySelector('#s-edit .side').classList.contains('mobile-open'))
 await page.locator('#pa .meter[data-min="800"]').waitFor()
 if(!(await page.locator('#pa').innerText()).includes('故事梗概'))throw new Error('Selecting a material did not change the editor')
 await page.locator('[data-mnav="menu"]').click()
 await page.locator('.mt[data-id="'+oneLineId+'"]').click()
 await page.locator('#pa .meter[data-min="30"][data-max="100"]').waitFor()
 if(!(await page.locator('#pa').innerText()).includes('一句话故事'))throw new Error('One-line synopsis did not use its dedicated template')
 await page.locator('[data-mnav="menu"]').click()
 await page.locator('.mt[data-id="'+scriptId+'"]').click()
 await page.locator('#import-script').waitFor({state:'visible'})
 const fdx='<?xml version="1.0" encoding="UTF-8"?><FinalDraft DocumentType="Script" Template="No" Version="1"><Content><Paragraph Type="Scene Heading"><Text>内景 · 老屋 · 夜</Text></Paragraph><Paragraph Type="Action"><Text>雨水顺着窗框流下来。</Text></Paragraph><Paragraph Type="Character"><Text>陈默</Text></Paragraph><Paragraph Type="Dialogue"><Text>这是导入格式识别测试。</Text></Paragraph></Content></FinalDraft>'
 await page.locator('#script-import-file').setInputFiles({name:'import-test.fdx',mimeType:'application/xml',buffer:Buffer.from(fdx)})
 await page.getByRole('button',{name:'替换当前正文'}).click()
 await page.locator('#pa p[data-t="s"]').filter({hasText:'内景 · 老屋 · 夜'}).waitFor()
 if(!(await page.locator('#pa p[data-t="c"]').innerText()).includes('陈默'))throw new Error('FDX character cue was not parsed into screenplay format')
 if(!(await page.locator('#pa p[data-t="d"]').innerText()).includes('这是导入格式识别测试'))throw new Error('FDX dialogue was not parsed into screenplay format')
 const docxFixture=new Document({sections:[{children:[
  new Paragraph({heading:HeadingLevel.HEADING_2,children:[new TextRun('内景 · 车站 · 日')]}),
  new Paragraph({children:[new TextRun('广播声从站台另一端传来。')]}),
  new Paragraph({children:[new TextRun('林岚')]}),
  new Paragraph({children:[new TextRun('这是 DOCX 导入识别测试。')]})
 ]}]})
 const docxBuffer=await Packer.toBuffer(docxFixture)
 await page.locator('#import-script').click()
 await page.locator('#script-import-file').setInputFiles({name:'import-test.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docxBuffer})
 await page.getByRole('button',{name:'追加到末尾'}).click()
 await page.locator('#pa p[data-t="s"]').filter({hasText:'内景 · 车站 · 日'}).waitFor()
 if(!(await page.locator('#pa p[data-t="c"]').filter({hasText:'林岚'}).count()))throw new Error('DOCX character cue was not parsed')
 if(!(await page.locator('#pa p[data-t="d"]').filter({hasText:'这是 DOCX 导入识别测试'}).count()))throw new Error('DOCX dialogue was not parsed')
 await page.locator('[data-mnav="menu"]').click()
 await page.locator('.mt[data-id="'+storyboardId+'"]').click()
 await page.locator('.shot-table').waitFor()
 if(await page.locator('[data-shot="lens"]').count())throw new Error('Storyboard still exposes a focal-length field')
 await page.locator('[data-shot="shotSize"]').first().fill('特写')
 await page.locator('[data-shot="movement"]').first().fill('缓慢推镜')
 await page.locator('[data-shot="content"]').first().fill('人物在窗边停下')
 await page.locator('[data-shot="lighting"]').first().fill('侧逆光')
 await page.locator('[data-shot="sound"]').first().fill('雨声与远处车流')
 const csvDownload=page.waitForEvent('download')
 await page.locator('#export-shots').click()
 const csvFile=await csvDownload,path=await csvFile.path(),csvText=await (await import('node:fs/promises')).readFile(path,'utf8')
 if(!csvText.includes('人物在窗边停下')||csvText.includes('焦段'))throw new Error('Storyboard CSV export is missing content or includes a focal-length column')
 await page.locator('[data-mnav="menu"]').click()
 await page.locator('.mt[data-id="'+episodeId+'"]').click()
 const episodeSelect=page.locator('.it select[data-episode-number]').first()
 await episodeSelect.selectOption({label:'第 3 集'})
 if(await episodeSelect.inputValue()!=='第 3 集')throw new Error('Episode synopsis does not preserve the selected episode number')
 const documentaryTemplates=[
  [docSourcesId,'原始出处 / 链接 / 档案号'],
  [docInterviewId,'交叉验证对象'],
  [docFactCheckId,'支持证据及来源'],
  [docShootPlanId,'拍摄地点及许可状态'],
  [visualStyleId,'色彩体系及情绪对应']
 ]
 for(const [id,marker] of documentaryTemplates){
  await page.locator('[data-mnav="menu"]').click()
  await page.locator('.mt[data-id="'+id+'"]').click()
  await page.locator('#pa .fd').filter({hasText:marker}).first().waitFor()
  if((await page.locator('#pa').innerText()).includes('记点什么：参考片'))throw new Error('Documentary material fell back to the generic field-notes template')
 }
 await page.locator('[data-mnav="menu"]').click()
 await page.locator('.mt[data-id="'+scriptId+'"]').click()
 await page.waitForFunction(()=>typeof window.ScreenwriterDocxExport==='function')
 await page.locator('#ex').click()
 await page.waitForFunction(()=>document.querySelector('#export-synopsis-status')?.textContent.includes('350'))
 if(!(await page.locator('#export-synopsis-status').innerText()).includes('350'))throw new Error('DOCX export did not load the submission synopsis')
 await page.locator('#export-anon').check()
 const docxDownload=page.waitForEvent('download')
 await page.locator('#xg').click()
 const docxFile=await docxDownload,docxPath=await docxFile.path(),docxBytes=await (await import('node:fs/promises')).readFile(docxPath)
 if(!docxFile.suggestedFilename().endsWith('.docx')||docxBytes.readUInt32LE(0)!==0x04034b50)throw new Error('DOCX export did not produce a valid Word package')
 for(const key of ['scn','pgs','ast','ver']){
  await page.locator('[data-mnav="'+key+'"]').click()
  if(!(await page.locator('.panel').evaluate(el=>el.classList.contains('mobile-open'))))throw new Error('Mobile panel did not open for '+key)
  await page.locator('#mobile-shade.on').waitFor()
 }
 const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth}))
 if(dimensions.scroll>dimensions.viewport+1)throw new Error('Mobile horizontal overflow: '+JSON.stringify(dimensions))
 await page.locator('#bk').click()
 await page.locator('#s-home').waitFor({state:'visible'})
 await page.locator('#admin-nav').waitFor({state:'visible'})
 await page.locator('#admin-nav').click()
 await page.locator('#admin-list').waitFor()
 if(!(await page.locator('#admin-list').innerText()).includes('another@example.invalid'))throw new Error('Admin UI did not list accounts')
 await page.locator('[data-admin-revoke="other-user"]').click()
 await page.screenshot({path:'artifacts/standalone-mobile.png',fullPage:true})
 if(failures.length)throw new Error(failures.join(' | '))
 console.log('Standalone writer UI checks passed: mobile material navigation, panel navigation, local draft restoration after refresh, and subsequent cloud synchronization.')
 await context.close()
}finally{await browser.close()}
