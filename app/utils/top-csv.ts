export function topCsv(
	rows: Iterable<{ voterId: number; id: number; name: string; year: string; rank: number }>,
) {
	const lines = ["voter_id,igdb_id,title,year,rank"];
	for (const { voterId, id, name, year, rank } of rows) {
		const title = (/^\s*[=+@-]/.test(name) ? "'" : "") + name.replaceAll('"', '""');
		lines.push(`${voterId},${id},"${title}",${year},${rank}`);
	}
	return lines.join("\r\n") + "\r\n";
}
