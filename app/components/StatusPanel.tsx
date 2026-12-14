import type { ReactNode } from "react";
import { Link } from "react-router";

interface StatusPanelProps {
	title: string;
	children?: ReactNode;
	action?: { to: string; label: string };
	/** Plain anchors are needed outside the router, e.g. in the root error boundary. */
	reloadDocument?: boolean;
}

/** One consistent look for "nothing to do here right now" pages: closed phases and errors. */
export default function StatusPanel({ title, children, action, reloadDocument }: StatusPanelProps) {
	return (
		<div className="mx-auto max-w-xl px-4 py-16 text-center sm:py-24">
			<h1 className="mb-4 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">{title}</h1>
			<div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-6 py-8">
				{children && <div className="text-base text-zinc-300">{children}</div>}
				{action && (
					<Link
						to={action.to}
						reloadDocument={reloadDocument}
						prefetch={reloadDocument ? "none" : "intent"}
						className={`${children ? "mt-6 " : ""}inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900`}
					>
						{action.label}
					</Link>
				)}
			</div>
		</div>
	);
}
