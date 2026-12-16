import { describe, expect, test } from "bun:test";
import { canMatch, findTwins, matchTwins, type Voter } from "~/utils/topTwins";

const voter = (id: string, games: number[]): Voter => ({
	id,
	name: id,
	picks: games.map((gameId) => ({
		gameId,
		gameName: `G${gameId}`,
		gameYear: "",
		gameCover: "",
	})),
});

describe("matchTwins", () => {
	test("pairs the biggest overlap first, then the next", () => {
		const result = matchTwins([
			voter("a", [1, 2, 3, 4]),
			voter("b", [1, 2, 3, 9]),
			voter("c", [1, 5, 6]),
			voter("d", [5, 6, 7]),
		]);
		expect(result.groups.map((g) => g.members.map((m) => m.id).sort())).toEqual([
			["a", "b"],
			["c", "d"],
		]);
		expect(result.groups[0].sharedCount).toBe(3);
		expect(result.alone).toEqual([]);
	});

	test("ties at the same overlap become one group", () => {
		const result = matchTwins([voter("a", [1, 2]), voter("b", [1, 2]), voter("c", [1, 2, 3])]);
		expect(result.groups).toHaveLength(1);
		expect(result.groups[0].members).toHaveLength(3);
	});

	test("a tie has to hold with every member, not just one", () => {
		// b ties with a and with c, but a and c share nothing: no three-way.
		const result = matchTwins([voter("a", [1]), voter("b", [1, 2]), voter("c", [2])]);
		expect(result.groups).toHaveLength(1);
		expect(result.groups[0].members).toHaveLength(2);
		expect(result.alone).toHaveLength(1);
	});

	test("people with nobody left to share with are alone", () => {
		const result = matchTwins([voter("a", [1]), voter("b", [1]), voter("c", [9])]);
		expect(result.alone.map((v) => v.id)).toEqual(["c"]);
	});

	test("shared #1s score higher than shared #10s", () => {
		const top = Array.from({ length: 10 }, (_, i) => i + 1);
		const flipped = [...top].reverse();
		const [same] = findTwins([voter("a", top), voter("b", top)], "a")!;
		const [rev] = findTwins([voter("a", top), voter("b", flipped)], "a")!;
		expect(same.score).toBe(100);
		expect(rev.score).toBeLessThan(same.score);
	});
});

describe("canMatch", () => {
	test("needs at least five picks", () => {
		expect(canMatch(voter("a", [1, 2, 3, 4]))).toBe(false);
		expect(canMatch(voter("a", [1, 2, 3, 4, 5]))).toBe(true);
	});
});
