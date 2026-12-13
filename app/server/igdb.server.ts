import { getEnv } from "~/env.server";
import type { Nomination } from "~/types";

/** Dice coefficient over character bigrams, same as string-similarity's compareTwoStrings. */
function nameSimilarity(a: string, b: string): number {
	if (a === b) return 1;
	if (a.length < 2 || b.length < 2) return 0;

	const bigrams = new Map<string, number>();
	for (let i = 0; i < a.length - 1; i++) {
		const bigram = a.slice(i, i + 2);
		bigrams.set(bigram, (bigrams.get(bigram) ?? 0) + 1);
	}

	let matches = 0;
	for (let i = 0; i < b.length - 1; i++) {
		const bigram = b.slice(i, i + 2);
		const count = bigrams.get(bigram) ?? 0;
		if (count > 0) {
			bigrams.set(bigram, count - 1);
			matches++;
		}
	}

	return (2 * matches) / (a.length - 1 + b.length - 1);
}

type TwitchAuth = {
	access_token: string;
	expires_in: number;
	token_type: string;
};

let cachedToken: string | null = null;
let tokenExpiry: number | null = null;

async function getIGDBToken() {
	// Add a buffer of 5 minutes before token expiry to handle clock skew
	if (cachedToken && tokenExpiry && Date.now() + 300000 < tokenExpiry) {
		return cachedToken;
	}

	try {
		const response = await fetch("https://id.twitch.tv/oauth2/token", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				client_id: getEnv("TWITCH_CLIENT_ID"),
				client_secret: getEnv("TWITCH_CLIENT_SECRET"),
				grant_type: "client_credentials",
			}),
		});

		if (!response.ok) {
			console.error("Twitch Auth Error:", {
				status: response.status,
				statusText: response.statusText,
				headers: Object.fromEntries(response.headers.entries()),
			});
			const errorText = await response.text();
			console.error("Twitch Auth Error Response:", errorText);
			throw new Error(`Twitch auth error: ${response.status} ${response.statusText}`);
		}

		const data = (await response.json()) as TwitchAuth;
		cachedToken = data.access_token;
		// Store expiry as absolute timestamp
		tokenExpiry = Date.now() + data.expires_in * 1000;

		return cachedToken;
	} catch (error) {
		console.error("Failed to get IGDB token:", error);
		throw new Error("Failed to authenticate with IGDB", {
			cause: error,
		});
	}
}

async function fetchGames(filter: string) {
	const clientId = getEnv("TWITCH_CLIENT_ID");
	const token = await getIGDBToken();

	const response = await fetch("https://api.igdb.com/v4/games", {
		method: "POST",
		headers: {
			"Client-ID": clientId,
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		body: `fields name, cover.url, first_release_date, summary, url;
			  ${filter}
			  limit 100;`,
	});

	if (!response.ok) {
		console.error("IGDB API Error:", {
			status: response.status,
			statusText: response.statusText,
			headers: Object.fromEntries(response.headers.entries()),
		});
		const errorText = await response.text();
		console.error("IGDB API Error Response:", errorText);
		throw new Error(`IGDB API error: ${response.status} ${response.statusText}`);
	}

	const games = await response.json();

	if (!Array.isArray(games)) {
		console.error("IGDB API returned unexpected response:", games);
		throw new Error("IGDB API returned invalid response format");
	}

	return games.map((game) => ({
		id: game.id,
		short: false,
		jurySelected: false,
		monthId: 0,
		discordId: "",
		pitches: [],
		gamePlatformIds: "",
		gameId: String(game.id),
		gameName: game.name,
		gameCover: game.cover ? game.cover.url.replace("t_thumb", "t_cover_big") : undefined,
		gameYear: game.first_release_date
			? new Date(game.first_release_date * 1000).getFullYear().toString()
			: "",
		summary: game.summary,
		gameUrl: game.url,
	}));
}

// Only cache server-provided metadata. A delayed pick or another instance can still fetch by ID.
const recentGames = new Map<number, { game: Nomination; expires: number }>();

// Cache the promise so simultaneous searches share the same IGDB request. Never retain failures.
const searches = new Map<string, { result: Promise<Nomination[]>; expires: number }>();
export async function searchGames(query: string): Promise<Nomination[]> {
	const normalized = query.trim().replace(/\s+/g, " ");
	const key = normalized.toLowerCase();
	const cached = searches.get(key);
	if (cached && cached.expires > Date.now()) return cached.result;
	const result = searchUncached(normalized);
	searches.set(key, { result, expires: Date.now() + 5 * 60_000 });
	if (searches.size > 100) {
		const oldest = searches.keys().next();
		if (!oldest.done) searches.delete(oldest.value);
	}
	try {
		return await result;
	} catch (error) {
		if (searches.get(key)?.result === result) searches.delete(key);
		throw error;
	}
}
async function searchUncached(query: string): Promise<Nomination[]> {
	const games = await fetchGames(`search ${JSON.stringify(query)}; where version_parent = null;`);
	const q = query.toLowerCase();
	const matches = games
		.sort(
			(a, b) =>
				nameSimilarity(q, b.gameName.toLowerCase()) - nameSimilarity(q, a.gameName.toLowerCase()),
		)
		.slice(0, 10);
	for (const game of matches) {
		recentGames.delete(game.id);
		recentGames.set(game.id, { game, expires: Date.now() + 5 * 60_000 });
	}
	while (recentGames.size > 500) {
		const oldest = recentGames.keys().next();
		if (oldest.done) break;
		recentGames.delete(oldest.value);
	}
	return matches;
}

export async function getGameById(id: number) {
	const cached = recentGames.get(id);
	if (cached && cached.expires > Date.now()) return cached.game;
	const games = await fetchGames(`where id = ${id} & version_parent = null;`);
	return games.find((game) => game.id === id);
}
