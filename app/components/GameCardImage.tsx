import React from "react";
import { cn } from "~/lib/utils";

interface GameCardImageProps {
	coverUrl: string | null;
	gameName: string;
	status: "winner" | "jury" | "regular";
	rank?: number;
}

function StatusBadge({ status, rank }: { status: "winner" | "jury" | "regular"; rank?: number }) {
	if (rank !== undefined)
		return (
			<span className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-zinc-950/85 px-1.5 text-sm font-bold text-white ring-1 ring-white/15">
				<span className="sr-only">Rank </span>
				{rank}
			</span>
		);
	switch (status) {
		case "winner":
			return (
				<span className="px-1.5 py-0.5 bg-amber-600 text-amber-100 text-[0.7rem] font-medium rounded border border-amber-400/50">
					Winner
				</span>
			);
		case "jury":
			return (
				<span className="px-1.5 py-0.5 bg-blue-600 text-blue-100 text-[0.7rem] font-medium rounded border border-blue-400/50">
					Jury Selected
				</span>
			);
		default:
			return null;
	}
}

export function GameCardImage({ coverUrl, gameName, status, rank }: GameCardImageProps) {
	return (
		<div className="relative w-24 min-h-36 shrink-0 self-stretch overflow-hidden rounded-l-xl @xs:w-28 @xs:min-h-42 @sm:w-36 @sm:min-h-52">
			{coverUrl ? (
				<>
					<div className="absolute inset-0 bg-linear-to-t from-zinc-900/40 to-transparent z-10" />
					<img
						src={coverUrl}
						alt={gameName}
						width={156}
						height={208}
						loading="lazy"
						decoding="async"
						className={cn(
							"absolute inset-0 h-full w-full object-cover transition-all duration-500 group-hover:scale-105",
							status === "winner"
								? "group-hover:brightness-125 filter-none"
								: status === "jury"
									? "group-hover:brightness-110 filter-none"
									: "group-hover:brightness-110",
						)}
					/>
					<div className="absolute top-1.5 left-1.5 z-20">
						<StatusBadge status={status} rank={rank} />
					</div>
				</>
			) : (
				<div className="h-full w-full bg-zinc-800/50 flex items-center justify-center backdrop-blur-sm relative">
					<span className="text-zinc-500">No cover</span>
					<div className="absolute top-1.5 left-1.5 z-20">
						<StatusBadge status={status} rank={rank} />
					</div>
				</div>
			)}
		</div>
	);
}

export type { GameCardImageProps };
