#!/usr/bin/env node
// Safety check for Supabase migrations, used by CI before anything touches the live database.
//
//   node scripts/check-migrations.mjs --base origin/main   # check what a branch changes in supabase/migrations
//   node scripts/check-migrations.mjs file1.sql file2.sql  # check specific files
//
// Only additive changes pass (new tables, columns, indexes, authenticated-only policies and grants).
// Anything that can lose data, change existing data, or open data to anonymous users fails, and
// must be reviewed and applied by the repository owner instead.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const FORBIDDEN = [
  [/\bDROP\b/, "DROP (removes a table, column, policy, ...)"],
  [/\bRENAME\b/, "RENAME (breaks code that uses the old name)"],
  [/\bTRUNCATE\b/, "TRUNCATE (deletes all rows)"],
  [/\bDELETE\s+FROM\b/, "DELETE FROM (deletes rows)"],
  [/\bUPDATE\s+[\w."]+\s+SET\b/, "UPDATE ... SET (changes existing data)"],
  [/\bALTER\s+COLUMN\b/, "ALTER COLUMN (changes an existing column)"],
  [/\bALTER\s+POLICY\b/, "ALTER POLICY (changes who can see data)"],
  [/\bREVOKE\b/, "REVOKE (changes permissions)"],
  [/\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/, "DISABLE ROW LEVEL SECURITY"],
  [/\bTO\s+(ANON|PUBLIC)\b/, "grant or policy for anon/public (opens data to people who are not logged in)"],
  [/\bOR\s+REPLACE\b/, "CREATE OR REPLACE (changes an existing function or view)"],
  [/\bEXECUTE\b/, "EXECUTE (dynamic SQL cannot be checked)"],
  [/\bSECURITY\s+DEFINER\b/, "SECURITY DEFINER (runs with elevated rights)"],
];

function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
}

export function problemsIn(sql) {
  const code = stripComments(sql).toUpperCase();
  return FORBIDDEN.filter(([re]) => re.test(code)).map(([, why]) => why);
}

const args = process.argv.slice(2);
const errors = [];
let files = [];

const baseIdx = args.indexOf("--base");
if (baseIdx !== -1) {
  const base = args[baseIdx + 1];
  const out = execFileSync("git", ["diff", "--name-status", `${base}...HEAD`, "--", "supabase/migrations"], {
    encoding: "utf8",
  });
  for (const line of out.split("\n").filter(Boolean)) {
    const [status, ...paths] = line.split("\t");
    const path = paths[paths.length - 1];
    if (status === "A") files.push(path);
    else errors.push(`${path}: existing migration was changed (${status}). Never edit or delete a migration; add a new one.`);
  }
} else {
  files = args;
}

for (const f of files.filter((f) => f.endsWith(".sql"))) {
  for (const why of problemsIn(readFileSync(f, "utf8"))) errors.push(`${f}: ${why}`);
}

if (errors.length) {
  console.error("Migration safety check FAILED. These changes need the repository owner:\n");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log(files.length ? `Migration safety check passed (${files.length} file(s)).` : "No new migrations.");
