import assert from 'node:assert/strict'
import app from '../worker/index.ts'

const secret = 'worker-api-test-secret-with-at-least-32-characters'
const userId = '00000000-0000-4000-8000-000000000001'
const projectId = '00000000-0000-4000-8000-000000000002'
const updatedAt = '2026-12-04T01:02:03.000Z'

const encodeBytes = bytes => btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_')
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
  plotQueries.push({ query, values })
  if (query.includes('select id from projects')) return [{ id: projectId }]
  if (query.includes('insert into plot_threads')) return [{
    id: 'thread-id', title: '人物失踪的原因', description: '', character_id: null,
    planted_scene_id: null, expected_payoff_scene_id: null, actual_payoff_scene_id: null,
    status: '待回收', notes: '', created_at: updatedAt, updated_at: updatedAt,
  }]
  throw new Error(`Unexpected plot SQL: ${query}`)
}
const plotResponse = await app.request(`/api/projects/${projectId}/plot-threads`, {
  method: 'POST', headers: authHeaders,
  body: JSON.stringify({ title: '人物失踪的原因' }),
}, { ...envBase, __testSql: plotSql })
assert.equal(plotResponse.status, 201)
assert.equal(plotQueries.length, 2)
assert.deepEqual(plotQueries[0].values, [projectId, userId], 'project and owner IDs must be bound SQL parameters')
assert.equal(plotQueries[1].values[0], projectId, 'insert must bind the project ID')
assert.equal(plotQueries[1].values[1], '人物失踪的原因', 'insert must bind the title')
assert.ok(plotQueries.every(({ query }) => !query.includes('${c.req.param')))
console.log('Worker API test passed: plot-thread creation binds project, owner, and title values.')

// Exercise the atomic restore route: snapshot and update must share one SQL statement.
let restoreQuery
const restoreSql = async (strings, ...values) => {
  const query = strings.join('?')
  if (query.includes('with target_revision as')) {
    restoreQuery = { query, values }
    return [{
      id: 'material-id', material_type: '文学剧本', title: '测试材料',
      content_json: { type: 'doc', content: [] }, plain_text: '历史版本内容',
      target_min_words: null, target_max_words: null, status: '进行中', updated_at: '2026-12-04T01:03:00.000Z',
    }]
  }
  if (query.includes('select version_label from document_revisions')) return [{ version_label: '第一稿' }]
  throw new Error(`Unexpected restore SQL: ${query}`)
}
const restoreResponse = await app.request('/api/revisions/revision-id/restore', {
  method: 'POST', headers: authHeaders, body: JSON.stringify({ expectedUpdatedAt: updatedAt }),
}, { ...envBase, __testSql: restoreSql })
assert.equal(restoreResponse.status, 200)
const restoreBody = await restoreResponse.json()
assert.equal(restoreBody.snapshotCreated, true)
assert.equal(restoreBody.restoredFrom, '第一稿')
assert.ok(restoreQuery.query.includes('恢复前自动快照'))
assert.ok(restoreQuery.query.includes('for update of m'))
assert.ok(restoreQuery.query.includes('updated_at=?::timestamptz'))
assert.ok(restoreQuery.values.includes(updatedAt), 'restore must bind the expected current updated_at')
assert.ok(restoreQuery.query.includes('insert into document_revisions'))
assert.ok(restoreQuery.query.includes('update creative_materials'))
console.log('Worker API test passed: restore snapshots current content and enforces optimistic concurrency.')

const missingTokenResponse = await app.request('/api/revisions/revision-id/restore', {
  method: 'POST', headers: authHeaders, body: JSON.stringify({}),
}, { ...envBase, __testSql: restoreSql })
assert.equal(missingTokenResponse.status, 400)
console.log('Worker API test passed: restore rejects requests without a current-version token.')
