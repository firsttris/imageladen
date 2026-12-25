import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { type KeyboardEvent, useEffect, useState } from "react";
import { z } from "zod";
import { AppCard } from "@/components/app-card";
import { AppIcon } from "@/components/app-icon";
import { categoryName } from "@/components/category";
import { ErrorNotice } from "@/components/error-notice";
import { HandlerHint } from "@/components/handler-hint";
import { useWidth } from "@/components/use-width";
import { catalogQuery, type Featured, featuredQuery, readmeQuery } from "@/lib/api";
import { heroPicture, onePerRepo } from "@/lib/discover";
import { formatRelative, localized } from "@/lib/format";
import { CARD_HEIGHT, cardsThatFit, columnsFor } from "@/lib/layout";
import { usePageTitle } from "@/lib/page-title";
import { m } from "@/paraglide/messages.js";
import type { CatalogEntry } from "../../shared/catalog.ts";

/** Colours of the collection cards, from the mockup, with a glow so the card is not one flat colour */
const CARD_TONES = [
  {
    card: "bg-[radial-gradient(120%_140%_at_100%_0%,#166534_0%,#052e16_60%)]",
    kicker: "text-[#86efac]",
    text: "text-[#bbf7d0]",
  },
  {
    card: "bg-[radial-gradient(120%_140%_at_100%_0%,#9a3412_0%,#431407_60%)]",
    kicker: "text-[#fdba74]",
    text: "text-[#fed7aa]",
  },
];

/** The hero card's picture: the README's first or the catalog's screenshot, `pending` until known, undefined when it fails */
function useHeroPicture(entry: CatalogEntry) {
  const readme = useQuery(readmeQuery(entry.id));
  const [failed, setFailed] = useState(false);
  const picture = readme.isPending
    ? undefined
    : heroPicture(readme.data?.ok ? readme.data.data.images : [], entry);
  return { pending: readme.isPending, picture: failed ? undefined : picture, fail: () => setFailed(true) };
}

function AppOfTheWeek({ featured }: { featured: Featured }) {
  const entry = featured.apps.find((app) => app.id === featured.appOfTheWeek?.id);
  return entry ? <Hero entry={entry} text={entry.summary} /> : null;
}

/**
 * With a picture the icon sits above the name and the picture fills the right; without one a large icon does. Until
 * it is known the card keeps the picture's place free, so the text does not jump when it comes.
 */
function Hero({ entry, text }: { entry: CatalogEntry; text: string }) {
  const { pending, picture, fail } = useHeroPicture(entry);
  const wide = pending || picture !== undefined;
  return (
    <Link
      to="/apps/$id"
      params={{ id: entry.id }}
      className="flex min-h-[300px] min-w-0 flex-[2_1_480px] items-center gap-8 overflow-hidden rounded-[20px] bg-[radial-gradient(120%_140%_at_100%_0%,#4338ca_0%,#1e1b4b_55%)] px-8 text-[#fafafa] hover:text-[#fafafa]"
    >
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-3 py-8">
        {wide && <AppIcon id={entry.id} name={entry.name} icon={entry.icon} size="md" />}
        <div className="pt-2 text-xs font-semibold tracking-[0.08em] text-[#c7d2fe] uppercase">
          {m.app_of_the_week()}
        </div>
        <h2 className="m-0 text-[40px] leading-[1.1] font-bold">{entry.name}</h2>
        <p className="m-0 text-base leading-normal text-[#e0e7ff]">{text}</p>
        <div className="pt-2 text-[13px] text-[#c7d2fe]">{categoryName[entry.category]()}</div>
      </div>
      {wide ? (
        <div className="relative hidden min-h-[240px] flex-[1.3_1_0] self-stretch md:block">
          {picture && (
            <img
              src={picture}
              alt=""
              referrerPolicy="no-referrer"
              onError={fail}
              className="absolute inset-x-0 top-8 h-full w-full rounded-t-xl object-cover object-top-left shadow-2xl ring-1 ring-white/10"
            />
          )}
        </div>
      ) : (
        <div className="hidden flex-none md:block">
          <AppIcon id={entry.id} name={entry.name} icon={entry.icon} size="lg" />
        </div>
      )}
    </Link>
  );
}

/** The icons of a collection's first apps, side by side, as the card's picture */
const CollectionIcons = ({ apps }: { apps: CatalogEntry[] }) => (
  <div aria-hidden="true" className="flex flex-none gap-2">
    {apps.slice(0, 4).map((app) => (
      <div key={app.id} className="rounded-2xl bg-white/10 p-1.5 ring-1 ring-white/10">
        <AppIcon id={app.id} name={app.name} icon={app.icon} />
      </div>
    ))}
  </div>
);

