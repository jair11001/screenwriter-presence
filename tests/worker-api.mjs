import assert from 'node:assert/strict'
import worker, { app } from '../worker/index.ts'
import { PROJECT_MATERIAL_TEMPLATES } from '../shared/project-material-templates.ts'
import { constantTimeEqual, passwordHash, sign, verify } from '../worker/security.ts'

const secret = 'worker-api-test-secret-with-at-least-32-characters'
const userId = '00000000-0000-4000-8000-000000000001'
const projectId = '00000000-0000-4000-8000-000000000002'
const updatedAt = '2026-12-04T01:02:03.000Z'

const securitySalt = Uint8Array.from({ length: 16 }, (_, index) => index + 1)
const firstPasswordHash = await passwordHash('correct horse battery staple', securitySalt)
const repeatedPasswordHash = await passwordHash('correct horse battery staple', securitySalt)
assert.deepEqual(firstPasswordHash, repeatedPasswordHash, 'password hashing must be deterministic for a supplied salt')
assert.notEqual((await passwordHash('different password', securitySalt)).hash, firstPasswordHash.hash,
  'different passwords must not produce the same derived hash')
assert.notEqual(firstPasswordHash.salt, '', 'password hashing must return the encoded salt')
assert.ok(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3)),
  'constant-time comparison must accept equal byte sequences')
assert.equal(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 4)), false,
  'constant-time comparison must reject different byte sequences')
assert.equal(constantTimeEqual(Uint8Array.of(1), Uint8Array.of(1, 0)), false,
  'constant-time comparison must reject different lengths')
const securityPayload = { sub: userId, email: 'writer@example.com', exp: Math.floor(Date.now() / 1000) + 60, ver: 7 }
const signedSecurityToken = await sign(securityPayload, secret)
assert.deepEqual(await verify(signedSecurityToken, secret), securityPayload,
  'signed HS256 tokens must round-trip with the exact session claims')
assert.equal(await verify(signedSecurityToken, secret + '-wrong'), null,
  'tokens signed with another secret must be rejected')
assert.equal(await verify('not-a-jwt', secret), null, 'malformed tokens must be rejected without throwing')
assert.equal(await verify(await sign({ ...securityPayload, exp: 1 }, secret), secret), null,
  'expired tokens must be rejected')
assert.equal(await verify(await sign({ sub: userId, exp: securityPayload.exp }, secret), secret), null,
  'tokens without a required email claim must be rejected')
console.log('Security primitives passed: salted PBKDF2, constant-time byte comparison and strict HS256 verification.')

const encodeBytes = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const encodeText = value => encodeBytes(new TextEncoder().encode(value))
async function makeToken() {
  const header = encodeText(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = encodeText(JSON.stringify({ sub: userId, email: 'writer@example.com', exp: Math.floor(Date.now() / 1000) + 3600 }))
  const input = `${header}.${payload}`
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input)))
  return `${input}.${encodeBytes(signature)}`
}
const token = await makeToken()
const envBase = { DATABASE_URL: 'unused-in-tests', JWT_SECRET: secret }
const authHeaders = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }

// Exercise the actual Hono Worker route and capture bound SQL parameters.
const plotQueries = []
const plotSql = async (strings, ...values) => {
  const query = strings.join('?')
  if (query.includes('select email,role,status,token_version from users')) return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
  if (query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)')) return [{project_limit:3,referral_reward_count:0,role:'user',project_count:1}]
  plotQueries.push({ query, values })
  if (query.includes('select id from projects')) return [{ id: projectId }]
  if (query.includes('select (select count(*) from characters')) return [{ characters: 1, scenes: 3 }]
  if (query.includes('insert into plot_threads')) return [{
    id: 'thread-id', title: '人物失踪的原因', description: '', character_id: null,
    planted_scene_id: null, expected_payoff_scene_id: null, actual_payoff_scene_id: null,
    status: '待回收', notes: '', created_at: updatedAt, updated_at: updatedAt,
  }]
  throw new Error(`Unexpected plot SQL: ${query}`)
}
const plotResponse = await app.request(`/api/projects/${projectId}/plot-threads`, {
  method: 'POST', headers: authHeaders,
  body: JSON.stringify({ title: '人物失踪的原因', characterId: '11111111-1111-4111-8111-111111111111', plantedSceneId: '22222222-2222-4222-8222-222222222222', expectedPayoffSceneId: '33333333-3333-4333-8333-333333333333', actualPayoffSceneId: '44444444-4444-4444-8444-444444444444' }),
}, { ...envBase, __testSql: plotSql })
assert.equal(plotResponse.status, 201)

const malformedProjectJsonResponse = await app.request(`/api/projects/${projectId}/plot-threads`, {
  method: 'POST', headers: authHeaders, body: '{',
}, { ...envBase, __testSql: async strings => {
  const query = strings.join('?')
  if (query.includes('select email,role,status,token_version from users')) {
    return [{ email: 'writer@example.com', role: 'user', status: 'active', token_version: 0 }]
  }
  throw new Error('Malformed JSON must be rejected before route SQL: ' + query)
} })
assert.equal(malformedProjectJsonResponse.status, 400, 'malformed JSON in authenticated API routes must return 400, not 500')
assert.deepEqual(await malformedProjectJsonResponse.json(), { error: '请求内容格式不正确', code: 'INVALID_JSON' },
  'all malformed JSON routes must share the same safe error response')
