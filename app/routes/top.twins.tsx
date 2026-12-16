import { Link } from "react-router";
import { requestUserContext } from "~/route-context.server";
import { getVoters } from "~/server/top.server";
import { igdbCover } from "~/utils/igdbImage";
import { pageMeta, SITE_NAME } from "~/utils/seo";
import type { BallotPick } from "~/utils/topResults";
import { canMatch, findTwins, matchTwins, MIN_TWIN_PICKS, type Match } from "~/utils/topTwins";
import type { Route } from "./+types/top.twins";

// Reached from the "My twin" button on /top; not in menus or search.
export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `My twin | ${SITE_NAME}`,
		description: "Who in PatientGamers has the top 10 most like yours.",
		path: "/top/twins",
		noIndex: true,
	});

export const links: Route.LinksFunction = () => [
	{
		rel: "preload",
		href: "/fonts/bricolage-latin.woff2",
		as: "font",
		type: "font/woff2",
		crossOrigin: "anonymous",
	},
];

export async function loader({ context }: Route.LoaderArgs) {
	const user = context.get(requestUserContext);
	const voters = (await getVoters()).filter(canMatch);
	const all = matchTwins(voters);
	const groups = all.groups.map((g) => ({
		...g,
		sizes: g.members.map((m) => Math.min(voters.find((v) => v.id === m.id)?.picks.length ?? 0, 10)),
	}));
	if (!user) return { state: "signed-out" as const, groups, alone: all.alone, myId: null };

	const me = voters.find((v) => v.id === user.discordId);
	if (!me) {
		const saved = (await getVoters()).find((v) => v.id === user.discordId)?.picks.length ?? 0;
		return { state: "too-few" as const, saved, groups, alone: all.alone, myId: user.discordId };
	}
	const match = findTwins(voters, me.id, 1)?.[0];
	const twin = match && voters.find((v) => v.id === match.members[1].id);
	if (!match || !twin) return { state: "no-match" as const, groups, alone: all.alone, myId: me.id };
	return {
		state: "matched" as const,
		me: { name: me.name, picks: me.picks },
		twin: { name: twin.name, picks: twin.picks },
		match,
		groups,
		alone: all.alone,
		myId: me.id,
	};
}

const P1 = "#ff6b8b";
const P2 = "#5ee0b0";
const ROW = 48;
const DISPLAY = { fontFamily: "'Bricolage Grotesque', system-ui, sans-serif" };

function Gradient() {
	return (
		<svg width="0" height="0" className="absolute" aria-hidden>
			<defs>
				<linearGradient id="p1p2" x1="0" x2="1">
					<stop offset="0" stopColor={P1} />
					<stop offset="1" stopColor={P2} />
				</linearGradient>
			</defs>
		</svg>
	);
}

function Column({
	picks,
	shared,
	side,
}: {
	picks: BallotPick[];
	shared: Set<number>;
	side: "left" | "right";
}) {
	return (
		<ol className="flex min-w-0 flex-col">
			{picks.slice(0, 10).map((p, i) => {
				const on = shared.has(p.gameId);
				const src = igdbCover(p.gameCover, "t_cover_small");
				return (
					<li
						key={p.gameId}
						className={`flex items-center gap-2.5 ${side === "right" ? "flex-row-reverse text-right" : ""} ${on ? "" : "opacity-35"}`}
						style={{ height: ROW }}
					>
						<span
							className="w-5 shrink-0 text-center text-sm font-bold tabular-nums"
							style={{ color: on ? (side === "left" ? P1 : P2) : "#71717a" }}
						>
							{i + 1}
						</span>
						{src ? (
							<img
								src={src}
								alt=""
								width={30}
								height={40}
								className="h-10 w-[30px] shrink-0 rounded-[3px] object-cover"
							/>
						) : null}
						<span
							className={`min-w-0 truncate text-[13px] leading-tight sm:text-[15px] ${on ? "font-semibold text-white" : "text-zinc-300"}`}
						>
							{p.gameName}
						</span>
					</li>
				);
			})}
		</ol>
	);
}

/** Rank-to-rank lines between two or more lists, as a small glyph. */
function MiniLadder({ group, sizes }: { group: Match; sizes: number[] }) {
	const cols = group.members.length;
	const gap = Math.min(26, 40 / (cols - 1));
	const w = 18 + (cols - 1) * gap;
	const y = (rank: number) => 3 + (rank - 1) * 3.6;
	const x = (c: number) => 9 + c * gap;
	return (
		<svg width={w} height={40} viewBox={`0 0 ${w} 40`} aria-hidden>
			{group.members.map((_, c) =>
				Array.from({ length: 10 }, (_, i) => (
					<circle
						key={`${c}-${i}`}
						cx={x(c)}
						cy={y(i + 1)}
						r={1.2}
						fill={i < sizes[c] ? "#52525b" : "#27272a"}
					/>
				)),
			)}
			{group.shared.map((game) => (
				<polyline
					key={game.gameId}
					points={game.ranks
						.map((r, c) => (r ? `${x(c)},${y(r)}` : null))
						.filter(Boolean)
						.join(" ")}
					fill="none"
					stroke="url(#p1p2)"
					strokeWidth={1.6}
					strokeLinecap="round"
				/>
			))}
		</svg>
	);
}

