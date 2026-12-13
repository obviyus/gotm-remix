import { expect, test } from "bun:test";
import { topCsv } from "./top-csv";

test("CSV preserves personal ranks, ballot grouping, quotes and missing years without spreadsheet formulas", () => {
	expect(
		topCsv([
			{ ballot: 1, rank: 1, id: 42, name: 'A, "B"', year: "2002" },
			{ ballot: 1, rank: 2, id: 7, name: " =1+2", year: "" },
			{ ballot: 2, rank: 1, id: 7, name: "Same game", year: "" },
		]),
	).toBe(
		`ballot,igdb_id,title,year,rank\r\n1,42,"A, ""B""",2002,1\r\n1,7,"' =1+2",,2\r\n2,7,"Same game",,1\r\n`,
	);
});
