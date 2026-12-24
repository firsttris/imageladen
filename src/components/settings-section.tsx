import type { ReactNode } from "react";

type Props = { title: string; hint?: string; id?: string; children: ReactNode };

/** One part of the settings page: a heading, what it is about, and its fields */
export function Section({ title, hint, id, children }: Props) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-2.5 border-b border-border pb-6">
      <h2 className="m-0 text-lg font-semibold">{title}</h2>
      {hint && <p className="m-0 max-w-[640px] text-sm text-muted-foreground">{hint}</p>}
      {children}
    </section>
  );
}
