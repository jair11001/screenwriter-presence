import { chromium } from 'playwright'
import { writeFile, readFile } from 'node:fs/promises'
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx'
const baseURL=process.env.BASE_URL||'https://screenwriter-presence.pages.dev'
const apiURL=process.env.API_URL||'https://screenwriter-presence-api.shanshifilm.workers.dev'
const email='react-production-smoke@example.invalid'
const password='React-production-smoke-Password-2026!'
const browser=await chromium.launch({headless:true})

async function verifyProjectFeatures(page){
  if(await page.locator('.project-card').count()){
    await page.locator('.project-card').first().click()
  }else{
    await page.locator('.projects-page .empty-state').getByRole('button',{name:/创建第一个项目/}).click()
    await page.locator('.modal input').fill('生产验收项目')
    await page.locator('.modal select').selectOption({label:'电影'})
    await page.locator('.modal .modal-actions .primary-btn').click()
  }
  await page.locator('.sw-material-list').waitFor({timeout:30000})

  const relation=page.locator('.sw-material-item').filter({hasText:'人物关系表'}).first()
  await relation.waitFor()
  await relation.click()
  const relationText=await page.locator('.ProseMirror').innerText()
  if(!relationText.includes('关系性质与形成原因')||relationText.includes('采风参考片及创作资料')){
    throw new Error('Relationship material does not show its dedicated relationship template')
  }

  const storyboard=page.locator('.sw-material-item').filter({hasText:'分镜头脚本'}).first()
  await storyboard.waitFor()
  await storyboard.click()
  await page.locator('.storyboard-table').waitFor()
  const shotMarker='生产验收镜头内容'
  const shotSave=page.waitForResponse(response=>response.url().includes('/api/materials/')&&response.request().method()==='PATCH'&&(response.request().postData()||'').includes(shotMarker))
  await page.locator('input[aria-label="镜号"]').first().fill('001')
  await page.locator('textarea[aria-label="画面内容 / 调度"]').first().fill(shotMarker)
  if(!(await shotSave).ok())throw new Error('Storyboard autosave failed')
  const csvPromise=page.waitForEvent('download')
  await page.getByRole('button',{name:/导出 Excel 兼容表格/}).click()
  const csv=await csvPromise
  if(!csv.suggestedFilename().endsWith('.csv'))throw new Error('Storyboard table export did not produce CSV')
  const csvPath=await csv.path()
  if(!(await readFile(csvPath,'utf8')).includes(shotMarker))throw new Error('Storyboard CSV is missing the entered shot content')

  await page.locator('.rail').getByRole('button',{name:'分集与场次'}).click()
  const sceneWorkspace=page.locator('.project-scene-workspace')
  await sceneWorkspace.waitFor()
  const fdxMarker='内景 · FDX 导入验收 · 日'
  if(!(await sceneWorkspace.getByText(fdxMarker,{exact:false}).count())){
    const fdxPath='/tmp/screenwriter-fdx-import-smoke.fdx'
    const fdxXml='<?xml version="1.0" encoding="UTF-8"?><FinalDraft DocumentType="Script" Template="No" Version="1"><Content><Paragraph Type="Scene Heading"><Text>'+fdxMarker+'</Text></Paragraph><Paragraph Type="Action"><Text>桌上的灯亮了。</Text></Paragraph><Paragraph Type="Character"><Text>张三</Text></Paragraph><Paragraph Type="Dialogue"><Text>这是 FDX 导入验收。</Text></Paragraph></Content></FinalDraft>'
    await writeFile(fdxPath,fdxXml)
    await page.locator('input[type="file"][accept=".docx,.fdx,.txt,.fountain"]').setInputFiles(fdxPath)
    await page.getByRole('button',{name:'导入 1 场'}).click()
    await sceneWorkspace.getByText(fdxMarker,{exact:false}).waitFor({timeout:30000})
  }

  const docxExport=page.waitForEvent('download')
  await page.getByRole('button',{name:/导出整部 DOCX/}).click()
  const screenplayDownload=await docxExport
  if(!screenplayDownload.suggestedFilename().endsWith('.docx'))throw new Error('Screenplay export did not produce DOCX')
  const screenplayPath=await screenplayDownload.path()
  const screenplayBytes=await readFile(screenplayPath)
  if(screenplayBytes.readUInt32LE(0)!==0x04034b50)throw new Error('Screenplay DOCX is not a valid OOXML ZIP package')

  const docxMarker='内景 · DOCX 导入验收 · 日'
  if(!(await sceneWorkspace.getByText(docxMarker,{exact:false}).count())){
    const docx=new Document({sections:[{children:[
      new Paragraph({heading:HeadingLevel.HEADING_2,children:[new TextRun(docxMarker)]}),
      new Paragraph({children:[new TextRun('门被轻轻推开。')]}),
      new Paragraph({children:[new TextRun('张三')]}),
      new Paragraph({children:[new TextRun('这是 Word 导入验收。')]})
    ]}]})
    const docxPath='/tmp/screenwriter-docx-import-smoke.docx'
    await writeFile(docxPath,await Packer.toBuffer(docx))
    await page.locator('input[type="file"][accept=".docx,.fdx,.txt,.fountain"]').setInputFiles(docxPath)
    await page.getByRole('button',{name:'导入 1 场'}).click()
    await sceneWorkspace.getByText(docxMarker,{exact:false}).waitFor({timeout:30000})
  }

  const synopsis=page.locator('.sw-material-item').filter({hasText:'投稿梗概（300—500字）'}).first()
  await synopsis.waitFor()
  await synopsis.click()
  const synopsisText=('主人公在一次偶然的调查中发现被忽略的线索，决定追查事件背后的真相。随着采访深入，他必须在个人选择、现实阻力与他人的命运之间作出判断。故事通过具体行动呈现人物关系的变化，并在一次关键抉择后抵达结局。').repeat(6).slice(0,350)
  const synopsisSave=page.waitForResponse(response=>response.url().includes('/api/materials/')&&response.request().method()==='PATCH'&&(response.request().postData()||'').includes('主人公在一次偶然的调查'))
  await page.locator('.ProseMirror').fill(synopsisText)
  if(!(await synopsisSave).ok())throw new Error('Submission synopsis autosave failed')
  await page.locator('.rail').getByRole('button',{name:'分集与场次'}).click()
  const submissionDownload=page.waitForEvent('download')
  await page.getByRole('button',{name:'夏衍杯投稿准备版'}).click()
  const submission=await submissionDownload
  if(!submission.suggestedFilename().endsWith('.docx'))throw new Error('Summer Yan submission export did not produce DOCX')
  const submissionPath=await submission.path()
  if((await readFile(submissionPath)).readUInt32LE(0)!==0x04034b50)throw new Error('Submission DOCX is not a valid OOXML ZIP package')
  console.log('Production feature smoke passed: relationship template, storyboard autosave/CSV, FDX/DOCX import and DOCX exports.')
}

