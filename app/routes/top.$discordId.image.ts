import { renderTopImage } from "~/server/top-image.server";
import { listPicks } from "~/server/top.server";
import { DISCORD_ID, picksVersion, topImageKind } from "~/utils/topShare";
import type { Route } from "./+types/top.$discordId.image";

// Serves /top/:id/card.png (link preview), top10.png (download) and card.jpg (page view).
export async function loader({ params, request }: Route.LoaderArgs) {
	if (!DISCORD_ID.test(params.discordId)) throw new Response("Not found", { status: 404 });
	const url = new URL(request.url);
	const kind = topImageKind(url.pathname);
	const download = kind === "download";
	const picks = await listPicks(params.discordId);
	if (!picks.length) throw new Response("Not found", { status: 404 });

	const image = await renderTopImage(params.discordId, picks, kind === "view" ? "jpeg" : "png");
	// A matching ?v= names exactly these picks, so caches may keep it for good.
	const current = url.searchParams.get("v") === picksVersion(picks.map((pick) => pick.id));
	return new Response(image, {
		headers: {
			"Content-Type": kind === "view" ? "image/jpeg" : "image/png",
			"Cache-Control": current
				? "public, max-age=86400, s-maxage=604800, immutable"
				: "public, max-age=60, s-maxage=60",
			...(download ? { "Content-Disposition": 'attachment; filename="pg-gotm-top-10.png"' } : {}),
		},
	});
}
