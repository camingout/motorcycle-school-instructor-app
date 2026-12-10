import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const connectionString = process.env.TENANT_TEST_DATABASE_URL;
const testSchema = "lesson_sync_concurrency_test";

test("PostgreSQL queue claims are exclusive and stale workers cannot overwrite re-enqueued work", { skip: !connectionString }, async () => {
  if (!connectionString) return;
  const sql = postgres(connectionString, { max: 4, connect_timeout: 10, idle_timeout: 5, prepare: false });

  try {
    await sql.unsafe(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`);
    await sql.unsafe(`CREATE SCHEMA ${testSchema}`);
    await sql.unsafe(`
      CREATE TABLE ${testSchema}.lesson_calendar_sync (
        id uuid PRIMARY KEY,
        desired_action text NOT NULL,
        sync_status text NOT NULL,
        attempt_count integer NOT NULL DEFAULT 0,
        next_attempt_at timestamptz,
        updated_at timestamptz NOT NULL
      )
    `);

    const id = "50000000-0000-4000-8000-000000000001";
    const initialUpdatedAt = new Date("2026-12-07T16:00:00.000Z");
    const claimAt = new Date("2026-12-07T16:01:00.000Z");
    const leaseUntil = new Date("2026-12-07T16:03:00.000Z");
    await sql`
      INSERT INTO ${sql(testSchema)}.lesson_calendar_sync
        (id, desired_action, sync_status, attempt_count, next_attempt_at, updated_at)
      VALUES (${id}, 'upsert', 'pending', 0, ${initialUpdatedAt}, ${initialUpdatedAt})
    `;

    const claim = () => sql`
      UPDATE ${sql(testSchema)}.lesson_calendar_sync
      SET attempt_count = attempt_count + 1,
          next_attempt_at = ${leaseUntil},
          updated_at = ${claimAt}
      WHERE id = ${id}
        AND sync_status = 'pending'
        AND updated_at = ${initialUpdatedAt}
        AND (next_attempt_at IS NULL OR next_attempt_at <= ${claimAt})
      RETURNING id, attempt_count
    `;
    const [firstClaim, secondClaim] = await Promise.all([claim(), claim()]);
    assert.equal(firstClaim.length + secondClaim.length, 1, "only one worker may claim a queue row");
    const claimed = firstClaim[0] ?? secondClaim[0];
    assert.equal(claimed.attempt_count, 1);

    // A new lesson edit arrives while the provider request is in flight.
    const requeuedAt = new Date("2026-12-07T16:01:30.000Z");
    await sql`
      UPDATE ${sql(testSchema)}.lesson_calendar_sync
      SET desired_action = 'delete',
          sync_status = 'pending',
          attempt_count = 0,
          next_attempt_at = ${requeuedAt},
          updated_at = ${requeuedAt}
      WHERE id = ${id}
    `;

    const staleCompletion = await sql`
      UPDATE ${sql(testSchema)}.lesson_calendar_sync
      SET sync_status = 'synced', next_attempt_at = NULL
      WHERE id = ${id}
        AND sync_status = 'pending'
        AND attempt_count = ${claimed.attempt_count}
        AND updated_at = ${claimAt}
        AND next_attempt_at = ${leaseUntil}
      RETURNING id
    `;
    assert.equal(staleCompletion.length, 0, "an old worker must not complete a newer queue state");

    const staleRetryDelay = await sql`
      UPDATE ${sql(testSchema)}.lesson_calendar_sync
      SET next_attempt_at = ${leaseUntil}, updated_at = ${claimAt}
      WHERE id = ${id}
        AND sync_status = 'pending'
        AND updated_at = ${initialUpdatedAt}
      RETURNING id
    `;
    assert.equal(staleRetryDelay.length, 0, "a stale connection failure must not delay a newly enqueued item");

    const [current] = await sql`
      SELECT desired_action, sync_status, attempt_count, next_attempt_at, updated_at
      FROM ${sql(testSchema)}.lesson_calendar_sync
      WHERE id = ${id}
    `;
    assert.equal(current.desired_action, "delete");
    assert.equal(current.sync_status, "pending");
    assert.equal(current.attempt_count, 0);
    assert.equal(current.updated_at.toISOString(), requeuedAt.toISOString());
  } finally {
    await sql.unsafe(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`);
    await sql.end({ timeout: 5 });
  }
});
