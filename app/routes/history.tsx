import { CalendarDays } from "lucide-react";
import { Link } from "react-router";
import { db } from "~/server/database.server";
import { getMonths } from "~/server/month.server";
import type { Nomination } from "~/types";
import { categoryWinnerLabel } from "~/utils/categoryLabels";
import { SITE_NAME, pageMeta } from "~/utils/seo";
import type { Route } from "./+types/history";
import { igdbCover } from "~/utils/igdbImage";
import { monthName } from "~/utils/monthName";

type HistoryWinner = {
	gameId: string;
	gameName: string;
	gameCover: string | null;
	short: boolean;
};

type HistoryMonth = {
	id: number;
	year: number;
	month: number;
	themeName: string | null;
	longLabel: string;
	shortLabel: string;
	winners: HistoryWinner[];
};

export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `Past Winners | ${SITE_NAME}`,
		description:
			"Every month the PatientGamers Discord has played, with the theme and the winning games for each.",
		path: "/history",
	});

export async function loader() {
	const [allMonths, winnersResult] = await Promise.all([
		getMonths(),
		db.execute({
			sql: `SELECT game_id,
			             month_id,
			             nomination_id,
			             short,
			             game_name,
			             game_year,
			             game_cover,
			             game_url
			      FROM winners`,
			args: [],
		}),
	]);

	const winnersByMonth = new Map<number, Nomination[]>();
	for (const row of winnersResult.rows) {
		const monthId = Number(row.month_id);
		const existing = winnersByMonth.get(monthId) ?? [];
		existing.push({
			id: Number(row.nomination_id),
			gameId: String(row.game_id),
			monthId,
			short: Boolean(row.short),
			gameName: String(row.game_name),
			gameYear: String(row.game_year),
			gameCover: String(row.game_cover),
			gameUrl: String(row.game_url),
			jurySelected: true,
			discordId: "",
			pitches: [],
		});
		winnersByMonth.set(monthId, existing);
	}

	// Only what the cards render: the page lists every month, so full theme and
	// nomination objects would dominate the hydration payload.
	const months: HistoryMonth[] = allMonths
		.filter((month) => month.status !== "nominating")
		.map((month) => ({
			id: month.id,
			year: month.year,
			month: month.month,
			themeName: month.theme?.name ?? null,
			longLabel: month.longLabel,
			shortLabel: month.shortLabel,
			winners:
				month.status === "voting"
					? []
					: (winnersByMonth.get(month.id) ?? []).map((winner) => ({
							gameId: winner.gameId,
							gameName: winner.gameName,
							gameCover: winner.gameCover ?? null,
							short: winner.short,
						})),
		}));

	return { months };
}

// One trophy path rendered once and referenced per winner: the page lists ~200
// winners, and a full inline icon each was ~20% of the HTML.
function TrophySprite() {
	return (
		<svg aria-hidden="true" className="hidden">
			<symbol
				id="i-trophy"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2" />
				<path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2" />
				<path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3" />
				<path d="M4 22h16" />
				<path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" />
				<path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" />
			</symbol>
		</svg>
	);
}

function WinnerRow({
	winner,
	label,
	labelClass,
}: {
	winner: HistoryWinner;
	label: string;
	labelClass: string;
}) {
	const cover = igdbCover(winner.gameCover, "t_cover_small");
	return (
		<div className="flex items-start gap-3">
			{cover && (
				<img
					src={cover}
					alt={winner.gameName}
					width={48}
					height={64}
					loading="lazy"
					className="h-16 w-12 rounded object-cover shadow-sm"
				/>
			)}
			<div>
				<div className={`mb-0.5 flex items-center text-xs font-medium ${labelClass}`}>
					<svg aria-hidden="true" className="mr-1 h-3.5 w-3.5">
						<use href="#i-trophy" />
					</svg>
					{label}
				</div>
				<div className="text-sm font-medium text-zinc-200 group-hover:text-white">
					{winner.gameName}
				</div>
			</div>
		</div>
	);
}

export default function History({ loaderData }: Route.ComponentProps) {
	const { months } = loaderData;

	const monthsByYear = new Map<number, HistoryMonth[]>();
	for (const month of months) {
		const yearMonths = monthsByYear.get(month.year) ?? [];
		yearMonths.push(month);
		monthsByYear.set(month.year, yearMonths);
	}
	const years = [...monthsByYear.keys()].sort((a, b) => b - a);

	return (
		<div className="mx-auto max-w-7xl mt-8 px-2 sm:px-4 lg:px-6">
			<TrophySprite />
			{years.map((year) => (
				<section
					key={year}
					// Off-screen years skip layout and paint until scrolled near.
					className="mb-10 [content-visibility:auto] [contain-intrinsic-size:auto_900px]"
				>
					<h2 className="mb-6 flex items-center gap-4 text-xl font-semibold text-zinc-300">
						<span className="h-px flex-1 bg-zinc-700" aria-hidden="true" />
						<span className="flex items-center gap-1.5">
							<CalendarDays className="h-5 w-5 text-zinc-400" aria-hidden="true" />
							{year}
						</span>
						<span className="h-px flex-1 bg-zinc-700" aria-hidden="true" />
					</h2>
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{(monthsByYear.get(year) ?? []).map((month) => {
							const { winners } = month;
							return (
								<Link
									key={month.id}
									to={`/history/${month.id}`}
									prefetch="intent"
									className="group block rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 transition hover:scale-[1.02] hover:border-blue-500/60 hover:shadow-lg hover:shadow-blue-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900"
								>
									<h3 className="text-xl font-semibold leading-none text-zinc-100">
										{monthName(month.month)}
									</h3>
									{month.themeName && (
										<span className="mt-1.5 inline-block max-w-full break-words rounded-md bg-blue-700/30 px-2 py-0.5 text-xs font-medium text-blue-300">
											{month.themeName}
										</span>
									)}
									{winners.length > 0 && (
										<div className="mt-9 space-y-3">
											{winners
												.filter((w) => !w.short)
												.map((winner) => (
													<WinnerRow
														key={winner.gameId}
														winner={winner}
														label={categoryWinnerLabel(month.longLabel)}
														labelClass="text-blue-400"
													/>
												))}
											{winners
												.filter((w) => w.short)
												.map((winner) => (
													<WinnerRow
														key={winner.gameId}
														winner={winner}
														label={categoryWinnerLabel(month.shortLabel)}
														labelClass="text-emerald-400"
													/>
												))}
										</div>
									)}
								</Link>
							);
						})}
					</div>
				</section>
			))}
		</div>
	);
}
