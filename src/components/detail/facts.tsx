import { formatNumber, formatRelative } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { CatalogEntry } from "../../../shared/catalog.ts";

/** Facts that help to trust an app, and what installing does (mockup: Detail) */
export function Facts({ entry }: { entry: CatalogEntry }) {
  const facts = [
    { key: m.fact_source(), value: m.fact_source_value() },
    { key: m.fact_stars(), value: formatNumber(entry.stars) },
    {
      key: m.fact_last_release(),
      value: entry.lastRelease ? formatRelative(entry.lastRelease) : m.unknown(),
    },
    { key: m.fact_license(), value: entry.license ?? m.unknown() },
  ];
  return (
    <aside className="flex min-w-0 flex-[1_1_260px] flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card px-5 py-[18px]">
        <h2 className="m-0 text-sm font-semibold">{m.trust()}</h2>
        <dl className="m-0 flex flex-col gap-3">
          {facts.map((fact) => (
            <div key={fact.key} className="flex justify-between gap-3 text-[13px]">
              <dt className="text-muted-foreground">{fact.key}</dt>
              <dd className="m-0 text-right">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="flex flex-col gap-2.5 rounded-xl border border-border bg-card px-5 py-[18px] text-[13px] leading-normal">
        <h2 className="m-0 text-sm font-semibold">{m.on_install_title()}</h2>
        <p className="m-0 text-muted-foreground">{m.on_install_text({ folder: "~/Applications" })}</p>
      </section>
    </aside>
  );
}
