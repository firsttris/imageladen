import type { Progress } from "../../shared/installed.ts";
import { demoApp } from "./app.ts";
import { loadCatalog } from "./catalog.ts";
import { demoGithub } from "./github.ts";
import { createDemoJobs } from "./jobs.ts";
import { createStore } from "./store.ts";

/**
 * Starts the demo in the page: requests to `/api` go to the demo's API instead of the network, and the events of
 * its installs reach the interface as the service's Server-Sent Events would.
 */
export function startDemo(win: Window & typeof globalThis) {
  const network = win.fetch.bind(win);
  const catalogBase = new URL(import.meta.env.VITE_DEMO_CATALOG ?? "catalog/", win.location.href).href;
  const catalog = loadCatalog(catalogBase, network);
  // A catalog that failed to load is tried again on the next request
  const cached = { current: catalog };
  const jobs = createDemoJobs();
  const app = demoApp({
    catalog: () => {
      cached.current = cached.current.catch(() => loadCatalog(catalogBase, network));
      return cached.current;
    },
    github: demoGithub(network),
    store: createStore(win.localStorage),
    jobs,
    download: (url) => {
      const link = win.document.createElement("a");
      link.href = url;
      link.rel = "noopener";
      link.click();
    },
    now: () => new Date(),
  });
  win.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), win.location.href);
    if (url.origin !== win.location.origin || !url.pathname.startsWith("/api/")) return network(input, init);
    return Promise.resolve(app.fetch(new Request(url, input instanceof Request ? input : init)));
  }) as typeof fetch;
  win.EventSource = demoEvents(jobs.subscribe) as unknown as typeof EventSource;
}

/**
 * Stands in for EventSource: the interface listens for `progress` and closes it; a constructor function, as
 * `new EventSource(url)` needs one, returning a plain object
 */
function demoEvents(subscribe: (listener: (progress: Progress) => void) => () => void) {
  return function eventSource() {
    const stops: (() => void)[] = [];
    return {
      addEventListener: (type: string, listener: (event: MessageEvent) => void) => {
        if (type !== "progress") return;
        stops.push(
          subscribe((progress) => listener(new MessageEvent("progress", { data: JSON.stringify(progress) }))),
        );
      },
      close: () => {
        for (const stop of stops.splice(0)) stop();
      },
    };
  };
}
