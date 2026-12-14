import { requireAdmin, requireAuthenticatedUser } from "~/route-context.server";
import { db } from "~/server/database.server";
import { fillMissingUsers } from "~/server/users.server";
import { topCsv } from "~/utils/top-csv";
import type { Route } from "./+types/top-export";

export const middleware: Route.MiddlewareFunction[] = [requireAuthenticatedUser, requireAdmin];

export async function loader() {
	const voters = await db.execute("SELECT DISTINCT discord_id FROM top_picks");
	await fillMissingUsers(voters.rows.map((row) => String(row.discord_id)));

	const { rows } = await db.execute(
		`SELECT p.discord_id,
		        u.username,
		        (SELECT group_concat(name, '; ')
		         FROM (SELECT d.name
		               FROM json_each(u.guild_role_ids) AS r
		               JOIN discord_roles AS d ON d.role_id = r.value
		               ORDER BY d.position DESC)) AS roles,
		        row_number() OVER (PARTITION BY p.discord_id ORDER BY p.position, p.game_id) AS personal_rank,
		        p.game_id, p.game_name, p.game_year
		 FROM top_picks AS p
		 LEFT JOIN users AS u ON u.discord_id = p.discord_id
		 ORDER BY u.username IS NULL, lower(u.username), p.discord_id, personal_rank`,
	);
	const csv = topCsv(
		rows.map((row) => ({
			discordId: String(row.discord_id),
			username: String(row.username ?? ""),
			roles: String(row.roles ?? ""),
			rank: Number(row.personal_rank),
			id: Number(row.game_id),
			name: String(row.game_name),
			year: String(row.game_year ?? ""),
		})),
	);
	return new Response(csv, {
		headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": 'attachment; filename="top.csv"',
			"Cache-Control": "private, no-store",
		},
	});
}
