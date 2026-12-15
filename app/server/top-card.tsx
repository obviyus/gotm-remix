// Shareable "my top 10" cards, rendered by Takumi (see og.server.ts).
// Takumi paints like a browser: positioned boxes go above in-flow ones, so the
// soft light layers (backdrop orbs, podium halos) sit at zIndex -1.

export const TOP_CARD_WIDTH = 1080;
export const TOP_CARD_HEIGHT = 1350;
// Open Graph size, for link previews of a shared list.
export const TOP_CARD_WIDE_WIDTH = 1200;
export const TOP_CARD_WIDE_HEIGHT = 630;

export interface TopCardPick {
	name: string;
	year: string;
	/** Data URI, or null when IGDB has no cover. */
	cover: string | null;
}

export interface TopCardProps {
	picks: TopCardPick[];
	/** "r, g, b" colours sampled from the #1 cover; tints the background. */
	palette: [string, string, string] | null;
}

const FALLBACK_PALETTE: [string, string, string] = ["59, 130, 246", "139, 92, 246", "59, 130, 246"];

const ORBS = [
	{ x: -320, y: -380, size: 1100, alpha: 0.55 },
	{ x: 420, y: -300, size: 1000, alpha: 0.45 },
	{ x: 40, y: 220, size: 1000, alpha: 0.3 },
];

const WIDE_ORBS = [
	{ x: -380, y: -420, size: 1000, alpha: 0.6 },
	{ x: 520, y: -520, size: 900, alpha: 0.25 },
	{ x: -200, y: 160, size: 900, alpha: 0.35 },
];

const PODIUM = [
	{
		from: "#fde68a",
		to: "#f59e0b",
		ring: "251, 191, 36",
		edge: "rgba(255,255,255,0.35)",
		ink: "#3b2300",
	},
	{
		from: "#f4f4f5",
		to: "#a1a1aa",
		ring: "212, 212, 216",
		edge: "rgba(255,255,255,0.4)",
		ink: "#18181b",
	},
	{
		from: "#fdba74",
		to: "#c2410c",
		ring: "234, 88, 12",
		edge: "rgba(255,255,255,0.3)",
		ink: "#2a1105",
	},
];

interface SpotSize {
	cover: number;
	frame: number;
	radius: number;
	badge: number;
	gap: number;
	title: number;
	lines: number;
	year: number;
}

const PORTRAIT_SPOTS: Record<"big" | "side", SpotSize> = {
	big: { cover: 340, frame: 4, radius: 18, badge: 64, gap: 14, title: 28, lines: 2, year: 20 },
	side: { cover: 272, frame: 4, radius: 18, badge: 54, gap: 14, title: 23, lines: 2, year: 18 },
};

const WIDE_SPOTS: Record<"big" | "side", SpotSize> = {
	big: { cover: 240, frame: 3, radius: 13, badge: 40, gap: 10, title: 20, lines: 1, year: 15 },
	side: { cover: 180, frame: 3, radius: 10, badge: 40, gap: 10, title: 16, lines: 1, year: 15 },
};

function Glow({
	rgb,
	x,
	y,
	size,
	alpha,
}: {
	rgb: string;
	x: number;
	y: number;
	size: number;
	alpha: number;
}) {
	return (
		<div
			style={{
				display: "flex",
				position: "absolute",
				zIndex: -1,
				left: x,
				top: y,
				width: size,
				height: size,
				backgroundImage: `radial-gradient(circle, rgba(${rgb}, ${alpha}) 0%, rgba(${rgb}, 0) 70%)`,
			}}
		/>
	);
}

function backdrop(palette: TopCardProps["palette"], wide: boolean) {
	return [
		...(palette ?? FALLBACK_PALETTE).map((rgb, i) => (
			<Glow key={`orb-${i}`} rgb={rgb} {...(wide ? WIDE_ORBS : ORBS)[i]} />
		)),
		<div
			key="shade"
			style={{
				display: "flex",
				position: "absolute",
				zIndex: -1,
				top: 0,
				left: 0,
				width: "100%",
				height: "100%",
				backgroundImage: wide
					? "linear-gradient(90deg, rgba(9,9,11,0.1) 0%, rgba(9,9,11,0.45) 45%, rgba(9,9,11,0.88) 100%)"
					: "linear-gradient(180deg, rgba(9,9,11,0) 0%, rgba(9,9,11,0.35) 45%, #09090b 78%)",
			}}
		/>,
	];
}

