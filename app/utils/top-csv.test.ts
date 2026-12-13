import { expect, test } from "bun:test";
import { topCsv } from "./top-csv";

test("CSV preserves ballot grouping, quotes and missing years without spreadsheet formulas", () => {
	expect(
		topCsv([
			{ ballot: 1, id: 42, name: 'A, "B"', year: "2002" },
			{ ballot: 1, id: 7, name: " =1+2", year: "" },
		]),
	).toBe(`ballot,igdb_id,title,year\r\n1,42,"A, ""B""",2002\r\n1,7,"' =1+2",\r\n`);
});
