import { describe, expect, test } from "bun:test";
import { canMatch, findTwins, type Voter } from "~/utils/topTwins";

const voter = (id: string, games: number[]): Voter => ({
	id,
	name: id,
	picks: games.map((gameId) => ({ gameId, gameName: `G${gameId}`, gameYear: "", gameCover: "" })),
});

describe("findTwins", () => {
	test("most games in common comes first", () => {
		const twins = findTwins(
			[
				voter("me", [1, 2, 3, 4, 5]),
				voter("one", [1, 9, 8, 7, 6]),
				voter("three", [5, 4, 3, 9, 8]),
				voter("none", [10, 11, 12, 13, 14]),
			],
			"me",
		)!;
		expect(twins.map((t) => t.id)).toEqual(["three", "one"]);
		expect(twins[0].shared.map((g) => g.ranks)).toEqual([
			[3, 3],
			[4, 2],
			[5, 1],
		]);
	});

	test("equal overlap: closer ranks win", () => {
		const twins = findTwins(
			[voter("me", [1, 2, 3, 4, 5]), voter("far", [9, 8, 7, 6, 1]), voter("near", [1, 9, 8, 7, 6])],
			"me",
		)!;
		expect(twins.map((t) => t.id)).toEqual(["near", "far"]);
	});

	test("identical lists score 100, reversed lists score lower", () => {
		const top = Array.from({ length: 10 }, (_, i) => i + 1);
		const [same] = findTwins([voter("a", top), voter("b", top)], "a")!;
		const [rev] = findTwins([voter("a", top), voter("b", [...top].reverse())], "a")!;
		expect(same.score).toBe(100);
		expect(rev.score).toBeLessThan(same.score);
	});

	test("unknown voter has no twins", () => {
		expect(findTwins([voter("a", [1])], "b")).toBeNull();
	});
});

describe("canMatch", () => {
	test("needs at least five picks", () => {
		expect(canMatch(voter("a", [1, 2, 3, 4]))).toBe(false);
		expect(canMatch(voter("a", [1, 2, 3, 4, 5]))).toBe(true);
	});
});
