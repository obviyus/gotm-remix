// Read-only copy of the Turso database into a local SQLite file for perf/E2E runs.
// Usage: bun scripts/perf/clone-db.ts <out.db>
import { createClient } from "@libsql/client";

const out = process.argv[2];
if (!out) throw new Error("usage: bun scripts/perf/clone-db.ts <out.db>");

const source = createClient({
	url: process.env.TURSO_DATABASE_URL ?? "",
	authToken: process.env.TURSO_AUTH_TOKEN,
});
const target = createClient({ url: `file:${out}` });

const schema = await source.execute(
	"SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_litestream%' AND name NOT LIKE 'libsql_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END",
);
const tables: string[] = [];
for (const row of schema.rows) {
	await target.execute(String(row.sql));
	if (row.type === "table") tables.push(String(row.name));
}
let total = 0;
for (const table of tables) {
	const rows = await source.execute(`SELECT * FROM "${table}"`);
	if (rows.rows.length === 0) continue;
	const cols = rows.columns.map((c) => `"${c}"`).join(", ");
	const params = rows.columns.map(() => "?").join(", ");
	await target.batch(
		rows.rows.map((row) => ({
			sql: `INSERT INTO "${table}" (${cols}) VALUES (${params})`,
			args: rows.columns.map((c) => row[c] ?? null),
		})),
		"write",
	);
	total += rows.rows.length;
	console.log(`${table}: ${rows.rows.length}`);
}
console.log(`copied ${total} rows from ${tables.length} tables`);
