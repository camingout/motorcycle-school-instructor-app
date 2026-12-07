import fs from "node:fs/promises";

const [baselinePath, expectedPath] = process.argv.slice(2);
if (!baselinePath || !expectedPath) {
  throw new Error("Usage: node scripts/verify-check-constraints.mjs <introspection-snapshot> <generated-schema-snapshot>");
}

function stripOuterParentheses(input) {
  let value = input.trim();
  while (value.startsWith("(") && value.endsWith(")")) {
    let depth = 0;
    let quote = null;
    let enclosesAll = true;
    for (let i = 0; i < value.length; i += 1) {
      const char = value[i];
      if (quote) {
        if (char === quote) {
          if (value[i + 1] === quote) i += 1;
          else quote = null;
        }
      } else if (char === "'" || char === '"') {
        quote = char;
      } else if (char === "(") {
        depth += 1;
      } else if (char === ")") {
        depth -= 1;
        if (depth === 0 && i !== value.length - 1) {
          enclosesAll = false;
          break;
        }
      }
    }
    if (!enclosesAll) break;
    value = value.slice(1, -1).trim();
  }
  return value;
}

function splitTopLevel(input, keyword) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quote) {
      if (char === quote) {
        if (input[i + 1] === quote) i += 1;
        else quote = null;
      }
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
    } else if (
      depth === 0 &&
      input.slice(i, i + keyword.length) === keyword &&
      (i === 0 || !/[a-z0-9_]/i.test(input[i - 1])) &&
      (i + keyword.length === input.length || !/[a-z0-9_]/i.test(input[i + keyword.length]))
    ) {
      parts.push(input.slice(start, i).trim());
      start = i + keyword.length;
      i += keyword.length - 1;
    }
  }
  if (parts.length) parts.push(input.slice(start).trim());
  return parts;
}

function canonicalize(expression) {
  let value = expression
    .toLowerCase()
    .replace(/"([^"]+)"/g, "$1")
    .replace(/\b(?:public\.)?[a-z_][a-z0-9_]*\./g, "")
    .replace(/::\s*(?:text|numeric|integer|int4|int8|varchar|character varying)\b/g, "")
    .replace(/trim\s*\(\s*both\s+from\s+/g, "trim(")
    .replace(/=\s*any\s*\(\s*array\s*\[([^\]]*)\]\s*\)/g, "in ($1)")
    .replace(/\(\s*(\d+)\s*\)/g, "$1")
    .replace(
      /length\s*\(\s*trim\s*\(\s*name\s*\)\s*\)\s+between\s+1\s+and\s+160/g,
      "length(trim(name)) >= 1 and length(trim(name)) <= 160",
    )
    .replace(/\b([a-z_][a-z0-9_]*)\s+between\s+([^\s()]+)\s+and\s+([^\s()]+)/g, "$1 >= $2 and $1 <= $3")
    .replace(/\s+/g, " ")
    .trim();

  function parseBoolean(input) {
    const unwrapped = stripOuterParentheses(input);
    const orParts = splitTopLevel(unwrapped, "or");
    if (orParts.length) {
      return ["or", orParts.map(parseBoolean).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))];
    }
    const andParts = splitTopLevel(unwrapped, "and");
    if (andParts.length) {
      return ["and", andParts.map(parseBoolean).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))];
    }
    return ["atom", unwrapped.replace(/\s+/g, " ").trim()];
  }

  return JSON.stringify(parseBoolean(value));
}

const baseline = JSON.parse(await fs.readFile(baselinePath, "utf8"));
const expected = JSON.parse(await fs.readFile(expectedPath, "utf8"));
let verified = 0;
const mismatches = [];

for (const [tableKey, table] of Object.entries(baseline.tables ?? {})) {
  const expectedTable = expected.tables?.[tableKey];
  const baselineChecks = table.checkConstraints ?? {};
  const expectedChecks = expectedTable?.checkConstraints ?? {};

  for (const [name, check] of Object.entries(baselineChecks)) {
    const expectedCheck = expectedChecks[name];
    if (!expectedCheck) {
      mismatches.push(`${tableKey}.${name}: missing from local schema snapshot`);
      continue;
    }
    if (canonicalize(check.value) !== canonicalize(expectedCheck.value)) {
      mismatches.push(
        `${tableKey}.${name}: expressions are not equivalent\n  database: ${check.value}\n  schema:   ${expectedCheck.value}`,
      );
      continue;
    }
    // Keep the schema-authored expression only after the conservative equivalence check passes.
    check.value = expectedCheck.value;
    verified += 1;
  }

  for (const name of Object.keys(expectedChecks)) {
    if (!baselineChecks[name]) {
      mismatches.push(`${tableKey}.${name}: missing from database snapshot`);
    }
  }
}

if (mismatches.length) {
  throw new Error(`CHECK constraint verification failed:\n${mismatches.join("\n")}\nNo CHECK expressions were normalized.`);
}

await fs.writeFile(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
console.log(`Verified ${verified} CHECK constraints as equivalent; aligned only their serialized expressions with the local Drizzle schema.`);
