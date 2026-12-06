import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { splitSqlStatements } from '../scripts/sql-splitter.mjs'

const source = `
-- leading comment with a semicolon; this is not a statement boundary
create table example (value text default 'one; two');
/* nested comment ; /* still a comment; */ outer comment */
do $$
begin
  perform 'inside; dollar block';
  perform "quoted;identifier";
end
$$;
select E'escaped\\';still inside';
select 'doubled '' quote; still inside';
select 'plain\\';
`
const statements = splitSqlStatements(source)
assert.equal(statements.length, 5)
assert.ok(statements[0].includes("default 'one; two'"))
assert.ok(statements[1].includes('nested comment'))
assert.ok(statements[1].includes("perform 'inside; dollar block'"))
assert.ok(statements[2].startsWith("select E'escaped"))
assert.ok(statements[2].includes("still inside'"))
assert.ok(statements[3].includes("doubled '' quote; still inside"))
assert.ok(statements[4].startsWith("select 'plain\\"))
assert.throws(() => splitSqlStatements("select 'unterminated"), /Unterminated/)
assert.throws(() => splitSqlStatements('do $$ begin'), /Unterminated/)
console.log('Migration checks passed: quoted strings, nested comments, and dollar-quoted blocks are split safely.')

const projectRevisionMigration = await readFile(new URL('../db/migrations/0009_project_and_revision_limits.sql', import.meta.url), 'utf8')
const projectRevisionStatements = splitSqlStatements(projectRevisionMigration)
assert.equal(projectRevisionStatements.length, 7)
assert.ok(projectRevisionMigration.includes('project_limit BETWEEN 1 AND 6'))
assert.ok(projectRevisionMigration.includes('PARTITION BY project_id'))
assert.ok(projectRevisionMigration.includes('WHERE version_rank > 2'))
console.log('Migration checks passed: six-project ceiling and two-revision project retention migration parses.')
const referralQuotaMigration = await readFile(new URL('../db/migrations/20261206_02_referral_quota_policy.sql', import.meta.url), 'utf8')
const referralQuotaStatements = splitSqlStatements(referralQuotaMigration)
assert.ok(referralQuotaStatements.length >= 12, 'referral quota migration must include data normalization, constraints, indexes, and attribution table')
assert.ok(referralQuotaMigration.includes("case when role='admin' then 6 else least(10,3+coalesce(referral_reward_count,0)+coalesce(admin_bonus,0)) end"), 'migration must normalize admins to six and all ordinary accounts to three')
assert.ok(referralQuotaMigration.includes('project_limit between 3 and 10'), 'migration must allow the expanded ordinary-user quota range')
assert.ok(referralQuotaMigration.includes('referral_reward_count between 0 and 3'), 'migration must cap referral bonuses at three')
assert.ok(referralQuotaMigration.includes('admin_bonus between 0 and 7'), 'migration must separately cap administrator bonuses')
assert.ok(referralQuotaMigration.includes('unique references users(id)'), 'each invitee must have at most one referral attribution')
console.log('Migration checks passed: existing accounts normalize to 3/6 and referral/admin quota bonuses remain capped at 10.')

const revisionRetentionMigration = await readFile(new URL('../db/migrations/0010_revision_30_day_retention.sql', import.meta.url), 'utf8')
assert.equal(splitSqlStatements(revisionRetentionMigration).length, 3)
assert.ok(revisionRetentionMigration.includes("created_at < now() - interval '30 days'"))
assert.ok(revisionRetentionMigration.includes('PARTITION BY project_id'))
assert.ok(revisionRetentionMigration.includes('WHERE version_rank > 2'))
assert.ok(revisionRetentionMigration.includes('CREATE INDEX IF NOT EXISTS revisions_expiry_idx'))
console.log('Migration checks passed: expired and excess project revisions are purged and expiry lookup is indexed.');


const workbenchMigration = await readFile(new URL('../db/migrations/0011_workbench_tool_data.sql', import.meta.url), 'utf8')
assert.equal(splitSqlStatements(workbenchMigration).length, 2)
assert.ok(workbenchMigration.includes("tool_key IN ('production','pitch')"))
assert.ok(workbenchMigration.includes('PRIMARY KEY (user_id, tool_key)'))
assert.ok(workbenchMigration.includes('REFERENCES users(id) ON DELETE CASCADE'))
console.log('Migration checks passed: production and pitch workspaces use isolated per-user cloud records.')

const uniqueAdminAndHistoryMigration = await readFile(new URL('../db/migrations/0012_single_admin_and_workbench_revisions.sql', import.meta.url), 'utf8')
assert.equal(splitSqlStatements(uniqueAdminAndHistoryMigration).length, 3)
assert.ok(uniqueAdminAndHistoryMigration.includes("lower(email) = '2301659986@qq.com'"))
assert.ok(uniqueAdminAndHistoryMigration.includes("tool_key IN ('production','pitch')"))
assert.ok(uniqueAdminAndHistoryMigration.includes('PRIMARY KEY (user_id, tool_key)'))
assert.ok(uniqueAdminAndHistoryMigration.includes("now() + interval '30 days'"))
console.log('Migration checks passed: one fixed administrator identity and one 30-day workbench snapshot per user/tool.')

const plotThreadIndexMigration = await readFile(new URL('../db/migrations/0013_plot_threads_project_index.sql', import.meta.url), 'utf8')
assert.equal(splitSqlStatements(plotThreadIndexMigration).length, 1)
assert.ok(plotThreadIndexMigration.includes('plot_threads_project_updated_idx'))
assert.ok(plotThreadIndexMigration.includes('on plot_threads(project_id,updated_at desc)'))
console.log('Migration checks passed: plot-thread lists have a project-scoped updated-time index.')

const achievementsWorkbenchMigration = await readFile(new URL('../db/migrations/0014_achievements_workbench_tool.sql', import.meta.url), 'utf8')
assert.equal(splitSqlStatements(achievementsWorkbenchMigration).length, 2)
assert.ok(achievementsWorkbenchMigration.includes('DROP CONSTRAINT IF EXISTS workbench_tool_data_tool_key_check'))
assert.ok(achievementsWorkbenchMigration.includes("tool_key IN ('production','pitch','achievements')"))
console.log('Migration checks passed: achievement trophy records are allowed in the per-user cloud workspace.')

const professionalIdentityMigration = await readFile(new URL('../db/migrations/0015_user_professional_identity.sql', import.meta.url), 'utf8')
assert.equal(splitSqlStatements(professionalIdentityMigration).length, 1)
assert.ok(professionalIdentityMigration.includes('professional_identity'))
assert.ok(professionalIdentityMigration.includes("'在职编剧','老师','学生'"))
console.log('Migration checks passed: registration identity is constrained to the three requested profile options.')
