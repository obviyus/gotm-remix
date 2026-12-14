import { db } from "~/server/database.server";
import { SITE_NAME, pageMeta } from "~/utils/seo";
import type { Route } from "./+types/jury";

export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `Jury Members | ${SITE_NAME}`,
		description: "The members who set each month's theme and cut the nominations down to a ballot.",
		path: "/jury",
	});

export async function loader() {
	const result = await db.execute(
		`SELECT name
         FROM jury_members
         WHERE active = 1
         ORDER BY name;`,
	);

	return { juryMembers: result.rows.map((row) => row.name as string) };
}

export default function Jury({ loaderData }: Route.ComponentProps) {
	const { juryMembers } = loaderData;

	return (
		<div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
			<header className="mb-6">
				<h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">Jury</h1>
				<p className="mt-2 text-zinc-400">
					The members who set each month's theme and cut the nominations down to a ballot.
				</p>
			</header>
			<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
				{juryMembers.map((member) => (
					<li
						key={member}
						className="truncate rounded-lg border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-sm font-medium text-zinc-200"
						title={member}
					>
						{member}
					</li>
				))}
			</ul>
		</div>
	);
}
