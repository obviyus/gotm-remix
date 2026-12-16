import { requestUserContext } from "~/route-context.server";
import { getMyTwins } from "~/server/top.server";
import { renderTwinImage } from "~/server/twin-image.server";
import type { Route } from "./+types/top.twins.image";

// /top/twins.png: only ever the signed-in voter's own card.
export async function loader({ context }: Route.LoaderArgs) {
	const user = context.get(requestUserContext);
	if (!user) throw new Response("Sign in first", { status: 401 });
	const data = await getMyTwins(user.discordId);
	if (data.state !== "matched") throw new Response("No twin yet", { status: 404 });
	return new Response(await renderTwinImage(user.discordId, data), {
		headers: {
			"Content-Type": "image/png",
			"Cache-Control": "private, no-store",
			"Content-Disposition": 'attachment; filename="pg-gotm-twin.png"',
		},
	});
}