function Cover({
	pick,
	width,
	height,
	radius,
}: {
	pick: TopCardPick;
	width: number;
	height: number;
	radius: number;
}) {
	if (pick.cover) {
		return (
			<img
				src={pick.cover}
				width={width}
				height={height}
				style={{ width, height, borderRadius: radius, objectFit: "cover" }}
			/>
		);
	}
	return (
		<div
			style={{
				display: "flex",
				width,
				height,
				borderRadius: radius,
				alignItems: "center",
				justifyContent: "center",
				padding: 8,
				textAlign: "center",
				fontSize: Math.max(10, Math.round(width / 9)),
				fontWeight: 700,
				color: "#a1a1aa",
				backgroundImage: "linear-gradient(160deg, #27272a, #18181b)",
			}}
		>
			{pick.name}
		</div>
	);
}

function Title({
	children,
	size,
	lines,
	align = "center",
}: {
	children: string;
	size: number;
	lines: number;
	align?: "center" | "left";
}) {
	return (
		<div
			style={{
				display: "block",
				width: "100%",
				fontSize: size,
				fontWeight: 700,
				lineHeight: 1.2,
				color: "#fafafa",
				lineClamp: lines,
				textOverflow: "ellipsis",
				overflow: "hidden",
				textAlign: align,
				...(lines === 1 ? { whiteSpace: "nowrap" } : {}),
			}}
		>
			{children}
		</div>
	);
}

function RankBadge({
	rank,
	size,
	background,
	ink,
	edge,
}: {
	rank: number;
	size: number;
	background: string;
	ink: string;
	edge: string;
}) {
	return (
		<div
			style={{
				display: "flex",
				// Positioned so it paints over the (positioned) cover frame it overlaps.
				position: "relative",
				width: size,
				height: size,
				marginTop: -size / 2,
				borderRadius: 999,
				backgroundImage: background,
				border: "4px solid #0c0c0f",
				boxSizing: "content-box",
			}}
		>
			<div
				style={{
					display: "flex",
					width: "100%",
					height: "100%",
					borderRadius: 999,
					alignItems: "center",
					justifyContent: "center",
					border: `1px solid ${edge}`,
					fontSize: Math.round(size * 0.44),
					fontWeight: 800,
					letterSpacing: "-0.02em",
					color: ink,
				}}
			>
				{rank}
			</div>
		</div>
	);
}

function PodiumSpot({ pick, rank, size }: { pick: TopCardPick; rank: number; size: SpotSize }) {
	const tone = PODIUM[rank - 1];
	const height = Math.round(size.cover * (4 / 3));
	const outer = size.cover + size.frame * 2;
	const halo = Math.round(height * 1.9);
	return (
		<div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: outer }}>
			<div style={{ display: "flex", position: "relative" }}>
				<Glow
					rgb={tone.ring}
					alpha={rank === 1 ? 0.55 : 0.3}
					size={halo}
					x={outer / 2 - halo / 2}
					y={(height + size.frame * 2) / 2 - halo / 2}
				/>
				<div
					style={{
						display: "flex",
						padding: size.frame,
						borderRadius: size.radius + size.frame,
						backgroundImage: `linear-gradient(160deg, ${tone.from}, ${tone.to})`,
					}}
				>
					<Cover pick={pick} width={size.cover} height={height} radius={size.radius} />
				</div>
			</div>
			<RankBadge
				rank={rank}
				size={size.badge}
				background={`linear-gradient(160deg, ${tone.from}, ${tone.to})`}
				ink={tone.ink}
				edge={tone.edge}
			/>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					marginTop: size.gap,
					width: outer,
				}}
			>
				<Title size={size.title} lines={size.lines}>
					{pick.name}
				</Title>
				{pick.year ? (
					<div style={{ display: "flex", marginTop: 4, fontSize: size.year, color: "#a1a1aa" }}>
						{pick.year}
					</div>
				) : null}
			</div>
		</div>
	);
}

function Podium({
	picks,
	size,
	gap,
}: {
	picks: TopCardPick[];
	size: Record<"big" | "side", SpotSize>;
	gap: number;
}) {
	const podium = picks.slice(0, 3);
	// Classic podium order: #2, #1, #3.
	const order = podium.length === 3 ? [1, 0, 2] : podium.map((_, i) => i);
	return (
		<div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap }}>
			{order.map((i) => (
				<PodiumSpot key={i} pick={podium[i]} rank={i + 1} size={i === 0 ? size.big : size.side} />
			))}
		</div>
	);
}

