import { useState } from "react";
import { Link } from "react-router";
import GameCard from "~/components/GameCard";
import PitchesModal from "~/components/PitchesModal";
import ThemeCard from "~/components/ThemeCard";
import TwoColumnLayout, { Column } from "~/components/TwoColumnLayout";
import { VotingResultsChart } from "~/components/VotingResultsChart";
import { getMonth } from "~/server/month.server";
import { getNominationsForMonth } from "~/server/nomination.server";
import {
	calculateVotingResults,
	getGameUrls,
	getTotalVotesForMonth,
	getVotingTimelapse,
	isPlayableTimelapse,
	type Result,
} from "~/server/voting.server";
import { getWinner } from "~/server/winner.server";
import type { Nomination } from "~/types";
import { categoryGameTitle, categoryLabelsFromMonth } from "~/utils/categoryLabels";
import { findNominationById } from "~/utils/nominations";
import { SITE_NAME, absoluteUrl, monthLabel, pageMeta } from "~/utils/seo";
import { shuffle } from "~/utils/shuffle.server";
import { type TimelapseAvailability, timelapseUrl } from "~/utils/timelapse";
import type { Route } from "./+types/history.$monthId";

type LoaderData = Route.ComponentProps["loaderData"];
type WinnersByLength = LoaderData["winners"];

interface SortedNominationsListProps {
	games: Nomination[];
	isShort: boolean;
	showWinner: boolean;
	winners: WinnersByLength;
	onViewPitches: (nomination: Nomination) => void;
}

function SortedNominationsList({
	games,
	isShort,
	showWinner,
	winners,
	onViewPitches,
}: SortedNominationsListProps) {
	const winnerForLength = isShort ? winners.short : winners.long;
	const sortedGames = [...games].sort((a, b) => {
		if (!showWinner) {
			if (a.jurySelected && !b.jurySelected) return -1;
			if (!a.jurySelected && b.jurySelected) return 1;
			return 0;
		}

		const aIsWinner = winnerForLength?.id === a.id;
		const bIsWinner = winnerForLength?.id === b.id;

		if (aIsWinner !== bIsWinner) {
			return aIsWinner ? -1 : 1;
		}

		if (a.jurySelected !== b.jurySelected) {
			return a.jurySelected ? -1 : 1;
		}

		return 0;
	});

	return (
		<div className="space-y-4">
			{sortedGames.map((game) => {
				const isWinner = showWinner && winnerForLength?.id === game.id;

				return (
					<GameCard
						key={game.id}
						game={game}
						onViewPitches={() => onViewPitches(game)}
						pitchCount={game.pitches.length}
						showPitchesButton
						isWinner={isWinner}
						isJurySelected={game.jurySelected}
					/>
				);
			})}
		</div>
	);
}

export async function loader({ params }: Route.LoaderArgs) {
	const monthId = Number(params.monthId);
	if (Number.isNaN(monthId)) {
		throw new Response("Invalid month ID", { status: 400 });
	}

	const [month, monthNominations] = await Promise.all([
		getMonth(monthId),
		getNominationsForMonth(monthId),
	]);
	const shouldShowResults =
		month.status === "over" || month.status === "complete" || month.status === "playing";

	const allNominations = shuffle(monthNominations);

	const results: { long: Result[]; short: Result[] } = { long: [], short: [] };
	const timelapseFrames: {
		long: Awaited<ReturnType<typeof getVotingTimelapse>> | null;
		short: Awaited<ReturnType<typeof getVotingTimelapse>> | null;
	} = { long: null, short: null };
	let totalVotes: number | null = null;
	let gameUrls: Awaited<ReturnType<typeof getGameUrls>> = {};
	// Only fetch winners once results are meant to be visible
	let shortWinner = null;
	let longWinner = null;

	if (shouldShowResults) {
		[
			gameUrls,
			results.long,
			results.short,
			timelapseFrames.long,
			timelapseFrames.short,
			shortWinner,
			longWinner,
		] = await Promise.all([
			getGameUrls(monthId),
			calculateVotingResults(monthId, false),
			calculateVotingResults(monthId, true),
			getVotingTimelapse(monthId, false),
			getVotingTimelapse(monthId, true),
			getWinner(monthId, true),
			getWinner(monthId, false),
		]);
	} else if (month.status === "voting") {
		totalVotes = await getTotalVotesForMonth(monthId);
	}

	// Group nominations by type
	const nominations = allNominations.reduce(
		(acc, nom) => {
			if (nom.short) {
				acc.short.push(nom);
			} else {
				acc.long.push(nom);
			}
			return acc;
		},
		{ short: [] as Nomination[], long: [] as Nomination[] },
	);

	return {
		month,
		results,
		timelapse: {
			long: isPlayableTimelapse(timelapseFrames.long),
			short: isPlayableTimelapse(timelapseFrames.short),
		} satisfies TimelapseAvailability,
		gameUrls,
		nominations,
		totalVotes,
		winners: {
			short: shortWinner,
			long: longWinner,
		},
	};
}

