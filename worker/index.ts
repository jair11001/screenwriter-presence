import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { neon } from '@neondatabase/serverless'

type Env = { DATABASE_URL: string; JWT_SECRET: string; ALLOWED_ORIGIN?: string }
type Vars = { userId: string; email: string }
const app = new Hono<{ Bindings: Env; Variables: Vars }>()

app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  await next()
})
app.use('/api/*', (c, next) => cors({ origin: c.env.ALLOWED_ORIGIN ?? '*', allowHeaders: ['Content-Type','Authorization'], allowMethods: ['GET','POST','PATCH','DELETE','OPTIONS'], maxAge: 86400 })(c, next))

const sqlFor = (env: Env) => neon(env.DATABASE_URL)
const enc = new TextEncoder()
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0))
async function passwordHash(password: string, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name:'PBKDF2', salt, iterations:210000, hash:'SHA-256' }, key, 256)
  return { salt:b64(salt), hash:b64(new Uint8Array(bits)) }
}
async function sign(payload: Record<string, unknown>, secret: string) {
  const header = b64(enc.encode(JSON.stringify({alg:'HS256',typ:'JWT'})))
  const body = b64(enc.encode(JSON.stringify(payload)))
  const data = header+'.'+body
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)))
  return data+'.'+b64(sig)
}
async function verify(token: string, secret: string) {
  const [h,p,s] = token.split('.')
  if (!h || !p || !s) return null
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['verify'])
  const valid = await crypto.subtle.verify('HMAC', key, unb64(s), enc.encode(h+'.'+p))
  if (!valid) return null
  const payload = JSON.parse(new TextDecoder().decode(unb64(p))) as { sub:string; exp:number; email:string }
  return payload.exp > Math.floor(Date.now()/1000) ? payload : null
}
app.use('/api/*', async (c,next) => {
  if (['/api/health','/api/auth/register','/api/auth/login'].includes(new URL(c.req.url).pathname)) return next()
  const token = c.req.header('Authorization')?.replace(/^Bearer\s+/i,'')
  if (!token) return c.json({error:'需要登录'},401)
  const payload = await verify(token,c.env.JWT_SECRET)
  if (!payload) return c.json({error:'登录状态已失效，请重新登录'},401)
  c.set('userId',payload.sub); c.set('email',payload.email)
  await next()
})
app.get('/api/health', c => c.json({ok:true,service:'screenwriter-presence-api',time:new Date().toISOString()}))
app.post('/api/auth/register', async c => {
  const body = await c.req.json<{email?:string;password?:string}>()
  const email = body.email?.trim().toLowerCase() ?? ''
  const password = body.password ?? ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 200)
    return c.json({error:'请输入有效邮箱，密码长度须为 10–200 位'},400)
  const sql = sqlFor(c.env)
  const exists = await sql`select id from users where email = ${email} limit 1`
  if (exists.length) return c.json({error:'该邮箱已注册'},409)
  const pw = await passwordHash(password)
  const rows = await sql`insert into users(email,password_hash,password_salt) values(${email},${pw.hash},${pw.salt}) returning id,email,created_at`
  const user = rows[0] as {id:string;email:string}
  const token = await sign({sub:user.id,email:user.email,exp:Math.floor(Date.now()/1000)+60*60*24*7},c.env.JWT_SECRET)
  return c.json({user,token},201)
})
app.post('/api/auth/login', async c => {
  const body = await c.req.json<{email?:string;password?:string}>()
  const email = body.email?.trim().toLowerCase() ?? ''
  const rows = await sqlFor(c.env)`select id,email,password_hash,password_salt from users where email = ${email} limit 1`
  if (!rows.length) return c.json({error:'邮箱或密码不正确'},401)
  const user = rows[0] as {id:string;email:string;password_hash:string;password_salt:string}
  const check = await passwordHash(body.password ?? '',unb64(user.password_salt))
  if (check.hash !== user.password_hash) return c.json({error:'邮箱或密码不正确'},401)
  const token = await sign({sub:user.id,email:user.email,exp:Math.floor(Date.now()/1000)+60*60*24*7},c.env.JWT_SECRET)
  return c.json({user:{id:user.id,email:user.email},token})
})
app.get('/api/auth/me', c => c.json({user:{id:c.get('userId'),email:c.get('email')}}))
app.get('/api/projects', async c => {
  const rows = await sqlFor(c.env)`select id,title,project_type,status,target_words,created_at,updated_at from projects where owner_id = ${c.get('userId')} and deleted_at is null order by updated_at desc`
  return c.json({projects:rows})
})
app.post('/api/projects', async c => {
  const b = await c.req.json<{title?:string;projectType?:string;targetWords?:number}>()
  const title = b.title?.trim()
  const allowed = ['电影','电视剧','网络剧','网络微短剧','纪录片','短片','动画','其他视听项目']
  if (!title || title.length > 120 || !allowed.includes(b.projectType ?? '')) return c.json({error:'项目名称或项目类型不正确'},400)
  const rows = await sqlFor(c.env)`insert into projects(owner_id,title,project_type,target_words) values(${c.get('userId')},${title},${b.projectType},${Math.max(0,Math.min(10000000,Math.floor(b.targetWords ?? 0)))}) returning id,title,project_type,status,target_words,created_at,updated_at`
  return c.json({project:rows[0]},201)
})
app.get('/api/projects/:id', async c => {
  const rows = await sqlFor(c.env)`select id,title,project_type,status,target_words,settings,created_at,updated_at from projects where id = ${c.req.param('id')} and owner_id = ${c.get('userId')} and deleted_at is null limit 1`
  if (!rows.length) return c.json({error:'项目不存在'},404)
  return c.json({project:rows[0]})
})
app.patch('/api/projects/:id', async c => {
  const b = await c.req.json<{title?:string;status?:string;targetWords?:number}>()
  const title = b.title?.trim() ?? null
  const status = b.status ?? null
  const target = b.targetWords == null ? null : Math.max(0,Math.min(10000000,Math.floor(b.targetWords)))
  const rows = await sqlFor(c.env)`update projects set title=coalesce(${title},title), status=coalesce(${status},status), target_words=coalesce(${target},target_words), updated_at=now() where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null returning id,title,project_type,status,target_words,updated_at`
  if (!rows.length) return c.json({error:'项目不存在'},404)
  return c.json({project:rows[0]})
})
app.delete('/api/projects/:id', async c => {
  const rows = await sqlFor(c.env)`update projects set deleted_at=now(),updated_at=now() where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null returning id`
  if (!rows.length) return c.json({error:'项目不存在'},404)
  return c.json({ok:true})
})

