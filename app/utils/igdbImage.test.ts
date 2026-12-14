import { describe, expect, test } from "bun:test";
import { igdbCover } from "./igdbImage";

describe("igdbCover", () => {
	test("rewrites the size segment only", () => {
		expect(
			igdbCover("//images.igdb.com/igdb/image/upload/t_thumb/co1rro.jpg", "t_cover_small"),
		).toBe("//images.igdb.com/igdb/image/upload/t_cover_small/co1rro.jpg");
		expect(
			igdbCover(
				"https://images.igdb.com/igdb/image/upload/t_cover_big/abc.png",
				"t_cover_small_2x",
			),
		).toBe("https://images.igdb.com/igdb/image/upload/t_cover_small_2x/abc.png");
	});
	test("keeps missing covers missing", () => {
		expect(igdbCover(null, "t_cover_big")).toBeNull();
		expect(igdbCover("", "t_cover_big")).toBeNull();
	});
});
