import { db } from "~/server/database.server";

const DISCORD_API = "https://discord.com/api/v10";
const LOOKUP_TIMEOUT_MS = 3000;
const ROLE_REFRESH_MS = 60 * 60 * 1000;
const MAX_RATE_LIMIT_WAIT_MS = 5000;
// Bounds the extra Discord requests a single export can make.
const MAX_EXPORT_LOOKUPS = 100;

export interface DiscordUser {
	id: string;
	username: string;
	global_name?: string | null;
}

interface GuildRole {
	id: string;
	name: string;
	position: number;
}

type Membership =
	| {
			status: "member";
			user: DiscordUser | null;
			nickname: string | null;
			roles: string[];
			joinedAt: string | null;
	  }
	| { status: "absent" }
	| { status: "unknown" };

let rolesFetchedAt = 0;

async function discordBotGet(path: string, token: string) {
	const request = () =>
		fetch(`${DISCORD_API}${path}`, {
			headers: { Authorization: `Bot ${token}` },
			signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
		});
	const response = await request();
	if (response.status !== 429) return response;
	// Honour one short rate-limit pause; longer limits fail the lookup instead of stalling.
	const body = (await response.json().catch(() => ({}))) as { retry_after?: number };
	const waitMs = Math.ceil((body.retry_after ?? 1) * 1000);
	if (waitMs > MAX_RATE_LIMIT_WAIT_MS) return response;
	await Bun.sleep(waitMs);
	return request();
}

async function fetchMembership(
	userId: string,
	env: Record<string, string | undefined>,
): Promise<Membership> {
	const token = env.DISCORD_BOT_TOKEN;
	const guildId = env.PG_GUILD_ID;
	if (!token || !guildId) return { status: "unknown" };

	const response = await discordBotGet(`/guilds/${guildId}/members/${userId}`, token);
	if (response.status === 404) {
		// Only Discord's "Unknown Member" proves absence; an unknown guild is a config error.
		const body = (await response.json().catch(() => ({}))) as { code?: number };
		if (body.code === 10007) return { status: "absent" };
		throw new Error(`Discord member lookup failed: 404 code ${body.code ?? "none"}`);
	}
	if (!response.ok) throw new Error(`Discord member lookup failed: ${response.status}`);

	const member = (await response.json()) as {
		user?: DiscordUser;
		nick?: string | null;
		roles?: string[];
		joined_at?: string | null;
	};
	return {
		status: "member",
		user: member.user ?? null,
		nickname: member.nick ?? null,
		roles: member.roles ?? [],
		joinedAt: member.joined_at ?? null,
	};
}

async function refreshGuildRoles(env: Record<string, string | undefined>) {
	const token = env.DISCORD_BOT_TOKEN;
	const guildId = env.PG_GUILD_ID;
	if (!token || !guildId || Date.now() - rolesFetchedAt < ROLE_REFRESH_MS) return;

	const response = await discordBotGet(`/guilds/${guildId}/roles`, token);
	if (!response.ok) throw new Error(`Discord role lookup failed: ${response.status}`);
	const roles = (await response.json()) as GuildRole[];

	await db.batch(
		[
			...roles.map((role) => ({
				sql: `INSERT INTO discord_roles (role_id, name, position, updated_at)
				      VALUES (?, ?, ?, unixepoch())
				      ON CONFLICT (role_id) DO UPDATE SET
				        name = excluded.name, position = excluded.position, updated_at = excluded.updated_at`,
				args: [role.id, role.name, role.position],
			})),
			{
				sql: `DELETE FROM discord_roles
				      WHERE role_id NOT IN (SELECT value FROM json_each(?))`,
				args: [JSON.stringify(roles.map((role) => role.id))],
			},
		],
		"write",
	);
	rolesFetchedAt = Date.now();
}

/**
 * Records the signed-in account and, when the bot is configured, its Patient Gamers
 * membership. Never throws: sign-in must not depend on Discord's bot API or this table.
 */
