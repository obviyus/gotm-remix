import { Download, Pencil } from "lucide-react";
import { Link } from "react-router";
import { requestUserContext } from "~/route-context.server";
import { getSharedTop } from "~/server/top.server";
import { pageMeta, SITE_NAME } from "~/utils/seo";
import { DISCORD_ID, ownerLabel, topImagePath, topSharePath } from "~/utils/topShare";
import type { Route } from "./+types/top.$discordId";

// Discord tints the embed's side bar with this; gold matches the #1 spot.
export const handle = { themeColor: "#F59E0B" };

export async function loader({ params, context }: Route.LoaderArgs) {
	const { discordId } = params;
	if (!DISCORD_ID.test(discordId)) throw new Response("Not found", { status: 404 });
	const { picks, name } = await getSharedTop(discordId);
	if (!picks.length && !name) throw new Response("Not found", { status: 404 });
	const isOwner = context.get(requestUserContext)?.discordId === discordId;
	return { discordId, picks, name, isOwner };
}

export const meta: Route.MetaFunction = ({ loaderData: data }) => {
	if (!data) return [{ title: `Not found | ${SITE_NAME}` }];
	const { discordId, picks, name } = data;
	const ids = picks.map((pick) => pick.id);
	const podium = picks
		.slice(0, 3)
		.map((pick, i) => `${["🥇", "🥈", "🥉"][i]} ${pick.gameName}`)
		.join("  ");
	const more = picks.length > 3 ? `  +${picks.length - 3} more` : "";
	return pageMeta({
		title: name ? `${ownerLabel(name)} games` : "A PatientGamer’s top 10 games",
		description: picks.length ? `${podium}${more}` : "No picks yet.",
		path: topSharePath(discordId),
		image: picks.length ? topImagePath(discordId, "card", ids) : undefined,
		noIndex: true,
	});
};

export default function SharedTop({
	loaderData: { discordId, picks, name, isOwner },
}: Route.ComponentProps) {
	const ids = picks.map((pick) => pick.id);
	const alt = picks.map((pick, i) => `${i + 1}. ${pick.gameName}`).join(", ");
	return (
		<section className="mx-auto max-w-3xl py-8">
			<header className="space-y-4">
				<h1 className="text-3xl font-bold tracking-tight">{ownerLabel(name)}</h1>
				<div className="flex flex-wrap gap-2">
					{picks.length > 0 && (
						<a
							href={topImagePath(discordId, "download", ids)}
							download="pg-gotm-top-10.png"
							className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500"
						>
							<Download className="size-4" />
							Download PNG
						</a>
					)}
					<Link
						to="/top"
						className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-700 px-4 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
					>
						{isOwner ? <Pencil className="size-4" /> : null}
						{isOwner ? "Edit my list" : "Make your own"}
					</Link>
				</div>
			</header>
			{picks.length ? (
				<img
					src={topImagePath(discordId, "view", ids)}
					alt={`${ownerLabel(name)}: ${alt}`}
					width={1200}
					height={630}
					fetchPriority="high"
					className="mt-6 w-full rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/40"
				/>
			) : (
				<p className="mt-6 rounded-xl border border-dashed border-zinc-700 p-8 text-center text-sm text-zinc-400">
					No picks yet.
				</p>
			)}
		</section>
	);
}
