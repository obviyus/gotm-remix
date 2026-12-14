import { XIcon } from "lucide-react";
import * as React from "react";

import { cn } from "~/lib/utils";

// Native <dialog> modal: top layer, focus trap, Escape and focus restore come
// from the browser, so no dialog library ships to the client.

type DialogContextValue = {
	open: boolean;
	setOpen: (open: boolean) => void;
	titleId: string;
	descriptionId: string;
};

const DialogContext = React.createContext<DialogContextValue | null>(null);

function useDialog() {
	const context = React.useContext(DialogContext);
	if (!context) throw new Error("Dialog parts must be rendered inside <Dialog>");
	return context;
}

function Dialog({
	open,
	onOpenChange,
	children,
}: {
	open: boolean;
	onOpenChange?: (open: boolean) => void;
	children: React.ReactNode;
}) {
	const titleId = React.useId();
	const descriptionId = React.useId();
	const value = React.useMemo(
		() => ({ open, setOpen: (next: boolean) => onOpenChange?.(next), titleId, descriptionId }),
		[open, onOpenChange, titleId, descriptionId],
	);
	return <DialogContext.Provider value={value}>{children}</DialogContext.Provider>;
}

function DialogClose({ onClick, type = "button", ...props }: React.ComponentProps<"button">) {
	const { setOpen } = useDialog();
	return (
		<button
			data-slot="dialog-close"
			type={type}
			onClick={(event) => {
				onClick?.(event);
				if (!event.defaultPrevented) setOpen(false);
			}}
			{...props}
		/>
	);
}

function DialogContent({
	className,
	children,
	showCloseButton = true,
	...props
}: React.ComponentProps<"dialog"> & { showCloseButton?: boolean }) {
	const { open, setOpen, titleId, descriptionId } = useDialog();
	const ref = React.useRef<HTMLDialogElement>(null);

	React.useLayoutEffect(() => {
		const dialog = ref.current;
		if (!open || !dialog) return;
		if (!dialog.open) dialog.showModal();
		const root = document.documentElement;
		const previousOverflow = root.style.overflow;
		root.style.overflow = "hidden";
		return () => {
			root.style.overflow = previousOverflow;
			if (dialog.open) dialog.close();
		};
	}, [open]);

	if (!open) return null;

	return (
		<dialog
			ref={ref}
			data-slot="dialog-content"
			aria-labelledby={titleId}
			aria-describedby={descriptionId}
			onCancel={(event) => {
				event.preventDefault();
				setOpen(false);
			}}
			onClick={(event) => {
				// A click on the dialog element itself is a click on the backdrop.
				if (event.target === event.currentTarget) setOpen(false);
			}}
			className={cn(
				"bg-background text-foreground m-auto grid w-full max-w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto overscroll-contain rounded-lg border p-6 shadow-lg backdrop:bg-black/50 animate-in fade-in-0 zoom-in-95 duration-200 motion-reduce:animate-none sm:max-w-lg",
				className,
			)}
			{...props}
		>
			{children}
			{showCloseButton && (
				<DialogClose className="ring-offset-background focus:ring-ring absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4">
					<XIcon />
					<span className="sr-only">Close</span>
				</DialogClose>
			)}
		</dialog>
	);
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="dialog-header"
			className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
			{...props}
		/>
	);
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="dialog-footer"
			className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
			{...props}
		/>
	);
}

function DialogTitle({ className, ...props }: React.ComponentProps<"h2">) {
	const { titleId } = useDialog();
	return (
		<h2
			id={titleId}
			data-slot="dialog-title"
			className={cn("text-lg leading-none font-semibold", className)}
			{...props}
		/>
	);
}

function DialogDescription({ className, ...props }: React.ComponentProps<"p">) {
	const { descriptionId } = useDialog();
	return (
		<p
			id={descriptionId}
			data-slot="dialog-description"
			className={cn("text-muted-foreground text-sm", className)}
			{...props}
		/>
	);
}

export {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
};
