import type { UseQueryResult } from "@tanstack/react-query";
import { ErrorNotice } from "@/components/error-notice";
import type { Answer } from "@/lib/api";
import { m } from "@/paraglide/messages.js";
import type { Readme } from "../../../shared/github.ts";

/**
 * The README as the service rendered it. The HTML is sanitized there (no scripts, styles or event handlers) and
 * the page's Content-Security-Policy stops anything that slipped through, so it can be set as HTML here.
 */
export function ReadmeView({ query, file }: { query: UseQueryResult<Answer<Readme>>; file: string }) {
  const answer = query.data;
  if (!answer) return <p className="text-muted-foreground">{m.loading()}</p>;
  if (!answer.ok) return <ErrorNotice error={answer.error} onRetry={() => query.refetch()} />;
  if (answer.data.html === "") return <p className="text-muted-foreground">{m.readme_missing()}</p>;
  return (
    <article className="flex flex-col gap-4 rounded-xl border border-border bg-sidebar p-7">
      <a
        href={answer.data.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs text-muted-foreground"
      >
        {m.readme_source({ file })}
      </a>
      <div
        className="readme prose prose-zinc max-w-none dark:prose-invert prose-img:inline prose-img:my-0 prose-pre:bg-card prose-pre:text-foreground"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized by the service (server/github/render.ts)
        dangerouslySetInnerHTML={{ __html: answer.data.html }}
      />
    </article>
  );
}
