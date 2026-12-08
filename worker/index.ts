import { PROJECT_MATERIAL_TEMPLATES } from '../shared/project-material-templates.ts'
const projectMaterialTemplates = PROJECT_MATERIAL_TEMPLATES.projectTypes as Record<string, readonly {name:string;hint:string;renderer:string}[]>
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { neon } from '@neondatabase/serverless'
import { constantTimeEqual, decodeBase64Url, passwordHash, sign, verify } from './security.ts'

type Env = { DATABASE_URL: string; JWT_SECRET: string; ALLOWED_ORIGIN?: string; ALLOWED_ORIGINS?: string; ADMIN_STORAGE_LIMIT_BYTES?: string; __testSql?: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<any[]> }
type Vars = { userId: string; email: string; role: string }
const app = new Hono<{ Bindings: Env; Variables: Vars }>()

app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('X-Frame-Options', 'DENY')
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  c.header('Cross-Origin-Resource-Policy', 'same-site')
  await next()
})
const configuredOrigins = (env: Env) => new Set([...(env.ALLOWED_ORIGINS ?? '').split(','), env.ALLOWED_ORIGIN ?? ''].map(value => value.trim()).filter(Boolean))
app.use('/api/*', (c, next) => cors({ origin: (origin, context) => origin && configuredOrigins(context.env).has(origin) ? origin : '', allowHeaders: ['Content-Type','Authorization'], allowMethods: ['GET','POST','PATCH','DELETE','OPTIONS'], maxAge: 86400 })(c, next))

