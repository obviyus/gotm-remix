import { imagePalette, renderOgImage, toDataUri } from "~/server/og.server";
import { TOP_CARD_HEIGHT, TOP_CARD_WIDTH, TopCard } from "~/server/top-card";
import globalCache from "~/utils/cache.server";
import { igdbCover } from "~/utils/igdbImage";
import { picksVersion } from "~/utils/topShare";

type Pick = { id: number; gameName: string; gameYear: string; gameCover: string };

const IMAGE_TTL = 60 * 60 * 1000;

/**
 * Renders a list's share card as PNG, or as a lighter JPEG for the page view.
 * Keyed by the picks' version, so an edited list renders fresh while repeat
 * views (Discord, re-downloads) are instant.
 */
export async function renderTopImage(
	discordId: string,
	picks: Pick[],
	format: "png" | "jpeg" = "png",
): Promise<Uint8Array<ArrayBuffer>> {
	const key = `top-image-${format}-${discordId}-${picksVersion(picks.map((pick) => pick.id))}`;
	const cached = globalCache.get<Uint8Array<ArrayBuffer>>(key);
	if (cached) return cached;

	let image: Uint8Array<ArrayBuffer>;
	if (format === "jpeg") {
		const png = await renderTopImage(discordId, picks, "png");
		image = new Uint8Array(await new Bun.Image(png).jpeg({ quality: 85 }).bytes());
	} else {
		const cards = await Promise.all(
			picks.slice(0, 10).map(async (pick, i) => {
				// The podium draws covers up to 240 px wide, so it needs the 2x size.
				const url = igdbCover(pick.gameCover, i < 3 ? "t_cover_big_2x" : "t_cover_big");
				return {
					name: pick.gameName,
					year: pick.gameYear,
					cover: url ? await toDataUri(url).catch(() => null) : null,
				};
			}),
		);
		const palette = cards[0]?.cover ? await imagePalette(cards[0].cover).catch(() => null) : null;
		image = await renderOgImage(<TopCard picks={cards} palette={palette} />, {
			width: TOP_CARD_WIDTH,
			height: TOP_CARD_HEIGHT,
		});
	}

	globalCache.set(key, image, IMAGE_TTL);
	return image;
}
