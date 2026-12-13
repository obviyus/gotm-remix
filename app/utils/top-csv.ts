export function topCsv(rows: Iterable<{ ballot: number; id: number; name: string; year: string }>) {
	const lines = ["ballot,igdb_id,title,year"];
	for (const { ballot, id, name, year } of rows) {
		const title = (/^\s*[=+@-]/.test(name) ? "'" : "") + name.replaceAll('"', '""');
		lines.push(`${ballot},${id},"${title}",${year}`);
	}
	return lines.join("\r\n") + "\r\n";
}