async function verify(width,height){
 const page=await browser.newPage({viewport:{width,height}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 try{
  const response=await page.goto(baseURL,{waitUntil:'networkidle',timeout:45000})
  if(!response?.ok())throw new Error('Production page HTTP '+response?.status())
  await page.locator('.auth-screen-redesign').waitFor()
  await page.getByRole('tab',{name:'注册'}).click()
  await page.locator('#auth-email').fill(email)
  await page.locator('#auth-password').fill(password)
  const signup=page.waitForResponse(r=>r.url()===apiURL+'/api/auth/register'&&r.request().method()==='POST')
  await page.getByRole('button',{name:/创建账户/}).click()
  const result=await signup
  if(result.status()===409){
   await page.getByRole('tab',{name:'登录'}).click()
   await page.locator('#auth-email').fill(email)
   await page.locator('#auth-password').fill(password)
   const login=page.waitForResponse(r=>r.url()===apiURL+'/api/auth/login'&&r.request().method()==='POST')
   await page.getByRole('button',{name:/登录并进入创作空间/}).click()
   if(!(await login).ok())throw new Error('Smoke account login failed')
  }else if(result.status()!==201)throw new Error('Registration failed: '+result.status())
  await page.locator('.dashboard-shell').waitFor({timeout:30000})
  for(const name of ['项目工作台','分集与场次','人物资料','伏笔追踪','项目工作台']){
   const button=page.getByRole('button',{name})
   await button.waitFor()
   await button.click()
  }
  if(width>1000)await verifyProjectFeatures(page)
  const size=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:innerWidth}))
  if(size.document>size.viewport+1)throw new Error('Mobile overflow: '+JSON.stringify(size))
  if(errors.length)throw new Error(errors.join(' | '))
  console.log('React production smoke passed at '+width+'px: authentication and primary navigation.')
 }finally{await page.close()}
}
try{await verify(1440,960);await verify(390,844)}finally{await browser.close()}
