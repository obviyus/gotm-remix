import { afterAll, expect, mock, test } from "bun:test";
import { createClient } from "@libsql/client";

const db = createClient({ url: "file::memory:?cache=shared" });
afterAll(() => db.close());
await db.executeMultiple(await Bun.file(new URL("../../db/schema.sql", import.meta.url)).text());
void mock.module("~/server/database.server", () => ({ db }));
void mock.module("~/server/igdb.server", () => ({
	getGameById: async (id: number) => ({ gameName: `Game ${id}` }),
}));
const { listPicks, movePick, changePick } = await import("./top.server");
const ids = async (account: string) => (await listPicks(account)).map((game) => game.id);

test("personal order survives edits and rejects stale moves without changing another account", async () => {
	for (const account of ["a", "b"])
		for (const id of [3, 1, 2]) expect(await changePick(account, "add", id)).toBeNull();
	expect(await movePick("a", [3, 1, 2], 2, 0)).toBeNull();
	expect(await movePick("a", [3, 1, 2], 0, 1)).not.toBeNull();
	expect(await ids("a")).toEqual([2, 3, 1]);
	await changePick("a", "remove", 3);
	await changePick("a", "add", 3);
	expect(await ids("a")).toEqual([2, 1, 3]);
	expect(await ids("b")).toEqual([3, 1, 2]);
});

test("duplicates and an eleventh pick leave the saved list intact", async () => {
	const ten = Array.from({ length: 10 }, (_, i) => i + 1);
	for (const id of ten) await changePick("full", "add", id);
	expect(await changePick("full", "add", 11)).not.toBeNull();
	await changePick("full", "remove", 10);
	expect(await changePick("full", "add", 1)).not.toBeNull();
	expect(await ids("full")).toEqual(ten.slice(0, -1));
});