function Header({ picks, size }: { picks: TopCardPick[]; size: number }) {
	return (
		<div
			style={{
				display: "flex",
				fontSize: size,
				fontWeight: 900,
				letterSpacing: "-0.03em",
				lineHeight: 1,
				whiteSpace: "nowrap",
				color: "#fafafa",
			}}
		>
			{picks.length >= 10 ? "My Top 10" : `My Top ${picks.length}`}
		</div>
	);
}

function ListRow({ pick, rank, compact }: { pick: TopCardPick; rank: number; compact: boolean }) {
	const cover = compact ? 54 : 72;
	return (
		<div style={{ display: "flex", alignItems: "center", height: compact ? 80 : 104 }}>
			<div
				style={{
					display: "flex",
					width: 30,
					justifyContent: "flex-end",
					fontSize: 22,
					fontWeight: 800,
					color: "rgba(255,255,255,0.55)",
				}}
			>
				{rank}
			</div>
			<div
				style={{
					display: "flex",
					marginLeft: 10,
					borderRadius: 7,
					border: "1px solid rgba(255,255,255,0.12)",
				}}
			>
				<Cover pick={pick} width={cover} height={Math.round(cover * (4 / 3))} radius={6} />
			</div>
			<div style={{ display: "flex", flexDirection: "column", marginLeft: 14, width: 338 - cover }}>
				<Title size={compact ? 21 : 24} lines={2} align="left">
					{pick.name}
				</Title>
				{pick.year ? (
					<div style={{ display: "flex", marginTop: 2, fontSize: 15, color: "#a1a1aa" }}>
						{pick.year}
					</div>
				) : null}
			</div>
		</div>
	);
}

function RunnerUp({ pick, rank }: { pick: TopCardPick; rank: number }) {
	const width = 126;
	return (
		<div style={{ display: "flex", flexDirection: "column", alignItems: "center", width }}>
			<div
				style={{ display: "flex", borderRadius: 13, border: "1px solid rgba(255,255,255,0.14)" }}
			>
				<Cover pick={pick} width={width} height={Math.round(width * (4 / 3))} radius={12} />
			</div>
			<RankBadge
				rank={rank}
				size={32}
				background="linear-gradient(160deg, #3f3f46, #18181b)"
				ink="#f4f4f5"
				edge="rgba(255,255,255,0.18)"
			/>
			<div style={{ display: "flex", marginTop: 8, width }}>
				<Title size={16} lines={2}>
					{pick.name}
				</Title>
			</div>
		</div>
	);
}

const frame = {
	display: "flex",
	position: "relative",
	// Own stacking context, so zIndex -1 glows stay above the base colour.
	isolation: "isolate",
	width: "100%",
	height: "100%",
	overflow: "hidden",
	backgroundColor: "#09090b",
	color: "#fafafa",
	fontFamily: "Inter",
} as const;

/**
 * Landscape (Open Graph) layout:
 * 40 margin + 646 podium column + 46 gutter + 428 list + 40 margin = 1200.
 * Left: title and podium centred vertically, 40 apart. Right: 36 + 7 × 80 rows + 34 = 630.
 */
export function TopCardWide({ picks, palette }: TopCardProps) {
	const rest = picks.slice(3, 10);
	return (
		<div style={frame}>
			{backdrop(palette, true)}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					gap: 40,
					width: rest.length ? 646 : 1120,
					marginLeft: 40,
				}}
			>
				<Header picks={picks} size={52} />
				<Podium picks={picks} size={WIDE_SPOTS} gap={14} />
			</div>
			{rest.length ? (
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						justifyContent: "center",
						width: 428,
						marginLeft: 46,
						paddingTop: 36,
						paddingBottom: 34,
					}}
				>
					{rest.map((pick, i) => (
						<ListRow key={i} pick={pick} rank={i + 4} compact={rest.length > 3} />
					))}
				</div>
			) : null}
		</div>
	);
}

/** Portrait (download) layout, 1080×1350. */
export function TopCard({ picks, palette }: TopCardProps) {
	const rest = picks.slice(3, 10);
	return (
		<div
			style={{ ...frame, flexDirection: "column", alignItems: "center", justifyContent: "center" }}
		>
			{backdrop(palette, false)}
			<Header picks={picks} size={88} />
			<div style={{ display: "flex", marginTop: 80 }}>
				<Podium picks={picks} size={PORTRAIT_SPOTS} gap={42} />
			</div>
			{rest.length ? (
				<div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 60 }}>
					{rest.map((pick, i) => (
						<RunnerUp key={i} pick={pick} rank={i + 4} />
					))}
				</div>
			) : null}
		</div>
	);
}
