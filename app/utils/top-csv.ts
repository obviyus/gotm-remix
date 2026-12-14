// Quotes a text field and stops spreadsheets from treating it as a formula.
function text(value: string) {
	return `"${(/^\s*[=+@-]/.test(value) ? "'" : "") + value.replaceAll('"', '""')}"`;
}

export function topCsv(
	rows: Iterable<{
		discordId: string;
		username: string;
		roles: string;
		id: number;
		name: string;
		year: string;
		rank: number;
	}>,
) {
	const lines = ["discord_id,username,roles,igdb_id,title,year,rank"];
	for (const { discordId, username, roles, id, name, year, rank } of rows) {
		// Discord IDs are 17–19 digit snowflakes; never pass them through a JS number.
		if (!/^\d+$/.test(discordId)) throw new Error("Invalid Discord ID in export");
		lines.push(
			`"${discordId}",${username ? text(username) : ""},${roles ? text(roles) : ""},${id},${text(name)},${year},${rank}`,
		);
	}
	return lines.join("\r\n") + "\r\n";
}
