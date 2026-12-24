import { useQuery } from "@tanstack/react-query";
import { DownloadFacts } from "@/components/detail/download-facts";
import { Fact } from "@/components/detail/fact";
import { formatNumber, formatRelative } from "@/lib/format";
import { tildePath } from "@/lib/paths";
import { settingsQuery } from "@/lib/settings";
import { m } from "@/paraglide/messages.js";
import type { CatalogEntry } from "../../../shared/catalog.ts";

/** Where the file goes and how updates come, as the settings say */
function WhenInstalling() {
  const settings = useQuery(settingsQuery).data;
  if (!settings?.ok) return null;
  const { installFolder, home, dailyCheck, defaultMode } = settings.data;
  const updates = { auto: m.on_install_auto, notify: m.on_install_notify, manual: m.on_install_manual };
  return (
    <>
      {m.on_install_text({ folder: tildePath(installFolder, home) })}{" "}
      {updates[dailyCheck ? defaultMode : "manual"]()}
    </>
  );
}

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
            <Fact key={fact.key} name={fact.key}>
              {fact.value}
            </Fact>
          ))}
          <DownloadFacts id={entry.id} />
        </dl>
      </section>
      <section className="flex flex-col gap-2.5 rounded-xl border border-border bg-card px-5 py-[18px] text-[13px] leading-normal">
        <h2 className="m-0 text-sm font-semibold">{m.on_install_title()}</h2>
        <p className="m-0 text-muted-foreground">
          <WhenInstalling />
        </p>
      </section>
    </aside>
  );
}