function Nudge({ children }: { children: React.ReactNode }) {
	return (
		<div className="py-10 text-center">
			<p className="text-lg text-zinc-300">{children}</p>
			<Link
				to="/top"
				className="mt-4 inline-flex h-10 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500"
			>
				Edit my top 10
			</Link>
		</div>
	);
}

export default function TopTwins({ loaderData }: Route.ComponentProps) {
	const data = loaderData;
	const { groups, alone, myId } = data;

	return (
		<section className="mx-auto max-w-4xl py-8" style={DISPLAY}>
			<Gradient />

			{data.state === "matched" ? (
				<>
					<h1 className="text-center text-[clamp(2.25rem,6vw,4.5rem)] font-extrabold leading-[0.95] tracking-[-0.03em]">
						<span style={{ color: P1 }}>{data.me.name}</span>
						<span className="mx-3 font-light text-zinc-600">×</span>
						<span style={{ color: P2 }}>{data.twin.name}</span>
					</h1>
					<p className="mt-4 text-center text-lg text-zinc-400">
						{data.match.sharedCount} games in common, {data.match.score}% match
					</p>

					<div className="mt-10 grid grid-cols-[minmax(0,1fr)_36px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)]">
						<Column
							picks={data.me.picks}
							shared={new Set(data.match.shared.map((g) => g.gameId))}
							side="left"
						/>
						<svg
							className="w-full"
							style={{ height: ROW * Math.max(data.me.picks.length, data.twin.picks.length, 1) }}
							viewBox={`0 0 100 ${ROW * Math.max(data.me.picks.length, data.twin.picks.length, 1)}`}
							preserveAspectRatio="none"
							aria-hidden
						>
							{data.match.shared.map((g) => {
								const [a, b] = g.ranks as number[];
								const y1 = (a - 0.5) * ROW;
								const y2 = (b - 0.5) * ROW;
								return (
									<path
										key={g.gameId}
										d={`M0 ${y1} C50 ${y1}, 50 ${y2}, 100 ${y2}`}
										fill="none"
										stroke="url(#p1p2)"
										strokeWidth={3}
										vectorEffect="non-scaling-stroke"
									/>
								);
							})}
						</svg>
						<Column
							picks={data.twin.picks}
							shared={new Set(data.match.shared.map((g) => g.gameId))}
							side="right"
						/>
					</div>
				</>
			) : data.state === "too-few" ? (
				<Nudge>
					Add at least {MIN_TWIN_PICKS} games to your top 10 to find your twin.
					{data.saved > 0 && ` You have ${data.saved}.`}
				</Nudge>
			) : data.state === "no-match" ? (
				<Nudge>Nobody shares a game with your list yet. Check back as more lists come in.</Nudge>
			) : (
				<Nudge>Sign in and save your top 10 to find your twin.</Nudge>
			)}

			{groups.length > 0 && (
				<>
					<h2 className="mt-20 text-2xl font-extrabold tracking-tight">Everyone else</h2>
					<ol className="mt-4 divide-y divide-zinc-800/80 border-y border-zinc-800/80">
						{groups.map((g) => {
							const mine = g.members.some((m) => m.id === myId);
							return (
								<li
									key={g.members.map((m) => m.id).join()}
									className={`flex items-center gap-4 py-3 ${mine ? "bg-white/[0.03]" : ""}`}
								>
									<span className="flex w-16 shrink-0 justify-center">
										<MiniLadder group={g} sizes={g.sizes} />
									</span>
									<div className="min-w-0 flex-1">
										<p className="truncate font-semibold">
											{g.members.map((m) => m.name).join(g.members.length > 2 ? ", " : " × ")}
										</p>
										<p className="truncate text-sm text-zinc-500">
											{g.shared.map((s) => s.gameName).join(", ")}
										</p>
									</div>
									<span className="shrink-0 text-right text-sm text-zinc-400 tabular-nums">
										<b className="text-lg text-zinc-100">{g.sharedCount}</b> shared
									</span>
								</li>
							);
						})}
					</ol>
					{alone.length > 0 && (
						<p className="mt-6 text-sm text-zinc-500">
							No match yet: {alone.map((a) => a.name).join(", ")}.
						</p>
					)}
				</>
			)}
		</section>
	);
}
