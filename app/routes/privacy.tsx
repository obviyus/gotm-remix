import React from "react";
import { SITE_NAME, pageMeta } from "~/utils/seo";
import type { Route } from "./+types/privacy";

export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `Privacy | ${SITE_NAME}`,
		description:
			"This site stores your Discord account details and Patient Gamers roles when you sign in.",
		path: "/privacy",
	});

export default function Privacy() {
	return (
		<div className="mx-auto px-4 py-6 sm:px-6 lg:px-8">
			<article className="mx-auto max-w-2xl space-y-4 leading-relaxed text-zinc-300">
				<header className="mb-6 text-zinc-100">
					<h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">Privacy</h1>
				</header>

				<p>
					We use your Discord account ID to keep monthly nominations and votes separate by account.
				</p>
				<p>
					We save your Discord username and display name. We also check whether you are in the
					Patient Gamers server and save your server nickname, roles and join date. These details
					update each time you sign in. Other players cannot see them.
				</p>
				<p>
					Your top 10 is saved with your Discord ID until you remove the games. Other players cannot
					see your list. Admins can export everyone's picks and personal ranks for community polls,
					along with each voter's Discord ID, username and server roles. Later edits do not change
					earlier exports.
				</p>
			</article>
		</div>
	);
}