function Collections({ featured }: { featured: Featured }) {
  const byId = new Map(featured.apps.map((app) => [app.id, app]));
  return (
    <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-4">
      {featured.collections.map((collection, index) => {
        const tone = CARD_TONES[index % CARD_TONES.length] ?? CARD_TONES[0];
        const apps = collection.apps.flatMap((id) => byId.get(id) ?? []);
        return (
          <Link
            key={collection.id}
            to="/collections/$id"
            params={{ id: collection.id }}
            className={`flex min-h-[110px] flex-auto flex-col justify-between gap-4 rounded-[20px] p-6 text-[#fafafa] hover:text-[#fafafa] ${tone?.card}`}
          >
            <CollectionIcons apps={apps} />
            <div className="flex flex-col gap-2">
              <div className={`text-xs font-semibold tracking-[0.08em] uppercase ${tone?.kicker}`}>
                {m.collection()}
              </div>
              <div className="text-xl font-semibold">{localized(collection.title)}</div>
              <div className={`text-[13px] ${tone?.text}`}>{localized(collection.text)}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

/**
 * The height of the window below an element's top, as on a page scrolled to the top; follows resizes of the window
 * and of the page, as content loaded above the element (the app of the week) moves it down
 */
function useSpaceBelow(element: HTMLElement | null): number {
  const [space, setSpace] = useState(0);
  useEffect(() => {
    if (!element) return;
    const measure = () =>
      setSpace(window.innerHeight - (element.getBoundingClientRect().top + window.scrollY));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [element]);
  return space;
}

/** The most cards Discover shows (six rows), with room for builds of one repository that count once (onePerRepo) */
const LIST_LIMIT = 100;

const since = (date: string | null | undefined) => (date ? formatRelative(date) : undefined);

/** The lists of Discover, as tabs: each a sort of the catalog, with what the card shows beside the name */
const LISTS = {
  trending: { label: m.sort_trending, meta: () => undefined },
  popular: { label: m.sort_popular, meta: (_: CatalogEntry, index: number) => `#${index + 1}` },
  new: { label: m.sort_new, meta: (entry: CatalogEntry) => since(entry.created) },
  updated: { label: m.sort_updated, meta: (entry: CatalogEntry) => since(entry.lastRelease) },
} as const;
type List = keyof typeof LISTS;
const LIST_KEYS = Object.keys(LISTS) as List[];
const tabId = (list: List) => `list-${list}`;

/** The list an arrow key, Home or End leads to from the current one, around the ends */
function listAfter(list: List, key: string): List | undefined {
  const at = LIST_KEYS.indexOf(list);
  const target = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[key];
  return target === undefined ? undefined : LIST_KEYS.at(target % LIST_KEYS.length);
}

function Lists() {
  const [list, setList] = useState<List>("trending");
  const answer = useQuery(catalogQuery({ sort: list, limit: LIST_LIMIT }));
  // The full rows that fit on one screen with Show all below them: no half-empty row, none cut off at the bottom
  const [grid, setGrid] = useState<HTMLOListElement | null>(null);
  const width = useWidth(grid);
  const count = cardsThatFit({ width, height: useSpaceBelow(grid) });
  const entries = answer.data?.ok ? onePerRepo(answer.data.data.entries, count) : [];
  // The featured apps come from the same catalog: one notice for both, as both fail together without one
  const featured = useQuery(featuredQuery);
  const queries = [answer, featured];
  const failed = queries.map((query) => query.data).find((data) => data && !data.ok);
  const onArrow = (event: KeyboardEvent) => {
    // Alt and the left arrow go back
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const next = listAfter(list, event.key);
    if (!next) return;
    event.preventDefault();
    setList(next);
    document.getElementById(tabId(next))?.focus();
  };
  const retry = () => {
    for (const query of queries) if (query.data && !query.data.ok) query.refetch();
  };
  return (
    <section className="flex flex-col items-center gap-4">
      <h2 className="sr-only">{LISTS[list].label()}</h2>
      <div role="tablist" className="flex rounded-full bg-card p-1" onKeyDown={onArrow}>
        {LIST_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={tabId(key)}
            aria-selected={key === list}
            // One stop for the tab key; the arrow keys move between the tabs (WAI-ARIA, "Tabs pattern")
            tabIndex={key === list ? 0 : -1}
            onClick={() => setList(key)}
            className={`rounded-full px-3.5 py-1.5 text-sm min-[780px]:px-5 font-semibold ${key === list ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {LISTS[key].label()}
          </button>
        ))}
      </div>
      {failed && !failed.ok && <ErrorNotice error={failed.error} onRetry={retry} />}
      <div role="tabpanel" aria-labelledby={tabId(list)} className="w-full">
        <ol
          ref={setGrid}
          className="m-0 grid list-none gap-3 p-0"
          style={{
            gridTemplateColumns: `repeat(${columnsFor(width)}, minmax(0, 1fr))`,
            gridAutoRows: `${CARD_HEIGHT}px`,
          }}
        >
          {entries.map((entry, index) => (
            <li key={entry.id}>
              <AppCard
                entry={entry}
                meta={answer.isPlaceholderData ? undefined : LISTS[list].meta(entry, index)}
              />
            </li>
          ))}
        </ol>
      </div>
      <Link
        to="/browse"
        search={{ sort: list }}
        className="rounded-full bg-card px-5 py-2 text-sm font-semibold text-foreground hover:bg-muted"
      >
        {m.show_all()}
      </Link>
    </section>
  );
}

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

/** The place of the app of the week and the collections while they load, so the lists below do not jump */
const FeaturedPlaceholder = () => (
  <div aria-hidden="true" className="flex flex-wrap gap-4">
    <div className="min-h-[300px] flex-[2_1_480px] rounded-[20px] bg-card" />
    <div className="flex flex-[1_1_260px] flex-col gap-4">
      <div className="min-h-[110px] flex-auto rounded-[20px] bg-card" />
      <div className="min-h-[110px] flex-auto rounded-[20px] bg-card" />
    </div>
  </div>
);

function Discover() {
  const featured = useQuery(featuredQuery);
  usePageTitle(undefined);
  return (
    <>
      <h1 className="sr-only">{m.discover_title()}</h1>
      <HandlerHint />
      {featured.isPending && <FeaturedPlaceholder />}
      {featured.data?.ok && (
        <div className="flex flex-wrap gap-4">
          <AppOfTheWeek featured={featured.data.data} />
          {featured.data.data.collections.length > 0 && <Collections featured={featured.data.data} />}
        </div>
      )}
      <Lists />
      {featured.data?.ok && <CatalogCredit />}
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
