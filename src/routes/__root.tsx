import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import { AddFromGithubProvider } from "@/components/add-github";
import { DemoBanner } from "@/components/demo-banner";
import { MenuBackdrop, MenuBar, useMenu } from "@/components/menu-bar";
import { ProgressProvider } from "@/components/progress-provider";
import { SearchBox } from "@/components/search-box";
import { ServiceLost } from "@/components/service-lost";
import { Sidebar } from "@/components/sidebar";

function Layout() {
  const menu = useMenu();
  return (
    <ProgressProvider>
      <AddFromGithubProvider>
        <div className="flex min-h-screen flex-col bg-background text-foreground min-[780px]:flex-row">
          <MenuBar open={menu.open} onToggle={menu.toggle} />
          <Sidebar open={menu.open} onFollowLink={menu.close} />
          {menu.open && <MenuBackdrop onClose={menu.close} />}
          <main className="flex min-w-0 flex-auto flex-col gap-8 px-4 pt-4 pb-10 min-[780px]:px-8 min-[780px]:pt-6">
            {/* In the page, not above the sidebar, so the sidebar keeps the height of the window */}
            {import.meta.env.VITE_DEMO && <DemoBanner />}
            <ServiceLost />
            <SearchBox onSearchKey={menu.close} />
            <Outlet />
          </main>
        </div>
      </AddFromGithubProvider>
    </ProgressProvider>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Layout });
