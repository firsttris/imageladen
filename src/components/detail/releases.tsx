import type { UseQueryResult } from "@tanstack/react-query";
import { ErrorNotice } from "@/components/error-notice";
import type { Answer } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { ReleasesResult } from "../../../shared/github.ts";

/** The releases with their notes; installing a version comes with the installer (PLAN.md step 3) */
export function ReleasesView({ query }: { query: UseQueryResult<Answer<ReleasesResult>> }) {
  const answer = query.data;
  if (!answer) return <p className="text-muted-foreground">{m.loading()}</p>;
  if (!answer.ok) return <ErrorNotice error={answer.error} onRetry={() => query.refetch()} />;
  const { releases, source } = answer.data;
  return (
    <div className="flex flex-col gap-3">
      {source === "feed" && (
        <p role="note" className="m-0 rounded-xl border border-warning/40 px-5 py-3 text-[13px] text-warning">
          {m.releases_from_feed()}
        </p>
      )}
      {releases.length === 0 && <p className="text-muted-foreground">{m.releases_empty()}</p>}
      {releases.map((release) => (
        <section
          key={release.tag}
          className="flex flex-col gap-2 rounded-xl border border-border bg-card px-5 py-4"
        >
          <h2 className="m-0 text-[15px] font-semibold">
            <a href={release.url} target="_blank" rel="noopener noreferrer" className="text-foreground">
              {release.name}
            </a>
            {release.publishedAt && (
              <span className="font-normal text-muted-foreground text-[13px]">
                {" "}
                · {formatRelative(release.publishedAt)}
              </span>
            )}
            {release.prerelease && (
              <span className="ml-2 text-xs font-normal text-warning">{m.prerelease()}</span>
            )}
          </h2>
          {release.notesHtml !== "" && (
            <div
              className="prose prose-sm prose-zinc max-w-none dark:prose-invert"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized by the service (server/github/render.ts)
              dangerouslySetInnerHTML={{ __html: release.notesHtml }}
            />
          )}
        </section>
      ))}
    </div>
  );
}
