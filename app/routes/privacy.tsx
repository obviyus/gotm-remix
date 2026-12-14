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
			<article className="mx-auto">
				<header className="mb-6">
					<h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">Privacy</h1>
				</header>

				<p>
					We use your Discord account ID to keep monthly nominations and votes separate by account.
				</p>
				<p className="mt-4">
					When you sign in, we save your Discord username and display name. We also check whether
					you are in the Patient Gamers server and save your server nickname, roles and join date.
					Only site operators can see these details. They update each time you sign in.
				</p>
				<p className="mt-4">
					Your top 10 is saved with your Discord ID until you remove the games. Other players cannot
					see your list. Admins can export picks and personal ranks for community polls. A stable
					numeric voter ID links your picks across exports without including your Discord ID. Site
					operators can match this ID to your account. Later edits do not change earlier exports.
				</p>
			</article>
		</div>
	);
}
