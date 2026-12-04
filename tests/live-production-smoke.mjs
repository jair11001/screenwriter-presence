import { chromium } from 'playwright'

const baseURL=process.env.BASE_URL||'https://screenwriter-presence.pages.dev'
const browser=await chromium.launch({headless:true})
const runId=process.env.GITHUB_RUN_ID||String(Date.now())

async function verify(width,height,label){
 const page=await browser.newPage({viewport:{width,height}})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 try{
  const response=await page.goto(baseURL+'/',{waitUntil:'networkidle',timeout:45000})
  if(!response?.ok())throw new Error('Production root HTTP '+response?.status())
  await page.locator('#s-auth').waitFor({state:'visible'})
  for(const id of ['#s-home','#s-edit','#af','#ab','#em','#pw'])await page.locator(id).waitFor()
  await page.screenshot({path:'artifacts/canonical-login-'+label+'.png',fullPage:true})
  await page.locator('#tabs button[data-m="register"]').click()
  await page.locator('#em').fill('canonical-'+runId+'-'+label+'@example.invalid')
  await page.locator('#pw').fill('Canonical-UI-'+runId+'-'+label+'!')
  const register=page.waitForResponse(r=>r.url().includes('/api/auth/register')&&r.request().method()==='POST')
  await page.locator('#ab').click()
  const registered=await register
  if(!registered.ok())throw new Error('Canonical registration failed: '+registered.status())
  await page.locator('#s-home').waitFor({state:'visible',timeout:30000})
  await page.locator('#hn').click()
  await page.locator('#nt').fill('原始视觉验收项目 '+label)
  await page.locator('#nc').click()
  await page.locator('#s-edit').waitFor({state:'visible',timeout:30000})
  await page.locator('.side').waitFor({state:'visible'})
  await page.locator('.panel').waitFor({state:'visible'})
  await page.screenshot({path:'artifacts/canonical-editor-'+label+'.png',fullPage:true})
  if(width<700){
   await page.locator('[data-mnav="menu"]').click()
   await page.locator('#s-edit .side.mobile-open').waitFor({state:'visible'})
   await page.locator('#s-edit .side .mt').first().click()
   await page.waitForFunction(()=>!document.querySelector('#s-edit .side').classList.contains('mobile-open'))
   for(const tab of ['scn','pgs','ast','ver']){
    await page.locator('[data-mnav="'+tab+'"]').click()
    await page.locator('.panel.mobile-open').waitFor({state:'visible'})
   }
  }
  const dimensions=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:innerWidth}))
  if(dimensions.document>dimensions.viewport+1)throw new Error('Canonical UI horizontal overflow: '+JSON.stringify(dimensions))
  if(errors.length)throw new Error(errors.join(' | '))
  console.log('Canonical UI passed at '+width+'px: login, registration, project workbench, editor and mobile navigation.')
 }finally{await page.close()}
}
try{await verify(1440,960,'desktop');await verify(390,844,'mobile')}finally{await browser.close()}
