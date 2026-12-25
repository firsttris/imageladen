import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createHashHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppearanceProvider } from "./components/appearance-provider";
import { signIn } from "./lib/api";
import { applyStoredAppearance } from "./lib/appearance";
import { routeTree } from "./routeTree.gen";
import "./styles.css";

const queryClient = new QueryClient();
const makeRouter = () =>
  createRouter({
    routeTree,
    context: { queryClient },
    // The demo is a set of static files on GitHub Pages, which knows no routes: its addresses live after the #
    ...(import.meta.env.VITE_DEMO ? { history: createHashHistory() } : {}),
    // Back and forward return to where the page was scrolled; a new page starts at the top
    scrollRestoration: true,
    // A pointer that rests on an app is likely to open it: its page is read by then
    defaultPreload: "intent",
    defaultPreloadDelay: 150,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}

/**
 * Fetches the code of the pages not open yet, once the first one is shown: a page then opens at once, and still
 * does when the service has ended meanwhile.
 */
const PRELOAD_AFTER_MS = 1000;
const preloadPages = (router: ReturnType<typeof makeRouter>) =>
  setTimeout(() => {
    for (const route of Object.values(router.routesById))
      router.loadRouteChunk(route)?.catch(() => undefined);
  }, PRELOAD_AFTER_MS);

const appearance = applyStoredAppearance();

const root = document.getElementById("root");
if (root) {
  // The router reads the address when it is made, so the code or token of the start URL has to be gone by then
  signIn().then(() => {
    const router = makeRouter();
    createRoot(root).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <AppearanceProvider initial={appearance}>
            <RouterProvider router={router} />
          </AppearanceProvider>
        </QueryClientProvider>
      </StrictMode>,
    );
    preloadPages(router);
  });
}
