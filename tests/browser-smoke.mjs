import { chromium } from 'playwright'

const baseURL=process.env.BASE_URL||'http://127.0.0.1:4173'
const browser=await chromium.launch({headless:true})
try{
 for(const viewport of [{width:1440,height:960,name:'desktop'},{width:390,height:844,name:'mobile'}]){
  const page=await browser.newPage({viewport})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const response=await page.goto(baseURL+'/',{waitUntil:'networkidle'})
  if(!response?.ok())throw new Error('Canonical root returned HTTP '+response?.status())
  for(const selector of ['#s-auth','#s-home','#s-edit','#af','#mobile-nav','#mats'])await page.locator(selector).waitFor({state:'attached'})
  await page.locator('#s-auth').waitFor({state:'visible'})
  await page.waitForFunction(()=>document.querySelector('#l1')?.classList.contains('o')&&document.querySelector('#l2')?.classList.contains('o'))
  await page.waitForTimeout(1700)
  const heading=await page.locator('#s-auth .word').innerText()
  if(!heading.includes('编剧在场'))throw new Error('Canonical login identity is missing')
  const size=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:innerWidth}))
  if(size.document>size.viewport+1)throw new Error('Canonical UI horizontal overflow: '+JSON.stringify(size))
  if(errors.length)throw new Error(errors.join(' | '))
  await page.screenshot({path:'artifacts/canonical-root-'+viewport.name+'.png',fullPage:true})
  await page.close()
 }
 console.log('Canonical UI root verified at desktop and mobile viewports.')
}finally{await browser.close()}
