import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useAddFromGithub } from "@/components/add-github";
import { categoryName } from "@/components/category";
import { SelfUpdate } from "@/components/self-update";
import { categoriesQuery } from "@/lib/api";
import { installedQuery } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import { categories } from "../../shared/catalog.ts";
import { pendingUpdate } from "../../shared/installed.ts";

/** The documentation on GitHub Pages, next to the demo */
const DOCS_URL = "https://firsttris.github.io/imageladen/docs/";

const navLink = "rounded-lg px-3 py-2.5 font-medium text-muted-foreground hover:text-foreground";
const activeLink = { className: "bg-muted text-foreground" };

/** Categories with apps, in the fixed order; all of them while the counts are not there */
function CategoryLinks() {
  const counts = useQuery(categoriesQuery).data;
  const shown = categories.filter((category) => !counts?.ok || (counts.data[category] ?? 0) > 0);
  return (
    <>
      <div className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {m.nav_categories()}
      </div>
      {shown.map((category) => (
        <Link
          key={category}
          to="/browse"
          search={{ category }}
          className={navLink}
          activeProps={activeLink}
          activeOptions={{ includeSearch: true }}
        >
          {categoryName[category]()}
        </Link>
      ))}
    </>
  );
}

function InstalledLink() {
  const installed = useQuery(installedQuery).data;
  const apps = installed?.ok ? installed.data : [];
  const updates = apps.filter((app) => pendingUpdate(app) !== undefined).length;
  return (
    <Link to="/installed" className={navLink} activeProps={activeLink}>
      {m.nav_installed()}
      {updates > 0 ? (
        <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">
          {m.nav_updates({ count: updates })}
        </span>
      ) : (
        apps.length > 0 && <span className="ml-2 text-xs text-muted-foreground">{apps.length}</span>
      )}
    </Link>
  );
}

function AddButton() {
  const open = useAddFromGithub();
  return (
    <button
      type="button"
      onClick={() => open()}
      className="mt-4 cursor-pointer rounded-lg border border-dashed border-muted bg-transparent p-3 text-left text-foreground"
    >
      {m.add_github()}
    </button>
  );
}

/** The app's mark and name, at the top of the sidebar and of the bar of a narrow window */
export function Brand({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div
        aria-hidden="true"
        className="flex size-7 items-center justify-center rounded-[7px] bg-primary font-bold text-primary-foreground"
      >
        I
      </div>
      <div className="text-base font-semibold">{m.app_name()}</div>
    </div>
  );
}

/** The id the menu button of a narrow window points to */
export const SIDEBAR_ID = "sidebar";

/**
 * The navigation. From 780px on it stays in the window while the page scrolls past it; only the category list
 * scrolls when the sidebar is taller than the window. Below that it is a drawer the menu button opens, and a
 * link followed closes it.
 */
export function Sidebar({ open, onFollowLink }: { open: boolean; onFollowLink: () => void }) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: it hears the clicks of its links, which Enter fires as well
    <nav
      aria-label={m.nav_label()}
      id={SIDEBAR_ID}
      // The link of the page already open changes no address, so the change of address alone would not close the menu
      onClick={(event) => (event.target as Element).closest("a") && onFollowLink()}
      className={`${open ? "flex" : "hidden"} fixed inset-y-0 left-0 z-40 h-dvh w-[min(280px,85vw)] flex-col gap-0.5 overflow-y-auto border-r border-border bg-sidebar px-3 py-5 shadow-xl min-[780px]:sticky min-[780px]:top-0 min-[780px]:z-auto min-[780px]:flex min-[780px]:w-[220px] min-[780px]:shrink-0 min-[780px]:shadow-none`}
    >
      <Brand className="px-3 pt-1 pb-5" />
      <Link to="/" className={navLink} activeProps={activeLink} activeOptions={{ exact: true }}>
        {m.nav_discover()}
      </Link>
      <InstalledLink />
      <div className="-mx-3 flex min-h-0 flex-auto flex-col gap-0.5 px-3 py-0.5 [scrollbar-width:thin] min-[780px]:overflow-y-auto">
        <CategoryLinks />
      </div>
      <AddButton />
      <Link to="/settings" className={`${navLink} mt-2`} activeProps={activeLink}>
        {m.nav_settings()}
      </Link>
      <a href={DOCS_URL} target="_blank" rel="noreferrer" className={navLink}>
        {m.nav_docs()}
      </a>
      <SelfUpdate />
    </nav>
  );
}
