import postgres from "postgres";

const connectionString = process.env.NEON_DATABASE_URL_TEST;

if (!connectionString) {
  console.log("SKIP: NEON_DATABASE_URL_TEST is not configured.");
  process.exit(0);
}

const sql = postgres(connectionString, {
  max: 1,
  connect_timeout: 10,
  idle_timeout: 5,
  prepare: false,
  ssl: "require",
});

try {
  const rows = await sql`select 1 as connectivity_check, current_database() as database_name, current_setting('server_version_num') as server_version_num`;
  if (rows.length !== 1 || Number(rows[0].connectivity_check) !== 1) {
    throw new Error("Unexpected database connectivity response");
  }

  const version = Number(rows[0].server_version_num);
  if (!Number.isFinite(version) || version < 170000) {
    throw new Error("Test database must be PostgreSQL 17 or newer");
  }

  console.log("PASS: test Neon database connection and read-only query succeeded.");
} catch {
  console.error("FAIL: test Neon database connection or read-only query failed. Connection details were intentionally not printed.");
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
