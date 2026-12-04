import { chromium } from 'playwright'

const baseURL=process.env.BASE_URL||'http://127.0.0.1:4173'
const browser=await chromium.launch({headless:true})
const errors=[]

async function verify(viewport){
 const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height}})
 page.on('pageerror',error=>errors.push('['+viewport.name+'] '+error.message))
 await page.route('**/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method()
  const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
  if(path==='/api/auth/register'&&method==='POST')return json({user:{id:'qa-user',email:'qa@example.invalid'},token:'qa-react-session-token'},201)
  if(path==='/api/auth/me'&&method==='GET')return json({user:{id:'qa-user',email:'qa@example.invalid'}})
  if(path==='/api/projects'&&method==='GET')return json({projects:[]})
  return json({error:'Unexpected QA request '+method+' '+path},404)
 })
 try{
  const response=await page.goto(baseURL,{waitUntil:'networkidle'})
  if(!response?.ok())throw new Error('Preview entry returned HTTP '+response?.status())
  await page.locator('.auth-screen-redesign').waitFor()
  await page.getByRole('tab',{name:'注册'}).click()
  await page.locator('#auth-email').fill('qa@example.invalid')
  await page.locator('#auth-password').fill('qa-test-password-2026')
  await page.getByRole('button',{name:/创建账户/}).click()
  await page.locator('.dashboard-shell').waitFor({timeout:20000})
  for(const name of ['项目工作台','分集与场次','人物资料','伏笔追踪','项目工作台']){
   const button=page.getByRole('button',{name})
   await button.waitFor({state:'visible'})
   await button.click()
  }
  const dimensions=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:innerWidth}))
  if(dimensions.document>dimensions.viewport+1)throw new Error('Horizontal overflow: '+JSON.stringify(dimensions))
  await page.screenshot({path:'artifacts/react-'+viewport.name+'.png',fullPage:true})
 }finally{await page.close()}
}

try{
 await verify({width:1440,height:960,name:'desktop'})
 await verify({width:390,height:844,name:'mobile'})
 if(errors.length)throw new Error(errors.join(' | '))
 console.log('Browser checks passed: React app mounts, registration flow works, all primary views navigate and mobile layout has no horizontal overflow.')
}finally{await browser.close()}
