import type { QueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import { AddFromGithubProvider, useAddFromGithub } from "@/components/add-github";
import { categoryName } from "@/components/category";
import { ProgressProvider } from "@/components/progress-provider";
import { categoriesQuery, versionQuery } from "@/lib/api";
import { installedQuery } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import { categories } from "../../shared/catalog.ts";
import { pendingUpdate } from "../../shared/installed.ts";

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

function Layout() {
  const version = useQuery(versionQuery).data;
  return (
    <ProgressProvider>
      <AddFromGithubProvider>
        <div className="flex min-h-screen flex-col bg-background text-foreground min-[780px]:flex-row">
          {/* From 780px on the sidebar stays in the window while the page scrolls past it; only the category
              list scrolls when the sidebar is taller than the window. Below that it sits above the page. */}
          <nav
            aria-label={m.nav_label()}
            className="flex flex-col gap-0.5 border-r border-border bg-sidebar px-3 py-5 min-[780px]:sticky min-[780px]:top-0 min-[780px]:h-dvh min-[780px]:w-[220px] min-[780px]:shrink-0 min-[780px]:overflow-y-auto"
          >
            <div className="flex items-center gap-2.5 px-3 pt-1 pb-5">
              <div
                aria-hidden="true"
                className="flex size-7 items-center justify-center rounded-[7px] bg-primary font-bold text-primary-foreground"
              >
                I
              </div>
              <div className="text-base font-semibold">{m.app_name()}</div>
            </div>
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
            {version && (
              <p className="px-3 pt-4 text-xs text-muted-foreground">
                {m.app_version({ version: version.version })}
              </p>
            )}
          </nav>
          <main className="flex min-w-0 flex-auto flex-col gap-8 px-8 pt-6 pb-10">
            <Outlet />
          </main>
        </div>
      </AddFromGithubProvider>
    </ProgressProvider>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Layout });
