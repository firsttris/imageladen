import { useEffect } from "react";

/** Keeps the page behind still while something lies over it (the lightbox, the menu on a narrow window) */
export function usePageLocked(locked = true) {
  useEffect(() => {
    if (!locked) return;
    const page = document.documentElement;
    const before = page.style.overflow;
    page.style.overflow = "hidden";
    return () => {
      page.style.overflow = before;
    };
  }, [locked]);
}