assert.equal(plotQueries.length, 3)
assert.deepEqual(plotQueries[0].values, [projectId, userId], 'project and owner IDs must be bound SQL parameters')
assert.deepEqual(plotQueries[1].values, [projectId, '11111111-1111-4111-8111-111111111111', projectId, '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444'], 'character and scene references must be bound parameters')
assert.deepEqual(plotQueries[2].values.slice(0, 7), [projectId, '人物失踪的原因', '', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444'], 'insert must bind all plot-thread values')
assert.ok(plotQueries.every(({ query }) => !query.includes('${c.req.param')))
console.log('Worker API test passed: plot-thread creation binds project, owner, and title values.')

// Historical records are read-only: both direct restore endpoints are removed.
const removedMaterialRestore=await app.request('/api/revisions/revision-id/restore',{method:'POST',headers:authHeaders,body:JSON.stringify({expectedUpdatedAt:updatedAt})},{...envBase,__testSql:plotSql})
assert.equal(removedMaterialRestore.status,404,'material history must not expose a restore endpoint')
const removedWorkbenchRestore=await app.request('/api/workbench-tools/pitch/restore',{method:'POST',headers:authHeaders,body:'{}'},{...envBase,__testSql:plotSql})
assert.equal(removedWorkbenchRestore.status,404,'workbench history must not expose a restore endpoint')
console.log('Worker API test passed: historical records are read-only and cannot overwrite current content.')

// Revision history is bounded by both the project-wide count and the 30-day age limit.
let revisionListQuery, revisionExpiryCleanup
const revisionListSql = async (strings, ...values) => {
  const query = strings.join('?')
  if (query.includes('select email,role,status,token_version from users')) return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
  if (query.includes('delete from document_revisions')) { revisionExpiryCleanup = { query, values }; return [] }
  if (query.includes('select r.id,r.version_label,r.revision_number')) {
    revisionListQuery = { query, values }
    return [{ id:'recent-revision', version_label:'近稿', revision_number:2, plain_text:'内容', change_note:'', created_at:updatedAt, expires_at:'2027-01-03T01:02:03.000Z' }]
  }
  throw new Error(`Unexpected revision list SQL: ${query}`)
}
const revisionListResponse = await app.request('/api/materials/material-id/revisions', {
  headers: authHeaders,
}, { ...envBase, __testSql: revisionListSql })
assert.equal(revisionListResponse.status, 200)
const revisionListBody = await revisionListResponse.json()
assert.equal(revisionListBody.retentionDays, 30)
assert.equal(revisionListBody.historyLimit, 2)
assert.equal(revisionListBody.revisions.length, 1)
assert.ok(revisionListQuery.query.includes("r.created_at >= now() - interval '30 days'"), 'history list must exclude expired versions')
assert.ok(revisionListQuery.query.includes('limit case when m.material_type'), 'storyboard history must have a one-version cap while other project materials keep their existing cap')
assert.ok(revisionListQuery.query.includes('keep.project_id=r.project_id'), 'history list must remain scoped to the owning project')
assert.ok(revisionListQuery.query.includes("keep.created_at >= now() - interval '30 days'"), 'project-wide rank must consider only unexpired revisions')
assert.ok(revisionExpiryCleanup.query.includes("interval '30 days'"), 'history listing must opportunistically purge expired versions')
console.log('Worker API test passed: revision history exposes only the newest two versions within 30 days.')

let revisionCreateQueries=[]
const revisionCreateSql=async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
  if(query.includes('select m.id,m.project_id,m.material_type,m.title,m.content_json,m.plain_text'))return [{id:'material-id',project_id:projectId,material_type:'电影剧本',title:'人物小传',content_json:{type:'doc',content:[]},plain_text:'新内容'}]
  if(query.includes('update creative_materials set revision_counter=revision_counter+1'))return [{revision_counter:3}]
  if(query.includes('insert into document_revisions'))return [{id:'new-revision',version_label:values[2],revision_number:3,plain_text:'新内容',change_note:'',created_at:updatedAt}]
  if(query.includes('delete from document_revisions')){revisionCreateQueries.push({query,values});return []}
  throw new Error('Unexpected revision create SQL: '+query)
}
const revisionCreateResponse=await app.request('/api/materials/material-id/revisions',{
  method:'POST',headers:authHeaders,body:JSON.stringify({label:'新稿',changeNote:'新增版本'}),
},{...envBase,__testSql:revisionCreateSql})
assert.equal(revisionCreateResponse.status,201,'creating a new revision must succeed')
const revisionCreateBody=await revisionCreateResponse.json()
const generatedHistoryName=revisionCreateBody.revision.version_label
assert.ok(generatedHistoryName.startsWith('第3版(') && generatedHistoryName.endsWith(')人物小传-剧本'),'material history names must include version, timestamp, material title and category')
const generatedHistoryTime=generatedHistoryName.slice('第3版('.length,generatedHistoryName.indexOf(')'))
assert.equal(generatedHistoryTime.length,16,'history timestamp must use YYYY.MM.DD-HH:MM')
assert.equal(generatedHistoryTime[4],'.')
assert.equal(generatedHistoryTime[10],'-')
assert.equal(generatedHistoryTime[13],':')
assert.equal(revisionCreateQueries.length,2,'create must expire old rows and then prune excess project history')
assert.ok(revisionCreateQueries[0].query.includes("created_at < now() - interval '30 days'"),'create must remove expired history first')
assert.ok(revisionCreateQueries[1].query.includes('id not in'),'create must delete history beyond the project-wide cap')
assert.ok(revisionCreateQueries[1].query.includes('limit 2'),'create must keep only the newest two project versions')
console.log('Worker API test passed: each new version expires old records and prunes the project to two.')


// At quota, new screenplay blocks and storyboard rows are blocked server-side, while editing existing records remains available.
const quotaPatchSql=async(strings,...values)=>{
 const query=strings.join('?')
 if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
 if(query.includes('select m.material_type,m.content_json,m.plain_text'))return [{material_type:'文学剧本',content_json:{v:2,k:'script',b:[['','已有场景']]},plain_text:'已有场景'}]
 if(query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)'))return [{project_limit:3,referral_reward_count:0,role:'user',project_count:3}]
 if(query.includes('update creative_materials m set content_json='))return [{id:'material-id',target_min_words:null,target_max_words:null,updated_at:updatedAt}]
 throw new Error('Unexpected quota patch SQL: '+query)
}
const blockedScriptScene=await app.request('/api/materials/material-id',{method:'PATCH',headers:authHeaders,body:JSON.stringify({contentJson:{v:2,k:'script',b:[['','已有场景'],['','新增场景']]},plainText:'已有场景\n新增场景'})},{...envBase,__testSql:quotaPatchSql})
assert.equal(blockedScriptScene.status,403,'accounts at quota must not add screenplay scene blocks')
assert.equal((await blockedScriptScene.json()).code,'PROJECT_LIMIT')
const blockedStoryboardShot=await app.request('/api/materials/material-id',{method:'PATCH',headers:authHeaders,body:JSON.stringify({contentJson:{v:4,k:'storyboard',l:[[{type:'scene',values:['1']},{type:'shot',values:['1','01']},{type:'shot',values:['1','02']}]]},plainText:'分镜头'})},{...envBase,__testSql:async(strings,...values)=>{
 const query=strings.join('?')
 if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
 if(query.includes('select m.material_type,m.content_json,m.plain_text'))return [{material_type:'分镜头创作',content_json:{v:4,k:'storyboard',l:[[{type:'scene',values:['1']},{type:'shot',values:['1','01']}]]},plain_text:'已有分镜头'}]
 if(query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)'))return [{project_limit:3,referral_reward_count:0,role:'user',project_count:3}]
 throw new Error('Unexpected storyboard quota SQL: '+query)
}})
assert.equal(blockedStoryboardShot.status,403,'accounts at quota must not add storyboard shot rows')
const editedExistingScript=await app.request('/api/materials/material-id',{method:'PATCH',headers:authHeaders,body:JSON.stringify({contentJson:{v:2,k:'script',b:[['','修改已有场景']]},plainText:'修改已有场景'})},{...envBase,__testSql:quotaPatchSql})
assert.equal(editedExistingScript.status,200,'accounts at quota may continue editing existing content')

const malformedTokenResponse = await app.request('/api/projects', {
  headers: { authorization: 'Bearer not.a.valid.jwt' },
}, { ...envBase, __testSql: plotSql })
assert.equal(malformedTokenResponse.status, 401, 'malformed JWTs must be rejected as unauthorized, not 500')
const malformedLoginResponse = await app.request('/api/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
}, envBase)
assert.equal(malformedLoginResponse.status, 400, 'malformed login JSON must return 400')
let loginLookupEmail
const loginSql = async (strings, ...values) => {
  const query = strings.join('?')
  if (query.includes('from users where email=')) {
    loginLookupEmail = values[0]
    return []
  }
  throw new Error(`Unexpected login SQL: ${query}`)
}
const validEmailLogin = await app.request('/api/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'writer@example.com', password: 'correct-horse-battery-staple' }),
}, { ...envBase, __testSql: loginSql })
assert.equal(validEmailLogin.status, 401, 'valid email syntax must reach credential lookup')
assert.equal(loginLookupEmail, 'writer@example.com', 'login must normalize and query a valid email')
const malformedEmailLogin = await app.request('/api/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'writer@', password: 'correct-horse-battery-staple' }),
}, { ...envBase, __testSql: loginSql })
assert.equal(malformedEmailLogin.status, 400, 'malformed email must be rejected before database lookup')
// Exercise a complete registration -> login -> authenticated-session round trip.
let authUser = null
let presenceRecorded = false
const authSql = async (strings, ...values) => {
  const query = strings.join('?')
  if (query.includes('select id from users where email')) {
    return authUser && authUser.email === values[0] ? [{ id: authUser.id }] : []
  }
  if (query.includes('select id from users where referral_code=')) return values[0]==='GOODCODE12345'?[{id:projectId}]:[]
  if (query.includes('new_user as')) {
    presenceRecorded = true
    assert.ok(query.includes('insert into user_consents'), 'registration must persist accepted policy versions atomically')
    assert.ok(query.includes('insert into user_referrals'), 'referral attribution must be stored with registration')
    assert.ok(query.includes('insert into user_presence'), 'successful registration must record its initial login activity')
    assert.ok(query.includes('referral_reward_count=least'), 'successful referrals must increment inviter rewards atomically')
    assert.ok(query.includes('admin_bonus=least'), 'referral rewards must preserve the ten-project overall cap')
    assert.ok(values.includes('2026-12-06-v1'), 'registration must bind current policy version identifiers')
    authUser = { id: userId, email: values[1], password_hash: values[2], password_salt: values[3], role: values[4], professional_identity: values[5], status:'active', project_limit:3, referral_code:'NEWCODE12345', referral_reward_count:0, token_version:0, created_at: updatedAt }
    return [{ id: authUser.id, email: authUser.email, role:authUser.role, professional_identity:authUser.professional_identity, status:authUser.status, project_limit:authUser.project_limit, referral_code:authUser.referral_code, referral_reward_count:authUser.referral_reward_count, token_version:authUser.token_version, created_at: authUser.created_at }]
  }
  if (query.includes('select id,email,password_hash,password_salt,role,professional_identity,status,project_limit,token_version,referral_code,referral_reward_count from users where email=')) {
    return authUser && authUser.email === values[0] ? [authUser] : []
  }
  if (query.includes('select email,role,status,token_version from users where id=')) return authUser?[{email:authUser.email,role:authUser.role,status:authUser.status,token_version:authUser.token_version}]:[]
  if (query.includes('update users set token_version=token_version+1')) {
    assert.ok(query.includes('insert into user_presence'), 'successful login must update last-login activity in the same database query')
    presenceRecorded = true
    if (!authUser) return []
    authUser.token_version += 1
    return [{ token_version: authUser.token_version }]
  }
  if (query.includes('select role,professional_identity,project_limit,status,referral_code,referral_reward_count from users where id=')) return authUser?[{role:authUser.role,professional_identity:authUser.professional_identity,project_limit:authUser.project_limit,status:authUser.status,referral_code:authUser.referral_code,referral_reward_count:authUser.referral_reward_count}]:[]
  if (query.includes('delete from users where id=')) { if(!authUser)return []; const deleted={id:authUser.id}; authUser=null; return [deleted] }
  throw new Error(`Unexpected auth SQL: ${query}`)
}
const authEnv = { ...envBase, JWT_SECRET: secret + '\n', __testSql: authSql }
const missingIdentityRegistration = await app.request('/api/auth/register', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({email:'missing-identity@example.com',password:'correct-horse-battery-staple'}) }, authEnv)
assert.equal(missingIdentityRegistration.status,400,'registration must require a professional identity')
const invalidIdentityRegistration = await app.request('/api/auth/register', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({email:'invalid-identity@example.com',password:'correct-horse-battery-staple',professionalIdentity:'观众'}) }, authEnv)
assert.equal(invalidIdentityRegistration.status,400,'registration must reject unsupported identity values')
const registrationWithoutConsent = await app.request('/api/auth/register', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'no-consent@example.com', password: 'correct-horse-battery-staple', professionalIdentity:'在职编剧' }),
}, authEnv)
assert.equal(registrationWithoutConsent.status,400,'registration must reject missing policy consent')
const registrationWithOldPolicy = await app.request('/api/auth/register', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'old-policy@example.com', password: 'correct-horse-battery-staple', professionalIdentity:'在职编剧', termsAccepted:true, privacyAccepted:true, termsVersion:'old', privacyVersion:'old' }),
}, authEnv)
assert.equal(registrationWithOldPolicy.status,409,'registration must reject stale policy versions')
const registrationResponse = await app.request('/api/auth/register', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'Writer@Example.com', password: 'correct-horse-battery-staple', professionalIdentity:'在职编剧', termsAccepted:true, privacyAccepted:true, termsVersion:'2026-12-06-v1', privacyVersion:'2026-12-06-v1' }),
}, authEnv)
assert.equal(registrationResponse.status, 201, 'registration must create a user and issue a token')
const registrationBody = await registrationResponse.json()
assert.ok(registrationBody.token, 'registration must return a signed token')
assert.equal(registrationBody.user.email, 'writer@example.com', 'registration must normalize email')
assert.equal(registrationBody.user.professionalIdentity, '在职编剧', 'registration must persist the selected professional identity')
const registrationSession = await app.request('/api/auth/me', {
  headers: { authorization: `Bearer ${registrationBody.token}` },
}, authEnv)
assert.equal(registrationSession.status, 200, 'registration token must pass /auth/me verification')
assert.deepEqual(await registrationSession.json(), { user: { id: userId, email: 'writer@example.com', role:'user', professionalIdentity:'在职编剧', project_limit:3, status:'active', referralCode:'NEWCODE12345', referralRewardCount:0 } })

