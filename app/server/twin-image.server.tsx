import { renderOgImage, toDataUri } from "~/server/og.server";
import type { getMyTwins } from "~/server/top.server";
import { TWIN_CARD_HEIGHT, TWIN_CARD_WIDTH, TwinCard } from "~/server/twin-card";
import globalCache from "~/utils/cache.server";
import { igdbCover } from "~/utils/igdbImage";
import type { BallotPick } from "~/utils/topResults";

type Matched = Extract<Awaited<ReturnType<typeof getMyTwins>>, { state: "matched" }>;

const IMAGE_TTL = 60 * 1000;

const games = (picks: BallotPick[]) =>
	Promise.all(
		picks.slice(0, 10).map(async (pick) => {
			const url = igdbCover(pick.gameCover, "t_cover_small");
			return {
				gameId: pick.gameId,
				name: pick.gameName,
				cover: url ? await toDataUri(url).catch(() => null) : null,
			};
		}),
	);

/** The "My twin" card for one voter, cached as long as the twin data itself. */
export async function renderTwinImage(discordId: string, data: Matched) {
	const key = `twin-image-${discordId}`;
	const cached = globalCache.get<Uint8Array<ArrayBuffer>>(key);
	if (cached) return cached;
	const [mine, theirs] = await Promise.all([games(data.me.picks), games(data.twin.picks)]);
	const image = await renderOgImage(
		<TwinCard
			me={{ name: data.me.name, picks: mine }}
			twin={{
				name: data.twin.name,
				picks: theirs,
				sharedCount: data.twin.sharedCount,
				score: data.twin.score,
				ranks: data.twin.shared.map((g) => g.ranks),
			}}
			others={data.others.slice(0, 8).map((o) => ({
				name: o.name,
				sharedCount: o.sharedCount,
				sharedNames: o.shared.map((g) => g.gameName),
				ranks: o.shared.map((g) => g.ranks),
				size: o.size,
			}))}
		/>,
		{ width: TWIN_CARD_WIDTH, height: TWIN_CARD_HEIGHT },
	);
	globalCache.set(key, image, IMAGE_TTL);
	return image;
}
