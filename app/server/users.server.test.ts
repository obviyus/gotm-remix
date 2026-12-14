import { afterAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { createClient } from "@libsql/client";

const db = createClient({ url: "file::memory:?cache=shared" });
afterAll(() => db.close());
await db.executeMultiple(await Bun.file(new URL("../../db/schema.sql", import.meta.url)).text());
void mock.module("~/server/database.server", () => ({ db }));
const { syncDiscordUser, fillMissingUsers, resetRoleCacheForTests } =
	await import("./users.server");

const env = { DISCORD_BOT_TOKEN: "test-bot", PG_GUILD_ID: "298627305041821696" };
const account = { id: "123456789012345678", username: "patient", global_name: "Patient One" };
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const row = async (id = account.id) =>
	(await db.execute({ sql: "SELECT * FROM users WHERE discord_id = ?", args: [id] })).rows[0];
const roleNames = async () =>
	(await db.execute("SELECT name FROM discord_roles ORDER BY position DESC")).rows.map(
		(r) => r.name,
	);
const quiet = spyOn(console, "error").mockImplementation(() => {});
afterAll(() => quiet.mockRestore());

let routes: Record<string, () => Response>;
const fetchMock = spyOn(globalThis, "fetch").mockImplementation((async (
	input: RequestInfo | URL,
) => {
	const url = String(input);
	const handler = routes[url];
	if (!handler) throw new Error(`Unexpected fetch ${url}`);
	return handler();
}) as typeof fetch);
afterAll(() => fetchMock.mockRestore());

const base = "https://discord.com/api/v10/guilds/298627305041821696";
beforeEach(() => {
	resetRoleCacheForTests();
	fetchMock.mockClear();
	routes = {
		[`${base}/members/${account.id}`]: () =>
			json({ nick: "PG nick", roles: ["2", "1"], joined_at: "2020-01-01T00:00:00+00:00" }),
		[`${base}/roles`]: () =>
			json([
				{ id: "1", name: "GOTM Jury", position: 5 },
				{ id: "2", name: "Verified", position: 2 },
				{ id: "298627305041821696", name: "@everyone", position: 0 },
			]),
	};
});

test("member sign-in stores account details, roles and role names", async () => {
	await syncDiscordUser(account, env);
	expect(await row()).toMatchObject({
		username: "patient",
		display_name: "Patient One",
		is_guild_member: 1,
		guild_nickname: "PG nick",
		guild_role_ids: '["2","1"]',
		guild_joined_at: "2020-01-01T00:00:00+00:00",
	});
	expect((await row())?.guild_checked_at).toBeNumber();
	expect(await roleNames()).toEqual(["GOTM Jury", "Verified", "@everyone"]);

	// Role names are cached for an hour; a renamed/deleted role is picked up on refresh.
	await syncDiscordUser(account, env);
	expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/roles"))).toHaveLength(1);
	resetRoleCacheForTests();
	routes[`${base}/roles`] = () => json([{ id: "1", name: "Jury", position: 5 }]);
	await syncDiscordUser(account, env);
	expect(await roleNames()).toEqual(["Jury"]);
});

test("Discord outages keep the last known roles while updating the username", async () => {
	await syncDiscordUser(account, env);
	const before = await row();
	for (const failure of [
		() => json({ message: "Internal" }, 500),
		() => json({ message: "Unknown Guild", code: 10004 }, 404),
		() => {
			throw new Error("timeout");
		},
	]) {
		routes[`${base}/members/${account.id}`] = failure;
		await syncDiscordUser({ ...account, username: "renamed" }, env);
		expect(await row()).toMatchObject({
			username: "renamed",
			is_guild_member: 1,
			guild_role_ids: '["2","1"]',
			guild_checked_at: before?.guild_checked_at,
		});
	}
	// Without bot configuration nothing is fetched and the stored membership is kept.
	fetchMock.mockClear();
	await syncDiscordUser({ ...account, username: "again", global_name: null }, {});
	expect(fetchMock).not.toHaveBeenCalled();
	expect(await row()).toMatchObject({ username: "again", display_name: null, is_guild_member: 1 });
});

test("users who left the server are recorded as non-members", async () => {
	const leaver = { id: "223456789012345678", username: "gone" };
	routes[`${base}/members/${leaver.id}`] = () => json({ message: "Member", code: 10007 }, 404);
	await syncDiscordUser(leaver, env);
	expect(await row(leaver.id)).toMatchObject({
		username: "gone",
		is_guild_member: 0,
		guild_role_ids: "[]",
		guild_nickname: null,
	});

	// A first sign-in during an outage records the account with unknown membership.
	const fresh = { id: "323456789012345678", username: "fresh" };
	routes[`${base}/members/${fresh.id}`] = () => json({}, 503);
	await syncDiscordUser(fresh, env);
	expect(await row(fresh.id)).toMatchObject({
		is_guild_member: null,
		guild_role_ids: null,
		guild_checked_at: null,
	});
});

test("exports look up voters who never signed in since accounts were stored", async () => {
	const member = "423456789012345678";
	const leaver = "523456789012345678";
	const broken = "623456789012345678";
	let limited = true;
	routes[`${base}/members/${member}`] = () => {
		if (limited) {
			limited = false;
			return json({ retry_after: 0.01 }, 429);
		}
		return json({ user: { id: member, username: "member", global_name: null }, roles: ["1"] });
	};
	routes[`${base}/members/${leaver}`] = () => json({ code: 10007 }, 404);
	routes[`https://discord.com/api/v10/users/${leaver}`] = () =>
		json({ id: leaver, username: "leaver", global_name: "Left" });
	routes[`${base}/members/${broken}`] = () => json({}, 500);

	await fillMissingUsers([member, leaver, broken, account.id, member], env);
	expect(await row(member)).toMatchObject({
		username: "member",
		is_guild_member: 1,
		guild_role_ids: '["1"]',
	});
	expect(await row(leaver)).toMatchObject({
		username: "leaver",
		display_name: "Left",
		is_guild_member: 0,
	});
	expect(await row(broken)).toBeUndefined();
	// Saved voters are not looked up again.
	expect(fetchMock.mock.calls.some(([url]) => String(url).includes(account.id))).toBe(false);

	// A large backlog is capped per export.
	fetchMock.mockClear();
	const many = Array.from({ length: 150 }, (_, i) => `9${String(i).padStart(17, "0")}`);
	for (const id of many) routes[`${base}/members/${id}`] = () => json({}, 500);
	await fillMissingUsers(many, env);
	expect(fetchMock.mock.calls).toHaveLength(100);

	fetchMock.mockClear();
	await fillMissingUsers([broken], {});
	expect(fetchMock).not.toHaveBeenCalled();
});

test("a database failure never fails sign-in", async () => {
	const execute = spyOn(db, "execute").mockRejectedValueOnce(new Error("db down"));
	expect(await syncDiscordUser(account, env)).toBeUndefined();
	execute.mockRestore();
});
