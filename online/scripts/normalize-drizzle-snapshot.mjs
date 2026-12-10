import fs from "node:fs/promises";
import postgres from "postgres";

const snapshotPath =
  process.argv[2] ?? "drizzle-introspection/meta/0000_snapshot.json";
const databaseUrl = process.env.NEON_DATABASE_URL_TEST;

if (!databaseUrl) {
  throw new Error("NEON_DATABASE_URL_TEST is required");
}

const sql = postgres(databaseUrl, {
  max: 1,
  prepare: false,
  idle_timeout: 5,
  connect_timeout: 10,
});

const catalogQuery = `
  SELECT
    c.conname AS constraint_name,
    c.contype AS constraint_type,
    src.relname AS table_name,
    src_ns.nspname AS table_schema,
    ARRAY(
      SELECT a.attname
      FROM unnest(c.conkey) WITH ORDINALITY AS key(attnum, ord)
      JOIN pg_attribute a
        ON a.attrelid = c.conrelid AND a.attnum = key.attnum
      ORDER BY key.ord
    ) AS columns_from,
    CASE WHEN c.contype = 'f' THEN dst.relname END AS referenced_table,
    CASE WHEN c.contype = 'f' THEN dst_ns.nspname END AS referenced_schema,
    CASE WHEN c.contype = 'f' THEN ARRAY(
      SELECT a.attname
      FROM unnest(c.confkey) WITH ORDINALITY AS key(attnum, ord)
      JOIN pg_attribute a
        ON a.attrelid = c.confrelid AND a.attnum = key.attnum
      ORDER BY key.ord
    ) END AS columns_to
  FROM pg_constraint c
  JOIN pg_class src ON src.oid = c.conrelid
  JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
  LEFT JOIN pg_class dst ON dst.oid = c.confrelid
  LEFT JOIN pg_namespace dst_ns ON dst_ns.oid = dst.relnamespace
  WHERE src_ns.nspname = 'public'
    AND c.contype IN ('f', 'u')
  ORDER BY src.relname, c.conname
`;

const indexQuery = `
  SELECT
    ns.nspname AS table_schema,
    tbl.relname AS table_name,
    idx.relname AS index_name,
    am.amname AS method,
    i.indisunique AS is_unique,
    ARRAY(
      SELECT jsonb_build_object(
        'expression', CASE WHEN key.attnum > 0 THEN attr.attname ELSE pg_get_indexdef(i.indexrelid, key.ord::integer, true) END,
        'asc', (COALESCE(opt.option, 0) & 1) = 0,
        'nulls', CASE WHEN (COALESCE(opt.option, 0) & 2) <> 0 THEN 'first' ELSE 'last' END,
        'opclass', opc.opcname,
        'opclassIsDefault', opc.opcdefault,
        'isExpression', key.attnum = 0
      )
      FROM unnest(i.indkey) WITH ORDINALITY AS key(attnum, ord)
      LEFT JOIN unnest(i.indoption) WITH ORDINALITY AS opt(option, ord) ON opt.ord = key.ord
      LEFT JOIN unnest(i.indclass) WITH ORDINALITY AS cls(opclass_oid, ord) ON cls.ord = key.ord
      LEFT JOIN pg_attribute attr ON attr.attrelid = i.indrelid AND attr.attnum = key.attnum
      LEFT JOIN pg_opclass opc ON opc.oid = cls.opclass_oid
      WHERE key.ord <= i.indnkeyatts
      ORDER BY key.ord
    ) AS columns,
    COALESCE((SELECT jsonb_object_agg(split_part(option, '=', 1), split_part(option, '=', 2)) FROM unnest(idx.reloptions) AS option), '{}'::jsonb) AS with_options
  FROM pg_index i
  JOIN pg_class tbl ON tbl.oid = i.indrelid
  JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
  JOIN pg_class idx ON idx.oid = i.indexrelid
  JOIN pg_am am ON am.oid = idx.relam
  WHERE ns.nspname = 'public'
    AND NOT i.indisprimary
    AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = i.indexrelid)
  ORDER BY tbl.relname, idx.relname
`;

try {
  const [catalog, snapshotText] = await Promise.all([
    sql.unsafe(catalogQuery),
    fs.readFile(snapshotPath, "utf8"),
  ]);

  const snapshot = JSON.parse(snapshotText);
  const constraints = new Map(
    catalog.map((row) => [
      row.table_schema + "." + row.table_name + "." + row.constraint_name,
      row,
    ]),
  );

  let foreignKeysUpdated = 0;
  let uniqueConstraintsUpdated = 0;
  let indexesUpdated = 0;
  const indexRows = await sql.unsafe(indexQuery);
  const indexes = new Map(
    indexRows.map((row) => [
      row.table_schema + "." + row.table_name + "." + row.index_name,
      row,
    ]),
  );

  for (const [snapshotTableKey, table] of Object.entries(snapshot.tables ?? {})) {
    const [schemaName, tableName] = snapshotTableKey.split(".");
    if (schemaName !== "public") continue;

    for (const [name, foreignKey] of Object.entries(table.foreignKeys ?? {})) {
      const actual = constraints.get(schemaName + "." + tableName + "." + name);
      if (!actual || actual.constraint_type !== "f") {
        throw new Error(`Could not match foreign key ${snapshotTableKey}.${name} to PostgreSQL catalog`);
      }
      foreignKey.columnsFrom = actual.columns_from;
      foreignKey.columnsTo = actual.columns_to;
      foreignKey.tableFrom = tableName;
      foreignKey.tableTo = actual.referenced_table;
      foreignKey.schemaTo = actual.referenced_schema;
      foreignKeysUpdated += 1;
    }

    for (const [name, index] of Object.entries(table.indexes ?? {})) {
      const actual = indexes.get(schemaName + "." + tableName + "." + name);
      if (!actual) {
        throw new Error(`Could not match index ${snapshotTableKey}.${name} to PostgreSQL catalog`);
      }
      index.columns = actual.columns.map(({ opclassIsDefault, ...column }) => {
        // Drizzle omits PostgreSQL's implicit default operator classes from schema snapshots.
        if (opclassIsDefault) delete column.opclass;
        return column;
      });
      index.method = actual.method;
      index.isUnique = actual.is_unique;
      index.with = actual.with_options;
      indexesUpdated += 1;
    }

    for (const [name, uniqueConstraint] of Object.entries(table.uniqueConstraints ?? {})) {
      const actual = constraints.get(schemaName + "." + tableName + "." + name);
      if (!actual || actual.constraint_type !== "u") {
        throw new Error(`Could not match unique constraint ${snapshotTableKey}.${name} to PostgreSQL catalog`);
      }
      uniqueConstraint.columns = actual.columns_from;
      uniqueConstraintsUpdated += 1;
    }
  }

  await fs.writeFile(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(
    `Normalized PostgreSQL metadata: ${foreignKeysUpdated} foreign keys, ${uniqueConstraintsUpdated} unique constraints, ${indexesUpdated} indexes.`,
  );
} finally {
  await sql.end({ timeout: 5 });
}
