// "My twin" download card, rendered by Takumi (see og.server.ts).
// Left: you and your twin, both top 10s with the shared games joined.
// Right: the next closest lists.

export const TWIN_CARD_WIDTH = 1600;
export const TWIN_CARD_HEIGHT = 900;

const P1 = "#ff6b8b";
const P2 = "#5ee0b0";
const MUTED = "#71717a";

export interface TwinCardGame {
	gameId: number;
	name: string;
	/** Data URI, or null when IGDB has no cover. */
	cover: string | null;
}

export interface TwinCardOther {
	name: string;
	sharedCount: number;
	sharedNames: string[];
	/** [your rank, their rank] per shared game. */
	ranks: [number, number][];
	size: number;
}

export interface TwinCardProps {
	me: { name: string; picks: TwinCardGame[] };
	twin: {
		name: string;
		picks: TwinCardGame[];
		sharedCount: number;
		score: number;
		ranks: [number, number][];
	};
	others: TwinCardOther[];
}

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const gradient = (id: string, x1: number, x2: number) =>
	`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" x2="${x2}" y1="0" y2="0"><stop offset="0" stop-color="${P1}"/><stop offset="1" stop-color="${P2}"/></linearGradient>`;

const ROW = 56;
const GUTTER = 120;

/** The curves between the two lists, as one SVG. */
function connectors(ranks: [number, number][], rows: number) {
	const h = ROW * rows;
	const paths = ranks
		.map(([a, b]) => {
			const y1 = (a - 0.5) * ROW;
			const y2 = (b - 0.5) * ROW;
			return `<path d="M4 ${y1} C${GUTTER / 2} ${y1}, ${GUTTER / 2} ${y2}, ${GUTTER - 4} ${y2}" fill="none" stroke="url(#g)" stroke-width="4" stroke-linecap="round"/>`;
		})
		.join("");
	return svgUri(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${GUTTER}" height="${h}" viewBox="0 0 ${GUTTER} ${h}"><defs>${gradient("g", 0, GUTTER)}</defs>${paths}</svg>`,
	);
}

/** Dots for both lists' ranks, with the shared ones joined. */
function miniLadder(ranks: [number, number][], sizes: [number, number]) {
	const y = (rank: number) => 4 + (rank - 1) * 4.4;
	const dots = [10, 46]
		.flatMap((x, c) =>
			Array.from(
				{ length: 10 },
				(_, i) =>
					`<circle cx="${x}" cy="${y(i + 1)}" r="1.6" fill="${i < sizes[c] ? "#52525b" : "#27272a"}"/>`,
			),
		)
		.join("");
	const lines = ranks
		.map(
			([a, b]) =>
				`<line x1="10" y1="${y(a)}" x2="46" y2="${y(b)}" stroke="url(#m)" stroke-width="2.2" stroke-linecap="round"/>`,
		)
		.join("");
	return svgUri(
		`<svg xmlns="http://www.w3.org/2000/svg" width="56" height="48" viewBox="0 0 56 48"><defs>${gradient("m", 10, 46)}</defs>${dots}${lines}</svg>`,
	);
}

function Cover({ cover }: { cover: string | null }) {
	return cover ? (
		<img
			src={cover}
			width={33}
			height={44}
			style={{ width: 33, height: 44, borderRadius: 4, objectFit: "cover" }}
		/>
	) : (
		<div
			style={{
				display: "flex",
				width: 33,
				height: 44,
				borderRadius: 4,
				border: "1px dashed #3f3f46",
			}}
		/>
	);
}

function Column({
	picks,
	shared,
	side,
}: {
	picks: TwinCardGame[];
	shared: Set<number>;
	side: "left" | "right";
}) {
	const right = side === "right";
	return (
		<div style={{ display: "flex", flexDirection: "column", width: 340 }}>
			{picks.slice(0, 10).map((pick, i) => {
				const on = shared.has(pick.gameId);
				return (
					<div
						key={pick.gameId}
						style={{
							display: "flex",
							flexDirection: right ? "row-reverse" : "row",
							alignItems: "center",
							height: ROW,
							gap: 12,
							opacity: on ? 1 : 0.38,
						}}
					>
						<div
							style={{
								display: "flex",
								width: 26,
								justifyContent: "center",
								fontSize: 18,
								fontWeight: 800,
								color: on ? (right ? P2 : P1) : MUTED,
							}}
						>
							{i + 1}
						</div>
						<Cover cover={pick.cover} />
						<div
							style={{
								display: "block",
								flex: 1,
								fontSize: 19,
								fontWeight: on ? 700 : 400,
								color: on ? "#fafafa" : "#d4d4d8",
								textAlign: right ? "right" : "left",
								whiteSpace: "nowrap",
								overflow: "hidden",
								textOverflow: "ellipsis",
							}}
						>
							{pick.name}
						</div>
					</div>
				);
			})}
		</div>
	);
}