presenceRecorded = false
const successfulLogin = await app.request('/api/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'WRITER@example.com', password: 'correct-horse-battery-staple' }),
}, authEnv)
assert.equal(successfulLogin.status, 200, 'valid credentials must return a login token')
const successfulLoginBody = await successfulLogin.json()
assert.ok(successfulLoginBody.token, 'login must return a signed token')
assert.equal(presenceRecorded, true, 'successful login must record last-login activity without a separate heartbeat request')
const loginSession = await app.request('/api/auth/me', {
  headers: { authorization: `Bearer ${successfulLoginBody.token}` },
}, authEnv)
assert.equal(loginSession.status, 200, 'login token must pass /auth/me verification')
assert.equal((await loginSession.json()).user.email, 'writer@example.com')
const kickedRegistrationSession = await app.request('/api/auth/me', {
  headers: { authorization: `Bearer ${registrationBody.token}` },
}, authEnv)
assert.equal(kickedRegistrationSession.status, 401, 'a new login must invalidate the previous device session')
const rejectedLogin = await app.request('/api/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'writer@example.com', password: 'incorrect-password' }),
}, authEnv)
assert.equal(rejectedLogin.status, 401, 'incorrect credentials must not issue a session')
assert.equal(authUser.token_version, 1, 'successful login must advance the single-session version')
const accountDeletion = await app.request('/api/auth/account', { method:'DELETE', headers:{authorization:'Bearer '+successfulLoginBody.token} }, authEnv)
assert.equal(accountDeletion.status,200,'an authenticated ordinary user can permanently delete their own account')
assert.deepEqual(await accountDeletion.json(),{ok:true,permanentlyDeleted:true})
const deletedAccountSession = await app.request('/api/auth/me',{headers:{authorization:'Bearer '+successfulLoginBody.token}},authEnv)
assert.equal(deletedAccountSession.status,401,'account deletion immediately invalidates the active session')
const reRegistrationResponse=await app.request('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'writer@example.com',password:'correct-horse-battery-staple',professionalIdentity:'在职编剧',termsAccepted:true,privacyAccepted:true,termsVersion:'2026-12-06-v1',privacyVersion:'2026-12-06-v1'})},authEnv)
assert.equal(reRegistrationResponse.status,201,'the same email must be available for registration after permanent account deletion')
assert.equal((await reRegistrationResponse.json()).user.email,'writer@example.com')
console.log('Worker auth round-trip passed: register, login, session revocation, account deletion, same-email re-registration, signed token, /auth/me, and bad-password rejection.')


authUser = null
const protectedEmailRegistration = await app.request('/api/auth/register', {
  method:'POST', headers:{'content-type':'application/json'},
  body:JSON.stringify({email:'2301659986@qq.com',password:'correct-horse-battery-staple',professionalIdentity:'老师',termsAccepted:true,privacyAccepted:true,termsVersion:'2026-12-06-v1',privacyVersion:'2026-12-06-v1'}),
}, authEnv)
assert.equal(protectedEmailRegistration.status,201)
const protectedEmailBody = await protectedEmailRegistration.json()
assert.equal(protectedEmailBody.user.role,'user','a public email address must never grant administrator privileges during registration')
const forbiddenAdminMetrics = await app.request('/api/admin/metrics', {
  headers:{authorization:'Bearer '+protectedEmailBody.token},
}, authEnv)
assert.equal(forbiddenAdminMetrics.status,403,'a normal account using the former administrator email must not access administrator APIs')

const invalidBatchResponse = await app.request(`/api/projects/${projectId}/episodes/batch`, {
  method: 'POST', headers: authHeaders, body: JSON.stringify({ count: 2, startNumber: -1 }),
}, { ...envBase, __testSql: plotSql })
assert.equal(invalidBatchResponse.status, 400, 'invalid episode numbers must be rejected before SQL')
const invalidReorderResponse = await app.request(`/api/projects/${projectId}/screenplay-scenes/reorder`, {
  method: 'POST', headers: authHeaders, body: JSON.stringify({ sceneIds: ['not-a-uuid'] }),
}, { ...envBase, __testSql: plotSql })
assert.equal(invalidReorderResponse.status, 400, 'non-UUID scene IDs must be rejected before SQL')
const blockedCors = await app.request('/api/health', {
  method: 'OPTIONS',
  headers: { origin: 'https://attacker.example', 'access-control-request-method': 'GET' },
}, { ...envBase, ALLOWED_ORIGIN: 'https://screenwriter-presence.pages.dev', __testSql: plotSql })
assert.notEqual(blockedCors.headers.get('access-control-allow-origin'), '*')
assert.notEqual(blockedCors.headers.get('access-control-allow-origin'), 'https://attacker.example')
const allowedCors = await app.request('/api/auth/login', {
  method: 'OPTIONS',
  headers: { origin: 'https://screenwriter-presence.pages.dev', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
}, { ...envBase, ALLOWED_ORIGINS: 'https://screenwriter-presence.pages.dev,https://writer.example.com', __testSql: plotSql })
assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'https://screenwriter-presence.pages.dev')
const customDomainCors = await app.request('/api/auth/login', {
  method: 'OPTIONS',
  headers: { origin: 'https://writer.example.com', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
}, { ...envBase, ALLOWED_ORIGINS: 'https://screenwriter-presence.pages.dev,https://writer.example.com', __testSql: plotSql })
assert.equal(customDomainCors.headers.get('access-control-allow-origin'), 'https://writer.example.com', 'attached custom Pages domains must pass CORS preflight')
console.log('Worker API tests passed: malformed auth, input validation, and exact multi-domain CORS.');

const referralSql=async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select id from users where email'))return []
  if(query.includes('select id from users where referral_code='))return values[0]==='GOODCODE12345'?[{id:projectId}]:[]
  if(query.includes('new_user as')){
    assert.ok(query.includes('insert into user_referrals'))
    assert.ok(query.includes('referral_reward_count=least'))
    assert.equal(values[0],'GOODCODE12345','referral code is normalized and bound to the database query')
    return [{id:userId,email:'invitee@example.com',role:'user',professional_identity:'学生',status:'active',project_limit:3,token_version:0,created_at:updatedAt,referral_code:'INVITEE123456',referral_reward_count:0}]
  }
  throw new Error('Unexpected referral SQL: '+query)
}
const invalidReferral=await app.request('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'bad-invite@example.com',password:'correct-horse-battery-staple',professionalIdentity:'学生',termsAccepted:true,privacyAccepted:true,termsVersion:'2026-12-06-v1',privacyVersion:'2026-12-06-v1',inviteCode:'NOTREAL12345'})},{...envBase,JWT_SECRET:secret,__testSql:referralSql})
assert.equal(invalidReferral.status,400,'unknown referral codes must be rejected')
const validReferral=await app.request('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'invitee@example.com',password:'correct-horse-battery-staple',professionalIdentity:'学生',termsAccepted:true,privacyAccepted:true,termsVersion:'2026-12-06-v1',privacyVersion:'2026-12-06-v1',inviteCode:'goodcode12345'})},{...envBase,JWT_SECRET:secret,__testSql:referralSql})
assert.equal(validReferral.status,201,'a valid referral code must allow registration')
assert.equal((await validReferral.json()).user.project_limit,3,'an invited user starts with three projects')
assert.ok(referralSql,'referral registration path executed')


const adminSql = async (strings, ...values) => {
  const query = strings.join('?')
  if (query.includes('select email,role,status,token_version from users')) return [{email:'2301659986@qq.com',role:'admin',status:'active',token_version:0}]
  if (query.includes('select u.id,u.email,u.role,u.professional_identity,u.status')) return [{id:userId,email:'admin@example.com',role:'admin',professional_identity:'老师',status:'active',project_limit:6,referral_reward_count:0,admin_bonus:0,referral_code:'ADMINCODE123',project_count:2,remaining_project_slots:4,workbench_bytes:2048,material_content_bytes:4096,created_at:updatedAt}]
  if (query.includes('update users set status=') && query.includes('professional_identity=coalesce')) { const limit=values[1]==null?6:Number(values[1]); return [{id:projectId,email:'writer@example.com',role:'user',professional_identity:values[5]??'学生',status:values[0]==='disabled'?'disabled':'active',project_limit:Math.max(4,limit),referral_reward_count:1,admin_bonus:Math.max(0,limit-4),token_version:1}] }
  if (query.includes('update users set status=')) return [{id:projectId,email:'writer@example.com',role:'user',professional_identity:'学生',status:'disabled',project_limit:20,token_version:1}]
  if (query.includes('pg_database_size(current_database())')) return [{total_users:12,active_users:11,total_project_quota:30,total_projects:25,active_account_projects:25,total_materials:80,total_revisions:140,recent_login_users:3,database_bytes:'104857600',account_data_bytes:'1200000',projects_table_bytes:'2048',materials_table_bytes:'4096',scenes_table_bytes:'8192',workbench_table_bytes:'1024',workbench_revisions_table_bytes:'512',material_content_bytes:'3000',scene_content_bytes:'4000',workbench_payload_bytes:'700',workbench_count:12,workbench_history_count:9,project_type_breakdown:{'电影':12,'纪录片':3},latest_project_update:updatedAt}]
  if (query.includes('insert into user_presence')) return [{user_id:userId,last_seen_at:updatedAt}]
  throw new Error('Unexpected admin SQL: '+query)
}
const adminToken=await makeToken()
const adminHeaders={authorization:'Bearer '+adminToken,'content-type':'application/json'}
const protectedAdminDeletion=await app.request('/api/auth/account',{method:'DELETE',headers:adminHeaders},{...envBase,__testSql:adminSql})
assert.equal(protectedAdminDeletion.status,403,'the fixed platform administrator account must be protected from self-service deletion')
const adminUsersResponse=await app.request('/api/admin/users',{headers:adminHeaders},{...envBase,__testSql:adminSql})
assert.equal(adminUsersResponse.status,200,'administrator can list accounts')
const adminUsersBody=await adminUsersResponse.json()
assert.equal(adminUsersBody.users[0].project_count,2)
assert.equal(adminUsersBody.users[0].professional_identity,'老师','administrator account list must expose the registered professional identity')
assert.equal(adminUsersBody.users[0].remaining_project_slots,4)
assert.equal(Number(adminUsersBody.users[0].workbench_bytes),2048)
const metricsResponse=await app.request('/api/admin/metrics',{headers:adminHeaders},{...envBase,ADMIN_STORAGE_LIMIT_BYTES:'1000000000',__testSql:adminSql})
assert.equal(metricsResponse.status,200,'administrator can read platform metrics')
const metricsBody=await metricsResponse.json()
assert.equal(metricsBody.recentLoginUsers,3)
assert.equal(metricsBody.totalUsers,12)
assert.equal(metricsBody.estimatedBytesPerUser,150000)
assert.equal(metricsBody.estimatedMaxUsers,5979)
assert.equal(metricsBody.estimatedRemainingUsers,5967)
assert.equal(metricsBody.registrationUsePercent,1)
assert.equal(metricsBody.totalProjectQuota,30)
assert.equal(metricsBody.activeAccountProjects,25)
assert.equal(metricsBody.remainingProjectSlots,5)
assert.equal(metricsBody.workbenchCount,12)
assert.equal(metricsBody.workbenchHistoryCount,9)
assert.equal(metricsBody.storageBreakdown.workbenchPayloadBytes,700)
assert.deepEqual(metricsBody.projectTypeBreakdown,{电影:12,纪录片:3})
assert.equal(metricsBody.databaseUsedBytes,104857600)
assert.equal(metricsBody.storageLimitMode,'fixed')
assert.equal(metricsBody.remainingBytes,895142400)
assert.equal(metricsBody.estimatedRemainingChars,Math.floor(895142400/24))
assert.equal(metricsBody.estimatedRemainingScripts,Math.floor(895142400/(24*30000)))
const onlineDetailsResponse=await app.request('/api/admin/metrics/online',{headers:adminHeaders},{...envBase,__testSql:async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{email:'2301659986@qq.com',role:'admin',status:'active',token_version:0}]
  if(query.includes('select u.email,u.professional_identity,u.role,p.last_seen_at as last_login_at')&&query.includes("interval '10 minutes'"))return [{email:'writer@example.com',professional_identity:'在职编剧',role:'user',last_login_at:updatedAt}]
  if(query.includes('select count(*)::int as total from user_presence'))return [{total:3}]
  throw new Error('Unexpected online detail SQL: '+query)
}})
assert.equal(onlineDetailsResponse.status,200,'administrator can read online account details')
const onlineDetailsBody=await onlineDetailsResponse.json()
assert.equal(onlineDetailsBody.section,'online')
assert.equal(onlineDetailsBody.total,3)
assert.equal(onlineDetailsBody.items[0].email,'writer@example.com')
const forbiddenDetailsResponse=await app.request('/api/admin/metrics/online',{headers:{authorization:'Bearer '+protectedEmailBody.token}},{...authEnv})
assert.equal(forbiddenDetailsResponse.status,403,'read-only metric details must remain protected by administrator authorization')
const removedHeartbeatResponse=await app.request('/api/presence/heartbeat',{method:'POST',headers:adminHeaders,body:'{}'},{...envBase,__testSql:adminSql})
assert.equal(removedHeartbeatResponse.status,404,'periodic presence heartbeat endpoint must be removed')
const noLimitResponse=await app.request('/api/admin/metrics',{headers:adminHeaders},{...envBase,__testSql:adminSql})
const noLimitMetrics=await noLimitResponse.json()
assert.equal(noLimitMetrics.storageLimitMode,'provider_default','missing storage configuration must use the documented Neon Free provider default')
assert.equal(noLimitMetrics.storageLimitBytes,1000000000)
assert.equal(noLimitMetrics.remainingBytes,895142400)
assert.equal(noLimitMetrics.estimatedMaxUsers,5979)
assert.equal(noLimitMetrics.estimatedRemainingUsers,5967)
const unlimitedResponse=await app.request('/api/admin/metrics',{headers:adminHeaders},{...envBase,ADMIN_STORAGE_LIMIT_BYTES:'unlimited',__testSql:adminSql})
const unlimitedMetrics=await unlimitedResponse.json()
assert.equal(unlimitedMetrics.storageLimitMode,'unlimited','paid plans without a hard storage cap must be represented as unlimited')
assert.equal(unlimitedMetrics.storageLimitBytes,null,'unlimited plans must not expose a fabricated numeric limit')
assert.equal(unlimitedMetrics.remainingBytes,null,'unlimited plans must not fabricate a remaining capacity number')
assert.equal(unlimitedMetrics.estimatedRemainingChars,null,'unlimited plans must not invent a finite remaining character estimate')
const invalidLimitResponse=await app.request('/api/admin/metrics',{headers:adminHeaders},{...envBase,ADMIN_STORAGE_LIMIT_BYTES:'not-a-number',__testSql:adminSql})
assert.equal((await invalidLimitResponse.json()).storageLimitMode,'provider_default','invalid capacity configuration must fall back to the documented Neon Free default')
const identityUpdateResponse=await app.request('/api/admin/users/'+projectId,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({professionalIdentity:'在职编剧'})},{...envBase,__testSql:adminSql})
assert.equal(identityUpdateResponse.status,200,'administrator can update a registered professional identity')
assert.equal((await identityUpdateResponse.json()).user.professional_identity,'在职编剧')
const adminQuotaUpdate=await app.request('/api/admin/users/'+projectId,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({projectLimit:10})},{...envBase,__testSql:adminSql})
assert.equal(adminQuotaUpdate.status,200,'administrator can increase a normal account to ten projects')
assert.equal((await adminQuotaUpdate.json()).user.project_limit,10,'administrator can set a total quota of ten including earned referral and admin bonuses')
const tooHighQuota=await app.request('/api/admin/users/'+projectId,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({projectLimit:11})},{...envBase,__testSql:adminSql})
assert.equal(tooHighQuota.status,400,'administrator cannot exceed ten projects')

