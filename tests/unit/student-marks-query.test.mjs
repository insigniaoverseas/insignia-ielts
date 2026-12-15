// Home's answer-marks read must reach marks through the student's own attempts.
//   npm run test:unit
//
// On 2026-12-15 Home broke for every student: `answer_marks` was read with
// `attempts!inner(student_id)`, PostgREST put a LIMIT inside the joined
// subquery, and Postgres scanned every student's marks running the RLS check
// on each row — 10 s against the 8 s statement timeout. These tests run the
// SQL PostgREST builds for both shapes, as a student, under RLS.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { migratedDatabase } from "../db/setup.mjs";

const BRANCH = "00000000-0000-0000-0000-0000000000b1";
const ADMIN = "00000000-0000-0000-0000-0000000000a1";
const TEST = "00000000-0000-0000-0000-0000000007a1";
const STUDENT = "00000000-0000-0000-0000-00000000000a";
const OWN_ATTEMPTS = 3;
const QUESTIONS = 40;

/** What PostgREST builds for `attempts.select("*, attempt_scores(*), answer_marks(question_type, is_correct)")`. */
const EMBEDDED = `
  select a.id, row_to_json(s1.*)::jsonb as attempt_scores, coalesce(m1.agg, '[]') as answer_marks
  from public.attempts a
  left join lateral (select s.* from public.attempt_scores s where s.attempt_id = a.id limit $2 offset $3) s1 on true
  left join lateral (
    select json_agg(m)::jsonb as agg from (
      select mm.question_type, mm.is_correct from public.answer_marks mm where mm.attempt_id = a.id limit $2 offset $3
    ) m
  ) m1 on true
  where a.student_id = $1
  order by a.started_at desc`;

/** What PostgREST built for `answer_marks.select("…, attempts!inner(student_id)").eq("attempts.student_id", id)` — the shape that timed out. */
const INNER_JOIN = `
  select m.attempt_id, m.question_type, m.is_correct, row_to_json(a1.*)::jsonb as attempts
  from public.answer_marks m
  inner join lateral (
    select a.student_id from public.attempts a
    where a.student_id = $1 and a.id = m.attempt_id
    limit $2 offset $3
  ) a1 on true`;

let db;

before(async () => {
  db = await migratedDatabase();
  // Bulk seed with triggers off: one student we read as, and 30 others whose
  // marks fill the table the way a busy branch does.
  await db.exec(`
    set session_replication_role = replica;
    insert into public.branches (id, name) values ('${BRANCH}', 'Main');
    insert into auth.users (id, email) values ('${ADMIN}', 'admin@x.in'), ('${STUDENT}', 'student@x.in');
    insert into public.users (id, email, name, role_id, branch_id)
      select '${ADMIN}', 'admin@x.in', 'Admin', r.id, '${BRANCH}' from public.roles r where r.key = 'admin';
    insert into public.users (id, email, name, role_id, branch_id)
      select '${STUDENT}', 'student@x.in', 'Student', r.id, '${BRANCH}' from public.roles r where r.key = 'student';
    insert into public.tests (id, title, skill, variant, difficulty, kind, duration_seconds, total_questions, section_count, status, r2_content_key, r2_key_key, created_by, published_at)
      values ('${TEST}', 'Practice', 'reading', 'academic', 'medium', 'practice', 3600, ${QUESTIONS}, 3, 'published', 'c', 'k', '${ADMIN}', now());
    insert into auth.users (id, email) select gen_random_uuid(), 'other' || g || '@x.in' from generate_series(1, 30) g;
    insert into public.users (id, email, name, role_id, branch_id)
      select u.id, u.email, u.email, (select id from public.roles where key = 'student'), '${BRANCH}' from auth.users u where u.email like 'other%';
    insert into public.attempts (student_id, test_id, kind, status, content_version, started_at, expires_at, submitted_at)
      select u.id, '${TEST}', 'practice', 'submitted', 1, now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour'
      from public.users u cross join generate_series(1, 4) where u.email like 'other%';
    insert into public.attempts (student_id, test_id, kind, status, content_version, started_at, expires_at, submitted_at)
      select '${STUDENT}', '${TEST}', 'practice', 'submitted', 1, now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour'
      from generate_series(1, ${OWN_ATTEMPTS});
    insert into public.answer_marks (attempt_id, q_number, section_no, question_type, is_correct, marks_awarded)
      select a.id, q, 1, 'form_completion', q % 2 = 0, 1 from public.attempts a cross join generate_series(1, ${QUESTIONS}) q;
    set session_replication_role = origin;
    analyze;
  `);
});
after(() => db.close());

/** Runs `sql` as the student, under RLS, with PostgREST's bound parameters (no limit, offset 0). */
async function asStudent(sql, params = [STUDENT, null, 0]) {
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: STUDENT, role: "authenticated" })]);
    await db.exec("set local role authenticated");
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("rollback");
  }
}
const plan = async (sql) => (await asStudent(`explain (costs off) ${sql}`)).map((row) => row["QUERY PLAN"]).join("\n");

describe("student answer marks (Home, Progress)", () => {
  test("the embedded read returns exactly the student's own marks", async () => {
    const rows = await asStudent(EMBEDDED);
    assert.equal(rows.length, OWN_ATTEMPTS);
    assert.equal(rows.flatMap((row) => row.answer_marks).length, OWN_ATTEMPTS * QUESTIONS);
  });

  test("the embedded read never scans the whole marks table", async () => {
    const text = await plan(EMBEDDED);
    assert.doesNotMatch(text, /Seq Scan on answer_marks/, text);
    assert.match(text, /answer_marks_pkey/, text);
  });

  test("the old inner-join shape does scan the whole table — why it must not come back", async () => {
    const text = await plan(INNER_JOIN);
    assert.match(text, /Seq Scan on answer_marks/, text);
  });

  test("lib/queries/student.ts reads marks embedded under attempts", () => {
    const source = readFileSync(new URL("../../src/lib/queries/student.ts", import.meta.url), "utf8");
    assert.match(source, /attempt_scores\(\*\), answer_marks\(question_type, is_correct\)/);
    assert.doesNotMatch(source, /from\("answer_marks"\)[\s\S]{0,200}attempts!inner/);
  });
});
