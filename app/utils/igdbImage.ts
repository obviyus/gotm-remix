// IGDB serves every cover at fixed sizes; pick the smallest that fills the slot.
// t_cover_small 90x128, t_cover_small_2x 180x256, t_cover_big 264x374, t_cover_big_2x 528x748.
// Stay on JPEG: IGDB's WebP renditions measured larger on average (20 covers, Dec 2026).
type IgdbCoverSize = "t_cover_small" | "t_cover_small_2x" | "t_cover_big" | "t_cover_big_2x";

export function igdbCover(url: string | null | undefined, size: IgdbCoverSize): string | null {
	if (!url) return null;
	return url.replace(/\/t_[a-z0-9_]+\//, `/${size}/`);
}
