import { useState } from "react";
import { m } from "@/paraglide/messages.js";

type Picture = { src: string; alt: string };

/**
 * The screenshots: the README's pictures first, the catalog's screenshot when the README has none (PLAN.md
 * "Screenshots"). Pictures that do not load are left out; without any, there is no gallery.
 */
export function Gallery({ images }: { images: Picture[] }) {
  const [broken, setBroken] = useState<string[]>([]);
  const shown = images.filter((image) => !broken.includes(image.src));
  if (shown.length === 0) return null;
  return (
    <figure className="m-0 flex flex-col gap-2.5">
      <div className="flex gap-3.5 overflow-x-auto pb-1.5">
        {shown.map((image, index) => (
          <img
            key={image.src}
            src={image.src}
            alt={image.alt || m.screenshot_alt({ number: index + 1 })}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBroken((list) => [...list, image.src])}
            className="aspect-[16/10] max-w-[480px] flex-[1_0_300px] rounded-xl border border-border bg-card object-contain"
          />
        ))}
      </div>
      <figcaption className="text-xs text-muted-foreground">{m.screenshots_hint()}</figcaption>
    </figure>
  );
}
