import { useRouterState } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Brand, SIDEBAR_ID } from "@/components/sidebar";
import { usePageLocked } from "@/components/use-page-locked";
import { m } from "@/paraglide/messages.js";

/**
 * Whether the menu of a narrow window is open. It closes on every navigation and with Escape, and the page
 * behind holds still while it is open.
 */
export function useMenu() {
  const [open, setOpen] = useState(false);
  const location = useRouterState({ select: (state) => state.location.href });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new address is what closes the menu
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  usePageLocked(open);
  return { open, toggle: () => setOpen((now) => !now), close: () => setOpen(false) };
}

/** Below 780px: the bar at the top with the app's name and the button that opens the navigation */
export function MenuBar({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const Icon = open ? X : Menu;
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-sidebar px-4 py-2.5 min-[780px]:hidden">
      <Brand />
      <button
        type="button"
        aria-expanded={open}
        aria-controls={SIDEBAR_ID}
        aria-label={open ? m.menu_close() : m.menu_open()}
        onClick={onToggle}
        className="flex size-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-foreground hover:bg-muted"
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
    </header>
  );
}

/** The dimmed page beside the open menu; a tap closes the menu */
export function MenuBackdrop({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={m.menu_close()}
      onClick={onClose}
      className="fixed inset-0 z-30 cursor-default border-0 bg-black/40 min-[780px]:hidden"
    />
  );
}
