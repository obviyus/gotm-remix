import { getMonth } from "~/server/month.server";
import { getVotingTimelapse } from "~/server/voting.server";
import type { Route } from "./+types/history.$monthId.timelapse";

// Same visibility rule as the month page: no frames while voting is open.
const RESULTS_VISIBLE = new Set(["over", "complete", "playing"]);

export async function loader({ params, request }: Route.LoaderArgs) {
	const monthId = Number(params.monthId);
	if (!Number.isInteger(monthId)) {
		throw new Response("Invalid month ID", { status: 400 });
	}
	const month = await getMonth(monthId);
	if (!RESULTS_VISIBLE.has(month.status)) {
		throw new Response("Results are not public yet", { status: 404 });
	}
	const short = new URL(request.url).searchParams.get("short") === "1";
	const timelapse = await getVotingTimelapse(monthId, short);
	return Response.json(timelapse, {
		headers: { "Cache-Control": "public, max-age=300" },
	});
}
