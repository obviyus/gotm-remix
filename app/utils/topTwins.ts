// GOTM twins: everyone is paired with whoever shares the most games with them.
// Pairs are matched greedily from the biggest overlap down. When more unmatched
// people share that many games with every member of a pair, the tie is settled by
// making them one group (a polycule).

import { pointsFor, type BallotPick } from "~/utils/topResults";

/** Lists shorter than this are too thin to match on. */
export const MIN_TWIN_PICKS = 5;

export const canMatch = (voter: Voter) => voter.picks.length >= MIN_TWIN_PICKS;

export interface Voter {
	id: string;
	name: string;
	picks: BallotPick[];
}

export interface SharedGame extends BallotPick {
	/** Rank on each member's list (1-10), null when it isn't on that list. */
	ranks: (number | null)[];
}

export interface Match {
	members: { id: string; name: string }[];
	/** Games each member shares with at least one other member. */
	sharedCount: number;
	/** Rank-weighted similarity, 0-100: a shared #1 counts more than a shared #10. */
	score: number;
	shared: SharedGame[];
}

export interface TwinResults {
	voters: number;
	groups: Match[];
	/** Nobody unmatched was left who shares a game with them. */
	alone: { id: string; name: string }[];
}

const rankMap = (voter: Voter) =>
	new Map(voter.picks.slice(0, 10).map((p, i) => [p.gameId, i + 1]));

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

function overlap(a: Map<number, number>, b: Map<number, number>) {
	let n = 0;
	for (const game of a.keys()) if (b.has(game)) n += 1;
	return n;
}

export function describeMatch(members: Voter[]): Match {
	const ranks = members.map(rankMap);
	const games = new Map<number, BallotPick>();
	for (const voter of members)
		for (const pick of voter.picks.slice(0, 10)) games.set(pick.gameId, pick);
	const shared = [...games.values()]
		.map((game) => ({
			...game,
			ranks: ranks.map((r) => r.get(game.gameId) ?? null),
		}))
		.filter((game) => game.ranks.filter(Boolean).length >= 2)
		.sort((a, b) => {
			const on = (g: SharedGame) => g.ranks.filter(Boolean).length;
			const avg = (g: SharedGame) => g.ranks.reduce<number>((s, r) => s + (r ?? 0), 0) / on(g);
			return on(b) - on(a) || avg(a) - avg(b);
		});
	let total = 0;
	let pairs = 0;
	for (let i = 0; i < ranks.length; i++)
		for (let j = i + 1; j < ranks.length; j++) {
			total += similarity(ranks[i], ranks[j]);
			pairs += 1;
		}
	return {
		members: members.map(({ id, name }) => ({ id, name })),
		sharedCount: shared.length,
		score: pairs ? Math.round(total / pairs) : 0,
		shared,
	};
}

export function matchTwins(voters: Voter[]): TwinResults {
	const ranks = voters.map(rankMap);
	const edges: { i: number; j: number; shared: number; score: number }[] = [];
	for (let i = 0; i < voters.length; i++)
		for (let j = i + 1; j < voters.length; j++) {
			const shared = overlap(ranks[i], ranks[j]);
			if (shared) edges.push({ i, j, shared, score: similarity(ranks[i], ranks[j]) });
		}

	const sharedWith = (a: number, b: number) => overlap(ranks[a], ranks[b]);
	const taken = new Set<number>();
	const groups: Match[] = [];
	// Biggest overlap first; among equal overlaps, the closer-ranked pair first.
	edges.sort((a, b) => b.shared - a.shared || b.score - a.score);
	for (const e of edges) {
		if (taken.has(e.i) || taken.has(e.j)) continue;
		const members = [e.i, e.j];
		for (let k = 0; k < voters.length; k++) {
			if (taken.has(k) || members.includes(k)) continue;
			if (members.every((m) => sharedWith(m, k) === e.shared)) members.push(k);
		}
		for (const m of members) taken.add(m);
		groups.push(describeMatch(members.map((m) => voters[m])));
	}

	groups.sort(
		(a, b) =>
			b.sharedCount - a.sharedCount || b.score - a.score || a.members.length - b.members.length,
	);
	return {
		voters: voters.length,
		groups,
		alone: voters.filter((_, i) => !taken.has(i)).map(({ id, name }) => ({ id, name })),
	};
}

/** The signed-in voter's closest lists, regardless of who got paired with whom. */
export function findTwins(voters: Voter[], id: string, limit = 3) {
	const me = voters.find((v) => v.id === id);
	if (!me) return null;
	const mine = rankMap(me);
	const ranked = voters
		.filter((v) => v.id !== id)
		.map((v) => ({
			voter: v,
			shared: overlap(mine, rankMap(v)),
			score: similarity(mine, rankMap(v)),
		}))
		.filter((c) => c.shared > 0)
		.sort((a, b) => b.shared - a.shared || b.score - a.score);
	return ranked.slice(0, limit).map((c) => describeMatch([me, c.voter]));
}
