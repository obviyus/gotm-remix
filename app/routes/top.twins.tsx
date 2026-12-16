import { Link } from "react-router";
import { requestUserContext } from "~/route-context.server";
import { getVoters } from "~/server/top.server";
import { igdbCover } from "~/utils/igdbImage";
import { pageMeta, SITE_NAME } from "~/utils/seo";
import { findTwins, matchTwins, type Match } from "~/utils/topTwins";
import type { Route } from "./+types/top.twins";

// Unlisted, like /top/results.
export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `GOTM twins | ${SITE_NAME}`,
		description: "Who in PatientGamers has the top 10 most like yours.",
		path: "/top/twins",
		noIndex: true,
	});

export async function loader({ context }: Route.LoaderArgs) {
	const user = context.get(requestUserContext);
	const voters = await getVoters();
	const results = matchTwins(voters);
	const myGroup = user
		? (results.groups.find((g) => g.members.some((m) => m.id === user.discordId)) ?? null)
		: null;
	return {
		...results,
		me: user ? (voters.find((v) => v.id === user.discordId)?.name ?? null) : null,
		signedIn: Boolean(user),
		myId: user?.discordId ?? null,
		myTwins: user ? findTwins(voters, user.discordId) : null,
		myGroup,
	};
}

const initials = (name: string) =>
	name
		.replace(/[^\p{L}\p{N} ]/gu, "")
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => Array.from(w)[0]?.toUpperCase())
		.join("") || "?";

const hue = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

