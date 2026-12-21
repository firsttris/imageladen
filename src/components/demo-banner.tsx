import { m } from "@/paraglide/messages.js";

const RELEASES = "https://github.com/firsttris/imageladen/releases/latest";

/** At the top of every page of the demo: what it is, what Install does here, and where the real app is */
export function DemoBanner() {
  return (
    <aside
      aria-label={m.demo_label()}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-primary px-4 py-2.5 text-sm text-primary-foreground"
    >
      <span className="min-[780px]:hidden">{m.demo_short()}</span>
      <span className="hidden min-[780px]:inline">{m.demo_text()}</span>
      <a href={RELEASES} className="font-semibold text-primary-foreground underline underline-offset-2">
        {m.demo_get()}
      </a>
    </aside>
  );
}