const LEFT = 800;
const RIGHT = 560;

/** Fits both names at one size within `width` each. */
const nameSize = (me: string, twin: string, width: number, max = 60) =>
	Math.max(
		22,
		Math.min(
			max,
			Math.floor(width / (Math.max(Array.from(me).length, Array.from(twin).length) * 0.56)),
		),
	);

const clip = {
	display: "block",
	whiteSpace: "nowrap",
	overflow: "hidden",
	textOverflow: "ellipsis",
} as const;

/** Both names centred as one line, fitted to the longer one. */
function Names({ me, twin }: { me: string; twin: string }) {
	const half = (LEFT - 80) / 2;
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				width: LEFT,
				fontSize: nameSize(me, twin, half),
				fontWeight: 800,
				letterSpacing: "-0.03em",
				lineHeight: 1.1,
			}}
		>
			<div style={{ ...clip, maxWidth: half, color: P1 }}>{me}</div>
			<div style={{ display: "flex", padding: "0 0.25em", fontWeight: 300, color: "#52525b" }}>
				×
			</div>
			<div style={{ ...clip, maxWidth: half, color: P2 }}>{twin}</div>
		</div>
	);
}

/**
 * Layout, 1600×900, centred vertically:
 * 64 margin + 800 twin column + 112 gutter + 560 others + 64 margin = 1600,
 * both columns starting on the same line, the pair centred vertically.
 */
export function TwinCard({ me, twin, others }: TwinCardProps) {
	const rows = Math.max(me.picks.length, twin.picks.length, 1);
	const shared = new Set(
		twin.ranks.map(([a]) => me.picks[a - 1]?.gameId).filter((id) => id !== undefined),
	);
	const subtitle = `${twin.sharedCount} ${twin.sharedCount === 1 ? "game" : "games"} in common, ${twin.score}% match`;
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				width: "100%",
				height: "100%",
				padding: "0 64px",
				justifyContent: "center",
				backgroundColor: "#18181b",
				color: "#fafafa",
				fontFamily: "Bricolage Grotesque",
			}}
		>
			<div style={{ display: "flex", alignItems: "flex-start" }}>
				<div
					style={{ display: "flex", flexDirection: "column", alignItems: "center", width: LEFT }}
				>
					<Names me={me.name} twin={twin.name} />
					<div style={{ display: "flex", marginTop: 12, fontSize: 22, color: "#a1a1aa" }}>
						{subtitle}
					</div>
					<div style={{ display: "flex", marginTop: 30 }}>
						<Column picks={me.picks} shared={shared} side="left" />
						<img
							src={connectors(twin.ranks, rows)}
							width={GUTTER}
							height={ROW * rows}
							style={{ width: GUTTER, height: ROW * rows }}
						/>
						<Column picks={twin.picks} shared={shared} side="right" />
					</div>
				</div>

				{others.length ? (
					<div style={{ display: "flex", flexDirection: "column", width: RIGHT, marginLeft: 112 }}>
						<div
							style={{
								display: "flex",
								height: 66,
								alignItems: "center",
								fontSize: 30,
								fontWeight: 800,
								letterSpacing: "-0.02em",
							}}
						>
							Others close to me
						</div>
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								marginTop: 22,
								borderTop: "1px solid #27272a",
							}}
						>
							{others.slice(0, 8).map((other, i) => (
								<div
									key={i}
									style={{
										display: "flex",
										alignItems: "center",
										height: 72,
										gap: 16,
										borderBottom: "1px solid #27272a",
									}}
								>
									<img
										src={miniLadder(other.ranks, [Math.min(me.picks.length, 10), other.size])}
										width={56}
										height={48}
										style={{ width: 56, height: 48 }}
									/>
									<div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
										<div style={{ ...clip, fontSize: 21, fontWeight: 700 }}>{other.name}</div>
										<div style={{ ...clip, marginTop: 2, fontSize: 15, color: MUTED }}>
											{other.sharedNames.join(", ")}
										</div>
									</div>
									<div
										style={{ display: "flex", alignItems: "baseline", gap: 6, color: "#a1a1aa" }}
									>
										<div
											style={{ display: "flex", fontSize: 24, fontWeight: 800, color: "#fafafa" }}
										>
											{other.sharedCount}
										</div>
										<div style={{ display: "flex", fontSize: 15 }}>shared</div>
									</div>
								</div>
							))}
						</div>
					</div>
				) : null}
			</div>
		</div>
	);
}
