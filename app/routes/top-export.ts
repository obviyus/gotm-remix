import { requireAdmin, requireAuthenticatedUser } from "~/route-context.server";
import { getEnv } from "~/env.server";
import { createVoterIdEncoder } from "~/server/voter-id.server";
import { db } from "~/server/database.server";
import { topCsv } from "~/utils/top-csv";
import type { Route } from "./+types/top-export";

export const middleware: Route.MiddlewareFunction[] = [requireAuthenticatedUser, requireAdmin];

export async function loader() {
	const { rows } = await db.execute(
		`SELECT discord_id,
                row_number() OVER (PARTITION BY discord_id ORDER BY position, game_id) AS personal_rank,
                game_id, game_name, game_year
         FROM top_picks`,
	);
	const voterId = createVoterIdEncoder(getEnv("COOKIE_SECRET"));
	const csv = topCsv(
		rows
			.map((row) => ({
				voterId: voterId(String(row.discord_id)),
				rank: Number(row.personal_rank),
				id: Number(row.game_id),
				name: String(row.game_name),
				year: String(row.game_year ?? ""),
			}))
			.sort((a, b) => a.voterId - b.voterId || a.rank - b.rank),
	);
	return new Response(csv, {
		headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": 'attachment; filename="top.csv"',
			"Cache-Control": "private, no-store",
		},
	});
}
