import { moveItem } from "~/utils/votingOrder";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { Check, Download, Link2, Trash2, Users } from "lucide-react";
import { MIN_TWIN_PICKS } from "~/utils/topTwins";
import { GameCardFrame } from "~/components/GameCard";
import { useRef, useState, useEffect } from "react";
import { Link, redirect, useFetcher, type ShouldRevalidateFunction } from "react-router";
import { requestUserContext, timed } from "~/route-context.server";
import { searchGames } from "~/server/igdb.server";
import { changePick, listPicks, movePick } from "~/server/top.server";
import { pageMeta, SITE_NAME, SITE_URL } from "~/utils/seo";
import { topImagePath, topSharePath } from "~/utils/topShare";
import type { Route } from "./+types/top";
import { igdbCover } from "~/utils/igdbImage";

export const meta: Route.MetaFunction = () =>
	pageMeta({
		title: `My top 10 | ${SITE_NAME}`,
		description: "Choose your favourite games for the PatientGamers community poll.",
		path: "/top",
		noIndex: true,
	});

export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "private, no-store" });

export const shouldRevalidate: ShouldRevalidateFunction = ({
	formData,
	actionResult,
	defaultShouldRevalidate,
}) => {
	// Searches do not change picks. Saves return the authoritative list in the same response.
	if (formData?.get("intent") === "search" || Array.isArray(actionResult?.picks)) return false;
	return defaultShouldRevalidate;
};

export async function loader({ context }: Route.LoaderArgs) {
	const user = context.get(requestUserContext);
	if (!user) throw redirect("/auth/discord?returnTo=/top");
	return {
		picks: await listPicks(user.discordId),
		isAdmin: user.isAdmin,
		discordId: user.discordId,
	};
}

export async function action({ context, request }: Route.ActionArgs) {
	const user = context.get(requestUserContext);
	if (!user) throw redirect("/auth/discord?returnTo=/top");
	const form = await request.formData();
	const intent = form.get("intent");
	try {
		if (intent === "search") {
			const query = String(form.get("query") ?? "").trim();
			if (!query || query.length > 120)
				return { error: "Enter a game title (up to 120 characters)." };
			const games = await timed(context, "igdb", () => searchGames(query));
			return {
				games: games.map((game) => ({
					id: game.id,
					name: game.gameName,
					year: game.gameYear,
					cover: game.gameCover,
				})),
			};
		}
		let error: string | null;
		if (intent === "move") {
			error = await movePick(
				user.discordId,
				form.getAll("order").map(Number),
				Number(form.get("from") ?? -1),
				Number(form.get("to") ?? -1),
			);
		} else {
			const id = Number(form.get("id"));
			if ((intent !== "add" && intent !== "remove") || !Number.isSafeInteger(id) || id < 1)
				return { error: "Choose a game from the list." };
			error = await changePick(user.discordId, intent, id);
		}
		return { error, picks: await listPicks(user.discordId) };
	} catch (error) {
		console.error("Top picks request failed", error);
		return {
			error:
				intent === "search"
					? "Search failed. Try again."
					: "Couldn’t confirm the change. Check your list and try again.",
		};
	}
}