const invalidIdentityUpdateResponse=await app.request('/api/admin/users/'+projectId,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({professionalIdentity:'其他'})},{...envBase,__testSql:adminSql})
assert.equal(invalidIdentityUpdateResponse.status,400,'administrator cannot set an unsupported professional identity')
const banResponse=await app.request('/api/admin/users/'+projectId,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({status:'disabled',revokeSessions:true})},{...envBase,__testSql:adminSql})
assert.equal(banResponse.status,200,'administrator can ban an account and revoke its sessions')
const nonAdminResponse=await app.request('/api/admin/users',{headers:authHeaders},{...envBase,__testSql:plotSql})
assert.equal(nonAdminResponse.status,403,'ordinary accounts cannot access administrator endpoints')
const misassignedAdminSql=async(strings,...values)=>{const query=strings.join('?');if(query.includes('select email,role,status,token_version from users'))return[{email:'intruder@example.com',role:'admin',status:'active',token_version:0}];throw new Error('Unexpected misassigned-admin SQL: '+query)}
const misassignedAdminResponse=await app.request('/api/admin/users',{headers:adminHeaders},{...envBase,__testSql:misassignedAdminSql})
assert.equal(misassignedAdminResponse.status,403,'a database admin role on any email other than the fixed account must not grant admin access')
const quotaSql=async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
  if(query.includes('with locked_user as'))return []
  if(query.includes('select id from projects'))return [{id:projectId}]
  if(query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)'))return [{project_limit:3,referral_reward_count:0,role:'user',project_count:3}]
  throw new Error('Unexpected quota SQL: '+query)
}
const quotaResponse=await app.request('/api/projects',{method:'POST',headers:authHeaders,body:JSON.stringify({title:'超额项目',projectType:'电影'})},{...envBase,__testSql:quotaSql})
assert.equal(quotaResponse.status,403,'project creation must enforce the account project quota')
assert.equal((await quotaResponse.json()).code,'PROJECT_LIMIT')
const quotaContentResponse=await app.request('/api/projects/'+projectId+'/materials',{method:'POST',headers:authHeaders,body:JSON.stringify({materialType:'文学剧本',title:'新剧本'})},{...envBase,__testSql:quotaSql})
assert.equal(quotaContentResponse.status,403,'accounts at quota must not create new screenplay materials')
const quotaContentBody=await quotaContentResponse.json()
assert.equal(quotaContentBody.code,'PROJECT_LIMIT')
assert.equal(quotaContentBody.canInvite,true,'ordinary accounts below six projects can still invite a new user')
assert.ok(quotaContentBody.error.includes('邀请好友'),'the quota message must explain the invitation path')

