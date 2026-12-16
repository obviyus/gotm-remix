import { Link, redirect } from "react-router";
import { requestUserContext } from "~/route-context.server";
import { getVoters } from "~/server/top.server";
import { igdbCover } from "~/utils/igdbImage";
import { pageMeta, SITE_NAME } from "~/utils/seo";
import type { BallotPick } from "~/utils/topResults";
import { canMatch, findTwins, MIN_TWIN_PICKS, type Twin } from "~/utils/topTwins";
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
	if (!user) throw redirect("/auth/discord?returnTo=/top");
	const everyone = await getVoters();
	const me = everyone.find((v) => v.id === user.discordId);
	if (!me || !canMatch(me)) return { state: "too-few" as const, saved: me?.picks.length ?? 0 };
	const voters = everyone.filter(canMatch);
	// Only your own comparisons leave the server; nobody else's pairings.
	const [twin, ...others] = findTwins(voters, me.id, 11) ?? [];
	if (!twin) return { state: "no-match" as const };
	return {
		state: "matched" as const,
		me: { name: me.name, picks: me.picks.slice(0, 10), size: Math.min(me.picks.length, 10) },
		twin: { ...twin, picks: voters.find((v) => v.id === twin.id)!.picks.slice(0, 10) },
		others,
	};
}

const P1 = "#ff6b8b";
const P2 = "#5ee0b0";
const ROW = 48;
const DISPLAY = { fontFamily: "'Bricolage Grotesque', system-ui, sans-serif" };

function Gradient() {
	// User-space units: a flat line (same rank on both lists) has no height,
	// and a bounding-box gradient would leave it unpainted.
	return (
		<svg width="0" height="0" className="absolute" aria-hidden>
			<defs>
				<linearGradient id="p1p2" gradientUnits="userSpaceOnUse" x1="0" x2="100" y1="0" y2="0">
					<stop offset="0" stopColor={P1} />
					<stop offset="1" stopColor={P2} />
				</linearGradient>
				<linearGradient id="p1p2-mini" gradientUnits="userSpaceOnUse" x1="9" x2="35" y1="0" y2="0">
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

/** Your ranks on the left, theirs on the right, shared games joined. */
function MiniLadder({ twin, mySize }: { twin: Twin; mySize: number }) {
	const y = (rank: number) => 3 + (rank - 1) * 3.6;
	const sizes = [mySize, twin.size];
	return (
		<svg width={44} height={40} viewBox="0 0 44 40" aria-hidden>
			{[9, 35].map((x, c) =>
				Array.from({ length: 10 }, (_, i) => (
					<circle
						key={`${c}-${i}`}
						cx={x}
						cy={y(i + 1)}
						r={1.2}
						fill={i < sizes[c] ? "#52525b" : "#27272a"}
					/>
				)),
			)}
			{twin.shared.map((game) => (
				<line
					key={game.gameId}
					x1={9}
					y1={y(game.ranks[0])}
					x2={35}
					y2={y(game.ranks[1])}
					stroke="url(#p1p2-mini)"
					strokeWidth={1.6}
					strokeLinecap="round"
				/>
			))}
		</svg>
	);
}

/** Both names at one size, sized to the longer one, with the × always centred. */
function Heading({ me, twin }: { me: string; twin: string }) {
	const longest = Math.max(Array.from(me).length, Array.from(twin).length);
	const fontSize = `clamp(1.75rem, calc(min(100vw - 3rem, 56rem) / ${(longest * 1.1 + 1.6).toFixed(2)}), 4.5rem)`;
	return (
		<h1
			className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center font-extrabold leading-[1.05] tracking-[-0.03em]"
			style={{ fontSize }}
		>
			<span className="text-right text-balance break-words" style={{ color: P1 }}>
				{me}
			</span>
			<span className="px-[0.25em] font-light text-zinc-600">×</span>
			<span className="text-balance break-words" style={{ color: P2 }}>
				{twin}
			</span>
		</h1>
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

export default function TopTwins({ loaderData: data }: Route.ComponentProps) {
	if (data.state === "too-few") {
		return (
			<Nudge>
				Add at least {MIN_TWIN_PICKS} games to your top 10 to find your twin.
				{data.saved > 0 && ` You have ${data.saved}.`}
			</Nudge>
		);
	}
	if (data.state === "no-match") {
		return (
			<Nudge>Nobody shares a game with your list yet. Check back as more lists come in.</Nudge>
		);
	}

	const { me, twin, others } = data;
	const shared = new Set(twin.shared.map((g) => g.gameId));
	const rows = Math.max(me.picks.length, twin.picks.length, 1);
	return (
		<section className="mx-auto max-w-4xl py-8" style={DISPLAY}>
			<Gradient />
			<Heading me={me.name} twin={twin.name} />
			<p className="mt-4 text-center text-lg text-zinc-400">
				{twin.sharedCount} {twin.sharedCount === 1 ? "game" : "games"} in common, {twin.score}%
				match
			</p>

			<div className="mt-10 grid grid-cols-[minmax(0,1fr)_36px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)]">
				<Column picks={me.picks} shared={shared} side="left" />
				<svg
					className="w-full"
					style={{ height: ROW * rows }}
					viewBox={`0 0 100 ${ROW * rows}`}
					preserveAspectRatio="none"
					aria-hidden
				>
					{twin.shared.map((g) => {
						const y1 = (g.ranks[0] - 0.5) * ROW;
						const y2 = (g.ranks[1] - 0.5) * ROW;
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
				<Column picks={twin.picks} shared={shared} side="right" />
			</div>

			{others.length > 0 && (
				<>
					<h2 className="mt-20 text-2xl font-extrabold tracking-tight">Others close to you</h2>
					<ol className="mt-4 divide-y divide-zinc-800/80 border-y border-zinc-800/80">
						{others.map((other) => (
							<li key={other.id} className="flex items-center gap-4 py-3">
								<span className="flex w-12 shrink-0 justify-center">
									<MiniLadder twin={other} mySize={me.size} />
								</span>
								<div className="min-w-0 flex-1">
									<p className="truncate font-semibold">{other.name}</p>
									<p className="truncate text-sm text-zinc-500">
										{other.shared.map((s) => s.gameName).join(", ")}
									</p>
								</div>
								<span className="shrink-0 text-right text-sm text-zinc-400 tabular-nums">
									<b className="text-lg text-zinc-100">{other.sharedCount}</b> shared
								</span>
							</li>
						))}
					</ol>
				</>
			)}
		</section>
	);
}
