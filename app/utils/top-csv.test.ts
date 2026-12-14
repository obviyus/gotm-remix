import { expect, test } from "bun:test";
import { topCsv } from "./top-csv";

const voter = {
	discordId: "123456789012345678",
	username: "patient",
	roles: "GOTM Jury; Verified",
};

test("CSV keeps exact Discord IDs, names, roles and personal ranks without spreadsheet formulas", () => {
	expect(
		topCsv([
			{ ...voter, rank: 1, id: 42, name: 'A, "B"', year: "2002" },
			{ ...voter, rank: 2, id: 7, name: " =1+2", year: "" },
			{
				discordId: "987654321098765432",
				username: "",
				roles: "",
				rank: 1,
				id: 7,
				name: "Same",
				year: "",
			},
			{ discordId: "1", username: "-x", roles: "@here", rank: 1, id: 9, name: "Z", year: "2020" },
		]),
	).toBe(
		"discord_id,username,roles,igdb_id,title,year,rank\r\n" +
			`"123456789012345678","patient","GOTM Jury; Verified",42,"A, ""B""",2002,1\r\n` +
			`"123456789012345678","patient","GOTM Jury; Verified",7,"' =1+2",,2\r\n` +
			`"987654321098765432",,,7,"Same",,1\r\n` +
			`"1","'-x","'@here",9,"Z",2020,1\r\n`,
	);
});

test("CSV refuses a malformed Discord ID", () => {
	expect(() =>
		topCsv([{ discordId: "=cmd", username: "", roles: "", rank: 1, id: 1, name: "x", year: "" }]),
	).toThrow("Invalid Discord ID");
});