const sixQuotaSql=async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{email:'2301659986@qq.com',role:'admin',status:'active',token_version:0}]
  if(query.includes('with locked_user as'))return []
  if(query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)'))return [{project_limit:6,referral_reward_count:0,role:'admin',project_count:6}]
  throw new Error('Unexpected six-project quota SQL: '+query)
}
const sixQuotaResponse=await app.request('/api/projects',{method:'POST',headers:adminHeaders,body:JSON.stringify({title:'第七个项目',projectType:'电影'})},{...envBase,__testSql:sixQuotaSql})
assert.equal(sixQuotaResponse.status,403)
const sixQuotaBody=await sixQuotaResponse.json()
assert.equal(sixQuotaBody.canInvite,false,'six-project accounts must not be prompted to invite more users')
assert.ok(sixQuotaBody.error.includes('导出备份')&&sixQuotaBody.error.includes('删除一个已有项目'),'six-project accounts must be told to export and delete a project')

const kickedTokenResponse=await app.request('/api/projects',{headers:authHeaders},{...envBase,__testSql:async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{role:'user',status:'active',token_version:1}]
  throw new Error('Unexpected kicked-session SQL: '+query)
}})
assert.equal(kickedTokenResponse.status,401,'incrementing token_version must invalidate existing sessions immediately')
console.log('Admin controls passed: role-gated user list, ban, session kick and 3–10 ordinary-user quota.')

