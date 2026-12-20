import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppRow } from "@/components/app-row";
import { ErrorNotice } from "@/components/error-notice";
import { featuredQuery } from "@/lib/api";
import { localized } from "@/lib/format";
import { m } from "@/paraglide/messages.js";

function Collection() {
  const { id } = Route.useParams();
  const featured = useQuery(featuredQuery).data;
  if (featured && !featured.ok) return <ErrorNotice error={featured.error} />;
  const collection = featured?.data.collections.find((item) => item.id === id);
  if (featured && !collection) return <ErrorNotice error={{ code: "not_found" }} />;
  if (!featured || !collection) return <p className="text-muted-foreground">{m.loading()}</p>;
  const apps = collection.apps.flatMap((appId) => featured.data.apps.find((app) => app.id === appId) ?? []);
  return (
    <>
      <Link to="/" className="text-[13px]">
        {m.back_to_discover()}
      </Link>
      <div className="flex flex-col gap-1">
        <div className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
          {m.collection()}
        </div>
        <h1 className="m-0 text-[28px] font-semibold">{localized(collection.title)}</h1>
        <p className="m-0 text-muted-foreground">{localized(collection.text)}</p>
      </div>
      <ul className="m-0 list-none p-0">
        {apps.map((entry) => (
          <li key={entry.id}>
            <AppRow entry={entry} />
          </li>
        ))}
      </ul>
    </>
  );
}

export const Route = createFileRoute("/collections/$id")({ component: Collection });
