import type { QueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import { categoryName } from "@/components/category";
import { ProgressProvider } from "@/components/progress-provider";
import { categoriesQuery, versionQuery } from "@/lib/api";
import { installedQuery } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import { categories } from "../../shared/catalog.ts";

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
  const count = installed?.ok ? installed.data.length : 0;
  return (
    <Link to="/installed" className={navLink} activeProps={activeLink}>
      {m.nav_installed()}
      {count > 0 && <span className="ml-2 text-xs text-muted-foreground">{count}</span>}
    </Link>
  );
}

function Layout() {
  const version = useQuery(versionQuery).data;
  return (
    <ProgressProvider>
      <div className="flex min-h-screen flex-wrap bg-background text-foreground">
        <nav
          aria-label={m.nav_label()}
          className="flex flex-[1_1_220px] flex-col gap-0.5 border-r border-border bg-sidebar px-3 py-5"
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
          <CategoryLinks />
          <div className="flex-auto" />
          {version && (
            <p className="px-3 pt-4 text-xs text-muted-foreground">
              {m.app_version({ version: version.version })}
            </p>
          )}
        </nav>
        <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-8 px-8 pt-6 pb-10">
          <Outlet />
        </main>
      </div>
    </ProgressProvider>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Layout });