const sqlFor = (env: Env) => env.__testSql ?? neon(env.DATABASE_URL)
function historyVersionLabel(number:number,at:Date,title:string,category:string){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(at)
  const values=Object.fromEntries(parts.map(part=>[part.type,part.value])) as Record<string,string>
  const safeTitle=String(title||'未命名内容').split(String.fromCharCode(92)).join('-').split('/').join('-').split(':').join('-').split('*').join('-').split('?').join('-').split('<').join('-').split('>').join('-').split('|').join('-').split(String.fromCharCode(34)).join('-').replace(/\s+/g,' ').trim()||'未命名内容'
  return `第${number}版(${values.year}.${values.month}.${values.day}-${values.hour}:${values.minute})${safeTitle}-${category}`
}
async function projectCreationQuotaResponse(c: any) {
  const rows=await sqlFor(c.env)`select u.project_limit,u.referral_reward_count,u.role,count(p.id)::int as project_count from users u left join projects p on p.owner_id=u.id and p.deleted_at is null where u.id=${c.get('userId')} and u.deleted_at is null group by u.id`
  const row=rows[0] as {project_limit:number;referral_reward_count:number;role:string;project_count:number}|undefined
  if(!row)return c.json({error:'账户额度暂时无法读取，请稍后重试'},403)
  const limit=Number(row.project_limit),count=Number(row.project_count)
  if(count<limit)return null
  const canInvite=c.get('role')!=='admin'&&limit<6&&Number(row.referral_reward_count)<3
  const message=canInvite
    ? '您的项目名额已用完。您可以先导出备份并删除已有项目，或邀请好友成功注册以增加额度。'
    : '您的项目名额已用完。请先导出备份，再删除一个已有项目后继续创建内容。'
  return c.json({error:message,code:'PROJECT_LIMIT',projectLimit:limit,projectCount:count,canInvite},403)
}
const PLATFORM_ADMIN_EMAIL = '2301659986@qq.com'
const TERMS_POLICY_VERSION = '2026-12-06-v1'
const PRIVACY_POLICY_VERSION = '2026-12-06-v1'
// Neon Free currently includes 1 GB of Postgres storage per project.
// This provider default can be overridden for a different plan with ADMIN_STORAGE_LIMIT_BYTES.
const NEON_FREE_DATABASE_LIMIT_BYTES = 1_000_000_000
const MIN_ESTIMATED_BYTES_PER_USER = 64 * 1024
const USER_CAPACITY_OVERHEAD_FACTOR = 1.5
app.use('/api/*', async (c,next) => {
  if (['/api/health','/api/auth/register','/api/auth/login'].includes(new URL(c.req.url).pathname)) return next()
  const token = c.req.header('Authorization')?.replace(/^Bearer\s+/i,'')
  if (!token) return c.json({error:'需要登录'},401)
  const payload = await verify(token,c.env.JWT_SECRET)
  if (!payload) return c.json({error:'登录状态已失效，请重新登录'},401)
  const accountRows=await sqlFor(c.env)`select email,role,status,token_version from users where id=${payload.sub} and deleted_at is null limit 1`
  const account=accountRows[0] as {email:string;role:string;status:string;token_version:number}|undefined
  if(!account)return c.json({error:'账户已注销，登录状态已失效'},401)
  if(account.status!=='active')return c.json({error:'账户已停用，请联系平台管理员'},403)
  if(Number(account.token_version??0)!==Number(payload.ver??0))return c.json({error:'登录已在其他位置终止，请重新登录'},401)
  c.set('userId',payload.sub); c.set('email',account.email); c.set('role',account.role==='admin'&&account.email===PLATFORM_ADMIN_EMAIL?'admin':'user')
  await next()
})
app.get('/api/health', async c => {
  try {
    const sql = sqlFor(c.env)
    await sql`select 1 as database_ready`
    await sql`select id,email,password_hash,password_salt,role,professional_identity,status,token_version,project_limit,referral_code,referred_by_user_id,referral_reward_count,admin_bonus from users limit 0`
    const jwtSecret = c.env.JWT_SECRET?.trim() ?? ''
    const jwtSecretConfigured = jwtSecret.length >= 32
    const probeToken = jwtSecretConfigured
      ? await sign({sub:'health-check',email:'health-check@invalid.local',exp:Math.floor(Date.now()/1000)+60},jwtSecret)
      : ''
    const jwtRoundTrip = jwtSecretConfigured && Boolean(await verify(probeToken,jwtSecret))
    return c.json({ok:true,service:'screenwriter-presence-api',database:'connected',users_table:'ready',jwt_secret_configured:jwtSecretConfigured,jwt_round_trip:jwtRoundTrip,time:new Date().toISOString()})
  } catch (error) {
    console.error('Database/schema health check failed', error)
    return c.json({ok:false,service:'screenwriter-presence-api',database:'connected',users_table:'unavailable',error:'用户表结构检查失败',time:new Date().toISOString()},503)
  }
})
app.post('/api/auth/register', async c => {
  let stage = 'parse_request'
  try {
    const body = await c.req.json<{email?:string;password?:string;professionalIdentity?:string;termsAccepted?:boolean;privacyAccepted?:boolean;termsVersion?:string;privacyVersion?:string;inviteCode?:string}>()
    const email = body.email?.trim().toLowerCase() ?? ''
    const password = body.password ?? ''
    const professionalIdentity = body.professionalIdentity ?? ''
    const inviteCode = typeof body.inviteCode==='string' ? body.inviteCode.trim().toUpperCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 200)
      return c.json({error:'请输入有效邮箱，密码长度须为 10–200 位'},400)
    if (!['在职编剧','老师','学生'].includes(professionalIdentity))
      return c.json({error:'请选择身份：在职编剧、老师或学生'},400)
    if (body.termsAccepted !== true || body.privacyAccepted !== true)
      return c.json({error:'注册前请阅读并同意《用户服务协议》和《隐私政策》'},400)
    if (body.termsVersion !== TERMS_POLICY_VERSION || body.privacyVersion !== PRIVACY_POLICY_VERSION)
      return c.json({error:'协议版本已更新，请刷新页面后重新阅读并确认'},409)
    if (inviteCode && !/^[A-Z0-9]{8,20}$/.test(inviteCode))
      return c.json({error:'邀请码格式不正确'},400)
    stage = 'database_lookup'
    const sql = sqlFor(c.env)
    const exists = await sql`select id from users where email = ${email} limit 1`
    if (exists.length) return c.json({error:'该邮箱已注册'},409)
    if(inviteCode){
      const inviter=await sql`select id from users where referral_code=${inviteCode} and role='user' and status='active' and deleted_at is null limit 1`
      if(!inviter.length)return c.json({error:'邀请码不存在或已失效'},400)
    }
    stage = 'password_hash_random_salt'
    const salt = crypto.getRandomValues(new Uint8Array(16))
    stage = 'password_hash_derive_bits'
    const pw = await passwordHash(password, salt)
    stage = 'database_insert'
    const role='user'
    const rows = await sql`with inviter as (
      select id,role,referral_reward_count from users
      where referral_code=${inviteCode||null} and role='user' and status='active' and deleted_at is null
      for update
    ), new_user as (
      insert into users(email,password_hash,password_salt,role,professional_identity,project_limit,referred_by_user_id)
      select ${email},${pw.hash},${pw.salt},${role},${professionalIdentity},3,(select id from inviter)
      where ${!inviteCode} or exists(select 1 from inviter)
      returning id,email,role,professional_identity,status,project_limit,token_version,created_at,referral_code,referral_reward_count
    ), accepted_policy as (
      insert into user_consents(user_id,terms_version,privacy_version,source)
      select id,${TERMS_POLICY_VERSION},${PRIVACY_POLICY_VERSION},'registration' from new_user
      returning user_id
    ), presence as (
      insert into user_presence(user_id,last_seen_at)
      select id,now() from new_user
      on conflict(user_id) do update set last_seen_at=excluded.last_seen_at
      returning user_id
    ), rewarded as (
      update users u
      set referral_reward_count=least(u.referral_reward_count+1,3),
          admin_bonus=least(u.admin_bonus,greatest(0,10-3-least(u.referral_reward_count+1,3))),
          project_limit=least(10,3+least(u.referral_reward_count+1,3)+least(u.admin_bonus,greatest(0,10-3-least(u.referral_reward_count+1,3)))),
          updated_at=now()
      from inviter i,new_user n
      where u.id=i.id and i.role='user' and i.referral_reward_count<3
      returning u.id
    ), referral_record as (
      insert into user_referrals(inviter_id,invitee_id,reward_granted)
      select i.id,n.id,exists(select 1 from rewarded)
      from inviter i cross join new_user n
      on conflict(invitee_id) do nothing
      returning invitee_id
    )
    select u.* from new_user u join accepted_policy a on a.user_id=u.id join presence p on p.user_id=u.id`
    const user = rows[0] as {id:string;email:string;role:string;professional_identity:string;status:string;project_limit:number;token_version:number;referral_code:string;referral_reward_count:number}
    if (!user?.id) { if(inviteCode)return c.json({error:'邀请码已失效，请重新获取后再注册'},400); throw new Error('User insert or consent record returned no row') }
    stage = 'token_sign'
    const token = await sign({sub:user.id,email:user.email,ver:user.token_version??0,exp:Math.floor(Date.now()/1000)+60*60*24*7},c.env.JWT_SECRET)
    return c.json({user:{...user,professionalIdentity:user.professional_identity,referralCode:user.referral_code,referralRewardCount:user.referral_reward_count},token},201)
  } catch (error) {
    console.error('Registration failed at stage: '+stage, error)
    const code = 'REGISTER_'+stage.toUpperCase()
    const detail = stage === 'password_hash_derive_bits' && error instanceof Error
      ? { diagnostic: error.name, reason: error.message.slice(0,240) }
      : {}
    if(stage==='parse_request')return c.json({error:'请求内容格式不正确'},400)
    return c.json({error:'注册暂时失败，请稍后重试',code,...detail},500)
  }
})
app.post('/api/auth/login', async c => {
  let body:{email?:string;password?:string}
  try { body=await c.req.json<{email?:string;password?:string}>() }
  catch { return c.json({error:'请求内容格式不正确'},400) }
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():''
  const password=typeof body.password==='string'?body.password:''
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<1||password.length>200)
    return c.json({error:'邮箱或密码不正确'},400)
  const rows=await sqlFor(c.env)`select id,email,password_hash,password_salt,role,professional_identity,status,project_limit,token_version,referral_code,referral_reward_count from users where email=${email} and deleted_at is null limit 1`
  if(!rows.length){
    await passwordHash(password,new Uint8Array(16))
    return c.json({error:'邮箱或密码不正确'},401)
  }
  const user=rows[0] as {id:string;email:string;password_hash:string;password_salt:string;role:string;professional_identity:string|null;status:string;project_limit:number;token_version:number;referral_code:string;referral_reward_count:number}
  const check=await passwordHash(password,decodeBase64Url(user.password_salt))
  if(!constantTimeEqual(decodeBase64Url(check.hash),decodeBase64Url(user.password_hash)))return c.json({error:'邮箱或密码不正确'},401)
  if(user.status!=='active')return c.json({error:'账户已停用，请联系平台管理员'},403)
  const role=user.role==='admin'&&user.email===PLATFORM_ADMIN_EMAIL?'admin':'user'
  // Every successful login advances the account session version. All previously issued
  // tokens (on desktop, mobile, tablet, or another browser) become invalid immediately.
  const sessionRows=await sqlFor(c.env)`with session as (
    update users set token_version=token_version+1,updated_at=now()
    where id=${user.id} and status='active' and deleted_at is null
    returning id,token_version
  ), presence as (
    insert into user_presence(user_id,last_seen_at)
    select id,now() from session
    on conflict(user_id) do update set last_seen_at=excluded.last_seen_at
    returning user_id
  )
  select s.token_version from session s join presence p on p.user_id=s.id`
  if(!sessionRows.length)return c.json({error:'账户状态已变化，请重新登录'},401)
  const sessionVersion=Number((sessionRows[0] as {token_version:number}).token_version)
  const token=await sign({sub:user.id,email:user.email,ver:sessionVersion,exp:Math.floor(Date.now()/1000)+60*60*24*7},c.env.JWT_SECRET)
  return c.json({user:{id:user.id,email:user.email,role,professionalIdentity:user.professional_identity??null,status:user.status,project_limit:user.project_limit,referralCode:user.referral_code,referralRewardCount:user.referral_reward_count},token})
})
app.get('/api/auth/me', async c => { const rows=await sqlFor(c.env)`select role,professional_identity,project_limit,status,referral_code,referral_reward_count from users where id=${c.get('userId')} limit 1`; const u=rows[0] as {role:string;professional_identity:string|null;project_limit:number;status:string;referral_code:string;referral_reward_count:number}|undefined; return c.json({user:{id:c.get('userId'),email:c.get('email'),role:u?.role??'user',professionalIdentity:u?.professional_identity??null,project_limit:u?.project_limit??3,status:u?.status??'active',referralCode:u?.referral_code??null,referralRewardCount:u?.referral_reward_count??0}}) })
app.delete('/api/auth/account', async c => {
  // The fixed platform administrator is protected from self-service deletion.
  if(c.get('role')==='admin')return c.json({error:'平台管理员账户暂不支持自助注销，请联系平台维护人员'},403)
  // Hard deletion cascades through the account's projects and all project/workbench data.
  // Removing the unique email row also allows the same mailbox to register again.
  const rows=await sqlFor(c.env)`delete from users where id=${c.get('userId')} and deleted_at is null returning id`
  if(!rows.length)return c.json({error:'账户不存在或已注销'},404)
  return c.json({ok:true,permanentlyDeleted:true})
})
app.get('/api/admin/metrics', async c => {
  if(c.get('role')!=='admin')return c.json({error:'需要平台管理员权限'},403)
  const rows=await sqlFor(c.env)`select
    (select count(*)::int from users where deleted_at is null) as total_users,
    (select count(*)::int from users where deleted_at is null and status='active') as active_users,
    (select coalesce(sum(project_limit),0)::int from users where deleted_at is null and status='active') as total_project_quota,
    (select count(*)::int from projects where deleted_at is null) as total_projects,
    (select count(*)::int from projects p join users u on u.id=p.owner_id where p.deleted_at is null and u.deleted_at is null and u.status='active') as active_account_projects,
    (select count(*)::int from creative_materials where deleted_at is null) as total_materials,
    (select count(*)::int from document_revisions) as total_revisions,
    (select count(*)::int from user_presence where last_seen_at >= now()-interval '10 minutes') as recent_login_users,
    pg_database_size(current_database())::text as database_bytes,
    (pg_total_relation_size('users') + pg_total_relation_size('projects') + pg_total_relation_size('creative_materials') + pg_total_relation_size('episodes') + pg_total_relation_size('scenes') + pg_total_relation_size('characters') + pg_total_relation_size('character_relations') + pg_total_relation_size('plot_threads') + pg_total_relation_size('story_structures') + pg_total_relation_size('document_revisions') + pg_total_relation_size('user_presence') + pg_total_relation_size('workbench_tool_data') + pg_total_relation_size('workbench_tool_revisions'))::text as account_data_bytes,
    pg_total_relation_size('projects')::text as projects_table_bytes,
    pg_total_relation_size('creative_materials')::text as materials_table_bytes,
    pg_total_relation_size('scenes')::text as scenes_table_bytes,
    pg_total_relation_size('workbench_tool_data')::text as workbench_table_bytes,
    pg_total_relation_size('workbench_tool_revisions')::text as workbench_revisions_table_bytes,
    (select coalesce(sum(pg_column_size(content_json)+pg_column_size(plain_text)),0)::text from creative_materials where deleted_at is null) as material_content_bytes,
    (select coalesce(sum(pg_column_size(content_json)+pg_column_size(plain_text)),0)::text from scenes) as scene_content_bytes,
    (select coalesce(sum(pg_column_size(payload)),0)::text from workbench_tool_data) as workbench_payload_bytes,
    (select count(*)::int from workbench_tool_data) as workbench_count,
    (select count(*)::int from workbench_tool_revisions where expires_at>now()) as workbench_history_count,
    (select coalesce(jsonb_object_agg(project_type,project_count),'{}'::jsonb) from (select project_type,count(*)::int as project_count from projects where deleted_at is null group by project_type) type_counts) as project_type_breakdown,
    (select max(updated_at) from projects where deleted_at is null) as latest_project_update`
  const row=rows[0] as Record<string,unknown>
  const usedBytes=Number(row.database_bytes??0)
  const configuredLimitRaw=(c.env.ADMIN_STORAGE_LIMIT_BYTES??'').trim().toLowerCase()
  const storageLimitMode=configuredLimitRaw==='unlimited'
    ? 'unlimited'
    : (/^\d+$/.test(configuredLimitRaw)&&Number.isSafeInteger(Number(configuredLimitRaw))&&Number(configuredLimitRaw)>0 ? 'fixed' : 'provider_default')
  const storageLimitBytes=storageLimitMode==='fixed'?Number(configuredLimitRaw):storageLimitMode==='provider_default'?NEON_FREE_DATABASE_LIMIT_BYTES:null
  const remainingBytes=storageLimitBytes===null?null:Math.max(0,storageLimitBytes-usedBytes)
  const totalProjects=Number(row.total_projects??0)
  const totalProjectQuota=Number(row.total_project_quota??0)
  const activeAccountProjects=Number(row.active_account_projects??0)
  const remainingProjectSlots=Math.max(0,totalProjectQuota-activeAccountProjects)
  const accountDataBytes=Number(row.account_data_bytes??0)
  const observedBytesPerUser=Number(row.total_users??0)>0?accountDataBytes/Number(row.total_users):0
  // Use observed account-table footprint with a 50% safety margin and a 64 KiB floor.
  // Shared schema/table overhead is included, intentionally biasing the estimate downward.
  const estimatedBytesPerUser=Math.max(MIN_ESTIMATED_BYTES_PER_USER,Math.ceil(observedBytesPerUser*USER_CAPACITY_OVERHEAD_FACTOR))
  const estimatedRemainingUsers=remainingBytes===null?null:Math.floor(remainingBytes/estimatedBytesPerUser)
  const estimatedMaxUsers=estimatedRemainingUsers===null?null:Number(row.total_users??0)+estimatedRemainingUsers
  const registrationUsePercent=estimatedMaxUsers===null||estimatedMaxUsers===0?null:Math.min(100,Math.max(Number(row.total_users??0)>0?1:0,Math.round(Number(row.total_users??0)/estimatedMaxUsers*100)))
  return c.json({
    totalUsers:Number(row.total_users??0),activeUsers:Number(row.active_users??0),estimatedMaxUsers,estimatedRemainingUsers,estimatedBytesPerUser,accountDataBytes,registrationUsePercent,
    totalProjects,activeAccountProjects,totalProjectQuota,remainingProjectSlots,
    totalMaterials:Number(row.total_materials??0),totalRevisions:Number(row.total_revisions??0),recentLoginUsers:Number(row.recent_login_users??0),
    databaseUsedBytes:usedBytes,storageLimitMode,storageLimitBytes,remainingBytes,
    estimatedRemainingChars:remainingBytes===null?null:Math.floor(remainingBytes/24),
    estimatedRemainingScripts:remainingBytes===null?null:Math.floor(remainingBytes/(24*30000)),
    storageBreakdown:{projectsTableBytes:Number(row.projects_table_bytes??0),materialsTableBytes:Number(row.materials_table_bytes??0),scenesTableBytes:Number(row.scenes_table_bytes??0),workbenchTableBytes:Number(row.workbench_table_bytes??0),workbenchRevisionsTableBytes:Number(row.workbench_revisions_table_bytes??0),materialContentBytes:Number(row.material_content_bytes??0),sceneContentBytes:Number(row.scene_content_bytes??0),workbenchPayloadBytes:Number(row.workbench_payload_bytes??0)},
    workbenchCount:Number(row.workbench_count??0),workbenchHistoryCount:Number(row.workbench_history_count??0),projectTypeBreakdown:row.project_type_breakdown??{},
    storageEstimateBasis:'数据库实际占用来自 pg_database_size；容量换算按每个中文字符预留24字节，保守计入正文与结构化内容的重复存储、最多两份历史版本及数据库开销，属于容量估算而非可写入字数承诺。ADMIN_STORAGE_LIMIT_BYTES 可用正整数覆盖套餐容量，unlimited 表示无固定存储上限；未配置时按 Neon Free 当前 1 GB / 项目的免费额度估算。',
    registrationCapacityBasis:'预计注册容量按 Neon 数据库存储额度计算：统计用户及其项目、材料、场次、人物、历史版本、工作区等账户数据表（含索引）占用，除以当前注册人数得到人均占用，再增加 50% 安全余量且每人最低预留 64 KiB。该数字是基于当前使用习惯的保守存储估算，不是供应商承诺的并发人数，也不代表注册接口会自动关闭。Cloudflare Workers 免费版另有每日请求额度，需结合实际访问量观察。',
    projectQuotaBasis:'普通账户基础额度为3个项目；每成功邀请1名新用户增加1个，邀请奖励累计最多3个（总额度最多6个）；管理员可另行增加额度，普通账户总上限10个。平台管理员固定6个项目。历史普通账户按迁移统一调整为3个。',
    latestProjectUpdate:row.latest_project_update
  })
})
app.get('/api/admin/metrics/:section', async c => {
  if(c.get('role')!=='admin')return c.json({error:'需要平台管理员权限'},403)
  const section=c.req.param('section')
  const limit=100
  let items:Record<string,unknown>[]=[]
  let total=0
  let databaseOverview:Record<string,unknown>|null=null
  if(section==='online'){
    items=await sqlFor(c.env)`select u.email,u.professional_identity,u.role,p.last_seen_at as last_login_at from user_presence p join users u on u.id=p.user_id where p.last_seen_at>=now()-interval '10 minutes' and u.deleted_at is null order by p.last_seen_at desc limit ${limit}`
    const count=await sqlFor(c.env)`select count(*)::int as total from user_presence p join users u on u.id=p.user_id where p.last_seen_at>=now()-interval '10 minutes' and u.deleted_at is null`
    total=Number(count[0]?.total??0)
  }else if(section==='users'){
    items=await sqlFor(c.env)`select email,professional_identity,role,status,created_at from users where deleted_at is null order by created_at desc limit 100`
    const count=await sqlFor(c.env)`select count(*)::int as total from users where deleted_at is null`
    total=Number(count[0]?.total??0)
  }else if(section==='projects'){
    items=await sqlFor(c.env)`select p.title,p.project_type,p.status,u.email as owner_email,p.updated_at from projects p join users u on u.id=p.owner_id where p.deleted_at is null and u.deleted_at is null order by p.updated_at desc limit ${limit}`
    const count=await sqlFor(c.env)`select count(*)::int as total from projects p join users u on u.id=p.owner_id where p.deleted_at is null and u.deleted_at is null`
    total=Number(count[0]?.total??0)
  }else if(section==='materials'){
    items=await sqlFor(c.env)`select m.title,m.material_type,m.status,p.title as project_title,u.email as owner_email,m.updated_at from creative_materials m join projects p on p.id=m.project_id join users u on u.id=p.owner_id where m.deleted_at is null and u.deleted_at is null order by m.updated_at desc limit ${limit}`
    const count=await sqlFor(c.env)`select count(*)::int as total from creative_materials m join projects p on p.id=m.project_id join users u on u.id=p.owner_id where m.deleted_at is null and u.deleted_at is null`
    total=Number(count[0]?.total??0)
  }else if(section==='revisions'){
    items=await sqlFor(c.env)`select r.version_label,r.revision_number,m.title as material_title,p.title as project_title,u.email as owner_email,r.created_at from document_revisions r join projects p on p.id=r.project_id left join creative_materials m on m.id=r.material_id join users u on u.id=p.owner_id where u.deleted_at is null order by r.created_at desc limit ${limit}`
    const count=await sqlFor(c.env)`select count(*)::int as total from document_revisions r join projects p on p.id=r.project_id join users u on u.id=p.owner_id where u.deleted_at is null`
    total=Number(count[0]?.total??0)
  }else if(section==='workbench'){
    items=await sqlFor(c.env)`select w.tool_key,u.email as owner_email,pg_column_size(w.payload)::text as payload_bytes,w.updated_at from workbench_tool_data w join users u on u.id=w.user_id where u.deleted_at is null order by w.updated_at desc limit ${limit}`
    const count=await sqlFor(c.env)`select count(*)::int as total from workbench_tool_data w join users u on u.id=w.user_id where u.deleted_at is null`
    total=Number(count[0]?.total??0)
  }else if(section==='snapshots'){
    items=await sqlFor(c.env)`select r.tool_key,u.email as owner_email,r.revision_number,pg_column_size(r.payload)::text as payload_bytes,r.created_at,r.expires_at from workbench_tool_revisions r join users u on u.id=r.user_id where u.deleted_at is null and r.expires_at>now() order by r.created_at desc limit ${limit}`
    const count=await sqlFor(c.env)`select count(*)::int as total from workbench_tool_revisions r join users u on u.id=r.user_id where u.deleted_at is null and r.expires_at>now()`
    total=Number(count[0]?.total??0)
  }else if(section==='database'){
    // Inventory every physical relation once. Each index and TOAST relation is
    // counted as its own pg_class object, avoiding pg_total_relation_size overlap.
    const relationRows=await sqlFor(c.env)`with relation_sizes as (
      select n.nspname as schema_name,c.relname as object_name,c.relkind,
        case
          when n.nspname like 'pg_toast%' or c.relkind='t' then 'toast'
          when n.nspname in ('pg_catalog','information_schema') or n.nspname like 'pg_temp_%' or n.nspname like 'pg_toast_temp_%' then 'system'
          when c.relkind in ('i','I') then 'index'
          when c.relkind='S' then 'sequence'
          when c.relkind in ('r','p') then 'table'
          when c.relkind='m' then 'materialized_view'
          when c.relkind='v' then 'view'
          when c.relkind='f' then 'foreign_table'
          else 'other'
        end as category,
        case when c.relkind in ('r','m') then greatest(c.reltuples,0)::bigint else null end as estimated_rows,
        coalesce(pg_relation_size(c.oid,'main'),0)::bigint as main_bytes,
        coalesce(pg_relation_size(c.oid,'fsm'),0)::bigint as fsm_bytes,
        coalesce(pg_relation_size(c.oid,'vm'),0)::bigint as vm_bytes,
        coalesce(pg_relation_size(c.oid,'init'),0)::bigint as init_bytes
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where c.relkind in ('r','i','S','t','m')
    ), physical_relations as (
      select *,main_bytes+fsm_bytes+vm_bytes+init_bytes as total_bytes
      from relation_sizes
      where main_bytes+fsm_bytes+vm_bytes+init_bytes>0
    )
    select schema_name,object_name,relkind,category,estimated_rows::text as estimated_rows,
      main_bytes::text as main_bytes,fsm_bytes::text as fsm_bytes,vm_bytes::text as vm_bytes,
      init_bytes::text as init_bytes,total_bytes::text as total_bytes,
      pg_database_size(current_database())::text as database_bytes,
      sum(total_bytes) over()::text as relation_bytes,
      count(*) over()::int as relation_count,
      sum(total_bytes) over(partition by category)::text as category_bytes,
      count(*) over(partition by category)::int as category_count,
      sum(total_bytes) over(partition by schema_name)::text as schema_bytes,
      count(*) over(partition by schema_name)::int as schema_count
    from physical_relations
    order by total_bytes desc`
    items=relationRows
    total=Number(relationRows[0]?.relation_count??0)
    const categoryMap=new Map<string,{category:string;objectCount:number;bytes:number}>()
    const schemaMap=new Map<string,{schema:string;objectCount:number;bytes:number}>()
    for(const row of relationRows){
      if(!categoryMap.has(String(row.category)))categoryMap.set(String(row.category),{category:String(row.category),objectCount:Number(row.category_count??0),bytes:Number(row.category_bytes??0)})
      if(!schemaMap.has(String(row.schema_name)))schemaMap.set(String(row.schema_name),{schema:String(row.schema_name),objectCount:Number(row.schema_count??0),bytes:Number(row.schema_bytes??0)})
    }
    const summary=relationRows[0]??{}
    const databaseBytes=Number(summary.database_bytes??0),relationBytes=Number(summary.relation_bytes??0)
    databaseOverview={
      databaseBytes,relationBytes,unaccountedBytes:Math.max(0,databaseBytes-relationBytes),
      relationCount:total,shownRelations:items.length,
      categoryBreakdown:[...categoryMap.values()].sort((a,b)=>b.bytes-a.bytes),
      schemaBreakdown:[...schemaMap.values()].sort((a,b)=>b.bytes-a.bytes),
      accountingMethod:'逐个统计 pg_class 中物理关系的 main、FSM、VM、init 四类文件；表、索引、TOAST、序列分别列账，不使用会重复包含关联索引和 TOAST 的 pg_total_relation_size 汇总。数据库总量与关系文件合计之间的差额单独列示。'
    }
  }else return c.json({error:'统计明细类型不存在'},404)
  return c.json({section,total,items,limit,hasMore:total>items.length,databaseOverview})
})
app.get('/api/admin/users', async c => {
  if(c.get('role')!=='admin')return c.json({error:'需要平台管理员权限'},403)
  const rows=await sqlFor(c.env)`select u.id,u.email,u.role,u.professional_identity,u.status,u.project_limit,u.referral_reward_count,u.admin_bonus,u.referral_code,u.created_at,u.updated_at,count(p.id)::int as project_count,greatest(u.project_limit-count(p.id),0)::int as remaining_project_slots,coalesce((select sum(pg_column_size(w.payload)) from workbench_tool_data w where w.user_id=u.id),0)::bigint as workbench_bytes,coalesce((select sum(pg_column_size(m.content_json)+pg_column_size(m.plain_text)) from creative_materials m join projects p2 on p2.id=m.project_id where p2.owner_id=u.id and p2.deleted_at is null and m.deleted_at is null),0)::bigint as material_content_bytes from users u left join projects p on p.owner_id=u.id and p.deleted_at is null where u.deleted_at is null group by u.id order by u.created_at desc`
  return c.json({users:rows})
})
app.patch('/api/admin/users/:id', async c => {
  if(c.get('role')!=='admin')return c.json({error:'需要平台管理员权限'},403)
  const id=c.req.param('id'),body=await c.req.json<{status?:string;projectLimit?:number;professionalIdentity?:string;revokeSessions?:boolean}>()
  if(body.status!==undefined&&!['active','disabled'].includes(body.status))return c.json({error:'账户状态不正确'},400)
  if(body.projectLimit!==undefined&&(!Number.isInteger(body.projectLimit)||body.projectLimit<3||body.projectLimit>10))return c.json({error:'普通账户项目配额须为 3–10 的整数'},400)
  if(body.professionalIdentity!==undefined&&!['在职编剧','老师','学生'].includes(body.professionalIdentity))return c.json({error:'身份必须为在职编剧、老师或学生'},400)
  if(id===c.get('userId')&&body.status==='disabled')return c.json({error:'不能停用当前管理员账户'},400)
  const rows=await sqlFor(c.env)`update users set status=coalesce(${body.status??null},status),admin_bonus=case when ${body.projectLimit??null} is null then admin_bonus else greatest(0,${body.projectLimit??3}-3-referral_reward_count) end,project_limit=case when ${body.projectLimit??null} is null then project_limit else least(10,greatest(3+referral_reward_count,${body.projectLimit??3})) end,professional_identity=coalesce(${body.professionalIdentity??null},professional_identity),token_version=token_version+case when ${Boolean(body.revokeSessions)||body.status==='disabled'} then 1 else 0 end,updated_at=now() where id=${id} and role='user' and deleted_at is null returning id,email,role,professional_identity,status,project_limit,referral_reward_count,admin_bonus,token_version`
  if(!rows.length)return c.json({error:'普通用户不存在；管理员账户固定为6个项目额度'},404)
  return c.json({user:rows[0]})
})