app.get('/api/projects/:id/materials', async c => {
  const rows = await sqlFor(c.env)`select m.id,m.material_type,m.title,m.content_json,m.plain_text,m.target_min_words,m.target_max_words,m.status,m.updated_at from creative_materials m join projects p on p.id=m.project_id where m.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null order by m.sort_order,m.created_at`
  return c.json({materials:rows})
})
app.post('/api/projects/:id/materials', async c => {
  const b = await c.req.json<{materialType?:string;title?:string}>()
  const title = b.title?.trim()
  const type = b.materialType?.trim()
  if (!title || title.length > 200 || !type || type.length > 48) return c.json({error:'材料名称或类型不正确'},400)
  const owned = await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if (!owned.length) return c.json({error:'项目不存在'},404)
  const rows = await sqlFor(c.env)`insert into creative_materials(project_id,material_type,title) values(${c.req.param('id')},${type},${title}) returning id,material_type,title,content_json,plain_text,target_min_words,target_max_words,status,updated_at`
  return c.json({material:rows[0]},201)
})
app.patch('/api/materials/:id', async c => {
  const b = await c.req.json<{contentJson?:Record<string,unknown>;plainText?:string;expectedUpdatedAt?:string}>()
  if (typeof b.plainText !== 'string' || b.plainText.length > 2000000 || !b.contentJson || typeof b.contentJson !== 'object') return c.json({error:'材料内容格式不正确'},400)
  const rows = await sqlFor(c.env)`update creative_materials m set content_json=${JSON.stringify(b.contentJson)}::jsonb,plain_text=${b.plainText},updated_at=now() from projects p where m.id=${c.req.param('id')} and m.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null and (${b.expectedUpdatedAt ?? null}::timestamptz is null or m.updated_at=${b.expectedUpdatedAt ?? null}::timestamptz) returning m.id,m.material_type,m.title,m.content_json,m.plain_text,m.target_min_words,m.target_max_words,m.status,m.updated_at`
  if (!rows.length) {
    const owned = await sqlFor(c.env)`select m.id from creative_materials m join projects p on p.id=m.project_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null limit 1`
    return owned.length ? c.json({error:'该材料已在其他位置更新，请先刷新并处理冲突'},409) : c.json({error:'材料不存在'},404)
  }
  return c.json({material:rows[0]})
})
app.get('/api/materials/:id/revisions', async c => {
  const rows = await sqlFor(c.env)`select r.id,r.version_label,r.revision_number,r.plain_text,r.change_note,r.created_at from document_revisions r join projects p on p.id=r.project_id join creative_materials m on m.id=r.material_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null order by r.revision_number desc limit 100`
  return c.json({revisions:rows})
})
app.post('/api/materials/:id/revisions', async c => {
  const b = await c.req.json<{label?:string;changeNote?:string}>()
  const label = b.label?.trim() || '手动版本'
  if (label.length > 80) return c.json({error:'版本名称不能超过 80 个字符'},400)
  const owned = await sqlFor(c.env)`select m.id,m.project_id,m.content_json,m.plain_text from creative_materials m join projects p on p.id=m.project_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null limit 1`
  if (!owned.length) return c.json({error:'材料不存在'},404)
  const material = owned[0] as {id:string;project_id:string;content_json:Record<string,unknown>;plain_text:string}
  const next = await sqlFor(c.env)`select coalesce(max(revision_number),0)+1 as next from document_revisions where material_id=${material.id}`
  const number = Number((next[0] as {next:number}).next)
  const rows = await sqlFor(c.env)`insert into document_revisions(project_id,material_id,version_label,revision_number,content_json,plain_text,change_note,created_by) values(${material.project_id},${material.id},${label},${number},${JSON.stringify(material.content_json)}::jsonb,${material.plain_text},${(b.changeNote ?? '').slice(0,2000)},${c.get('userId')}) returning id,version_label,revision_number,plain_text,change_note,created_at`
  return c.json({revision:rows[0]},201)
})

app.onError((err,c) => { console.error('API error',err); return c.json({error:'服务器暂时无法处理请求'},500) })
export default app
