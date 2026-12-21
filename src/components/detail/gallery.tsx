import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { m } from "@/paraglide/messages.js";
import { Lightbox } from "./lightbox";

export type Picture = { src: string; alt: string };

const arrow =
  "absolute top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-lg hover:bg-card";

/** Whether the row can scroll further left or right, kept up to date as it scrolls, resizes and loads */
function useScrollEnds(row: React.RefObject<HTMLDivElement | null>) {
  const [ends, setEnds] = useState({ left: false, right: false });
  const measure = useCallback(() => {
    const element = row.current;
    if (!element) return;
    const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
    setEnds({ left: element.scrollLeft > 2, right });
  }, [row]);
  useEffect(() => {
    const element = row.current;
    if (!element) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [row, measure]);
  return { ends, measure };
}

/**
 * The screenshots: the README's pictures first, the catalog's screenshot when the README has none (PLAN.md
 * "Screenshots"). Pictures that do not load are left out; without any, there is no gallery. One picture stands
 * in the middle; several form a row that scrolls with the arrows. A click opens the picture large.
 */
export function Gallery({ images }: { images: Picture[] }) {
  const [broken, setBroken] = useState<string[]>([]);
  // The open picture by its address, so it stays open when an earlier one fails to load and drops out
  const [open, setOpen] = useState<string | undefined>(undefined);
  const row = useRef<HTMLDivElement>(null);
  const shown = images
    .filter((image) => !broken.includes(image.src))
    .map((image, index) => ({ ...image, alt: image.alt || m.screenshot_alt({ number: index + 1 }) }));
  const { ends, measure } = useScrollEnds(row);
  const openIndex = shown.findIndex((image) => image.src === open);
  if (shown.length === 0) return null;
  const single = shown.length === 1;
  const scroll = (direction: number) =>
    row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <figure className="m-0 flex flex-col gap-2.5">
      <div className="relative">
        {ends.left && (
          <button
            type="button"
            aria-label={m.previous_picture()}
            onClick={() => scroll(-1)}
            className={`${arrow} -left-3`}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
        )}
        <div
          ref={row}
          onScroll={measure}
          className={`flex snap-x snap-mandatory gap-3.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${single ? "justify-center" : ""}`}
        >
          {shown.map((image) => (
            <button
              key={image.src}
              type="button"
              aria-label={m.open_picture({ name: image.alt })}
              onClick={() => setOpen(image.src)}
              className={`flex-none snap-start overflow-hidden rounded-xl border border-border bg-card focus-visible:outline-2 focus-visible:outline-accent ${single ? "w-full max-w-[760px]" : "w-[min(480px,85%)]"}`}
            >
              <img
                src={image.src}
                alt={image.alt}
                loading="lazy"
                referrerPolicy="no-referrer"
                onLoad={measure}
                onError={() => setBroken((list) => [...list, image.src])}
                className={`block w-full cursor-zoom-in ${single ? "max-h-[440px] object-contain" : "aspect-[16/10] object-cover object-top"}`}
              />
            </button>
          ))}
        </div>
        {ends.right && (
          <button
            type="button"
            aria-label={m.next_picture()}
            onClick={() => scroll(1)}
            className={`${arrow} -right-3`}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>
      <figcaption className="text-xs text-muted-foreground">{m.screenshots_hint()}</figcaption>
      {openIndex >= 0 && (
        <Lightbox
          pictures={shown}
          index={openIndex}
          onIndex={(index) => setOpen(shown[index]?.src)}
          onClose={() => setOpen(undefined)}
        />
      )}
    </figure>
  );
}
