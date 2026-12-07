import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/lib/db/schema.ts";
import {
  findActiveOrganizationMembership,
  listAvailableOrganizationsForUser,
} from "../src/lib/organization-repository.ts";

const connectionString = process.env.TENANT_TEST_DATABASE_URL;

test("organization repository enforces real PostgreSQL tenant isolation", { skip: !connectionString }, async () => {
  if (!connectionString) return;

  const sql = postgres(connectionString, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 5,
    prepare: false,
  });
  const testSchema = "tenant_isolation_test";

  try {
    await sql.unsafe(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`);
    await sql.unsafe(`CREATE SCHEMA ${testSchema}`);
    await sql.unsafe(`SET search_path TO ${testSchema}, public`);

    await sql.unsafe(`
      CREATE TABLE organizations (
        id uuid PRIMARY KEY,
        name text NOT NULL,
        organization_type text NOT NULL,
        deleted_at timestamptz
      );
      CREATE TABLE organization_members (
        id uuid PRIMARY KEY,
        organization_id uuid NOT NULL,
        user_id uuid NOT NULL,
        role text NOT NULL,
        status text NOT NULL
      );
      CREATE TABLE instructors (
        id uuid PRIMARY KEY,
        organization_id uuid NOT NULL,
        user_id uuid,
        is_active boolean NOT NULL
      );
    `);

    const userA = "10000000-0000-4000-8000-000000000001";
    const userB = "10000000-0000-4000-8000-000000000002";
    const orgA = "20000000-0000-4000-8000-000000000001";
    const orgB = "20000000-0000-4000-8000-000000000002";
    const sharedOrg = "20000000-0000-4000-8000-000000000003";
    const deletedOrg = "20000000-0000-4000-8000-000000000004";
    const suspendedOrg = "20000000-0000-4000-8000-000000000005";

    await sql`
      INSERT INTO organizations (id, name, organization_type) VALUES
        (${orgA}, 'School A', 'school'),
        (${orgB}, 'School B', 'school'),
        (${sharedOrg}, 'Shared School', 'school')
    `;
    await sql`
      INSERT INTO organizations (id, name, organization_type, deleted_at) VALUES
        (${deletedOrg}, 'Deleted School', 'school', now()),
        (${suspendedOrg}, 'Suspended School', 'school', null)
    `;
    await sql`
      INSERT INTO organization_members (id, organization_id, user_id, role, status) VALUES
        ('30000000-0000-4000-8000-000000000001', ${orgA}, ${userA}, 'owner', 'active'),
        ('30000000-0000-4000-8000-000000000002', ${orgB}, ${userB}, 'admin', 'active'),
        ('30000000-0000-4000-8000-000000000003', ${sharedOrg}, ${userA}, 'instructor', 'active'),
        ('30000000-0000-4000-8000-000000000004', ${deletedOrg}, ${userA}, 'admin', 'active'),
        ('30000000-0000-4000-8000-000000000005', ${suspendedOrg}, ${userA}, 'instructor', 'suspended')
    `;
    await sql`
      INSERT INTO instructors (id, organization_id, user_id, is_active) VALUES
        ('40000000-0000-4000-8000-000000000001', ${orgA}, ${userA}, true),
        ('40000000-0000-4000-8000-000000000002', ${orgB}, ${userB}, true)
    `;

    const db = drizzle(sql, { schema });
    const userAOrganizations = await listAvailableOrganizationsForUser(db, userA);
    assert.deepEqual(
      userAOrganizations.map((item) => item.organizationId).sort(),
      [orgA, sharedOrg].sort(),
    );
    const schoolA = userAOrganizations.find((item) => item.organizationId === orgA);
    assert.equal(schoolA?.organizationName, "School A");
    assert.equal(schoolA?.role, "owner");
    assert.equal(schoolA?.instructorId, "40000000-0000-4000-8000-000000000001");

    const userBOrganizations = await listAvailableOrganizationsForUser(db, userB);
    assert.deepEqual(userBOrganizations.map((item) => item.organizationId), [orgB]);
    assert.equal(userAOrganizations.some((item) => item.organizationId === orgB), false);
    assert.equal(userAOrganizations.some((item) => item.organizationId === sharedOrg), true);

    assert.equal(await findActiveOrganizationMembership(db, userA, orgB), null);
    assert.equal(await findActiveOrganizationMembership(db, userA, deletedOrg), null);
    assert.equal((await findActiveOrganizationMembership(db, userA, orgA))?.organizationId, orgA);
    assert.equal((await findActiveOrganizationMembership(db, userA, sharedOrg))?.organizationId, sharedOrg);
  } finally {
    await sql.unsafe(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`);
    await sql.end({ timeout: 5 });
  }
});
