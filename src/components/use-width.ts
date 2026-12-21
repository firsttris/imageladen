import { useEffect, useState } from "react";

/**
 * The width of an element, kept up to date as it resizes. The element is state, not a ref, so the observer
 * follows it when it is mounted later, after an error or an empty result; `initial` is the width until it is measured
 */
export function useWidth(element: HTMLElement | null, initial = 0): number {
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return width;
}
