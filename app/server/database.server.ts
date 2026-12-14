import { type Client, createClient } from "@libsql/client";
import { getDatabaseConfig } from "~/server/database-config.server";
import { createRoutedClient } from "~/server/replica-client.server";

// TURSO_REPLICA_PATH opts into a local embedded replica for reads (see
// replica-client.server.ts). Without it, or if the replica cannot start, every
// query goes to the primary exactly as before.
async function createDatabase(): Promise<Client> {
	const config = getDatabaseConfig();
	const primary = createClient(config);
	const replicaPath = process.env.TURSO_REPLICA_PATH;
	if (!replicaPath || config.url.startsWith("file:")) return primary;

	try {
		const replica = createClient({
			url: `file:${replicaPath}`,
			syncUrl: config.url,
			authToken: config.authToken,
			// Picks up writes made outside this process (manual SQL, scripts).
			syncInterval: Number(process.env.TURSO_REPLICA_SYNC_SECONDS ?? 15),
		});
		const started = performance.now();
		const synced = await replica.sync();
		console.log(
			`replica ready in ${Math.round(performance.now() - started)} ms (frame ${synced?.frame_no ?? "none"})`,
		);
		return createRoutedClient(primary, replica);
	} catch (error) {
		console.error("replica unavailable; reading from primary", error);
		return primary;
	}
}

export const db = await createDatabase();

await db.batch(
	[
		`CREATE TABLE IF NOT EXISTS top_picks (
		  discord_id TEXT NOT NULL,
		  game_id INTEGER NOT NULL,
		  game_name TEXT NOT NULL,
		  game_year TEXT,
		  game_cover TEXT,
		  position INTEGER NOT NULL,
		  PRIMARY KEY (discord_id, game_id)
		)`,
		`CREATE TABLE IF NOT EXISTS users (
		  discord_id       TEXT PRIMARY KEY,
		  username         TEXT NOT NULL,
		  display_name     TEXT,
		  is_guild_member  INTEGER,
		  guild_nickname   TEXT,
		  guild_role_ids   TEXT,
		  guild_joined_at  TEXT,
		  guild_checked_at INTEGER,
		  created_at       INTEGER NOT NULL DEFAULT (unixepoch()),
		  updated_at       INTEGER NOT NULL DEFAULT (unixepoch())
		)`,
		`CREATE TABLE IF NOT EXISTS discord_roles (
		  role_id    TEXT PRIMARY KEY,
		  name       TEXT NOT NULL,
		  position   INTEGER NOT NULL,
		  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
		)`,
		`CREATE TABLE IF NOT EXISTS igdb_releases (
		  id INTEGER PRIMARY KEY AUTOINCREMENT,
		  release_date TEXT NOT NULL,
		  game_id INTEGER NOT NULL,
		  game_name TEXT NOT NULL,
		  game_cover TEXT,
		  game_summary TEXT,
		  game_year TEXT,
		  game_url TEXT,
		  popularity_score INTEGER DEFAULT 0,
		  created_at INTEGER DEFAULT (unixepoch()),
		  UNIQUE (release_date, game_id)
		)`,
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_month_discord_short_unique
		 ON votes(month_id, discord_id, short)`,
		`CREATE INDEX IF NOT EXISTS idx_votes_month_short
		 ON votes(month_id, short)`,
		`CREATE INDEX IF NOT EXISTS idx_nominations_month_jury_short_name
		 ON nominations(month_id, jury_selected, short, game_name)`,
		`CREATE INDEX IF NOT EXISTS idx_igdb_releases_date_popularity
		 ON igdb_releases(release_date, popularity_score DESC)`,
	],
	"write",
);

const monthColumns = new Set(
	(await db.execute("PRAGMA table_info(months)")).rows.map((row) => String(row.name)),
);
const monthLabelMigrations: string[] = [];

if (!monthColumns.has("long_label")) {
	monthLabelMigrations.push(
		"ALTER TABLE months ADD COLUMN long_label TEXT NOT NULL DEFAULT 'Long'",
	);
}

if (!monthColumns.has("short_label")) {
	monthLabelMigrations.push(
		"ALTER TABLE months ADD COLUMN short_label TEXT NOT NULL DEFAULT 'Short'",
	);
}

if (monthLabelMigrations.length > 0) {
	await db.batch(monthLabelMigrations, "write");
}
