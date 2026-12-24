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
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}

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
  });
}
