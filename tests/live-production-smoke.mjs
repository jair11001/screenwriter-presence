import { chromium } from 'playwright'
const baseURL=process.env.BASE_URL||'https://screenwriter-presence.pages.dev'
const apiURL=process.env.API_URL||'https://screenwriter-presence-api.shanshifilm.workers.dev'
const email='react-production-smoke@example.invalid'
const password='React-production-smoke-Password-2026!'
const browser=await chromium.launch({headless:true})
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
  const size=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:innerWidth}))
  if(size.document>size.viewport+1)throw new Error('Mobile overflow: '+JSON.stringify(size))
  if(errors.length)throw new Error(errors.join(' | '))
  console.log('React production smoke passed at '+width+'px: authentication and primary navigation.')
 }finally{await page.close()}
}
try{await verify(1440,960);await verify(390,844)}finally{await browser.close()}
