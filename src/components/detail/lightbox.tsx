import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { keyStep, step } from "@/lib/gallery";
import { m } from "@/paraglide/messages.js";
import type { Picture } from "./gallery";

const roundButton =
  "flex size-11 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-white/20 hover:bg-black/80";

/**
 * Keeps the page behind from scrolling while the large view is open: its scroll bar would otherwise stay at the
 * window's right edge, beside the buttons, and the wheel would move the page under the picture
 */
function usePageLocked() {
  useEffect(() => {
    const page = document.documentElement;
    const before = page.style.overflow;
    page.style.overflow = "hidden";
    return () => {
      page.style.overflow = before;
    };
  }, []);
}

/** One screenshot at the size of the window; arrows and the arrow keys move on, Escape and the backdrop close */
export function Lightbox({
  pictures,
  index,
  onIndex,
  onClose,
}: {
  pictures: Picture[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  usePageLocked();
  const picture = pictures[index];
  const several = pictures.length > 1;
  const move = (delta: number) => onIndex(step(index, delta, pictures.length));
  return (
    <dialog
      ref={dialog}
      aria-label={picture?.alt}
      onClose={onClose}
      onKeyDown={(event) => {
        const delta = keyStep(event.key);
        if (delta !== undefined && several) move(delta);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-black/85"
    >
      <div className="pointer-events-none flex h-full w-full items-center justify-center p-6 sm:px-24 sm:py-20">
        {picture && (
          <img
            src={picture.src}
            alt={picture.alt}
            referrerPolicy="no-referrer"
            className="pointer-events-auto max-h-full max-w-full rounded-xl object-contain shadow-2xl"
          />
        )}
      </div>
      <button
        type="button"
        aria-label={m.close()}
        onClick={() => dialog.current?.close()}
        className={`absolute top-6 right-6 ${roundButton}`}
      >
        <X aria-hidden="true" className="size-5" />
      </button>
      {several && (
        <>
          <button
            type="button"
            aria-label={m.previous_picture()}
            onClick={() => move(-1)}
            className={`absolute top-1/2 left-6 -translate-y-1/2 ${roundButton}`}
          >
            <ChevronLeft aria-hidden="true" className="size-6" />
          </button>
          <button
            type="button"
            aria-label={m.next_picture()}
            onClick={() => move(1)}
            className={`absolute top-1/2 right-6 -translate-y-1/2 ${roundButton}`}
          >
            <ChevronRight aria-hidden="true" className="size-6" />
          </button>
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-sm text-white">
            {m.picture_of({ number: index + 1, count: pictures.length })}
          </div>
        </>
      )}
    </dialog>
  );
}
