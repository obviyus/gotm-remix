import { getTopResults } from "~/server/top.server";
import { igdbCover } from "~/utils/igdbImage";
import { pageMeta, SITE_NAME } from "~/utils/seo";
import type { RankedGame } from "~/utils/topResults";
import type { Route } from "./+types/top.results";

// Unlisted: not linked from any menu or page, kept out of search and the sitemap.
export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `Community top 10 | ${SITE_NAME}`,
		description: "The PatientGamers community's favourite games, from everyone's top-10 lists.",
		path: "/top/results",
		noIndex: true,
	});

export async function loader() {
	const results = await getTopResults();
	const { ranked } = results;
	const year = (game: RankedGame) => Number.parseInt(game.gameYear, 10) || null;
	const dated = ranked.filter((game) => year(game));
	const pick = (compare: (a: RankedGame, b: RankedGame) => number, pool = ranked) =>
		[...pool].sort(compare)[0] ?? null;
	return {
		...results,
		ranked: ranked.slice(0, 15),
		distinctFirsts: ranked.filter((game) => game.firstPlaceVotes > 0).length,
		facts: {
			mostFirst: pick((a, b) => b.firstPlaceVotes - a.firstPlaceVotes || a.place - b.place),
			mostLists: pick((a, b) => b.lists - a.lists || a.place - b.place),
			bestAverage: pick(
				(a, b) => a.averageRank - b.averageRank || b.lists - a.lists,
				ranked.filter((game) => game.lists >= 2),
			),
			oldest: pick((a, b) => year(a)! - year(b)! || a.place - b.place, dated),
			newest: pick((a, b) => year(b)! - year(a)! || a.place - b.place, dated),
		},
	};
}

const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;

const PODIUM_TONE = [
	"from-amber-200 to-amber-500 text-amber-950",
	"from-zinc-100 to-zinc-400 text-zinc-900",
	"from-orange-300 to-orange-700 text-orange-950",
];

function PlaceBadge({ place, large }: { place: number; large: boolean }) {
	const tone = PODIUM_TONE[place - 1] ?? "from-zinc-700 to-zinc-800 text-zinc-100";
	return (
		<span
			className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-extrabold tabular-nums ${tone} ${large ? "size-10 text-lg" : "size-8 text-sm"}`}
		>
			{place}
		</span>
	);
}

/** How many lists put the game at each position, #1 on the left. */
function Positions({ positions }: { positions: number[] }) {
	const max = Math.max(...positions, 1);
	return (
		<div className="flex h-9 gap-0.5" aria-hidden>
			{positions.map((count, i) => (
				<div key={i} className="flex h-full w-2 flex-col justify-end" title={`#${i + 1}: ${count}`}>
					<div
						className={count ? "rounded-sm bg-blue-400" : "rounded-sm bg-zinc-700/60"}
						style={{ height: count ? `${Math.max(18, (count / max) * 100)}%` : 3 }}
					/>
				</div>
			))}
		</div>
	);
}

