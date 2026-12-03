import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRolesSql, dumpRoles } from './dump-roles.mjs'

test('finds every role a dump grants to', () => {
  const sql = [
    'GRANT ALL ON TABLE "public"."tags" TO "anon";',
    'GRANT SELECT ON TABLE "public"."tags" TO "export_reader";',
    'GRANT ALL ON FUNCTION "public"."f"() TO "authenticated", "service_role";',
    'REVOKE ALL ON FUNCTION "public"."g"() FROM PUBLIC;',
    'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT ON TABLES TO "export_reader";',
    '-- GRANT nothing TO "comment_role" inside a comment line is ignored',
    'create table x (a int); -- to "nobody"',
  ].join('\n')
  assert.deepEqual(dumpRoles(sql), ['anon', 'authenticated', 'export_reader', 'postgres', 'service_role'])
})

test('creates only missing roles, quoted', () => {
  const out = createRolesSql(['export_reader'])
  assert.match(out, /if not exists \(select 1 from pg_roles where rolname = 'export_reader'\) then create role "export_reader" nologin/)
})
