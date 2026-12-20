import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { versionQuery } from "@/lib/api";
import { m } from "@/paraglide/messages.js";

function Discover() {
  const version = useQuery(versionQuery);
  return (
    <section className="flex flex-col gap-2">
      <h1 className="m-0 text-2xl font-semibold">{m.discover_title()}</h1>
      <p className="text-muted-foreground">{m.discover_empty()}</p>
      {version.data && (
        <p className="text-xs text-muted-foreground">{m.app_version({ version: version.data.version })}</p>
      )}
    </section>
  );
}

export const Route = createFileRoute("/")({ component: Discover });
