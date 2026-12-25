import { m } from "@/paraglide/messages.js";
import type { ShownRelease } from "../../shared/github.ts";

/** A release's notes as its project wrote them */
export function ReleaseNotes({ release }: { release: ShownRelease }) {
  if (release.notesHtml === "")
    return <p className="m-0 text-[13px] text-muted-foreground">{m.notes_empty()}</p>;
  return (
    <div
      className="prose prose-sm prose-zinc max-w-none dark:prose-invert wrap-break-word prose-code:before:content-none prose-code:after:content-none"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized by the service (server/github/render.ts)
      dangerouslySetInnerHTML={{ __html: release.notesHtml }}
    />
  );
}