app.get('/api/workbench-tools/:toolKey', async c => {
  const toolKey=c.req.param('toolKey')
  if(!['production','pitch','achievements'].includes(toolKey))return c.json({error:'工作台工具类型不正确'},404)
  const rows=await sqlFor(c.env)`select payload,to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at from workbench_tool_data where user_id=${c.get('userId')} and tool_key=${toolKey} limit 1`
  return c.json({payload:rows[0]?.payload??{},updatedAt:rows[0]?.updated_at??null})
})
app.get('/api/workbench-tools/:toolKey/history', async c => {
  const toolKey=c.req.param('toolKey')
  if(!['production','pitch'].includes(toolKey))return c.json({error:'工作台工具类型不正确'},404)
  await sqlFor(c.env)`delete from workbench_tool_revisions where user_id=${c.get('userId')} and tool_key=${toolKey} and expires_at<=now()`
  const rows=await sqlFor(c.env)`select payload,revision_number,to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as created_at,to_char(expires_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as expires_at from workbench_tool_revisions where user_id=${c.get('userId')} and tool_key=${toolKey} and expires_at>now() limit 1`
  return c.json({revision:rows[0]??null,historyLimit:1,retentionDays:30})
})
app.post('/api/workbench-tools/:toolKey/history', async c => {
  const toolKey=c.req.param('toolKey')
  if(!['production','pitch'].includes(toolKey))return c.json({error:'工作台工具类型不正确'},404)
    const rows=await sqlFor(c.env)`with source as (update workbench_tool_data set history_counter=history_counter+1 where user_id=${c.get('userId')} and tool_key=${toolKey} returning user_id,tool_key,payload,history_counter) insert into workbench_tool_revisions(user_id,tool_key,payload,revision_number,created_at,expires_at) select user_id,tool_key,payload,history_counter,now(),now()+interval '30 days' from source on conflict(user_id,tool_key) do update set payload=excluded.payload,revision_number=greatest(excluded.revision_number,workbench_tool_revisions.revision_number+1),created_at=now(),expires_at=now()+interval '30 days' returning revision_number,to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as created_at,to_char(expires_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as expires_at`
  if(!rows.length)return c.json({error:'当前没有可保存的工作区内容'},404)
  return c.json({revision:rows[0],historyLimit:1,retentionDays:30},201)
})
app.put('/api/workbench-tools/:toolKey', async c => {
  const toolKey=c.req.param('toolKey')
  if(!['production','pitch','achievements'].includes(toolKey))return c.json({error:'工作台工具类型不正确'},404)
  const body=await c.req.json<{payload?:unknown;expectedUpdatedAt?:string|null}>()
  if(!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))return c.json({error:'保存内容必须是对象'},400)
  const encoded=JSON.stringify(body.payload)
  if(encoded.length>2000000)return c.json({error:'工作区内容不能超过 2 MB'},413)
  if(toolKey!=='achievements'){
    const existing=await sqlFor(c.env)`select payload from workbench_tool_data where user_id=${c.get('userId')} and tool_key=${toolKey} limit 1`
    const quotaError=await projectCreationQuotaResponse(c)
    if(quotaError){
      if(!existing.length)return quotaError
      if(toolKey==='production'){
        const previous=(existing[0] as {payload?:Record<string,unknown>}).payload||{}
        const oldSheets=Array.isArray(previous.sheets)?previous.sheets as Array<Record<string,unknown>>:[]
        const newSheets=Array.isArray((body.payload as Record<string,unknown>).sheets)?(body.payload as {sheets:Array<Record<string,unknown>>}).sheets:[]
        const oldById=new Map(oldSheets.map(sheet=>[String(sheet.id),sheet]))
        const addedSheet=newSheets.some(sheet=>!oldById.has(String(sheet.id)))
        const addedRows=newSheets.some(sheet=>{const prior=oldById.get(String(sheet.id));const oldRows=prior&&Array.isArray(prior.rows)?prior.rows.length:0;const nextRows=Array.isArray(sheet.rows)?sheet.rows.length:0;return nextRows>oldRows})
        if(addedSheet||addedRows)return quotaError
      }
    }
  }
  if(body.expectedUpdatedAt!==undefined&&body.expectedUpdatedAt!==null&&(typeof body.expectedUpdatedAt!=='string'||!Number.isFinite(Date.parse(body.expectedUpdatedAt))))return c.json({error:'工作区版本标记无效'},400)
  const rows=await sqlFor(c.env)`insert into workbench_tool_data(user_id,tool_key,payload,updated_at) values(${c.get('userId')},${toolKey},${encoded}::jsonb,now()) on conflict(user_id,tool_key) do update set payload=excluded.payload,updated_at=now() where ${body.expectedUpdatedAt===undefined} or workbench_tool_data.updated_at=${body.expectedUpdatedAt}::timestamptz returning payload,to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at`
  if(!rows.length&&body.expectedUpdatedAt!==undefined)return c.json({error:'工作区已在其他位置更新，本地草稿已保留，请刷新或对照后再保存',conflict:true},409)
  return c.json({payload:rows[0].payload,updatedAt:rows[0].updated_at})
})