const scheduledCleanupQueries=[]
await worker.scheduled({}, {...envBase,__testSql:async(strings,...values)=>{
  scheduledCleanupQueries.push(strings.join('?'))
  return [{id:'expired-a'},{id:'excess-b'}]
}})
assert.ok(scheduledCleanupQueries[0].includes("created_at < now() - interval '30 days'"),'daily cleanup must delete expired history')
assert.ok(scheduledCleanupQueries[0].includes('partition by case when m.material_type'), 'daily cleanup must distinguish storyboard snapshots from project revisions')
assert.ok(scheduledCleanupQueries[0].includes('version_rank > keep_limit'),'daily cleanup must enforce one storyboard snapshot and two regular project revisions')
assert.ok(scheduledCleanupQueries[1].includes('workbench_tool_revisions')&&scheduledCleanupQueries[1].includes('expires_at<=now()'),'daily cleanup must purge expired workbench snapshots')
console.log('Worker Cron test passed: daily cleanup enforces both the 30-day and two-version limits.')

let workbenchWrite=null,workbenchRead=null
const workbenchSql=async(strings,...values)=>{
 const query=strings.join('?')
 if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
 if(query.includes('select payload,to_char(updated_at')){workbenchRead={query,values};return [{payload:{sheets:[{id:'sheet-1',title:'电影预算表'}]},updated_at:updatedAt}]}
 if(query.includes('select payload from workbench_tool_data'))return [{payload:{sheets:[{id:'sheet-1',rows:[{}]}]}}]
 if(query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)'))return [{project_limit:3,referral_reward_count:0,role:'user',project_count:1}]
 if(query.includes('delete from workbench_tool_revisions'))return []
 if(query.includes('select payload,revision_number,to_char(created_at'))return [{payload:{sheets:[{id:'sheet-old'}]},revision_number:2,created_at:updatedAt,expires_at:'2027-01-03T01:02:03.000Z'}]
 if(query.includes('with current as materialized'))return [{payload:{projectTitle:'已恢复'},updated_at:updatedAt}]
 if(query.includes('insert into workbench_tool_revisions'))return [{revision_number:3,created_at:updatedAt,expires_at:'2027-01-03T01:02:03.000Z'}]
 if(query.includes('insert into workbench_tool_data')){workbenchWrite={query,values};if(values.includes('2026-01-01T00:00:00.000Z'))return [];return [{payload:JSON.parse(values[2]),updated_at:updatedAt}]}
 throw new Error('Unexpected workbench SQL: '+query)
}
const wbGet=await app.request('/api/workbench-tools/production',{headers:authHeaders},{...envBase,__testSql:workbenchSql})
assert.equal(wbGet.status,200)
assert.equal((await wbGet.json()).payload.sheets[0].title,'电影预算表')
assert.deepEqual(workbenchRead.values,[userId,'production'],'workbench reads must be scoped to the authenticated user')
const wbPayload={sheets:[{id:'sheet-1',title:'电影预算表',rows:[{科目:'摄影器材',金额:12000}]}]}
const wbPut=await app.request('/api/workbench-tools/production',{method:'PUT',headers:authHeaders,body:JSON.stringify({payload:wbPayload})},{...envBase,__testSql:workbenchSql})
assert.equal(wbPut.status,200)
assert.deepEqual(JSON.parse(workbenchWrite.values[2]),wbPayload)
assert.ok(workbenchWrite.query.includes('on conflict(user_id,tool_key) do update'),'workbench saves must upsert per-user module state')
const wbConcurrent=await app.request('/api/workbench-tools/production',{method:'PUT',headers:authHeaders,body:JSON.stringify({payload:wbPayload,expectedUpdatedAt:updatedAt})},{...envBase,__testSql:workbenchSql})
assert.equal(wbConcurrent.status,200,'workbench writes with a matching updatedAt must succeed')
assert.ok(workbenchWrite.query.includes('workbench_tool_data.updated_at='),'workbench writes must compare the loaded version before replacing a snapshot')
const wbConflict=await app.request('/api/workbench-tools/production',{method:'PUT',headers:authHeaders,body:JSON.stringify({payload:{sheets:[{id:'other-version'}]},expectedUpdatedAt:'2026-01-01T00:00:00.000Z'})},{...envBase,__testSql:workbenchSql})
assert.equal(wbConflict.status,409,'stale workbench versions must be rejected without overwriting newer content')
assert.equal((await wbConflict.json()).conflict,true,'workbench conflicts must be explicit and recoverable')

