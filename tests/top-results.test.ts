import { describe, expect, test } from "bun:test";
import { tallyTopResults, type BallotPick } from "~/utils/topResults";

const game = (gameId: number, gameYear = "2019"): BallotPick => ({
	gameId,
	gameName: `Game ${gameId}`,
	gameYear,
	gameCover: "",
});

describe("tallyTopResults", () => {
	test("scores by Borda count and keeps per-game stats", () => {
		const results = tallyTopResults([
			[game(1), game(2), game(3)],
			[game(2), game(1)],
			[game(1, "1998")],
		]);
		const [first, second, third] = results.ranked;

		expect(first).toMatchObject({
			gameId: 1,
			place: 1,
			points: 29,
			lists: 3,
			firstPlaceVotes: 2,
			bestRank: 1,
		});
		expect(first.averageRank).toBeCloseTo(4 / 3);
		expect(first.positions.slice(0, 2)).toEqual([2, 1]);
		expect(second).toMatchObject({ gameId: 2, place: 2, points: 19, lists: 2, firstPlaceVotes: 1 });
		expect(third).toMatchObject({ gameId: 3, place: 3, points: 8, lists: 1 });
		expect(results).toMatchObject({
			ballots: 3,
			fullBallots: 0,
			distinctGames: 3,
			singleListGames: 1,
		});
		expect(results.averageLength).toBe(2);
		expect(results.decades).toEqual([
			{ decade: 1990, picks: 1 },
			{ decade: 2010, picks: 5 },
		]);
	});

	test("tied points share a place and skip the next one", () => {
		const { ranked } = tallyTopResults([[game(1), game(2)], [game(2), game(1)], [game(3)]]);

		expect(ranked.map((g) => [g.gameId, g.points, g.place])).toEqual([
			[1, 19, 1],
			[2, 19, 1],
			[3, 10, 3],
		]);
	});

	test("ignores anything past ten picks", () => {
		const ballot = Array.from({ length: 12 }, (_, i) => game(i + 1));
		const { ranked, fullBallots } = tallyTopResults([ballot]);

		expect(ranked).toHaveLength(10);
		expect(fullBallots).toBe(1);
	});
});
