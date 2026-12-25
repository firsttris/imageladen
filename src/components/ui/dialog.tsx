import { type ReactNode, useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";

const WIDTHS = { sm: "max-w-[560px]", md: "max-w-[600px]", lg: "max-w-[680px]" };

type DialogProps = {
  width: keyof typeof WIDTHS;
  onClose: () => void;
  /** `titleId` goes on the dialog's heading, `close` on its buttons; Escape closes it as well */
  children: (dialog: { titleId: string; close: () => void }) => ReactNode;
};

/** A dialog over the page, open as long as it is rendered */
export function Dialog({ width, onClose, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className={cn(
        "m-auto w-[calc(100%-32px)] rounded-2xl border border-border bg-card p-7 text-foreground backdrop:bg-black/60",
        WIDTHS[width],
      )}
    >
      {children({ titleId, close: () => dialog.current?.close() })}
    </dialog>
  );
}
