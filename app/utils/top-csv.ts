export function topCsv(
	rows: Iterable<{ ballot: number; id: number; name: string; year: string; rank: number }>,
) {
	const lines = ["ballot,igdb_id,title,year,rank"];
	for (const { ballot, id, name, year, rank } of rows) {
		const title = (/^\s*[=+@-]/.test(name) ? "'" : "") + name.replaceAll('"', '""');
		lines.push(`${ballot},${id},"${title}",${year},${rank}`);
	}
	return lines.join("\r\n") + "\r\n";
}
