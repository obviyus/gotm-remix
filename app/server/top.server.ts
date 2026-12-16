import { moveItem } from "~/utils/votingOrder";
import { db } from "~/server/database.server";
import { getGameById } from "~/server/igdb.server";
import globalCache from "~/utils/cache.server";
import { tallyTopResults, type BallotPick, type TopResults } from "~/utils/topResults";
import { canMatch, findTwins, type Voter } from "~/utils/topTwins";

const RESULTS_TTL = 60 * 1000;

/** Borda count over every saved list; recomputed at most once a minute. */
export async function getTopResults(): Promise<TopResults> {
	const cached = globalCache.get<TopResults>("top-results");
	if (cached) return cached;
	const { rows } = await db.execute(
		`SELECT discord_id, game_id, game_name, game_year, game_cover FROM top_picks ORDER BY discord_id, position, game_id`,
	);
	const ballots = new Map<string, BallotPick[]>();
	for (const row of rows) {
		const ballot = ballots.get(String(row.discord_id)) ?? [];
		ballot.push({
			gameId: Number(row.game_id),
			gameName: String(row.game_name),
			gameYear: String(row.game_year ?? ""),
			gameCover: String(row.game_cover ?? ""),
		});
		ballots.set(String(row.discord_id), ballot);
	}
	const results = tallyTopResults([...ballots.values()]);
	globalCache.set("top-results", results, RESULTS_TTL);
	return results;
}

/** Every saved list with its owner's server name; cached for a minute. */
export async function getVoters(): Promise<Voter[]> {
	const cached = globalCache.get<Voter[]>("top-voters");
	if (cached) return cached;
	const { rows } = await db.execute(
		`SELECT p.discord_id, COALESCE(u.guild_nickname, u.display_name, u.username) AS name,
		        p.game_id, p.game_name, p.game_year, p.game_cover
		 FROM top_picks p LEFT JOIN users u ON u.discord_id = p.discord_id
		 ORDER BY p.discord_id, p.position, p.game_id`,
	);
	const voters = new Map<string, Voter>();
	for (const row of rows) {
		const id = String(row.discord_id);
		const voter = voters.get(id) ?? {
			id,
			name: row.name ? String(row.name) : "A voter",
			picks: [],
		};
		voter.picks.push({
			gameId: Number(row.game_id),
			gameName: String(row.game_name),
			gameYear: String(row.game_year ?? ""),
			gameCover: String(row.game_cover ?? ""),
		});
		voters.set(id, voter);
	}
	const list = [...voters.values()];
	globalCache.set("top-voters", list, RESULTS_TTL);
	return list;
}

export async function listPicks(discordId: string) {
	const { rows } = await db.execute({
		sql: `SELECT game_id, game_name, game_year, game_cover FROM top_picks WHERE discord_id = ? ORDER BY position, game_id`,
		args: [discordId],
	});
	return rows.map((row) => ({
		id: Number(row.game_id),
		gameName: String(row.game_name),
		gameYear: String(row.game_year ?? ""),
		gameCover: String(row.game_cover ?? ""),
	}));
}

/** A list as others see it, with the name the owner goes by on the server. */
export async function getSharedTop(discordId: string) {
	const [picks, { rows }] = await Promise.all([
		listPicks(discordId),
		db.execute({
			sql: "SELECT COALESCE(guild_nickname, display_name, username) AS name FROM users WHERE discord_id = ?",
			args: [discordId],
		}),
	]);
	const name = rows[0]?.name;
	return { picks, name: name ? String(name) : null };
}

export async function changePick(discordId: string, intent: "add" | "remove", id: number) {
	if (intent === "remove") {
		await db.execute({
			sql: "DELETE FROM top_picks WHERE discord_id = ? AND game_id = ?",
			args: [discordId, id],
		});
		return null;
	}
	const game = await getGameById(id);
	if (!game) return "Game no longer available. Try searching again.";
	// One statement keeps concurrent tabs from claiming the same last slot.
	const result = await db.execute({
		sql: `INSERT INTO top_picks (discord_id, game_id, game_name, game_year, game_cover, position)
          SELECT ?, ?, ?, ?, ?, last_position + 1
          FROM (SELECT COALESCE(MAX(position), 0) AS last_position, COUNT(*) AS total
                FROM top_picks WHERE discord_id = ?)
          WHERE total < 10
          ON CONFLICT(discord_id, game_id) DO NOTHING`,
		args: [discordId, id, game.gameName, game.gameYear || null, game.gameCover ?? null, discordId],
	});
	return result.rowsAffected
		? null
		: "That game is already saved or your list is full. Check your picks below.";
}

export async function movePick(discordId: string, expected: number[], from: number, to: number) {
	if (
		![from, to].every(
			(index) => Number.isInteger(index) && index >= 0 && index < expected.length,
		) ||
		expected.length > 10
	)
		return "Choose a valid position.";
	const transaction = await db.transaction("write");
	try {
		const { rows } = await transaction.execute({
			sql: `SELECT game_id FROM top_picks WHERE discord_id = ? ORDER BY position, game_id`,
			args: [discordId],
		});
		if (
			rows.length !== expected.length ||
			rows.some((row, i) => Number(row.game_id) !== expected[i])
		) {
			await transaction.rollback();
			return "Your list changed elsewhere. Check the updated order and try again.";
		}
		const ids = moveItem(expected, from, to);
		await transaction.batch(
			ids.map((id, index) => ({
				sql: `UPDATE top_picks SET position = ? WHERE discord_id = ? AND game_id = ?`,
				args: [index + 1, discordId, id],
			})),
		);
		await transaction.commit();
		return null;
	} finally {
		transaction.close();
	}
}

/** The signed-in voter's twin and next closest lists; nobody else's pairings. */
export async function getMyTwins(discordId: string) {
	const everyone = await getVoters();
	const me = everyone.find((v) => v.id === discordId);
	if (!me || !canMatch(me)) return { state: "too-few" as const, saved: me?.picks.length ?? 0 };
	const voters = everyone.filter(canMatch);
	const [twin, ...others] = findTwins(voters, me.id, 11) ?? [];
	if (!twin) return { state: "no-match" as const };
	return {
		state: "matched" as const,
		me: { name: me.name, picks: me.picks.slice(0, 10), size: Math.min(me.picks.length, 10) },
		twin: { ...twin, picks: voters.find((v) => v.id === twin.id)!.picks.slice(0, 10) },
		others,
	};
}
