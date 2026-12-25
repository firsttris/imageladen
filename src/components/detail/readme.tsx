import type { UseQueryResult } from "@tanstack/react-query";
import type { MouseEvent } from "react";
import { ErrorNotice } from "@/components/error-notice";
import type { Answer } from "@/lib/api";
import { m } from "@/paraglide/messages.js";
import type { Readme } from "../../../shared/github.ts";

function openDetailsAround(element: Element | null | undefined) {
  const details = element?.closest("details");
  if (!details) return;
  details.open = true;
  openDetailsAround(details.parentElement);
}

/** What the browser does for a link to a place: opens what hides it, scrolls there, and Tab goes on from there */
function goTo(id: string) {
  const target = document.getElementById(id);
  // `#` and `#top` mean the top of the page when nothing has that name
  if (!target && (id === "readme-" || id === "readme-top")) window.scrollTo(0, 0);
  if (!target) return;
  openDetailsAround(target);
  if (target.tabIndex < 0) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView();
}

/**
 * A link to a heading scrolls there without changing the address: in the demo the part after `#` is the page, and
 * Back should leave the README, not walk through its table of contents.
 */
function followAnchor(event: MouseEvent) {
  const href = (event.target as Element).closest("a")?.getAttribute("href");
  if (!href?.startsWith("#")) return;
  event.preventDefault();
  goTo(href.slice(1));
}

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
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: it hears the clicks of its links, which Enter fires as well */}
      <div
        onClick={followAnchor}
        className="readme prose prose-zinc max-w-none dark:prose-invert wrap-break-word prose-code:before:content-none prose-code:after:content-none prose-img:inline prose-img:my-0 prose-pre:bg-card prose-pre:text-foreground"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized by the service (server/github/render.ts)
        dangerouslySetInnerHTML={{ __html: answer.data.html }}
      />
    </article>
  );
}