app.get('/api/projects', async c => {
  const rows = await sqlFor(c.env)`select id,title,project_type,status,target_words,created_at,updated_at from projects where owner_id = ${c.get('userId')} and deleted_at is null order by updated_at desc`
  return c.json({projects:rows})
})

app.post('/api/projects', async c => {
  const b = await c.req.json<{title?:string;projectType?:string;targetWords?:number}>()
  const title = b.title?.trim()
  const allowed = Object.keys(projectMaterialTemplates)
  if (!title || title.length > 120 || !allowed.includes(b.projectType ?? '')) return c.json({error:'项目名称或项目类型不正确'},400)
  const targetWords=Math.max(0,Math.min(10000000,Math.floor(b.targetWords ?? 0)))
  const rows = await sqlFor(c.env)`with locked_user as (
    select id,project_limit from users where id=${c.get('userId')} and deleted_at is null for update
  ), current_count as (
    select count(*)::int as count from projects where owner_id=(select id from locked_user) and deleted_at is null
  ), inserted as (
    insert into projects(owner_id,title,project_type,target_words)
    select u.id,${title},${b.projectType},${targetWords}
    from locked_user u cross join current_count n
    where n.count < least(u.project_limit,10)
    returning id,title,project_type,status,target_words,created_at,updated_at
  ) select * from inserted`
  if(!rows.length){const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError;return c.json({error:'项目暂时无法创建，请稍后重试'},403)}
  const project=rows[0] as {id:string}

  return c.json({project},201)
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
  // A real DELETE is intentional: project-owned rows reference projects with
  // ON DELETE CASCADE, including materials, revisions, scenes, episodes and structures.
  const rows = await sqlFor(c.env)`delete from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} returning id`
  if (!rows.length) return c.json({error:'项目不存在'},404)
  return c.json({ok:true,permanentlyDeleted:true})
})

