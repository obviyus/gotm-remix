import { index, layout, prefix, type RouteConfig, route } from "@react-router/dev/routes";

export default [
	// Main layout with all child routes
	layout("./routes/layout.tsx", [
		// Home page (index)
		index("./routes/home.tsx"),

		// Simple pages
		route("privacy", "./routes/privacy.tsx"),
		route("voting", "./routes/voting.tsx"),
		route("nominate", "./routes/nominate.tsx"),
		route("top", "./routes/top.tsx"),
		// Unlisted community results; static, so it wins over :discordId.
		route("top/results", "./routes/top.results.tsx"),
		route("top/twins", "./routes/top.twins.tsx"),
		route("top/:discordId", "./routes/top.$discordId.tsx"),
		route("jury", "./routes/jury.tsx"),

		// History routes
		...prefix("history", [
			index("./routes/history.tsx"),
			route(":monthId", "./routes/history.$monthId.tsx"),
		]),

		// Admin routes
		...prefix("admin", [
			index("./routes/admin.tsx"),
			route(":monthId", "./routes/admin.$monthId.tsx"),
		]),

		// Stats routes
		route("stats", "./routes/stats.tsx"),

		// Patience routes - games that became "patient" (1 year old) on a given date
		...prefix("patience", [
			index("./routes/patience.tsx"),
			route(":date", "./routes/patience.$date.tsx"),
		]),
	]),

	// Auth routes
	...prefix("auth", [
		route("logout", "./routes/auth.logout.tsx"),

		// Discord auth routes
		...prefix("discord", [
			index("./routes/auth.discord.tsx"),
			route("callback", "./routes/auth.discord.callback.tsx"),
		]),
	]),

	route("admin/top.csv", "./routes/top-export.ts"),
	// Share images for /top/:discordId: the link preview and the download.
	route("top/twins.png", "./routes/top.twins.image.ts"),
	route("top/:discordId/card.png", "./routes/top.$discordId.image.ts", { id: "top-card" }),
	route("top/:discordId/top10.png", "./routes/top.$discordId.image.ts", { id: "top-download" }),
	route("top/:discordId/card.jpg", "./routes/top.$discordId.image.ts", { id: "top-view" }),
	route("history/:monthId/timelapse", "./routes/history.$monthId.timelapse.ts"),

	// API routes
	...prefix("api", [route("votes", "./routes/api.votes.ts")]),

	// Crawler-facing resources, served outside the layout
	route("robots.txt", "./routes/robots.ts"),
	route("sitemap.xml", "./routes/sitemap.ts"),

	// Social card images
	...prefix("og", [index("./routes/og.tsx"), route("month/:monthId", "./routes/og.month.tsx")]),
] satisfies RouteConfig;
