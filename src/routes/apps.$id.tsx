import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { Facts } from "@/components/detail/facts";
import { Gallery } from "@/components/detail/gallery";
import { DetailHeader } from "@/components/detail/header";
import { ReadmeView } from "@/components/detail/readme";
import { ReleasesView } from "@/components/detail/releases";
import { ErrorNotice } from "@/components/error-notice";
import { appQuery, readmeQuery, releasesQuery } from "@/lib/api";
import { usePageTitle } from "@/lib/page-title";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

const tabs = ["readme", "releases"] as const;
const searchSchema = z.object({ tab: z.enum(tabs).optional().catch(undefined) });

function Tabs({ current }: { current: (typeof tabs)[number] }) {
  const label = { readme: m.tab_readme(), releases: m.tab_releases() };
  return (
    <div className="flex gap-1 border-b border-border">
      {tabs.map((tab) => (
        <Link
          key={tab}
          to="."
          search={{ tab: tab === "readme" ? undefined : tab }}
          replace
          aria-current={tab === current ? "page" : undefined}
          className={cn(
            "flex h-11 items-center border-b-2 px-4 font-medium",
            tab === current
              ? "border-foreground text-foreground"
              : "border-transparent text-muted-foreground",
          )}
        >
          {label[tab]}
        </Link>
      ))}
    </div>
  );
}

function Detail() {
  const { id } = Route.useParams();
  const tab = Route.useSearch().tab ?? "readme";
  const app = useQuery(appQuery(id));
  const readme = useQuery(readmeQuery(id));
  const releases = useQuery({ ...releasesQuery(id), enabled: tab === "releases" });
  usePageTitle(app.data?.ok ? app.data.data.name : undefined);
  const back = <BackLink />;
  if (!app.data) return back;
  if (!app.data.ok)
    return (
      <>
        {back}
        <ErrorNotice error={app.data.error} />
      </>
    );
  const entry = app.data.data;
  const pictures = readme.data?.ok ? readme.data.data.images : [];
  const images = pictures.length > 0 || !entry.screenshot ? pictures : [{ src: entry.screenshot, alt: "" }];
  return (
    <>
      {back}
      <DetailHeader entry={entry} />
      {readme.data && <Gallery images={images} />}
      <Tabs current={tab} />
      <div className="flex flex-wrap items-start gap-7">
        <div className="min-w-0 flex-[999_1_440px]">
          {tab === "readme" ? (
            <ReadmeView query={readme} file={entry.readmePath ?? "README"} />
          ) : (
            <ReleasesView id={id} query={releases} />
          )}
        </div>
        <Facts entry={entry} />
      </div>
    </>
  );
}

export const Route = createFileRoute("/apps/$id")({
  validateSearch: searchSchema,
  // Not waited for: the page opens at once and shows what is there
  loader: ({ context: { queryClient }, params: { id } }) => {
    queryClient.prefetchQuery(appQuery(id));
    queryClient.prefetchQuery(readmeQuery(id));
  },
  component: Detail,
});
