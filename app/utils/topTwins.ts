// GOTM twins: the voters whose top 10 is closest to yours.
// Closest means the most games in common; a rank-weighted score breaks ties,
// so a shared #1 counts more than a shared #10.

import { pointsFor, type BallotPick } from "~/utils/topResults";

/** Lists shorter than this are too thin to match on. */
export const MIN_TWIN_PICKS = 5;

export interface Voter {
	id: string;
	name: string;
	picks: BallotPick[];
}

export const canMatch = (voter: Voter) => voter.picks.length >= MIN_TWIN_PICKS;

export interface SharedGame extends BallotPick {
	/** Rank on your list, then on theirs (1-10). */
	ranks: [number, number];
}

export interface Twin {
	id: string;
	name: string;
	/** How many games are on their list (at most 10). */
	size: number;
	sharedCount: number;
	/** Rank-weighted similarity, 0-100. */
	score: number;
	shared: SharedGame[];
}

const rankMap = (voter: Voter) =>
	new Map(voter.picks.slice(0, 10).map((pick, i) => [pick.gameId, i + 1]));

/** Cosine similarity of Borda point vectors, as a 0-100 score. */
function similarity(a: Map<number, number>, b: Map<number, number>) {
	let dot = 0;
	for (const [game, rank] of a) {
		const other = b.get(game);
		if (other) dot += pointsFor(rank) * pointsFor(other);
	}
	const norm = (m: Map<number, number>) =>
		Math.sqrt([...m.values()].reduce((sum, rank) => sum + pointsFor(rank) ** 2, 0));
	const denom = norm(a) * norm(b);
	return denom ? Math.round((dot / denom) * 100) : 0;
}

/** Everyone who shares at least one game with `id`, closest first. */
export function findTwins(voters: Voter[], id: string, limit = 10): Twin[] | null {
	const me = voters.find((voter) => voter.id === id);
	if (!me) return null;
	const mine = rankMap(me);
	return voters
		.filter((voter) => voter.id !== id)
		.map((voter) => {
			const theirs = rankMap(voter);
			const shared = me.picks
				.slice(0, 10)
				.filter((pick) => theirs.has(pick.gameId))
				.map((pick) => ({
					...pick,
					ranks: [mine.get(pick.gameId)!, theirs.get(pick.gameId)!] as [number, number],
				}));
			return {
				id: voter.id,
				name: voter.name,
				size: theirs.size,
				sharedCount: shared.length,
				score: similarity(mine, theirs),
				shared,
			};
		})
		.filter((twin) => twin.sharedCount > 0)
		.sort((a, b) => b.sharedCount - a.sharedCount || b.score - a.score)
		.slice(0, limit);
}