const achievementRead=await app.request('/api/workbench-tools/achievements',{headers:authHeaders},{...envBase,__testSql:workbenchSql})
assert.equal(achievementRead.status,200)
const achievementPayload={records:{'golden-rooster':{edition:'第三十九届',category:'最佳导演',work:'《测试作品》',creator:'导演—影片名'}}}
const achievementWrite=await app.request('/api/workbench-tools/achievements',{method:'PUT',headers:authHeaders,body:JSON.stringify({payload:achievementPayload})},{...envBase,__testSql:workbenchSql})
assert.equal(achievementWrite.status,200)
assert.deepEqual(JSON.parse(workbenchWrite.values[2]),achievementPayload)
const wbQuotaSql=async(strings,...values)=>{
 const query=strings.join('?')
 if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
 if(query.includes('select payload from workbench_tool_data'))return [{payload:{sheets:[{id:'sheet-1',templateId:'budget',rows:[{}]}]}}]
 if(query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)'))return [{project_limit:3,referral_reward_count:0,role:'user',project_count:3}]
 throw new Error('Unexpected workbench quota SQL: '+query)
}
const blockedWorkbenchRow=await app.request('/api/workbench-tools/production',{method:'PUT',headers:authHeaders,body:JSON.stringify({payload:{sheets:[{id:'sheet-1',templateId:'budget',rows:[{},{}]}]}})},{...envBase,__testSql:wbQuotaSql})
assert.equal(blockedWorkbenchRow.status,403,'accounts at quota must not add production worksheet rows through the API')
const blockedWorkbenchSheet=await app.request('/api/workbench-tools/production',{method:'PUT',headers:authHeaders,body:JSON.stringify({payload:{sheets:[{id:'sheet-1',templateId:'budget',rows:[{}]},{id:'sheet-2',templateId:'call-sheet',rows:[{}]}]}})},{...envBase,__testSql:wbQuotaSql})
assert.equal(blockedWorkbenchSheet.status,403,'accounts at quota must not add production worksheets through the API')

const wbBad=await app.request('/api/workbench-tools/unknown',{headers:authHeaders},{...envBase,__testSql:workbenchSql})
assert.equal(wbBad.status,404,'unsupported workbench modules must be rejected')
const wbInvalid=await app.request('/api/workbench-tools/pitch',{method:'PUT',headers:authHeaders,body:JSON.stringify({payload:[]})},{...envBase,__testSql:workbenchSql})
assert.equal(wbInvalid.status,400,'workbench payload must be a JSON object')
console.log('Workbench tools passed: authenticated user-scoped read/write, upsert and payload validation.')

