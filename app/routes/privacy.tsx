import React from "react";
import { SITE_NAME, pageMeta } from "~/utils/seo";
import type { Route } from "./+types/privacy";

export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `Privacy | ${SITE_NAME}`,
		description: "What we save when you sign in with Discord, and who can see it.",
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
					Signing in with Discord gives us your Discord ID, username and display name. If you're in
					the Patient Gamers server, we also save your server nickname, roles and join date. They
					update each time you sign in.
				</p>
				<p>Your ID keeps nominations and votes to one per person.</p>
				<p>
					Your top 10 is public to anyone with its link (pg-gotm.com/top/your-id) along with your
					name. If you save 5 or more games, other players can see you on their "My twin" page, with
					your name and the games you share with them.
				</p>
				<p>
					Admins can export everyone's top 10 with Discord IDs, usernames and roles, to run
					community polls. Remove a game and it's gone from the site, but not from exports already
					taken.
				</p>
			</article>
		</div>
	);
}
