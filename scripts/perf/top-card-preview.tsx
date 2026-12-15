// Dev-only: render the top-10 share card from sample data and time it.
// bun scripts/perf/top-card-preview.tsx <picks.json> <out.png> [count]
import { imagePalette, renderOgImage, toDataUri } from "../../app/server/og.server";
import { TOP_CARD_HEIGHT, TOP_CARD_WIDTH, TopCard } from "../../app/server/top-card";
import { igdbCover } from "../../app/utils/igdbImage";

const [file, out, count = "10"] = process.argv.slice(2);
const sample: { n: string; y: string; c: string }[] = await Bun.file(file).json();
const rows = sample.slice(0, Number(count));
const picks = await Promise.all(
	rows.map(async (row, i) => ({
		name: row.n,
		year: row.y,
		cover: row.c
			? await toDataUri(igdbCover(row.c, i < 3 ? "t_cover_big_2x" : "t_cover_big")!)
			: null,
	})),
);

const times: number[] = [];
let png = new Uint8Array();
for (let run = 0; run < 5; run++) {
	const start = performance.now();
	const palette = picks[0]?.cover ? await imagePalette(picks[0].cover) : null;
	png = await renderOgImage(<TopCard picks={picks} palette={palette} />, {
		width: TOP_CARD_WIDTH,
		height: TOP_CARD_HEIGHT,
	});
	times.push(performance.now() - start);
}
await Bun.write(out, png);
const ms = times.map((t) => t.toFixed(0)).join("/");
console.log(
	`${out}: ${(png.length / 1024).toFixed(0)} KB, palette+render ${ms} ms (first run is cold)`,
);