function Row({ game, leader, ballots }: { game: RankedGame; leader: number; ballots: number }) {
	const podium = game.place <= 3;
	const cover = igdbCover(game.gameCover, podium ? "t_cover_big" : "t_cover_small");
	return (
		<li
			className={`relative overflow-hidden rounded-xl border ${podium ? "border-zinc-700 bg-zinc-800/60" : "border-zinc-800 bg-zinc-900/60"}`}
		>
			<div
				className="absolute inset-y-0 left-0 bg-blue-500/[0.07]"
				style={{ width: `${(game.points / leader) * 100}%` }}
				aria-hidden
			/>
			<div className={`relative flex items-center gap-3 ${podium ? "p-4" : "p-3"}`}>
				<PlaceBadge place={game.place} large={podium} />
				{cover ? (
					<img
						src={cover}
						alt=""
						width={podium ? 66 : 42}
						height={podium ? 88 : 56}
						loading="lazy"
						className={`shrink-0 rounded-md object-cover ${podium ? "h-[88px] w-[66px]" : "h-14 w-[42px]"}`}
					/>
				) : null}
				<div className="min-w-0 flex-1">
					<h2 className={`font-semibold leading-tight ${podium ? "text-lg" : "text-base"}`}>
						{game.gameName}
						{game.gameYear ? (
							<span className="ml-1.5 text-sm font-normal text-zinc-400">{game.gameYear}</span>
						) : null}
					</h2>
					<p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
						<span>
							<b className="font-semibold text-zinc-200">{game.lists}</b>{" "}
							{game.lists === 1 ? "list" : "lists"} · {pct(game.lists, ballots)}
						</span>
						{game.firstPlaceVotes > 0 && (
							<span>
								<b className="font-semibold text-amber-300">{game.firstPlaceVotes}×</b> #1
							</span>
						)}
						<span>
							avg <b className="font-semibold text-zinc-200">#{game.averageRank.toFixed(1)}</b>
						</span>
						<span>
							best <b className="font-semibold text-zinc-200">#{game.bestRank}</b>
						</span>
					</p>
				</div>
				<div className="hidden sm:block">
					<Positions positions={game.positions} />
				</div>
				<div className="w-14 shrink-0 text-right">
					<div
						className={`font-extrabold tabular-nums leading-none ${podium ? "text-2xl" : "text-xl"}`}
					>
						{game.points}
					</div>
					<div className="mt-1 text-[11px] uppercase tracking-wide text-zinc-500">pts</div>
				</div>
			</div>
		</li>
	);
}

function Stat({ value, label, note }: { value: string; label: string; note?: string }) {
	return (
		<div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
			<div className="text-2xl font-extrabold tabular-nums">{value}</div>
			<div className="mt-1 text-sm text-zinc-300">{label}</div>
			{note ? <div className="mt-0.5 text-xs text-zinc-500">{note}</div> : null}
		</div>
	);
}

function Fact({ label, game, detail }: { label: string; game: RankedGame | null; detail: string }) {
	if (!game) return null;
	const cover = igdbCover(game.gameCover, "t_cover_small");
	return (
		<div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
			{cover ? (
				<img
					src={cover}
					alt=""
					width={42}
					height={56}
					loading="lazy"
					className="h-14 w-[42px] shrink-0 rounded-md object-cover"
				/>
			) : null}
			<div className="min-w-0">
				<div className="text-xs font-medium uppercase tracking-wide text-blue-300">{label}</div>
				<div className="truncate font-semibold">{game.gameName}</div>
				<div className="text-xs text-zinc-400">{detail}</div>
			</div>
		</div>
	);
}