app.get('/api/projects/:id/materials', async c => {
  const projectRows=await sqlFor(c.env)`select project_type from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if(!projectRows.length)return c.json({error:'项目不存在'},404)
  const projectType=String((projectRows[0] as {project_type:string}).project_type||'')
  const rows = await sqlFor(c.env)`select m.id,m.material_type,m.title,'{}'::jsonb as content_json,left(m.plain_text,120) as plain_text,m.target_min_words,m.target_max_words,m.status,to_char(m.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at from creative_materials m join projects p on p.id=m.project_id where m.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null order by m.sort_order,m.created_at`
  return c.json({materials:rows,templates:projectMaterialTemplates[projectType]??projectMaterialTemplates['电影']})
})
app.post('/api/projects/:id/materials', async c => {
  const b = await c.req.json<{materialType?:string;title?:string;contentJson?:Record<string,unknown>;plainText?:string}>()
  const title = b.title?.trim()
  const type = b.materialType?.trim()
  if (!title || title.length > 200 || !type || type.length > 48) return c.json({error:'材料名称或类型不正确'},400)
  if (b.contentJson !== undefined && (!b.contentJson || typeof b.contentJson !== 'object' || Array.isArray(b.contentJson))) return c.json({error:'材料内容格式不正确'},400)
  if (b.plainText !== undefined && (typeof b.plainText !== 'string' || b.plainText.length > 2000000)) return c.json({error:'材料正文不能超过 200 万字符'},400)
  const contentJson=b.contentJson===undefined?{}:b.contentJson
  const plainText=b.plainText??''
  const owned = await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if (!owned.length) return c.json({error:'项目不存在'},404)
  const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError
  const rows = await sqlFor(c.env)`insert into creative_materials(project_id,material_type,title,content_json,plain_text) values(${c.req.param('id')},${type},${title},${JSON.stringify(contentJson)}::jsonb,${plainText}) returning id,material_type,title,content_json,plain_text,target_min_words,target_max_words,status,to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at`
  return c.json({material:rows[0]},201)
})
app.get('/api/materials/:id', async c => {
  const rows=await sqlFor(c.env)`select m.id,m.material_type,m.title,m.content_json,m.plain_text,m.target_min_words,m.target_max_words,m.status,to_char(m.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at from creative_materials m join projects p on p.id=m.project_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null limit 1`
  if(!rows.length)return c.json({error:'材料不存在'},404)
  return c.json({material:rows[0]})
})
app.patch('/api/materials/:id', async c => {
  const b = await c.req.json<{contentJson?:Record<string,unknown>;plainText?:string;expectedUpdatedAt?:string;targetMinWords?:number|null;targetMaxWords?:number|null}>()
  if (b.plainText !== undefined && (typeof b.plainText !== 'string' || b.plainText.length > 2000000)) return c.json({error:'材料正文不能超过 200 万字符'},400)
  if (b.contentJson !== undefined && (!b.contentJson || typeof b.contentJson !== 'object')) return c.json({error:'材料内容格式不正确'},400)
  const min = b.targetMinWords === undefined ? null : b.targetMinWords === null ? null : Math.max(0,Math.min(2000000,Math.floor(b.targetMinWords)))
  const max = b.targetMaxWords === undefined ? null : b.targetMaxWords === null ? null : Math.max(0,Math.min(2000000,Math.floor(b.targetMaxWords)))
  if (min !== null && max !== null && max > 0 && min > max) return c.json({error:'字数下限不能高于上限'},400)
  if(b.contentJson!==undefined){
    const current=await sqlFor(c.env)`select m.material_type,m.content_json,m.plain_text from creative_materials m join projects p on p.id=m.project_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null limit 1`
    if(current.length){
      const saved=current[0] as {material_type:string;content_json:Record<string,unknown>;plain_text:string}
      const before=saved.content_json||{},after=b.contentJson||{}
      const beforeStoryboard=Array.isArray(before.l)?before.l as unknown[]:[],afterStoryboard=Array.isArray(after.l)?after.l as unknown[]:[]
      const beforeStoryboardRows=Array.isArray(beforeStoryboard[0])?beforeStoryboard[0].length:0,afterStoryboardRows=Array.isArray(afterStoryboard[0])?afterStoryboard[0].length:0
      const beforeScriptBlocks=Array.isArray(before.b)?before.b.length:0,afterScriptBlocks=Array.isArray(after.b)?after.b.length:0
      const addsStoryboardRows=(saved.material_type==='分镜头创作'||after.k==='storyboard')&&afterStoryboardRows>beforeStoryboardRows
      const addsScriptBlocks=(before.k==='script'||after.k==='script')&&afterScriptBlocks>beforeScriptBlocks
      if(addsStoryboardRows||addsScriptBlocks){const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError}
    }
  }
  const rows = await sqlFor(c.env)`update creative_materials m set content_json=coalesce(${b.contentJson === undefined ? null : JSON.stringify(b.contentJson)}::jsonb,m.content_json),plain_text=coalesce(${b.plainText ?? null},m.plain_text),target_min_words=case when ${b.targetMinWords === undefined} then m.target_min_words else ${min} end,target_max_words=case when ${b.targetMaxWords === undefined} then m.target_max_words else ${max} end,updated_at=now() from projects p where m.id=${c.req.param('id')} and m.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null and (${b.expectedUpdatedAt ?? null}::timestamptz is null or m.updated_at=${b.expectedUpdatedAt ?? null}::timestamptz) returning m.id,m.target_min_words,m.target_max_words,to_char(m.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at`
  if (!rows.length) {
    const owned = await sqlFor(c.env)`select m.id from creative_materials m join projects p on p.id=m.project_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null limit 1`
    return owned.length ? c.json({error:'该材料已在其他位置更新，请先刷新并处理冲突'},409) : c.json({error:'材料不存在'},404)
  }
  return c.json({material:rows[0]})
})
app.delete('/api/materials/:id', async c => {
  // Clear only the document body; keep its material row and template metadata intact.
  const rows=await sqlFor(c.env)`update creative_materials m set content_json='{}'::jsonb,plain_text='',updated_at=now() from projects p where m.id=${c.req.param('id')} and m.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null returning m.id`
  if(!rows.length)return c.json({error:'材料不存在'},404)
  await sqlFor(c.env)`delete from document_revisions where material_id=${rows[0].id}`
  return c.json({ok:true,cleared:true,templatePreserved:true})
})
app.get('/api/materials/:id/revisions', async c => {
  await sqlFor(c.env)`delete from document_revisions r using projects p where r.project_id=p.id and p.owner_id=${c.get('userId')} and r.created_at < now() - interval '30 days'`
  const rows = await sqlFor(c.env)`select r.id,r.version_label,r.revision_number,r.plain_text,r.change_note,r.created_at,r.created_at + interval '30 days' as expires_at,m.material_type,m.title as material_title,p.title as project_title from document_revisions r join projects p on p.id=r.project_id join creative_materials m on m.id=r.material_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and r.created_at >= now() - interval '30 days' and r.id in (select keep.id from document_revisions keep where keep.project_id=r.project_id and keep.created_at >= now() - interval '30 days' and ((m.material_type='分镜头创作' and keep.material_id=m.id) or m.material_type<>'分镜头创作') order by keep.created_at desc,keep.revision_number desc,keep.id desc limit case when m.material_type='分镜头创作' then 1 else 2 end) order by r.created_at desc,r.revision_number desc limit case when m.material_type='分镜头创作' then 1 else 2 end`
  return c.json({revisions:rows,retentionDays:30,historyLimit:rows[0]?.material_type==='分镜头创作'?1:2})
})
app.post('/api/materials/:id/revisions', async c => {
  const b = await c.req.json<{label?:string;changeNote?:string}>()
  const owned = await sqlFor(c.env)`select m.id,m.project_id,m.material_type,m.title,m.content_json,m.plain_text from creative_materials m join projects p on p.id=m.project_id where m.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and m.deleted_at is null limit 1`
  if (!owned.length) return c.json({error:'材料不存在'},404)
  const material = owned[0] as {id:string;project_id:string;material_type:string;title:string;content_json:Record<string,unknown>;plain_text:string}
  await sqlFor(c.env)`delete from document_revisions where project_id=${material.project_id} and created_at < now() - interval '30 days'`
  const next = await sqlFor(c.env)`update creative_materials set revision_counter=revision_counter+1 where id=${material.id} returning revision_counter`
  const number = Number((next[0] as {revision_counter:number}).revision_counter)
  const createdAt=new Date()
  const category=material.material_type==='分镜头创作'?'分镜头':'剧本'
  const versionLabel=historyVersionLabel(number,createdAt,material.title,category)
  if(material.material_type==='分镜头创作') await sqlFor(c.env)`delete from document_revisions where material_id=${material.id}`
  const rows = await sqlFor(c.env)`insert into document_revisions(project_id,material_id,version_label,revision_number,content_json,plain_text,change_note,created_by,created_at) values(${material.project_id},${material.id},${versionLabel},${number},${JSON.stringify(material.content_json)}::jsonb,${material.plain_text},${(b.changeNote ?? '').slice(0,2000)},${c.get('userId')},${createdAt}) returning id,version_label,revision_number,plain_text,change_note,created_at`
  if(material.material_type==='分镜头创作') await sqlFor(c.env)`delete from document_revisions where material_id=${material.id} and id not in (select id from document_revisions where material_id=${material.id} order by created_at desc,revision_number desc limit 1)`
  else await sqlFor(c.env)`delete from document_revisions where project_id=${material.project_id} and id not in (select id from document_revisions where project_id=${material.project_id} order by created_at desc,revision_number desc limit 2)`
  return c.json({revision:rows[0]},201)
})

app.get('/api/revisions/:id', async c => {
  await sqlFor(c.env)`delete from document_revisions r using projects p where r.project_id=p.id and p.owner_id=${c.get('userId')} and r.created_at < now() - interval '30 days'`
  const rows=await sqlFor(c.env)`select r.id,r.material_id,r.version_label,r.revision_number,r.content_json,r.plain_text,r.change_note,r.created_at,r.created_at + interval '30 days' as expires_at,m.material_type,m.title as material_title,p.title as project_title from document_revisions r join projects p on p.id=r.project_id join creative_materials m on m.id=r.material_id where r.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and r.created_at >= now() - interval '30 days' and r.id in (select keep.id from document_revisions keep where keep.project_id=r.project_id and keep.created_at >= now() - interval '30 days' and ((m.material_type='分镜头创作' and keep.material_id=m.id) or m.material_type<>'分镜头创作') order by keep.created_at desc,keep.revision_number desc,keep.id desc limit case when m.material_type='分镜头创作' then 1 else 2 end) limit 1`
  if(!rows.length)return c.json({error:'版本不存在'},404)
  return c.json({revision:rows[0]})
})
app.get('/api/projects/:id/episodes', async c => {
  const rows = await sqlFor(c.env)`select e.id,e.episode_number,e.title,e.synopsis,e.outline,e.target_words,e.duration_seconds,e.core_conflict,e.ending_hook,e.sort_order,e.updated_at from episodes e join projects p on p.id=e.project_id where e.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null order by e.sort_order,e.episode_number`
  return c.json({episodes:rows})
})
app.post('/api/projects/:id/episodes/batch', async c => {
  const b = await c.req.json<{count?:number;startNumber?:number}>()
  const count=Number(b.count)
  if(!Number.isInteger(count)||count<1||count>300)return c.json({error:'批量创建集数须为 1–300 集'},400)
  if(b.startNumber!==undefined&&(!Number.isInteger(b.startNumber)||b.startNumber<1||b.startNumber>1000000))return c.json({error:'起始集号须为 1–1000000 的整数'},400)
  const owned=await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if(!owned.length)return c.json({error:'项目不存在'},404)
  const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError
  const maxRows=await sqlFor(c.env)`select coalesce(max(episode_number),0) as max_number from episodes where project_id=${c.req.param('id')}`
  const start=b.startNumber??Number((maxRows[0] as {max_number:number}).max_number)+1
  const end=start+count-1
  if(!Number.isSafeInteger(end)||end>1000000)return c.json({error:'批量创建的集号超出允许范围'},400)
  const conflicts=await sqlFor(c.env)`select episode_number from episodes where project_id=${c.req.param('id')} and episode_number between ${start} and ${end} limit 1`
  if(conflicts.length)return c.json({error:'目标集号已存在，请调整起始集号'},409)
  const values=Array.from({length:count},(_,i)=>({episode_number:start+i,title:`第${String(start+i).padStart(2,'0')}集`,sort_order:start+i}))
  const rows=await sqlFor(c.env)`insert into episodes(project_id,episode_number,title,sort_order) select ${c.req.param('id')},v.episode_number,v.title,v.sort_order from jsonb_to_recordset(${JSON.stringify(values)}::jsonb) as v(episode_number int,title text,sort_order int) on conflict(project_id,episode_number) do nothing returning id,episode_number,title,sort_order`
  if(rows.length!==count)return c.json({error:'集号在创建过程中发生冲突，请刷新后重试'},409)
  return c.json({created:rows,count:rows.length},201)
})
app.patch('/api/episodes/:id', async c => {
  const b=await c.req.json<{title?:string;synopsis?:string;outline?:string;targetWords?:number;durationSeconds?:number;coreConflict?:string;endingHook?:string;sortOrder?:number}>()
  const rows=await sqlFor(c.env)`update episodes e set title=coalesce(${b.title??null},e.title),synopsis=coalesce(${b.synopsis??null},e.synopsis),outline=coalesce(${b.outline??null},e.outline),target_words=coalesce(${b.targetWords==null?null:Math.max(0,Math.floor(b.targetWords))},e.target_words),duration_seconds=coalesce(${b.durationSeconds==null?null:Math.max(0,Math.floor(b.durationSeconds))},e.duration_seconds),core_conflict=coalesce(${b.coreConflict??null},e.core_conflict),ending_hook=coalesce(${b.endingHook??null},e.ending_hook),sort_order=coalesce(${b.sortOrder==null?null:Math.floor(b.sortOrder)},e.sort_order),updated_at=now() from projects p where e.id=${c.req.param('id')} and e.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null returning e.id,e.episode_number,e.title,e.synopsis,e.outline,e.target_words,e.duration_seconds,e.core_conflict,e.ending_hook,e.sort_order,e.updated_at`
  if(!rows.length)return c.json({error:'剧集不存在'},404)
  return c.json({episode:rows[0]})
})
app.get('/api/projects/:id/structure-summary', async c => {
  const rows=await sqlFor(c.env)`select e.id,e.episode_number,e.title,e.target_words,e.duration_seconds,count(s.id)::int as scenes_count,coalesce(sum(char_length(regexp_replace(coalesce(s.plain_text,''), E'\s+', '', 'g'))),0)::int as actual_words from episodes e left join scenes s on s.episode_id=e.id join projects p on p.id=e.project_id where e.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null group by e.id order by e.sort_order,e.episode_number`
  const episodes=rows as Array<{target_words:number;actual_words:number;scenes_count:number}>
  const totals=episodes.reduce((acc,ep)=>({target_words:acc.target_words+Number(ep.target_words??0),actual_words:acc.actual_words+Number(ep.actual_words??0),scenes_count:acc.scenes_count+Number(ep.scenes_count??0)}),{target_words:0,actual_words:0,scenes_count:0})
  return c.json({episodes,totals})
})

app.get('/api/episodes/:id/scenes', async c => {
  const rows=await sqlFor(c.env)`select s.id,s.scene_number,s.heading,s.interior_exterior,s.time_of_day,s.location,s.characters,s.content_json,s.plain_text,s.dramatic_goal,s.conflict,s.sort_order,s.updated_at from scenes s join episodes e on e.id=s.episode_id join projects p on p.id=e.project_id where e.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null order by s.sort_order,s.scene_number`
  return c.json({scenes:rows})
})
app.post('/api/episodes/:id/scenes', async c => {
  const b=await c.req.json<{sceneNumber?:string;heading?:string;interiorExterior?:string;timeOfDay?:string;location?:string;characters?:string[];contentJson?:Record<string,unknown>;plainText?:string;dramaticGoal?:string;conflict?:string}>()
  const owned=await sqlFor(c.env)`select e.id,e.project_id from episodes e join projects p on p.id=e.project_id where e.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null limit 1`
  if(!owned.length)return c.json({error:'剧集不存在'},404)
  const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError
  const episode=owned[0] as {id:string;project_id:string}
  const num=b.sceneNumber?.trim()||'新场'
  const rows=await sqlFor(c.env)`insert into scenes(project_id,episode_id,scene_number,heading,interior_exterior,time_of_day,location,characters,content_json,plain_text,dramatic_goal,conflict,sort_order) values(${episode.project_id},${episode.id},${num},${b.heading??''},${b.interiorExterior??null},${b.timeOfDay??null},${b.location??''},${b.characters??[]},${b.contentJson??{}},${b.plainText??''},${b.dramaticGoal??''},${b.conflict??''},(select coalesce(max(sort_order),0)+1 from scenes where episode_id=${episode.id})) returning id,scene_number,heading,interior_exterior,time_of_day,location,characters,content_json,plain_text,dramatic_goal,conflict,sort_order,updated_at`
  return c.json({scene:rows[0]},201)
})
app.patch('/api/scenes/:id', async c => {
  const b=await c.req.json<{sceneNumber?:string;heading?:string;interiorExterior?:string;timeOfDay?:string;location?:string;characters?:string[];contentJson?:Record<string,unknown>;plainText?:string;dramaticGoal?:string;conflict?:string;sortOrder?:number;expectedUpdatedAt?:string}>()
  const rows=await sqlFor(c.env)`update scenes s set scene_number=coalesce(${b.sceneNumber??null},s.scene_number),heading=coalesce(${b.heading??null},s.heading),interior_exterior=coalesce(${b.interiorExterior??null},s.interior_exterior),time_of_day=coalesce(${b.timeOfDay??null},s.time_of_day),location=coalesce(${b.location??null},s.location),characters=coalesce(${b.characters??null},s.characters),content_json=coalesce(${b.contentJson??null},s.content_json),plain_text=coalesce(${b.plainText??null},s.plain_text),dramatic_goal=coalesce(${b.dramaticGoal??null},s.dramatic_goal),conflict=coalesce(${b.conflict??null},s.conflict),sort_order=coalesce(${b.sortOrder==null?null:Math.floor(b.sortOrder)},s.sort_order),updated_at=now() from projects p where s.id=${c.req.param('id')} and s.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null and (${b.expectedUpdatedAt??null}::timestamptz is null or s.updated_at=${b.expectedUpdatedAt??null}::timestamptz) returning s.id,to_char(s.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at`
  if(!rows.length){
    const owned=await sqlFor(c.env)`select s.id from scenes s join projects p on p.id=s.project_id where s.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null limit 1`
    return owned.length?c.json({error:'该场次已在其他位置更新，请刷新场次后再继续，未覆盖服务器内容'},409):c.json({error:'场次不存在'},404)
  }
  return c.json({scene:rows[0]})
})
app.delete('/api/scenes/:id', async c => {
  const rows=await sqlFor(c.env)`delete from scenes s using projects p where s.id=${c.req.param('id')} and s.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null returning s.id`
  if(!rows.length)return c.json({error:'场次不存在'},404)
  return c.json({ok:true})
})


app.get('/api/projects/:id/screenplay-scenes', async c => {
  const owned=await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if(!owned.length)return c.json({error:'项目不存在'},404)
  const rows=await sqlFor(c.env)`select s.id,s.project_id,s.episode_id,s.scene_number,s.heading,s.interior_exterior,s.time_of_day,s.location,s.characters,s.content_json,s.plain_text,s.dramatic_goal,s.conflict,s.sort_order,s.updated_at,e.episode_number,e.title as episode_title,e.sort_order as episode_sort_order from scenes s left join episodes e on e.id=s.episode_id where s.project_id=${c.req.param('id')} order by coalesce(e.sort_order,-1),coalesce(e.episode_number,0),s.sort_order,s.created_at,s.id`
  return c.json({scenes:rows})
})

app.post('/api/projects/:id/screenplay-scenes', async c => {
  const b=await c.req.json<{episodeId?:string|null;heading?:string;sceneNumber?:string;location?:string;interiorExterior?:string;timeOfDay?:string}>()
  const owned=await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if(!owned.length)return c.json({error:'项目不存在'},404)
  const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError
  if(b.episodeId){
    const episode=await sqlFor(c.env)`select id from episodes where id=${b.episodeId} and project_id=${c.req.param('id')} limit 1`
    if(!episode.length)return c.json({error:'所选剧集不属于当前项目'},400)
  }
  const number=b.sceneNumber?.trim()||'新场'
  const rows=await sqlFor(c.env)`insert into scenes(project_id,episode_id,scene_number,heading,interior_exterior,time_of_day,location,content_json,plain_text,sort_order) values(${c.req.param('id')},${b.episodeId??null},${number},${b.heading??''},${b.interiorExterior??null},${b.timeOfDay??null},${b.location??''},'{"html":"<p></p>"}'::jsonb,'',(select coalesce(max(sort_order),0)+1 from scenes where project_id=${c.req.param('id')} and episode_id is not distinct from ${b.episodeId??null})) returning id,project_id,episode_id,scene_number,heading,interior_exterior,time_of_day,location,characters,content_json,plain_text,dramatic_goal,conflict,sort_order,updated_at`
  return c.json({scene:rows[0]},201)
})

app.post('/api/projects/:id/screenplay-scenes/reorder', async c => {
  const b=await c.req.json<{episodeId?:string|null;sceneIds:string[]}>()
  const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if(!Array.isArray(b.sceneIds)||b.sceneIds.length>1000||new Set(b.sceneIds).size!==b.sceneIds.length||b.sceneIds.some(id=>typeof id!=='string'||!uuidPattern.test(id)))return c.json({error:'场次排序数据无效'},400)
  if(b.episodeId!==undefined&&b.episodeId!==null&&(typeof b.episodeId!=='string'||!uuidPattern.test(b.episodeId)))return c.json({error:'所属剧集编号无效'},400)
  const owned=await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if(!owned.length)return c.json({error:'项目不存在'},404)
  const current=await sqlFor(c.env)`select id from scenes where project_id=${c.req.param('id')} and episode_id is not distinct from ${b.episodeId??null} order by sort_order,created_at,id`
  if(current.length!==b.sceneIds.length||current.some(row=>!b.sceneIds.includes(String((row as {id:string}).id))))return c.json({error:'场次目录已发生变化，请刷新后再排序'},409)
  if(b.sceneIds.length){
    await sqlFor(c.env)`update scenes s set sort_order=ordered.position,updated_at=now() from unnest(${b.sceneIds}::uuid[]) with ordinality as ordered(id,position) where s.id=ordered.id and s.project_id=${c.req.param('id')} and s.episode_id is not distinct from ${b.episodeId??null}`
  }
  return c.json({ok:true,sceneIds:b.sceneIds})
})

app.get('/api/projects/:id/characters', async c => {
  const rows=await sqlFor(c.env)`select ch.id,ch.name,ch.aliases,ch.age_text,ch.identity,ch.occupation,ch.appearance,ch.personality,ch.background,ch.desire,ch.need,ch.flaw,ch.secret,ch.arc,ch.notes,ch.updated_at from characters ch join projects p on p.id=ch.project_id where ch.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null order by ch.name`
  return c.json({characters:rows})
})
app.post('/api/projects/:id/characters', async c => {
  const b=await c.req.json<{name?:string;aliases?:string[];ageText?:string;identity?:string;occupation?:string;appearance?:string;personality?:string;background?:string;desire?:string;need?:string;flaw?:string;secret?:string;arc?:string;notes?:string}>()
  const name=b.name?.trim()
  if(!name||name.length>120)return c.json({error:'人物姓名不能为空，且不能超过 120 个字符'},400)
  const owned=await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if(!owned.length)return c.json({error:'项目不存在'},404)
  const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError
  const rows=await sqlFor(c.env)`insert into characters(project_id,name,aliases,age_text,identity,occupation,appearance,personality,background,desire,need,flaw,secret,arc,notes) values(${c.req.param('id')},${name},${b.aliases??[]},${b.ageText??''},${b.identity??''},${b.occupation??''},${b.appearance??''},${b.personality??''},${b.background??''},${b.desire??''},${b.need??''},${b.flaw??''},${b.secret??''},${b.arc??''},${b.notes??''}) returning id,name,aliases,age_text,identity,occupation,appearance,personality,background,desire,need,flaw,secret,arc,notes,updated_at`
  return c.json({character:rows[0]},201)
})
app.patch('/api/characters/:id', async c => {
  const b=await c.req.json<{name?:string;aliases?:string[];ageText?:string;identity?:string;occupation?:string;appearance?:string;personality?:string;background?:string;desire?:string;need?:string;flaw?:string;secret?:string;arc?:string;notes?:string}>()
  const rows=await sqlFor(c.env)`update characters ch set name=coalesce(${b.name?.trim()||null},ch.name),aliases=coalesce(${b.aliases??null},ch.aliases),age_text=coalesce(${b.ageText??null},ch.age_text),identity=coalesce(${b.identity??null},ch.identity),occupation=coalesce(${b.occupation??null},ch.occupation),appearance=coalesce(${b.appearance??null},ch.appearance),personality=coalesce(${b.personality??null},ch.personality),background=coalesce(${b.background??null},ch.background),desire=coalesce(${b.desire??null},ch.desire),need=coalesce(${b.need??null},ch.need),flaw=coalesce(${b.flaw??null},ch.flaw),secret=coalesce(${b.secret??null},ch.secret),arc=coalesce(${b.arc??null},ch.arc),notes=coalesce(${b.notes??null},ch.notes),updated_at=now() from projects p where ch.id=${c.req.param('id')} and ch.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null returning ch.id,ch.name,ch.aliases,ch.age_text,ch.identity,ch.occupation,ch.appearance,ch.personality,ch.background,ch.desire,ch.need,ch.flaw,ch.secret,ch.arc,ch.notes,ch.updated_at`
  if(!rows.length)return c.json({error:'人物不存在'},404)
  return c.json({character:rows[0]})
})
app.delete('/api/characters/:id', async c => {
  const rows=await sqlFor(c.env)`delete from characters ch using projects p where ch.id=${c.req.param('id')} and ch.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null returning ch.id`
  if(!rows.length)return c.json({error:'人物不存在'},404)
  return c.json({ok:true})
})


app.get('/api/projects/:id/character-relations', async c => {
  const rows=await sqlFor(c.env)`select r.id,r.from_character_id,r.to_character_id,r.relation_type,r.description,fc.name as from_name,tc.name as to_name from character_relations r join characters fc on fc.id=r.from_character_id join characters tc on tc.id=r.to_character_id join projects p on p.id=r.project_id where r.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null order by fc.name,tc.name`
  return c.json({relations:rows})
})
app.post('/api/projects/:id/character-relations', async c => {
  const b=await c.req.json<{fromCharacterId?:string;toCharacterId?:string;relationType?:string;description?:string}>()
  if(!b.fromCharacterId||!b.toCharacterId||b.fromCharacterId===b.toCharacterId||!b.relationType?.trim())return c.json({error:'请选择不同的人物，并填写关系类型'},400)
  const owned=await sqlFor(c.env)`select count(*)::int as count from characters ch join projects p on p.id=ch.project_id where ch.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null and ch.id in (${b.fromCharacterId},${b.toCharacterId})`
  if(Number((owned[0] as {count:number}).count)!==2)return c.json({error:'人物不存在或不属于当前项目'},404)
  const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError
  const rows=await sqlFor(c.env)`insert into character_relations(project_id,from_character_id,to_character_id,relation_type,description) values(${c.req.param('id')},${b.fromCharacterId},${b.toCharacterId},${b.relationType.trim().slice(0,80)},${(b.description??'').slice(0,1000)}) on conflict(project_id,from_character_id,to_character_id,relation_type) do update set description=excluded.description returning id,from_character_id,to_character_id,relation_type,description`
  return c.json({relation:rows[0]},201)
})
app.delete('/api/character-relations/:id', async c => {
  const rows=await sqlFor(c.env)`delete from character_relations r using projects p where r.id=${c.req.param('id')} and r.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null returning r.id`
  if(!rows.length)return c.json({error:'人物关系不存在'},404)
  return c.json({ok:true})
})

app.get('/api/projects/:id/plot-threads', async c => {
  const rows=await sqlFor(c.env)`select t.id,t.title,t.description,t.character_id,ch.name as character_name,t.planted_scene_id,ps.scene_number as planted_scene_number,ps.heading as planted_scene_heading,t.expected_payoff_scene_id,es.scene_number as expected_payoff_scene_number,es.heading as expected_payoff_scene_heading,t.actual_payoff_scene_id,asce.scene_number as actual_payoff_scene_number,asce.heading as actual_payoff_scene_heading,t.status,t.notes,t.created_at,t.updated_at from plot_threads t join projects p on p.id=t.project_id left join characters ch on ch.id=t.character_id and ch.project_id=t.project_id left join scenes ps on ps.id=t.planted_scene_id and ps.project_id=t.project_id left join scenes es on es.id=t.expected_payoff_scene_id and es.project_id=t.project_id left join scenes asce on asce.id=t.actual_payoff_scene_id and asce.project_id=t.project_id where t.project_id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null order by t.updated_at desc`
  return c.json({threads:rows})
})
app.post('/api/projects/:id/plot-threads', async c => {
  const b=await c.req.json<{title?:string;description?:string;status?:string;notes?:string;characterId?:string|null;plantedSceneId?:string|null;expectedPayoffSceneId?:string|null;actualPayoffSceneId?:string|null}>()
  if(typeof b.title!=='string')return c.json({error:'伏笔名称必须为文本'},400)
  const title=b.title.trim()
  if(!title||title.length>200)return c.json({error:'伏笔名称不能为空，且不能超过 200 个字符'},400)
  if(b.description!==undefined&&typeof b.description!=='string')return c.json({error:'伏笔说明必须为文本'},400)
  if(b.notes!==undefined&&typeof b.notes!=='string')return c.json({error:'伏笔备注必须为文本'},400)
  if(b.status!==undefined&&!['已埋设','待回收','已回收','已废弃'].includes(b.status))return c.json({error:'伏笔状态不正确'},400)
  const referenceValues=[b.characterId,b.plantedSceneId,b.expectedPayoffSceneId,b.actualPayoffSceneId]
  if(referenceValues.some(value=>value!==undefined&&value!==null&&typeof value!=='string'))return c.json({error:'关联记录编号必须为文本'},400)
  const owned=await sqlFor(c.env)`select id from projects where id=${c.req.param('id')} and owner_id=${c.get('userId')} and deleted_at is null limit 1`
  if(!owned.length)return c.json({error:'项目不存在'},404)
  const quotaError=await projectCreationQuotaResponse(c);if(quotaError)return quotaError
  const characterId=b.characterId||null
  const plantedSceneId=b.plantedSceneId||null
  const expectedPayoffSceneId=b.expectedPayoffSceneId||null
  const actualPayoffSceneId=b.actualPayoffSceneId||null
  const refs=[characterId,plantedSceneId,expectedPayoffSceneId,actualPayoffSceneId].filter((v):v is string=>Boolean(v))
  if(refs.some(id=>!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)))return c.json({error:'关联记录编号不正确'},400)
  if(refs.length){
    const valid=await sqlFor(c.env)`select (select count(*) from characters where project_id=${c.req.param('id')} and id=${characterId??'00000000-0000-0000-0000-000000000000'}::uuid)::int as characters,(select count(*) from scenes where project_id=${c.req.param('id')} and id in (${plantedSceneId??'00000000-0000-0000-0000-000000000000'}::uuid,${expectedPayoffSceneId??'00000000-0000-0000-0000-000000000000'}::uuid,${actualPayoffSceneId??'00000000-0000-0000-0000-000000000000'}::uuid))::int as scenes`
    const counts=valid[0] as {characters:number;scenes:number}
    if(characterId&&counts.characters!==1)return c.json({error:'关联人物不属于当前项目'},400)
    const sceneRefs=[...new Set([plantedSceneId,expectedPayoffSceneId,actualPayoffSceneId].filter((v):v is string=>Boolean(v)))]
    if(counts.scenes!==sceneRefs.length)return c.json({error:'关联场次不属于当前项目'},400)
  }
  const status=['已埋设','待回收','已回收','已废弃'].includes(b.status??'')?b.status:'待回收'
  const rows=await sqlFor(c.env)`insert into plot_threads(project_id,title,description,character_id,planted_scene_id,expected_payoff_scene_id,actual_payoff_scene_id,status,notes) values(${c.req.param('id')},${title},${(b.description??'').slice(0,5000)},${characterId},${plantedSceneId},${expectedPayoffSceneId},${actualPayoffSceneId},${status},${(b.notes??'').slice(0,2000)}) returning id,title,description,character_id,planted_scene_id,expected_payoff_scene_id,actual_payoff_scene_id,status,notes,created_at,updated_at`
  return c.json({thread:rows[0]},201)
})

app.patch('/api/plot-threads/:id', async c => {
  const b=await c.req.json<{title?:string;description?:string;status?:string;notes?:string;characterId?:string|null;plantedSceneId?:string|null;expectedPayoffSceneId?:string|null;actualPayoffSceneId?:string|null}>()
  if(b.status!==undefined&&!['已埋设','待回收','已回收','已废弃'].includes(b.status))return c.json({error:'伏笔状态不正确'},400)
  if(b.title!==undefined&&typeof b.title!=='string')return c.json({error:'伏笔名称必须为文本'},400)
  if(b.description!==undefined&&typeof b.description!=='string')return c.json({error:'伏笔说明必须为文本'},400)
  if(b.notes!==undefined&&typeof b.notes!=='string')return c.json({error:'伏笔备注必须为文本'},400)
  const referenceValues=[b.characterId,b.plantedSceneId,b.expectedPayoffSceneId,b.actualPayoffSceneId]
  if(referenceValues.some(value=>value!==undefined&&value!==null&&typeof value!=='string'))return c.json({error:'关联记录编号必须为文本'},400)
  const title=b.title===undefined?null:b.title.trim().slice(0,200)
  if(b.title!==undefined&&!title)return c.json({error:'伏笔名称不能为空'},400)
  const current=await sqlFor(c.env)`select t.project_id from plot_threads t join projects p on p.id=t.project_id where t.id=${c.req.param('id')} and p.owner_id=${c.get('userId')} and p.deleted_at is null limit 1`
  if(!current.length)return c.json({error:'伏笔不存在'},404)
  const projectId=String((current[0] as {project_id:string}).project_id)
  const refs=[b.characterId,b.plantedSceneId,b.expectedPayoffSceneId,b.actualPayoffSceneId].filter((v):v is string=>typeof v==='string'&&v.length>0)
  if(refs.some(id=>!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)))return c.json({error:'关联记录编号不正确'},400)
  if(refs.length){
    const valid=await sqlFor(c.env)`select (select count(*) from characters where project_id=${projectId} and id=${b.characterId??'00000000-0000-0000-0000-000000000000'}::uuid)::int as characters,(select count(*) from scenes where project_id=${projectId} and id in (${b.plantedSceneId??'00000000-0000-0000-0000-000000000000'}::uuid,${b.expectedPayoffSceneId??'00000000-0000-0000-0000-000000000000'}::uuid,${b.actualPayoffSceneId??'00000000-0000-0000-0000-000000000000'}::uuid))::int as scenes`
    const counts=valid[0] as {characters:number;scenes:number}
    if(b.characterId && counts.characters!==1)return c.json({error:'关联人物不属于当前项目'},400)
    const sceneRefs=[...new Set([b.plantedSceneId,b.expectedPayoffSceneId,b.actualPayoffSceneId].filter((v):v is string=>Boolean(v)))]
    if(counts.scenes!==sceneRefs.length)return c.json({error:'关联场次不属于当前项目'},400)
  }
  const rows=await sqlFor(c.env)`update plot_threads t set title=coalesce(${title},t.title),description=coalesce(${b.description===undefined?null:b.description.slice(0,5000)},t.description),status=coalesce(${b.status??null},t.status),notes=coalesce(${b.notes===undefined?null:b.notes.slice(0,2000)},t.notes),character_id=case when ${b.characterId===undefined?false:true} then nullif(${b.characterId??''},'')::uuid else t.character_id end,planted_scene_id=case when ${b.plantedSceneId===undefined?false:true} then nullif(${b.plantedSceneId??''},'')::uuid else t.planted_scene_id end,expected_payoff_scene_id=case when ${b.expectedPayoffSceneId===undefined?false:true} then nullif(${b.expectedPayoffSceneId??''},'')::uuid else t.expected_payoff_scene_id end,actual_payoff_scene_id=case when ${b.actualPayoffSceneId===undefined?false:true} then nullif(${b.actualPayoffSceneId??''},'')::uuid else t.actual_payoff_scene_id end,updated_at=now() from projects p where t.id=${c.req.param('id')} and t.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null returning t.id,t.title,t.description,t.character_id,t.planted_scene_id,t.expected_payoff_scene_id,t.actual_payoff_scene_id,t.status,t.notes,t.updated_at`
  if(!rows.length)return c.json({error:'伏笔不存在'},404)
  return c.json({thread:rows[0]})
})
app.delete('/api/plot-threads/:id', async c => {
  const rows=await sqlFor(c.env)`delete from plot_threads t using projects p where t.id=${c.req.param('id')} and t.project_id=p.id and p.owner_id=${c.get('userId')} and p.deleted_at is null returning t.id`
  if(!rows.length)return c.json({error:'伏笔不存在'},404)
  return c.json({ok:true})
})


app.onError((err,c) => {
  if (err instanceof SyntaxError) return c.json({error:'请求内容格式不正确',code:'INVALID_JSON'},400)
  console.error('API error',err)
  return c.json({error:'服务器暂时无法处理请求',code:'INTERNAL_ERROR'},500)
})
export { app }
export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env) {
    const result = await sqlFor(env)`delete from document_revisions d where d.created_at < now() - interval '30 days' or d.id in (select id from (select d.id,row_number() over (partition by case when m.material_type='分镜头创作' then d.material_id::text else d.project_id::text end order by d.created_at desc,d.revision_number desc,d.id desc) as version_rank,case when m.material_type='分镜头创作' then 1 else 2 end as keep_limit from document_revisions d left join creative_materials m on m.id=d.material_id where d.created_at >= now() - interval '30 days') ranked where version_rank > keep_limit) returning id`
    const toolHistory = await sqlFor(env)`delete from workbench_tool_revisions where expires_at<=now() returning user_id`
    console.log('Expired / excess revisions purged:', result.length, 'workbench snapshots:', toolHistory.length)
  },
}
