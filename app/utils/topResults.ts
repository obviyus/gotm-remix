// Community top 10 from everyone's personal lists, by Borda count:
// a #1 pick earns 10 points, #2 earns 9, … #10 earns 1.

export interface BallotPick {
	gameId: number;
	gameName: string;
	gameYear: string;
	gameCover: string;
}

export interface RankedGame extends BallotPick {
	/** Competition ranking: tied games share a place and the next place is skipped. */
	place: number;
	points: number;
	lists: number;
	firstPlaceVotes: number;
	/** How many lists put it at #1…#10. */
	positions: number[];
	averageRank: number;
	bestRank: number;
}

export interface TopResults {
	ballots: number;
	fullBallots: number;
	averageLength: number;
	distinctGames: number;
	/** Games that appear on exactly one list. */
	singleListGames: number;
	ranked: RankedGame[];
	decades: { decade: number; picks: number }[];
}

export const pointsFor = (rank: number) => 11 - rank;

export function tallyTopResults(ballots: BallotPick[][]): TopResults {
	const games = new Map<number, RankedGame>();
	const decades = new Map<number, number>();

	for (const ballot of ballots) {
		ballot.slice(0, 10).forEach((pick, i) => {
			const rank = i + 1;
			let game = games.get(pick.gameId);
			if (!game) {
				game = {
					...pick,
					place: 0,
					points: 0,
					lists: 0,
					firstPlaceVotes: 0,
					positions: Array(10).fill(0),
					averageRank: 0,
					bestRank: rank,
				};
				games.set(pick.gameId, game);
			}
			game.points += pointsFor(rank);
			game.lists += 1;
			game.positions[i] += 1;
			game.averageRank += rank; // summed here, divided below
			game.bestRank = Math.min(game.bestRank, rank);
			if (rank === 1) game.firstPlaceVotes += 1;

			const year = Number.parseInt(pick.gameYear, 10);
			if (year > 1900) {
				const decade = Math.floor(year / 10) * 10;
				decades.set(decade, (decades.get(decade) ?? 0) + 1);
			}
		});
	}

	// Ties on points stay tied, but list order prefers the game on more lists.
	const ranked = [...games.values()]
		.map((game) => ({ ...game, averageRank: game.averageRank / game.lists }))
		.sort(
			(a, b) =>
				b.points - a.points ||
				b.lists - a.lists ||
				a.averageRank - b.averageRank ||
				a.gameName.localeCompare(b.gameName),
		);
	ranked.forEach((game, i) => {
		game.place = i > 0 && ranked[i - 1].points === game.points ? ranked[i - 1].place : i + 1;
	});

	const lengths = ballots.map((ballot) => Math.min(ballot.length, 10));
	return {
		ballots: ballots.length,
		fullBallots: lengths.filter((length) => length === 10).length,
		averageLength: ballots.length ? lengths.reduce((a, b) => a + b, 0) / ballots.length : 0,
		distinctGames: games.size,
		singleListGames: ranked.filter((game) => game.lists === 1).length,
		ranked,
		decades: [...decades]
			.map(([decade, picks]) => ({ decade, picks }))
			.sort((a, b) => a.decade - b.decade),
	};
}