const clearQueries=[]
const clearSql=async(strings,...values)=>{
 const query=strings.join('?')
 if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
 if(query.includes('update creative_materials m set content_json=')){clearQueries.push({query,values});return [{id:'material-id'}]}
 if(query.includes('delete from document_revisions where material_id=')){clearQueries.push({query,values});return []}
 throw new Error('Unexpected clear-material SQL: '+query)
}
const clearResponse=await app.request('/api/materials/material-id',{method:'DELETE',headers:authHeaders},{...envBase,__testSql:clearSql})
assert.equal(clearResponse.status,200)
assert.deepEqual(await clearResponse.json(),{ok:true,cleared:true,templatePreserved:true})
assert.ok(clearQueries[0].query.includes("content_json='{}'::jsonb"))
assert.ok(clearQueries[0].query.includes("plain_text=''"))
assert.ok(!clearQueries[0].query.includes('deleted_at=now()'),'clearing a material must not soft-delete its template row')
console.log('Material clear test passed: content is emptied while template identity remains intact.')

const workbenchHistorySql=async(strings,...values)=>{
 const query=strings.join('?')
 if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
 if(query.includes('delete from workbench_tool_revisions'))return []
 if(query.includes('select payload,revision_number,to_char(created_at'))return [{payload:{projectTitle:'历史稿'},revision_number:4,created_at:updatedAt,expires_at:'2027-01-03T01:02:03.000Z'}]
 if(query.includes('with current as materialized'))return [{payload:{projectTitle:'已恢复'},updated_at:updatedAt}]
 if(query.includes('insert into workbench_tool_revisions')){assert.ok(query.includes('history_counter=history_counter+1'),'workbench version numbers must survive expiration cleanup');assert.ok(query.includes('greatest(excluded.revision_number,workbench_tool_revisions.revision_number+1)'),'workbench version numbers must remain monotonic when the active workspace row was cleared');return [{revision_number:5,created_at:updatedAt,expires_at:'2027-01-03T01:02:03.000Z'}]}
 throw new Error('Unexpected workbench history SQL: '+query)
}
const wbHistory=await app.request('/api/workbench-tools/pitch/history',{headers:authHeaders},{...envBase,__testSql:workbenchHistorySql})
assert.equal(wbHistory.status,200)
const wbHistoryBody=await wbHistory.json()
assert.equal(wbHistoryBody.historyLimit,1)
assert.equal(wbHistoryBody.revision.revision_number,4,'workbench history must expose its monotonic version number')
const wbCreateHistory=await app.request('/api/workbench-tools/pitch/history',{method:'POST',headers:authHeaders,body:'{}'},{...envBase,__testSql:workbenchHistorySql})
assert.equal(wbCreateHistory.status,201)
const wbRestoreHistory=await app.request('/api/workbench-tools/pitch/restore',{method:'POST',headers:authHeaders,body:'{}'},{...envBase,__testSql:workbenchHistorySql})
assert.equal(wbRestoreHistory.status,404)
console.log('Workbench history tests passed: one user-scoped read-only backup with a 30-day expiry.')

// New projects expose template definitions without inserting empty material rows.
// The first non-empty editor save creates the material and its body atomically.
const projectCreateQueries=[]
const projectCreateSql=async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
  projectCreateQueries.push({query,values})
  if(query.includes('with locked_user as'))return [{id:projectId,title:'按需材料项目',project_type:'电影',status:'创作中',target_words:0,created_at:updatedAt,updated_at:updatedAt}]
  throw new Error('Unexpected project create SQL: '+query)
}
const projectCreateResponse=await app.request('/api/projects',{
  method:'POST',headers:authHeaders,body:JSON.stringify({title:'按需材料项目',projectType:'电影'}),
},{...envBase,__testSql:projectCreateSql})
assert.equal(projectCreateResponse.status,201)
assert.equal(projectCreateQueries.length,1,'creating a project must execute only the project insert')
assert.ok(!projectCreateQueries.some(x=>x.query.includes('insert into creative_materials')),'creating a project must not insert empty template rows')
console.log('Lazy project template test passed: new projects do not allocate blank material records.')

const templateListQueries=[]
const templateListSql=async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
  templateListQueries.push({query,values})
  if(query.includes('select project_type from projects'))return [{project_type:'电影'}]
  if(query.includes('select m.id,m.material_type,m.title'))return []
  throw new Error('Unexpected template list SQL: '+query)
}
const templateListResponse=await app.request('/api/projects/'+projectId+'/materials',{headers:authHeaders},{...envBase,__testSql:templateListSql})
assert.equal(templateListResponse.status,200)
const templateListBody=await templateListResponse.json()
assert.deepEqual(templateListBody.materials,[])
assert.deepEqual(templateListBody.templates,PROJECT_MATERIAL_TEMPLATES.projectTypes['电影'],'Worker must expose the canonical metadata and renderer for every template')
assert.equal(templateListQueries.length,2,'template listing must read project type and existing materials only')
console.log('Lazy template catalogue test passed: available templates are virtual until the user writes content.')

let atomicMaterialInsert=null
const atomicMaterialSql=async(strings,...values)=>{
  const query=strings.join('?')
  if(query.includes('select email,role,status,token_version from users'))return [{email:'writer@example.com',role:'user',status:'active',token_version:0}]
  if(query.includes('select id from projects'))return [{id:projectId}]
  if(query.includes('select u.project_limit,u.referral_reward_count,u.role,count(p.id)'))return [{project_limit:3,referral_reward_count:0,role:'user',project_count:1}]
  if(query.includes('insert into creative_materials(project_id,material_type,title,content_json,plain_text)')){
    atomicMaterialInsert={query,values}
    return [{id:'first-written-material',material_type:'文学剧本',title:'文学剧本',content_json:{v:2,k:'script',b:[['','第一次写入']]},plain_text:'第一次写入',target_min_words:null,target_max_words:null,status:'进行中',updated_at:updatedAt}]
  }
  throw new Error('Unexpected atomic material SQL: '+query)
}
const atomicContent={v:2,k:'script',b:[['','第一次写入']]}
const atomicMaterialResponse=await app.request('/api/projects/'+projectId+'/materials',{
  method:'POST',headers:authHeaders,body:JSON.stringify({materialType:'文学剧本',title:'文学剧本',contentJson:atomicContent,plainText:'第一次写入'}),
},{...envBase,__testSql:atomicMaterialSql})
assert.equal(atomicMaterialResponse.status,201)
assert.ok(atomicMaterialInsert.query.includes('content_json')&&atomicMaterialInsert.query.includes('plain_text'))
assert.ok(atomicMaterialInsert.values.includes(JSON.stringify(atomicContent))&&atomicMaterialInsert.values.includes('第一次写入'),'the first material body must be inserted atomically with its template row')
console.log('Atomic material creation test passed: a material row is created only together with its first written content.')
