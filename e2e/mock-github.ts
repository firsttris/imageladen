import { kapitaenAppImage, kapitaenReadme, kapitaenReleases, MOCK_GITHUB_PORT, PNG } from "./fixtures.ts";

/*
 * A fake GitHub for the e2e run (PLAN.md, "Part 5: Tests and CI"): raw files, the REST API and the web pages on
 * one port, pointed to by IMAGELADEN_GITHUB_RAW, _API and _WEB. Anything not listed is a 404, as on GitHub.
 */
const routes: Record<string, () => Response> = {
  "/raw/seefahrt/kapitaen/main/README.md": () => new Response(kapitaenReadme),
  "/raw/seefahrt/kapitaen/main/docs/screenshot.png": () =>
    new Response(PNG, { headers: { "content-type": "image/png" } }),
  "/api/repos/seefahrt/kapitaen/releases": () => Response.json(kapitaenReleases),
  "/web/seefahrt/kapitaen/blob/main/docs/manual.md": () => new Response("manual"),
};

/** Every release of the fixture serves the same stand-in AppImage */
const download = (pathname: string) =>
  /^\/download\/kapitaen\/v[\d.]+\/Kapitaen-[\d.]+-x86_64\.AppImage$/.test(pathname)
    ? new Response(kapitaenAppImage as Uint8Array<ArrayBuffer>)
    : undefined;

Bun.serve({
  hostname: "127.0.0.1",
  port: MOCK_GITHUB_PORT,
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/healthz") return new Response("ok");
    return routes[pathname]?.() ?? download(pathname) ?? new Response("Not Found", { status: 404 });
  },
});
