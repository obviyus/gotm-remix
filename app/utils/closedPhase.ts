// What to tell someone who opens /nominate or /voting outside that phase.
export function closedPhase(page: "nominate" | "voting", status: string | undefined) {
	const title =
		page === "nominate"
			? status === "over"
				? "Nominations haven't started"
				: "Nominations are closed"
			: "Voting is closed";

	switch (status) {
		case "nominating":
			return {
				title,
				message: "Nominations are open. Pick a short and a long game for this month.",
				action: { to: "/nominate", label: "Nominate games →" },
			};
		case "voting":
			return {
				title,
				message: "The nomination phase is over, but you can now vote for your favourite games.",
				action: { to: "/voting", label: "Go vote now →" },
			};
		case "jury":
			return {
				title,
				message: "The jury is choosing games from the nominations. Voting opens once they're done.",
				action: { to: "/", label: "See the nominations →" },
			};
		case "playing":
			return {
				title,
				message: "Games have been selected! Check out what we're playing this month.",
				action: { to: "/", label: "See this month's games →" },
			};
		case "ready":
			return {
				title,
				message: "The month is being set up. Check back soon.",
				action: { to: "/history", label: "Browse past months →" },
			};
		default:
			return {
				title,
				message: "The next month hasn't started yet. Check back soon.",
				action: { to: "/history", label: "Browse past months →" },
			};
	}
}