export default function TopResults({ loaderData }: Route.ComponentProps) {
	const {
		ballots,
		fullBallots,
		averageLength,
		distinctGames,
		singleListGames,
		ranked,
		decades,
		facts,
		distinctFirsts,
	} = loaderData;
	const top = ranked.filter((game) => game.place <= 10);
	const missed = ranked.filter((game) => game.place > 10).slice(0, 5);
	const leader = ranked[0]?.points ?? 1;
	const busiest = Math.max(...decades.map((d) => d.picks), 1);
	const totalPicks = decades.reduce((sum, d) => sum + d.picks, 0);

	if (!ballots) {
		return <p className="py-16 text-center text-zinc-400">No lists yet.</p>;
	}

	return (
		<section className="mx-auto max-w-3xl space-y-10 py-8">
			<header>
				<p className="text-sm font-semibold uppercase tracking-widest text-blue-300">
					PatientGamers · Community poll
				</p>
				<h1 className="mt-2 text-4xl font-extrabold tracking-tight">The community top 10</h1>
				<p className="mt-3 max-w-prose text-zinc-400">
					Every saved list, added up with a Borda count: a #1 pick earns 10 points, #2 earns 9, down
					to 1 point for #10. Ties share a place. Updates as people edit their lists.
				</p>
			</header>

			<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
				<Stat value={String(ballots)} label="Lists" note={`${fullBallots} with all 10 picks`} />
				<Stat
					value={String(distinctGames)}
					label="Games named"
					note={`${pct(singleListGames, distinctGames)} on just one list`}
				/>
				<Stat value={averageLength.toFixed(1)} label="Picks per list" note="on average" />
				<Stat
					value={String(ranked[0]?.points ?? 0)}
					label="Top score"
					note={`of ${ballots * 10} possible`}
				/>
			</div>

			<div>
				<div className="mb-3 flex items-end justify-between text-xs text-zinc-500">
					<span>Bar behind each row: points vs #1</span>
					<span className="hidden sm:inline">Columns: lists ranking it #1 → #10</span>
				</div>
				<ol className="space-y-2">
					{top.map((game) => (
						<Row key={game.gameId} game={game} leader={leader} ballots={ballots} />
					))}
				</ol>
			</div>

			{missed.length > 0 && (
				<div>
					<h2 className="mb-3 text-lg font-bold">Just missed</h2>
					<ol className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-900/60">
						{missed.map((game) => (
							<li key={game.gameId} className="flex items-center gap-3 px-4 py-2.5 text-sm">
								<span className="w-6 font-bold tabular-nums text-zinc-500">{game.place}</span>
								<span className="min-w-0 flex-1 truncate">
									{game.gameName} <span className="text-zinc-500">{game.gameYear}</span>
								</span>
								<span className="text-xs text-zinc-500">
									{game.lists} {game.lists === 1 ? "list" : "lists"}
								</span>
								<span className="w-12 text-right font-bold tabular-nums">{game.points}</span>
							</li>
						))}
					</ol>
				</div>
			)}

			<div>
				<h2 className="mb-3 text-lg font-bold">By the numbers</h2>
				<div className="grid gap-3 sm:grid-cols-2">
					<Fact
						label="Most #1 votes"
						game={facts.mostFirst}
						detail={facts.mostFirst ? `Top pick on ${facts.mostFirst.firstPlaceVotes} lists` : ""}
					/>
					<Fact
						label="On the most lists"
						game={facts.mostLists}
						detail={
							facts.mostLists
								? `${facts.mostLists.lists} of ${ballots} lists (${pct(facts.mostLists.lists, ballots)})`
								: ""
						}
					/>
					<Fact
						label="Highest average rank"
						game={facts.bestAverage}
						detail={
							facts.bestAverage
								? `Avg #${facts.bestAverage.averageRank.toFixed(1)} across ${facts.bestAverage.lists} lists`
								: ""
						}
					/>
					<Fact
						label="Oldest pick"
						game={facts.oldest}
						detail={
							facts.oldest
								? `${facts.oldest.gameYear}, still on ${facts.oldest.lists} ${facts.oldest.lists === 1 ? "list" : "lists"}`
								: ""
						}
					/>
					<Fact
						label="Newest pick"
						game={facts.newest}
						detail={facts.newest ? `Released ${facts.newest.gameYear}` : ""}
					/>
					<div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
						<div className="flex h-14 w-[42px] shrink-0 items-center justify-center rounded-md bg-amber-400/15 text-xl font-extrabold text-amber-300">
							#1
						</div>
						<div className="min-w-0">
							<div className="text-xs font-medium uppercase tracking-wide text-blue-300">
								Different #1s
							</div>
							<div className="font-semibold">
								{distinctFirsts} games across {ballots} lists
							</div>
							<div className="text-xs text-zinc-400">
								{distinctFirsts >= ballots * 0.6
									? "Very little agreement at the top"
									: "A clear favourite at the top"}
							</div>
						</div>
					</div>
				</div>
			</div>

			{decades.length > 0 && (
				<div>
					<h2 className="mb-3 text-lg font-bold">Picks by decade</h2>
					<div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
						{decades.map(({ decade, picks }) => (
							<div key={decade} className="flex items-center gap-3 text-sm">
								<span className="w-12 tabular-nums text-zinc-400">{decade}s</span>
								<div className="h-3 flex-1 rounded-full bg-zinc-800">
									<div
										className="h-3 rounded-full bg-blue-500"
										style={{ width: `${(picks / busiest) * 100}%` }}
									/>
								</div>
								<span className="w-16 text-right tabular-nums text-zinc-300">
									{picks} <span className="text-zinc-500">· {pct(picks, totalPicks)}</span>
								</span>
							</div>
						))}
					</div>
				</div>
			)}
		</section>
	);
}
