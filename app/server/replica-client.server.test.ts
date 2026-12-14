import { describe, expect, test } from "bun:test";
import type { Client, InStatement, ResultSet, Transaction } from "@libsql/client";
import { createRoutedClient, isReadOnlySql } from "./replica-client.server";

const result = (tag: string) => ({ rows: [{ tag }] }) as unknown as ResultSet;

function fakeClient(
	name: string,
	calls: string[],
	opts: { failReads?: boolean; failSync?: boolean } = {},
) {
	const sqlOf = (stmt: InStatement) => (typeof stmt === "string" ? stmt : stmt.sql);
	return {
		async execute(stmt: InStatement) {
			calls.push(`${name}.execute ${sqlOf(stmt)}`);
			if (opts.failReads) throw new Error("replica broken");
			return result(name);
		},
		async batch(stmts: InStatement[], mode?: string) {
			calls.push(`${name}.batch ${mode} ${stmts.length}`);
			if (opts.failReads) throw new Error("replica broken");
			return stmts.map(() => result(name));
		},
		async transaction() {
			calls.push(`${name}.transaction`);
			return {
				async execute(stmt: InStatement) {
					calls.push(`${name}.tx.execute ${sqlOf(stmt)}`);
					return result(name);
				},
				async commit() {
					calls.push(`${name}.tx.commit`);
				},
				close() {},
				closed: false,
			} as unknown as Transaction;
		},
		async sync() {
			calls.push(`${name}.sync`);
			if (opts.failSync) throw new Error("sync failed");
			return { frame_no: 1, frames_synced: 1 };
		},
	} as unknown as Client;
}

const quiet = { error() {} };

describe("isReadOnlySql", () => {
	test("classifies statements", () => {
		expect(isReadOnlySql("SELECT * FROM months")).toBe(true);
		expect(isReadOnlySql("  with x as (select 1) select * from x")).toBe(true);
		expect(isReadOnlySql("WITH x AS (SELECT 1) INSERT INTO t SELECT * FROM x")).toBe(false);
		expect(isReadOnlySql("INSERT INTO votes VALUES (1)")).toBe(false);
		expect(isReadOnlySql("UPDATE months SET status_id = 2")).toBe(false);
		expect(isReadOnlySql("PRAGMA table_info(months)")).toBe(false);
	});
});

describe("createRoutedClient", () => {
	test("reads go to the replica only", async () => {
		const calls: string[] = [];
		const db = createRoutedClient(
			fakeClient("primary", calls),
			fakeClient("replica", calls),
			quiet,
		);
		const rs = await db.execute({ sql: "SELECT 1", args: [] });
		expect(rs.rows[0]?.tag).toBe("replica");
		await db.execute("SELECT ?", [1]);
		await db.batch(["SELECT 1", "SELECT 2"], "read");
		expect(calls).toEqual([
			"replica.execute SELECT 1",
			"replica.execute SELECT ?",
			"replica.batch read 2",
		]);
	});

	test("writes go to the primary, then the replica syncs before returning", async () => {
		const calls: string[] = [];
		const db = createRoutedClient(
			fakeClient("primary", calls),
			fakeClient("replica", calls),
			quiet,
		);
		await db.execute({ sql: "INSERT INTO t VALUES (?)", args: [1] });
		await db.batch(["DELETE FROM t", "INSERT INTO t VALUES (2)"], "write");
		expect(calls).toEqual([
			"primary.execute INSERT INTO t VALUES (?)",
			"replica.sync",
			"primary.batch write 2",
			"replica.sync",
		]);
	});

	test("transactions run on the primary and sync after commit", async () => {
		const calls: string[] = [];
		const db = createRoutedClient(
			fakeClient("primary", calls),
			fakeClient("replica", calls),
			quiet,
		);
		const tx = await db.transaction("write");
		await tx.execute({ sql: "SELECT 1", args: [] });
		await tx.execute({ sql: "UPDATE t SET a = 1", args: [] });
		await tx.commit();
		expect(calls).toEqual([
			"primary.transaction",
			"primary.tx.execute SELECT 1",
			"primary.tx.execute UPDATE t SET a = 1",
			"primary.tx.commit",
			"replica.sync",
		]);
	});

	test("a broken replica falls back to the primary for reads", async () => {
		const calls: string[] = [];
		const db = createRoutedClient(
			fakeClient("primary", calls),
			fakeClient("replica", calls, { failReads: true }),
			quiet,
		);
		const rs = await db.execute("SELECT 1");
		expect(rs.rows[0]?.tag).toBe("primary");
		expect(calls).toEqual(["replica.execute SELECT 1", "primary.execute SELECT 1"]);
	});

	test("a failed sync does not fail the write", async () => {
		const calls: string[] = [];
		const db = createRoutedClient(
			fakeClient("primary", calls),
			fakeClient("replica", calls, { failSync: true }),
			quiet,
		);
		const rs = await db.execute("DELETE FROM t");
		expect(rs.rows[0]?.tag).toBe("primary");
		expect(calls).toEqual(["primary.execute DELETE FROM t", "replica.sync"]);
	});
});
