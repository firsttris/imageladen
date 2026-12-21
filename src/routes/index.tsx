import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AppIcon } from "@/components/app-icon";
import { categoryName } from "@/components/category";
import { ErrorNotice } from "@/components/error-notice";
import { SearchBox } from "@/components/search-box";
import { catalogQuery, type Featured, featuredQuery } from "@/lib/api";
import { formatRelative, localized } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { CatalogEntry } from "../../shared/catalog.ts";

/** Background and label colours of the collection cards, from the mockup */
const CARD_TONES = [
  { card: "bg-[#052e16]", kicker: "text-[#86efac]", text: "text-[#bbf7d0]" },
  { card: "bg-[#431407]", kicker: "text-[#fdba74]", text: "text-[#fed7aa]" },
];

function AppOfTheWeek({ featured }: { featured: Featured }) {
  const pick = featured.appOfTheWeek;
  const entry = featured.apps.find((app) => app.id === pick?.id);
  if (!pick || !entry) return null;
  return (
    <Link
      to="/apps/$id"
      params={{ id: entry.id }}
      className="flex min-h-[300px] min-w-0 flex-[2_1_480px] flex-wrap items-center gap-6 rounded-[20px] bg-[#1e1b4b] p-8 text-[#fafafa] hover:text-[#fafafa]"
    >
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-3">
        <div className="text-xs font-semibold tracking-[0.08em] text-[#c7d2fe] uppercase">
          {m.app_of_the_week()}
        </div>
        <h2 className="m-0 text-[40px] leading-[1.1] font-bold">{entry.name}</h2>
        <p className="m-0 text-base leading-normal text-[#e0e7ff]">{localized(pick.text) || entry.summary}</p>
        <div className="pt-2 text-[13px] text-[#c7d2fe]">{categoryName[entry.category]()}</div>
      </div>
      <AppIcon id={entry.id} name={entry.name} icon={entry.icon} size="md" />
    </Link>
  );
}

function Collections({ featured }: { featured: Featured }) {
  return (
    <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-4">
      {featured.collections.map((collection, index) => {
        const tone = CARD_TONES[index % CARD_TONES.length] ?? CARD_TONES[0];
        return (
          <Link
            key={collection.id}
            to="/collections/$id"
            params={{ id: collection.id }}
            className={`flex min-h-[110px] flex-auto flex-col justify-end gap-2 rounded-[20px] p-6 text-[#fafafa] hover:text-[#fafafa] ${tone?.card}`}
          >
            <div className={`text-xs font-semibold tracking-[0.08em] uppercase ${tone?.kicker}`}>
              {m.collection()}
            </div>
            <div className="text-xl font-semibold">{localized(collection.title)}</div>
            <div className={`text-[13px] ${tone?.text}`}>{localized(collection.text)}</div>
          </Link>
        );
      })}
    </div>
  );
}

function Section({
  title,
  sort,
  children,
}: {
  title: string;
  sort: "popular" | "updated";
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h2 className="m-0 text-[22px] font-semibold">{title}</h2>
        <Link to="/browse" search={{ sort }} className="text-[13px] text-accent">
          {m.show_all()}
        </Link>
      </div>
      {children}
    </section>
  );
}

const TopChart = ({ entries }: { entries: CatalogEntry[] }) => (
  <ol className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-x-7 p-0">
    {entries.map((entry, index) => (
      <li key={entry.id}>
        <Link
          to="/apps/$id"
          params={{ id: entry.id }}
          className="flex items-center gap-3.5 border-b border-border py-3.5 text-foreground"
        >
          <div className="w-5 flex-none text-center text-base font-semibold text-muted-foreground">
            {index + 1}
          </div>
          <AppIcon id={entry.id} name={entry.name} icon={entry.icon} />
          <div className="min-w-0 flex-auto">
            <div className="truncate font-semibold">{entry.name}</div>
            <div className="text-[13px] text-muted-foreground">{categoryName[entry.category]()}</div>
          </div>
        </Link>
      </li>
    ))}
  </ol>
);

const Fresh = ({ entries }: { entries: CatalogEntry[] }) => (
  <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4 p-0">
    {entries.map((entry) => (
      <li key={entry.id}>
        <Link to="/apps/$id" params={{ id: entry.id }} className="flex flex-col gap-2 text-foreground">
          <AppIcon id={entry.id} name={entry.name} icon={entry.icon} />
          <div className="truncate font-semibold">{entry.name}</div>
          {entry.lastRelease && (
            <div className="text-[13px] text-muted-foreground">{formatRelative(entry.lastRelease)}</div>
          )}
        </Link>
      </li>
    ))}
  </ul>
);

const creditLinks = [
  { name: "AM", href: "https://github.com/ivan-hc/AM" },
  { name: "AppImageHub", href: "https://appimage.github.io" },
  { name: "Portable Linux Apps", href: "https://portable-linux-apps.github.io" },
];

/** The catalog is derived from AM, AppImageHub and Portable Linux Apps (catalog/notice.ts): named where it is shown */
const CatalogCredit = () => {
  const [am, hub, icons] = creditLinks.map((link) => (
    <a
      key={link.name}
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2 hover:text-foreground"
    >
      {link.name}
    </a>
  ));
  return (
    <p className="mt-10 text-xs text-muted-foreground">
      {m.catalog_credit_from()} {am}, {hub} {m.catalog_credit_and()} {icons}. {m.catalog_credit_owners()}
    </p>
  );
};

function Discover() {
  const featured = useQuery(featuredQuery);
  const top = useQuery(catalogQuery({ sort: "popular", limit: 9 }));
  const fresh = useQuery(catalogQuery({ sort: "updated", limit: 6 }));
  const queries = [featured, top, fresh];
  const failed = queries.map((query) => query.data).find((answer) => answer && !answer.ok);
  const retry = () => {
    for (const query of queries) if (query.data && !query.data.ok) query.refetch();
  };
  return (
    <>
      <h1 className="sr-only">{m.discover_title()}</h1>
      <SearchBox />
      {failed && !failed.ok && <ErrorNotice error={failed.error} onRetry={retry} />}
      {featured.data?.ok && (
        <div className="flex flex-wrap gap-4">
          <AppOfTheWeek featured={featured.data.data} />
          <Collections featured={featured.data.data} />
        </div>
      )}
      {top.data?.ok && (
        <Section title={m.top_charts()} sort="popular">
          <TopChart entries={top.data.data.entries} />
        </Section>
      )}
      {fresh.data?.ok && (
        <Section title={m.recently_updated()} sort="updated">
          <Fresh entries={fresh.data.data.entries} />
        </Section>
      )}
      {top.data?.ok && <CatalogCredit />}
    </>
  );
}

/**
 * `?open=` from the start of the program (server/open.ts): the window always opens at `/`, and this sends it on to
 * the page it was opened for.
 */
const searchSchema = z.object({
  open: z.enum(["installed", "updates", "adopt"]).optional().catch(undefined),
});

const forwarded = { installed: {}, updates: { check: 1 }, adopt: { adopt: 1 } } as const;

export const Route = createFileRoute("/")({
  validateSearch: searchSchema,
  beforeLoad: ({ search }) => {
    if (search.open) throw redirect({ to: "/installed", search: forwarded[search.open], replace: true });
  },
  component: Discover,
});
