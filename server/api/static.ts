import { join, normalize } from "node:path";

/** Serves the built interface; a path that is no file gets index.html, so the client router takes over */
export type StaticFiles = (path: string) => Promise<Response | undefined>;

export function diskFiles(root: string): StaticFiles {
  return async (path) => {
    const relative = normalize(path).replace(/^(\.\.(\/|$))+/, "");
    const file = Bun.file(join(root, relative));
    if (relative !== "/" && (await file.exists())) return new Response(file);
    const index = Bun.file(join(root, "index.html"));
    return (await index.exists()) ? new Response(index) : undefined;
  };
}

/** The interface embedded in the compiled binary: URL path to the path Bun gives an embedded file */
export function embeddedFiles(files: Record<string, string>): StaticFiles {
  return async (path) => {
    const embedded = files[path] ?? files["/index.html"];
    return embedded ? new Response(Bun.file(embedded)) : undefined;
  };
}