export const meta: Route.MetaFunction = ({ loaderData }) => {
	const { month, nominations, winners } = loaderData;
	const label = monthLabel(month.month, month.year);
	const path = `/history/${month.id}`;
	const allNominations = [...nominations.long, ...nominations.short];
	const winnerNames = [winners.long?.gameName, winners.short?.gameName].filter(Boolean);

	const description = winnerNames.length
		? `${winnerNames.join(" and ")} won the "${month.theme.name}" theme in ${label}, out of ${allNominations.length} games nominated by the PatientGamers Discord.`
		: `${allNominations.length} games nominated by the PatientGamers Discord for the "${month.theme.name}" theme in ${label}.`;

	const itemList = {
		"@context": "https://schema.org",
		"@type": "ItemList",
		name: `${label} nominations for ${month.theme.name}`,
		numberOfItems: allNominations.length,
		itemListElement: allNominations.map((nomination, index) => ({
			"@type": "ListItem",
			position: index + 1,
			item: {
				"@type": "VideoGame",
				name: nomination.gameName,
				...(nomination.gameUrl ? { sameAs: nomination.gameUrl } : {}),
				...(nomination.gameCover ? { image: absoluteUrl(nomination.gameCover) } : {}),
			},
		})),
	};

	return [
		...pageMeta({
			title: `${label}: ${month.theme.name} | ${SITE_NAME}`,
			description,
			path,
			image: `/og/month/${month.id}`,
		}),
		{ "script:ld+json": itemList },
	];
};

export default function HistoryMonth({ loaderData }: Route.ComponentProps) {
	const { month, results, gameUrls, nominations, winners, totalVotes } = loaderData;
	const timelapse = loaderData.timelapse;
	const [selectedNominationId, setSelectedNominationId] = useState<number | null>(null);
	const selectedNomination = findNominationById(
		selectedNominationId,
		nominations.long,
		nominations.short,
	);
	const handleViewPitches = (nomination: Nomination) => {
		setSelectedNominationId(nomination.id);
	};
	const handleCloseModal = () => {
		setSelectedNominationId(null);
	};

	const columnStatus = {
		long: {
			text: `${nominations.long.length} nominations`,
			isSuccess: nominations.long.length > 0,
		},
		short: {
			text: `${nominations.short.length} nominations`,
			isSuccess: nominations.short.length > 0,
		},
	};

	const showResults =
		month.status === "over" || month.status === "complete" || month.status === "playing";

	const showWinner = showResults;
	const labels = categoryLabelsFromMonth(month);
	const totalVotesLabel = (totalVotes ?? 0).toLocaleString();
	const longTimelapse = timelapse.long ? timelapseUrl(month.id, false) : undefined;
	const shortTimelapse = timelapse.short ? timelapseUrl(month.id, true) : undefined;

	// Create arrays of winner game IDs for highlighting
	const winnerGameIds = [];
	if (showWinner) {
		if (winners.short?.gameId) winnerGameIds.push(winners.short.gameId);
		if (winners.long?.gameId) winnerGameIds.push(winners.long.gameId);
	}

	return (
		<div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
			<div className="text-center space-y-2 mb-8">
				{month.theme && <ThemeCard {...month} asPageHeading />}
			</div>

			{month.status === "voting" ? (
				<div className="bg-amber-900/30 border border-amber-700/50 rounded-lg p-6 text-center space-y-4">
					<div>
						<h2 className="text-xl font-bold text-amber-300 mb-2">Voting in Progress</h2>
						<p className="text-zinc-200">
							Votes are being collected right now. Results will be revealed after the voting phase
							ends.
						</p>
					</div>
					<p className="text-sm text-zinc-300">
						{totalVotesLabel} {totalVotes === 1 ? "vote" : "votes"} cast so far.
					</p>
					<Link
						to="/voting"
						prefetch="viewport"
						className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
					>
						Go Vote Now →
					</Link>
				</div>
			) : showResults ? (
				<div className="space-y-6">
					<VotingResultsChart
						title={labels.long}
						results={results.long}
						gameUrls={gameUrls}
						showWinner={showWinner}
						timelapseUrl={longTimelapse}
					/>
					<VotingResultsChart
						title={labels.short}
						results={results.short}
						gameUrls={gameUrls}
						showWinner={showWinner}
						timelapseUrl={shortTimelapse}
					/>
				</div>
			) : null}

			<div className="mt-12">
				<TwoColumnLayout
					title="All Nominations"
					description="These games were nominated for this month's Game of the Month."
				>
					<Column title={categoryGameTitle(labels.long)} statusBadge={columnStatus.long}>
						<SortedNominationsList
							games={nominations.long}
							isShort={false}
							showWinner={showWinner}
							winners={winners}
							onViewPitches={handleViewPitches}
						/>
					</Column>

					<Column title={categoryGameTitle(labels.short)} statusBadge={columnStatus.short}>
						<SortedNominationsList
							games={nominations.short}
							isShort
							showWinner={showWinner}
							winners={winners}
							onViewPitches={handleViewPitches}
						/>
					</Column>
				</TwoColumnLayout>
			</div>

			<PitchesModal
				isOpen={selectedNomination !== null}
				onClose={handleCloseModal}
				nomination={selectedNomination}
			/>
		</div>
	);
}
