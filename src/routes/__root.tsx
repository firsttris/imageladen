import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import { m } from "@/paraglide/messages.js";

const navLink = "rounded-lg p-3 font-medium text-muted-foreground hover:text-foreground";
const activeLink = { className: "bg-muted text-foreground" };

function Layout() {
  return (
    <div className="flex min-h-screen flex-wrap bg-background text-foreground">
      <nav
        aria-label={m.nav_label()}
        className="flex flex-[1_1_220px] flex-col gap-1 border-r border-border bg-sidebar px-3 py-5"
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
      </nav>
      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-8 px-8 pt-6 pb-10">
        <Outlet />
      </main>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Layout });
