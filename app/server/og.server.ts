import { Renderer } from "@takumi-rs/core";
import { fromJsx } from "@takumi-rs/helpers/jsx";
import type { ReactNode } from "react";
import { absoluteUrl } from "~/utils/seo";

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

// Read straight out of node_modules rather than bundling: the runtime image
// copies these packages in the same way it copies @libsql.
const FONT_WEIGHTS = [400, 600, 700, 800, 900] as const;
const fontPath = (weight: number) =>
	`node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff2`;

// The /top/twins display face; public/ ships in the runtime image.
const DISPLAY_FONTS = [
	"public/fonts/bricolage-latin.woff2",
	"public/fonts/bricolage-latin-ext.woff2",
];

async function loadRenderer() {
	const renderer = new Renderer();
	await Promise.all([
		...FONT_WEIGHTS.map(async (weight) =>
			renderer.registerFont({
				name: "Inter",
				weight,
				style: "normal",
				data: await Bun.file(fontPath(weight)).arrayBuffer(),
			}),
		),
		...DISPLAY_FONTS.map(async (path) =>
			renderer.registerFont({
				name: "Bricolage Grotesque",
				data: await Bun.file(path).arrayBuffer(),
			}),
		),
	]);
	return renderer;
}

declare global {
	// One native renderer per process: it owns the font and image caches, and
	// Vite re-instantiates server modules on change.
	var ogRenderer: ReturnType<typeof loadRenderer> | undefined;
}

function renderer() {
	globalThis.ogRenderer ??= loadRenderer();
	return globalThis.ogRenderer;
}

type RenderOptions = { width?: number; height?: number; format?: "png" | "jpeg" };

/** Renders a JSX card to an image with Takumi (native, ~20–40 ms per card). */
export async function renderOgImage(
	element: ReactNode,
	{ width = OG_WIDTH, height = OG_HEIGHT, format = "png" }: RenderOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
	const [takumi, { node }] = await Promise.all([renderer(), fromJsx(element)]);
	const image = await takumi.render(node, {
		width,
		height,
		format,
		...(format === "jpeg" ? { quality: 90 } : {}),
	});
	return new Uint8Array(image.buffer, image.byteOffset, image.byteLength);
}

/**
 * Three representative colours of an image (top-left, top-right, bottom).
 * Bun.Image box-filters the cover down to 2×2, which averages each quadrant;
 * Takumi then hands back those four pixels raw.
 */
export async function imagePalette(dataUri: string): Promise<[string, string, string]> {
	const bytes = Buffer.from(dataUri.slice(dataUri.indexOf(",") + 1), "base64");
	const tiny = await new Bun.Image(bytes, { maxPixels: 4096 * 4096 })
		.resize(2, 2, { filter: "box" })
		.png()
		.dataurl();
	const takumi = await renderer();
	const pixels = await takumi.render(
		{ type: "image", src: tiny, style: { width: 2, height: 2 } },
		{ width: 2, height: 2, format: "raw" },
	);
	// Dark covers would give a muddy tint, so lift each colour until its
	// brightest channel reaches a fixed level while keeping its hue.
	const lift = (rgb: number[]) => {
		const scale = 220 / Math.max(48, ...rgb);
		return rgb.map((c) => Math.min(255, Math.round(c * scale))).join(", ");
	};
	const at = (i: number) => [...pixels.subarray(i * 4, i * 4 + 3)];
	const bottom = [0, 1, 2].map((c) => (pixels[8 + c] + pixels[12 + c]) / 2);

	return [lift(at(0)), lift(at(1)), lift(bottom)];
}

export function ogResponse(image: Uint8Array<ArrayBuffer>, type = "image/png"): Response {
	return new Response(image, {
		headers: {
			"Content-Type": type,
			// Cards change only when a month does; let Cloudflare hold them.
			"Cache-Control": "public, max-age=3600, s-maxage=86400",
		},
	});
}

/** Covers are inlined as data URIs so a render never waits on the network. */
export async function toDataUri(url: string): Promise<string | null> {
	const response = await fetch(absoluteUrl(url));

	if (!response.ok) {
		return null;
	}

	const contentType = response.headers.get("content-type") ?? "image/jpeg";
	const base64 = Buffer.from(await response.arrayBuffer()).toString("base64");

	return `data:${contentType};base64,${base64}`;
}
