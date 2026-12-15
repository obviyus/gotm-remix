// Public, shareable top-10 lists live at /top/<discord id>.

export const DISCORD_ID = /^\d{17,20}$/;

export type TopImageKind = "card" | "download" | "view";

/** Changes whenever the picks or their order change, so image URLs bust caches. */
export function picksVersion(ids: number[]): string {
	let hash = 5381;
	for (const char of ids.join(",")) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0;
	return hash.toString(36);
}

export const topSharePath = (discordId: string) => `/top/${discordId}`;

const IMAGE_FILES: Record<TopImageKind, string> = {
	// One 1200×630 image, served three ways.
	card: "card.png", // link preview
	download: "top10.png", // same PNG, as an attachment
	view: "card.jpg", // light JPEG shown on the list's page
};

export const topImageKind = (pathname: string) =>
	(Object.keys(IMAGE_FILES) as TopImageKind[]).find((kind) =>
		pathname.endsWith(`/${IMAGE_FILES[kind]}`),
	) ?? "card";

export const topImagePath = (discordId: string, kind: TopImageKind, ids: number[]) =>
	`/top/${discordId}/${IMAGE_FILES[kind]}?v=${picksVersion(ids)}`;

export const ownerLabel = (name: string | null) => (name ? `${name}’s top 10` : "Top 10");
