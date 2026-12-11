import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const connectionString = process.env.TENANT_TEST_DATABASE_URL;

test("learning catalog school availability migration backfills active items without crossing tenants or deleting history", { skip: !connectionString }, async () => {
  if (!connectionString) return;

  const sql = postgres(connectionString, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 5,
    prepare: false,
  });
  const testSchema = "learning_catalog_availability_test";

  const orgA = "51000000-0000-4000-8000-000000000001";
  const orgB = "51000000-0000-4000-8000-000000000002";
  const schoolA1 = "52000000-0000-4000-8000-000000000001";
  const schoolA2 = "52000000-0000-4000-8000-000000000002";
  const schoolAInactive = "52000000-0000-4000-8000-000000000003";
  const schoolB1 = "52000000-0000-4000-8000-000000000004";
  const typeA = "53000000-0000-4000-8000-000000000001";
  const archivedTypeA = "53000000-0000-4000-8000-000000000002";
  const typeB = "53000000-0000-4000-8000-000000000003";
  const courseA = "54000000-0000-4000-8000-000000000001";
  const archivedCourseA = "54000000-0000-4000-8000-000000000002";
  const courseB = "54000000-0000-4000-8000-000000000003";

  try {
    await sql.unsafe(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`);
    await sql.unsafe(`CREATE SCHEMA ${testSchema}`);
    await sql.unsafe(`SET search_path TO ${testSchema}, public`);
    await sql.unsafe(`
      CREATE TABLE organizations (id uuid PRIMARY KEY);
      CREATE TABLE schools (
        id uuid NOT NULL,
        organization_id uuid NOT NULL REFERENCES organizations(id),
        is_active boolean NOT NULL DEFAULT true,
        PRIMARY KEY (id),
        UNIQUE (organization_id, id)
      );
      CREATE TABLE lesson_types (
        id uuid PRIMARY KEY,
        organization_id uuid NOT NULL REFERENCES organizations(id),
        name text NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        UNIQUE (organization_id, id)
      );
      CREATE TABLE course_templates (
        id uuid PRIMARY KEY,
        organization_id uuid NOT NULL REFERENCES organizations(id),
        name text NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        UNIQUE (organization_id, id)
      );
    `);

    await sql`INSERT INTO organizations (id) VALUES (${orgA}), (${orgB})`;
    await sql`
      INSERT INTO schools (id, organization_id, is_active) VALUES
        (${schoolA1}, ${orgA}, true),
        (${schoolA2}, ${orgA}, true),
        (${schoolAInactive}, ${orgA}, false),
        (${schoolB1}, ${orgB}, true)
    `;
    await sql`
      INSERT INTO lesson_types (id, organization_id, name, is_active) VALUES
        (${typeA}, ${orgA}, 'A active lesson', true),
        (${archivedTypeA}, ${orgA}, 'A archived lesson', false),
        (${typeB}, ${orgB}, 'B active lesson', true)
    `;
    await sql`
      INSERT INTO course_templates (id, organization_id, name, is_active) VALUES
        (${courseA}, ${orgA}, 'A active course', true),
        (${archivedCourseA}, ${orgA}, 'A archived course', false),
        (${courseB}, ${orgB}, 'B active course', true)
    `;

    const migration = await readFile(new URL("../drizzle/0021_learning_catalog_school_availability.sql", import.meta.url), "utf8");
    await sql.unsafe(migration);

    const typeRows = await sql`
      SELECT organization_id, lesson_type_id, school_id
      FROM lesson_type_school_availability
      ORDER BY organization_id, school_id
    `;
    assert.deepEqual(Array.from(typeRows), [
      { organization_id: orgA, lesson_type_id: typeA, school_id: schoolA1 },
      { organization_id: orgA, lesson_type_id: typeA, school_id: schoolA2 },
      { organization_id: orgB, lesson_type_id: typeB, school_id: schoolB1 },
    ]);

    const courseRows = await sql`
      SELECT organization_id, course_template_id, school_id
      FROM course_template_school_availability
      ORDER BY organization_id, school_id
    `;
    assert.deepEqual(Array.from(courseRows), [
      { organization_id: orgA, course_template_id: courseA, school_id: schoolA1 },
      { organization_id: orgA, course_template_id: courseA, school_id: schoolA2 },
      { organization_id: orgB, course_template_id: courseB, school_id: schoolB1 },
    ]);

    await assert.rejects(sql`
      INSERT INTO lesson_type_school_availability (organization_id, lesson_type_id, school_id)
      VALUES (${orgA}, ${typeA}, ${schoolA1})
    `);
    await assert.rejects(sql`
      INSERT INTO lesson_type_school_availability (organization_id, lesson_type_id, school_id)
      VALUES (${orgA}, ${typeB}, ${schoolA1})
    `);

    await sql`
      DELETE FROM lesson_type_school_availability
      WHERE organization_id = ${orgA} AND lesson_type_id = ${typeA} AND school_id = ${schoolA1}
    `;
    await sql`
      DELETE FROM course_template_school_availability
      WHERE organization_id = ${orgA} AND course_template_id = ${courseA} AND school_id = ${schoolA1}
    `;
    assert.equal((await sql`SELECT id FROM lesson_types WHERE id = ${typeA}`).length, 1);
    assert.equal((await sql`SELECT id FROM course_templates WHERE id = ${courseA}`).length, 1);
    assert.equal((await sql`SELECT id FROM lesson_types WHERE id = ${archivedTypeA}`).length, 1);
    assert.equal((await sql`SELECT id FROM course_templates WHERE id = ${archivedCourseA}`).length, 1);
  } finally {
    await sql.unsafe(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`);
    await sql.end({ timeout: 5 });
  }
});
