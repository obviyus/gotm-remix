import { expect, test } from "bun:test";
import { topCsv } from "./top-csv";

test("CSV preserves personal ranks, ballot grouping, quotes and missing years without spreadsheet formulas", () => {
	expect(
		topCsv([
			{ voterId: 123456789012345, rank: 1, id: 42, name: 'A, "B"', year: "2002" },
			{ voterId: 123456789012345, rank: 2, id: 7, name: " =1+2", year: "" },
			{ voterId: 987654321098765, rank: 1, id: 7, name: "Same game", year: "" },
		]),
	).toBe(
		`voter_id,igdb_id,title,year,rank\r\n123456789012345,42,"A, ""B""",2002,1\r\n123456789012345,7,"' =1+2",,2\r\n987654321098765,7,"Same game",,1\r\n`,
	);
});