function Avatar({
	id,
	name,
	size = "size-10 text-sm",
}: {
	id: string;
	name: string;
	size?: string;
}) {
	return (
		<span
			className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-zinc-950 ${size}`}
			style={{
				background: `linear-gradient(135deg, hsl(${hue(id)} 70% 55%), hsl(${hue(id) + 40} 70% 35%))`,
			}}
			title={name}
		>
			{initials(name)}
		</span>
	);
}

function Covers({ match, size }: { match: Match; size: "lg" | "sm" }) {
	const dims = size === "lg" ? "h-[88px] w-[66px]" : "h-14 w-[42px]";
	return (
		<ul className="flex flex-wrap gap-2">
			{match.shared.map((game) => {
				const cover = igdbCover(game.gameCover, size === "lg" ? "t_cover_big" : "t_cover_small");
				return (
					<li key={game.gameId} className="group relative" title={game.gameName}>
						{cover ? (
							<img
								src={cover}
								alt={game.gameName}
								loading="lazy"
								className={`${dims} rounded-md object-cover`}
							/>
						) : (
							<span className={`${dims} flex items-center rounded-md bg-zinc-800 p-1 text-[10px]`}>
								{game.gameName}
							</span>
						)}
						<span className="absolute inset-x-0 bottom-0 flex justify-center gap-0.5 rounded-b-md bg-black/75 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-200">
							{game.ranks.map((r, i) => (r ? <span key={i}>#{r}</span> : null))}
						</span>
					</li>
				);
			})}
		</ul>
	);
}

function TwinHero({ twin, me, myId }: { twin: Match; me: string; myId: string }) {
	const other = twin.members.find((m) => m.id !== myId)!;
	return (
		<div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-fuchsia-600 via-violet-700 to-blue-800 p-6 sm:p-8">
			<div
				className="absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl"
				aria-hidden
			/>
			<p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">
				Your GOTM twin
			</p>
			<div className="mt-5 flex items-center">
				<Avatar id={myId} name={me} size="size-12 text-base sm:size-16 sm:text-xl" />
				<span className="-ml-3">
					<Avatar id={other.id} name={other.name} size="size-12 text-base sm:size-16 sm:text-xl" />
				</span>
				<div className="ml-4 min-w-0">
					<h2 className="break-words text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
						{other.name}
					</h2>
					<p className="text-white/80">
						<b className="text-white">{twin.score}% match</b> · {twin.sharedCount} shared{" "}
						{twin.sharedCount === 1 ? "game" : "games"}
					</p>
				</div>
			</div>
			<div className="mt-6">
				<Covers match={twin} size="lg" />
			</div>
			<p className="mt-4 text-xs text-white/60">
				Labels: your rank, then theirs. The % weighs a shared #1 above a shared #10.
			</p>
		</div>
	);
}

function GroupRow({ group, mine }: { group: Match; mine: boolean }) {
	const poly = group.members.length > 2;
	return (
		<li
			className={`rounded-xl border p-4 ${mine ? "border-fuchsia-500/60 bg-fuchsia-500/10" : "border-zinc-800 bg-zinc-900/60"}`}
		>
			<div className="flex flex-wrap items-center gap-3">
				<div className="flex">
					{group.members.map((m, i) => (
						<span key={m.id} className={i ? "-ml-2" : ""}>
							<Avatar id={m.id} name={m.name} size="size-9 text-xs" />
						</span>
					))}
				</div>
				<div className="min-w-0 flex-1">
					<p className="font-semibold leading-tight">
						{group.members.map((m) => m.name).join(poly ? ", " : " & ")}
					</p>
					<p className="mt-0.5 text-xs text-zinc-400">
						{poly && (
							<span className="mr-2 rounded bg-pink-500/20 px-1.5 py-0.5 font-semibold text-pink-300">
								Polycule
							</span>
						)}
						{group.sharedCount} shared · {group.score}% match
						{mine && <span className="ml-2 font-semibold text-fuchsia-300">← you</span>}
					</p>
				</div>
				<Covers match={group} size="sm" />
			</div>
		</li>
	);
}

export default function TopTwins({ loaderData }: Route.ComponentProps) {
	const { voters, groups, alone, me, myId, myTwins, myGroup, signedIn } = loaderData;
	const twin = myTwins?.[0];
	const polycules = groups.filter((g) => g.members.length > 2).length;

	return (
		<section className="mx-auto max-w-3xl space-y-10 py-8">
			<header>
				<p className="text-sm font-semibold uppercase tracking-widest text-fuchsia-300">
					PatientGamers · Top 10 twins
				</p>
				<h1 className="mt-2 text-4xl font-extrabold tracking-tight">Who voted most like you?</h1>
				<p className="mt-3 max-w-prose text-zinc-400">
					Everyone with a saved top 10 gets paired with whoever shares the most games with them,
					biggest overlap first. If several people tie, they all go together.
				</p>
			</header>

			{twin && me && myId ? (
				<div className="space-y-3">
					<TwinHero twin={twin} me={me} myId={myId} />
					{myTwins.length > 1 && (
						<p className="text-sm text-zinc-400">
							Runners-up:{" "}
							{myTwins.slice(1).map((t, i) => {
								const other = t.members.find((m) => m.id !== myId)!;
								return (
									<span key={other.id}>
										{i ? ", " : ""}
										<b className="text-zinc-200">{other.name}</b> ({t.sharedCount} shared, {t.score}
										%)
									</span>
								);
							})}
							{myGroup && !myGroup.members.some((m) => m.id === twin.members[1].id) && (
								<> · Your twin was already taken, so you were paired below.</>
							)}
						</p>
					)}
				</div>
			) : (
				<div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 text-zinc-300">
					{signedIn ? <>Save a top 10 to find your twin.</> : <>Sign in to see your twin.</>}{" "}
					<Link to="/top" className="font-semibold text-blue-300 hover:underline">
						Go to your top 10 →
					</Link>
				</div>
			)}

			<div>
				<div className="mb-3 flex items-end justify-between">
					<h2 className="text-lg font-bold">Everyone, paired up</h2>
					<span className="text-xs text-zinc-500">
						{voters} lists · {groups.length - polycules} pairs · {polycules} polycules
					</span>
				</div>
				<ol className="space-y-2">
					{groups.map((group) => (
						<GroupRow
							key={group.members.map((m) => m.id).join()}
							group={group}
							mine={group === myGroup || group.members.some((m) => m.id === myId)}
						/>
					))}
				</ol>
			</div>

			{alone.length > 0 && (
				<div className="rounded-xl border border-dashed border-zinc-700 p-4 text-sm text-zinc-400">
					<b className="text-zinc-200">Left without a match:</b>{" "}
					{alone.map((a) => a.name).join(", ")}. Nobody still single shares a game with them.
				</div>
			)}
		</section>
	);
}