export async function syncDiscordUser(
	user: DiscordUser,
	env: Record<string, string | undefined> = process.env,
) {
	let membership: Membership = { status: "unknown" };
	try {
		membership = await fetchMembership(user.id, env);
	} catch (error) {
		console.error("[Users] Discord membership lookup failed:", error);
	}
	await saveUser(user, membership, env);
}

/**
 * Looks up voters who have no saved account yet (for example, people who stayed signed in
 * since before accounts were stored) so exports can show their names and roles.
 * Never throws; voters that cannot be looked up are left out of the users table.
 */
export async function fillMissingUsers(
	discordIds: string[],
	env: Record<string, string | undefined> = process.env,
) {
	const token = env.DISCORD_BOT_TOKEN;
	if (!token || !env.PG_GUILD_ID || discordIds.length === 0) return;

	let missing: string[];
	try {
		const { rows } = await db.execute({
			sql: `SELECT value AS discord_id FROM json_each(?)
			      WHERE value NOT IN (SELECT discord_id FROM users)`,
			args: [JSON.stringify([...new Set(discordIds)])],
		});
		missing = rows.map((row) => String(row.discord_id)).slice(0, MAX_EXPORT_LOOKUPS);
	} catch (error) {
		console.error("[Users] Failed to find voters without accounts:", error);
		return;
	}

	// Sequential on purpose: Discord rate-limits member lookups per route.
	for (const id of missing) {
		try {
			const membership = await fetchMembership(id, env);
			let user = membership.status === "member" ? membership.user : null;
			if (!user && membership.status === "absent") {
				const response = await discordBotGet(`/users/${id}`, token);
				if (!response.ok) throw new Error(`Discord user lookup failed: ${response.status}`);
				user = (await response.json()) as DiscordUser;
			}
			if (!user?.username) throw new Error("Discord returned no username");
			await saveUser(
				{ id, username: user.username, global_name: user.global_name },
				membership,
				env,
			);
		} catch (error) {
			console.error("[Users] Voter lookup failed:", error);
		}
	}
}

async function saveUser(
	user: DiscordUser,
	membership: Membership,
	env: Record<string, string | undefined>,
) {
	const known = membership.status !== "unknown";
	const member = membership.status === "member" ? membership : null;

	try {
		// A failed lookup keeps the last known membership instead of erasing it.
		await db.execute({
			sql: `INSERT INTO users (
			        discord_id, username, display_name,
			        is_guild_member, guild_nickname, guild_role_ids, guild_joined_at, guild_checked_at
			      ) VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? THEN unixepoch() END)
			      ON CONFLICT (discord_id) DO UPDATE SET
			        username = excluded.username,
			        display_name = excluded.display_name,
			        is_guild_member = CASE WHEN ? THEN excluded.is_guild_member ELSE users.is_guild_member END,
			        guild_nickname = CASE WHEN ? THEN excluded.guild_nickname ELSE users.guild_nickname END,
			        guild_role_ids = CASE WHEN ? THEN excluded.guild_role_ids ELSE users.guild_role_ids END,
			        guild_joined_at = CASE WHEN ? THEN excluded.guild_joined_at ELSE users.guild_joined_at END,
			        guild_checked_at = CASE WHEN ? THEN excluded.guild_checked_at ELSE users.guild_checked_at END,
			        updated_at = unixepoch()`,
			args: [
				user.id,
				user.username,
				user.global_name ?? null,
				known ? (member ? 1 : 0) : null,
				member?.nickname ?? null,
				known ? JSON.stringify(member?.roles ?? []) : null,
				member?.joinedAt ?? null,
				known ? 1 : 0,
				...Array<number>(5).fill(known ? 1 : 0),
			],
		});
	} catch (error) {
		console.error("[Users] Failed to save signed-in user:", error);
		return;
	}

	if (member) {
		try {
			await refreshGuildRoles(env);
		} catch (error) {
			console.error("[Users] Discord role refresh failed:", error);
		}
	}
}

export function resetRoleCacheForTests() {
	rolesFetchedAt = 0;
}
