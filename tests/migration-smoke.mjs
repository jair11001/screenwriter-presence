import assert from 'node:assert/strict'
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
