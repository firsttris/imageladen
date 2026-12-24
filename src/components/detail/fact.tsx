import type { ReactNode } from "react";

/** A line of the trust facts: what it is, and its value at the right */
export const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex justify-between gap-3 text-[13px]">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="m-0 text-right">{children}</dd>
  </div>
);
