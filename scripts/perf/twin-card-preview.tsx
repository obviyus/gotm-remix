// Dev-only: render "My twin" cards from a local database copy.
// bun scripts/perf/twin-card-preview.tsx <db file> <out dir> <discordId>...
import { createClient } from "@libsql/client";
import { renderOgImage, toDataUri } from "../../app/server/og.server";
import { TWIN_CARD_HEIGHT, TWIN_CARD_WIDTH, TwinCard } from "../../app/server/twin-card";
import { igdbCover } from "../../app/utils/igdbImage";
import { canMatch, findTwins, type Voter } from "../../app/utils/topTwins";

const [dbFile, outDir, ...ids] = process.argv.slice(2);
const db = createClient({ url: `file:${dbFile}` });
const { rows } = await db.execute(
	`SELECT p.discord_id, COALESCE(u.guild_nickname, u.display_name, u.username) AS name,
	        p.game_id, p.game_name, p.game_year, p.game_cover
	 FROM top_picks p LEFT JOIN users u ON u.discord_id = p.discord_id
	 ORDER BY p.discord_id, p.position, p.game_id`,
);
const byId = new Map<string, Voter>();
for (const row of rows) {
	const id = String(row.discord_id);
	const voter = byId.get(id) ?? { id, name: row.name ? String(row.name) : "A voter", picks: [] };
	voter.picks.push({
		gameId: Number(row.game_id),
		gameName: String(row.game_name),
		gameYear: String(row.game_year ?? ""),
		gameCover: String(row.game_cover ?? ""),
	});
	byId.set(id, voter);
}
const voters = [...byId.values()].filter(canMatch);

const games = async (voter: Voter) =>
	Promise.all(
		voter.picks.slice(0, 10).map(async (pick) => {
			const url = igdbCover(pick.gameCover, "t_cover_small");
			return {
				gameId: pick.gameId,
				name: pick.gameName,
				cover: url ? await toDataUri(url).catch(() => null) : null,
			};
		}),
	);

for (const id of ids) {
	const me = voters.find((v) => v.id === id)!;
	const [twin, ...others] = findTwins(voters, id, 9)!;
	const start = performance.now();
	const png = await renderOgImage(
		<TwinCard
			me={{ name: me.name, picks: await games(me) }}
			twin={{
				name: twin.name,
				picks: await games(voters.find((v) => v.id === twin.id)!),
				sharedCount: twin.sharedCount,
				score: twin.score,
				ranks: twin.shared.map((g) => g.ranks),
			}}
			others={others.map((o) => ({
				name: o.name,
				sharedCount: o.sharedCount,
				sharedNames: o.shared.map((g) => g.gameName),
				ranks: o.shared.map((g) => g.ranks),
				size: o.size,
			}))}
		/>,
		{ width: TWIN_CARD_WIDTH, height: TWIN_CARD_HEIGHT },
	);
	const out = `${outDir}/twin-${me.name.replace(/[^\w]+/g, "-")}.png`;
	await Bun.write(out, png);
	console.log(
		`${out}: ${(png.length / 1024).toFixed(0)} KB in ${(performance.now() - start).toFixed(0)} ms`,
	);
}
