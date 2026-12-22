import {
  EGLANTINE,
  eglantineAppImage,
  eglantineReleases,
  kapitaenAppImage,
  kapitaenReadme,
  kapitaenReleases,
  logbuchAppImage,
  logbuchReleases,
  logbuchRepo,
  MOCK_GITHUB_PORT,
  PNG,
} from "./fixtures.ts";
import { showcaseRoutes } from "./showcase/files.ts";

/*
 * A fake GitHub for the e2e run (PLAN.md, "Part 5: Tests and CI"): raw files, the REST API and the web pages on
 * one port, pointed to by IMAGELADEN_GITHUB_RAW, _API and _WEB. Anything not listed is a 404, as on GitHub.
 */
const routes: Record<string, () => Response | Promise<Response>> = {
  "/raw/seefahrt/kapitaen/main/README.md": () => new Response(kapitaenReadme),
  "/raw/seefahrt/kapitaen/main/docs/screenshot.png": () =>
    new Response(PNG, { headers: { "content-type": "image/png" } }),
  "/api/repos/seefahrt/kapitaen/releases": () => Response.json(kapitaenReleases),
  "/api/repos/matrose/logbuch": () => Response.json(logbuchRepo),
  "/api/repos/matrose/logbuch/releases": () => Response.json(logbuchReleases),
  "/raw/matrose/logbuch/main/README.md": () => new Response("# Logbuch\n\nNotes at sea."),
  "/web/seefahrt/kapitaen/blob/main/docs/manual.md": () => new Response("manual"),
  [`/api/repos/${EGLANTINE}/releases`]: () => Response.json(eglantineReleases),
  ...(process.env.DOCS_SCREENSHOTS ? showcaseRoutes : {}),
};

/** Every release of an app serves the same stand-in AppImage */
const download = (pathname: string) => {
  const app =
    /^\/download\/(kapitaen|logbuch)\/v[\d.]+\/(?:Kapitaen|Logbuch)-[\d.]+-x86_64\.AppImage$/.exec(
      pathname,
    )?.[1] ??
    (/^\/download\/eglantine\/v[\d.]+\/eglantine[\w.-]*\.AppImage$/.test(pathname) ? "eglantine" : undefined);
  if (!app) return undefined;
  const image = { kapitaen: kapitaenAppImage, logbuch: logbuchAppImage, eglantine: eglantineAppImage }[app];
  return new Response(image as Uint8Array<ArrayBuffer>);
};

Bun.serve({
  hostname: "127.0.0.1",
  port: MOCK_GITHUB_PORT,
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/healthz") return new Response("ok");
    return routes[pathname]?.() ?? download(pathname) ?? new Response("Not Found", { status: 404 });
  },
});