export default function Top({
	loaderData: { picks: initialPicks, isAdmin, discordId },
}: Route.ComponentProps) {
	const input = useRef<HTMLInputElement>(null);
	const panel = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	useEffect(() => {
		if (!open) return;
		function escape(event: KeyboardEvent) {
			if (event.key === "Escape") {
				event.preventDefault();
				setOpen(false);
				input.current?.focus();
			}
		}
		document.addEventListener("keydown", escape);
		function closeOutside(event: Event) {
			if (event.target instanceof Node && !panel.current?.contains(event.target)) setOpen(false);
		}
		document.addEventListener("pointerdown", closeOutside);
		document.addEventListener("focusin", closeOutside);
		return () => {
			document.removeEventListener("keydown", escape);
			document.removeEventListener("pointerdown", closeOutside);
			document.removeEventListener("focusin", closeOutside);
		};
	}, [open]);
	const search = useFetcher<typeof action>();
	const save = useFetcher<typeof action>();
	// A fresh loader response (including clicking the current tab) supersedes a prior save.
	const previousLoad = useRef(initialPicks);
	useEffect(() => {
		if (previousLoad.current !== initialPicks) {
			previousLoad.current = initialPicks;
			if (save.data?.picks) save.reset();
		}
	}, [initialPicks, save]);
	const picks = save.data?.picks ?? initialPicks;
	const saving = save.state !== "idle";
	const pending = save.formData;
	const ordered =
		pending?.get("intent") === "move" &&
		pending.getAll("order").every((id, i) => String(picks[i]?.id) === id)
			? moveItem(picks, Number(pending.get("from")), Number(pending.get("to")))
			: picks;
	function move(from: number, to: number) {
		if (saving || from === to) return;
		const form = new FormData();
		form.set("intent", "move");
		form.set("from", String(from));
		form.set("to", String(to));
		for (const pick of picks) form.append("order", String(pick.id));
		void save.submit(form, { method: "post" });
	}
	const full = picks.length >= 10;
	const results = search.data?.games;
	function change(intent: "add" | "remove", id: number) {
		void save.submit({ intent, id: String(id) }, { method: "post" });
	}
	return (
		<section className="mx-auto max-w-xl py-8">
			<header className="flex items-center justify-between gap-3">
				<h1 className="sr-only text-3xl font-bold tracking-tight md:not-sr-only">My top 10</h1>
				{isAdmin && (
					<a href="/admin/top.csv" download className="text-sm text-blue-300 hover:underline">
						Export all picks (CSV)
					</a>
				)}
			</header>
			<div role="status" className="my-5 text-sm font-medium text-blue-300">
				{saving ? "Saving…" : `${picks.length} of 10 saved`}
				{full && !saving && " · Remove a game to make room."}
			</div>
			{picks.length > 0 && <ShareBar discordId={discordId} ids={ordered.map((pick) => pick.id)} />}
			{!saving && save.data?.error && (
				<p role="alert" className="mb-3 text-red-300">
					{save.data.error}
				</p>
			)}
			<div className="relative" ref={panel}>
				<search.Form onSubmit={() => setOpen(true)} method="post" className="flex gap-2">
					<input type="hidden" name="intent" value="search" />
					<input
						ref={input}
						onChange={() => setOpen(false)}
						type="search"
						name="query"
						required
						maxLength={120}
						aria-label="Game title"
						placeholder="Search IGDB for a game"
						className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 text-sm focus:outline-blue-400"
					/>
					<button
						type="submit"
						aria-expanded={open && search.state === "idle"}
						disabled={search.state !== "idle"}
						className="h-10 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
					>
						{search.state !== "idle" ? "Searching…" : "Search"}
					</button>
				</search.Form>
				{open && search.state === "idle" && search.data && (
					<div className="absolute inset-x-0 top-full z-30 mt-2 max-h-[min(16rem,45dvh)] overflow-y-auto overscroll-contain rounded-lg border border-zinc-600 bg-zinc-800 shadow-xl shadow-black/50">
						{search.data.error && (
							<p role="alert" className="p-3 text-red-300">
								{search.data.error}
							</p>
						)}
						{results && (
							<div>
								{!results.length && (
									<p role="status" className="p-3">
										No matches. Try another title.
									</p>
								)}
								{results.map((game) => {
									const picked = picks.some((pick) => pick.id === game.id);
									return (
										<button
											key={game.id}
											type="button"
											disabled={picked || full || saving}
											onClick={() => {
												setOpen(false);
												change("add", game.id);
												input.current?.select();
											}}
											className="flex w-full items-center gap-3 border-b border-zinc-700 p-2 text-left enabled:hover:bg-zinc-700 disabled:opacity-60"
										>
											{game.cover && (
												<img
													alt=""
													width={36}
													height={48}
													className="h-12 w-9 rounded object-cover"
													src={igdbCover(game.cover, "t_cover_small") ?? undefined}
												/>
											)}
											<span className="flex-1">
												{game.name} <span className="text-sm text-zinc-400">{game.year}</span>
											</span>
											<span className="px-2 text-sm text-blue-300">{picked ? "Added" : "Add"}</span>
										</button>
									);
								})}
							</div>
						)}
					</div>
				)}
			</div>
			<DragDropContext
				onDragEnd={({ source, destination }) => {
					if (destination) move(source.index, destination.index);
				}}
			>
				<Droppable droppableId="top">
					{(drop) => (
						<div
							aria-label="Saved picks"
							role="region"
							ref={drop.innerRef}
							{...drop.droppableProps}
							className="mt-6 space-y-4"
						>
							{!ordered.length && (
								<p className="rounded-xl border border-dashed border-zinc-700 p-8 text-center text-sm text-zinc-400">
									Search for a game to add your first pick.
								</p>
							)}
							{ordered.map((game, index) => (
								<Draggable
									key={game.id}
									draggableId={String(game.id)}
									index={index}
									isDragDisabled={saving || ordered.length < 2}
								>
									{(drag) => (
										<GameCardFrame
											game={game}
											rank={index + 1}
											innerRef={drag.innerRef}
											draggableProps={drag.draggableProps}
											dragHandleProps={drag.dragHandleProps ?? undefined}
										>
											<button
												type="button"
												disabled={saving}
												aria-label={`Remove ${game.gameName}`}
												onClick={() => change("remove", game.id)}
												className="mt-auto inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-red-400/20 px-4 py-2 text-sm font-medium text-red-500 shadow-sm shadow-red-500/20 transition-colors hover:border-red-400/30 hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60 disabled:opacity-50"
											>
												<Trash2 className="size-4" />
												Remove
											</button>
										</GameCardFrame>
									)}
								</Draggable>
							))}
							{drop.placeholder}
						</div>
					)}
				</Droppable>
			</DragDropContext>
		</section>
	);
}

function ShareBar({ discordId, ids }: { discordId: string; ids: number[] }) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timer);
	}, [copied]);
	return (
		<div className="mb-5 flex flex-wrap gap-2">
			<button
				type="button"
				onClick={() => {
					void navigator.clipboard
						.writeText(`${SITE_URL}${topSharePath(discordId)}`)
						.then(() => setCopied(true));
				}}
				className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500"
			>
				{copied ? <Check className="size-4" /> : <Link2 className="size-4" />}
				<span aria-live="polite">{copied ? "Link copied" : "Copy share link"}</span>
			</button>
			<a
				href={topImagePath(discordId, "download", ids)}
				download="pg-gotm-top-10.png"
				className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-600 px-4 text-sm font-medium text-zinc-100 hover:bg-zinc-700/60"
			>
				<Download className="size-4" />
				Download PNG
			</a>
			{ids.length >= MIN_TWIN_PICKS ? (
				<Link
					to="/top/twins"
					prefetch="intent"
					className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-600 px-4 text-sm font-medium text-zinc-100 hover:bg-zinc-700/60"
				>
					<Users className="size-4" />
					My twin
				</Link>
			) : (
				<p className="flex h-10 items-center text-sm text-zinc-400">
					Add {MIN_TWIN_PICKS - ids.length} more{" "}
					{MIN_TWIN_PICKS - ids.length === 1 ? "game" : "games"} to find your twin.
				</p>
			)}
		</div>
	);
}
