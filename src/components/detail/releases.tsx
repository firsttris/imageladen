import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { AssetChoice } from "@/components/asset-choice";
import { ErrorNotice, errorText } from "@/components/error-notice";
import { useAppProgress } from "@/components/progress-provider";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Answer } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { installedQuery, useInstall, useSwitchVersion } from "@/lib/installed";
import { useJobStart } from "@/lib/job-start";
import { m } from "@/paraglide/messages.js";
import type { ReleasesResult } from "../../../shared/github.ts";
import { displayVersion } from "../../../shared/tag.ts";

/**
 * Installs a release, or switches an installed app to it: from disk when it is still there, else downloaded
 * again (PLAN.md, `updater`). The feed lists no files, so it offers nothing to install.
 */
function ReleaseAction({ id, tag }: { id: string; tag: string }) {
  const installed = useQuery(installedQuery).data;
  const app = installed?.ok ? installed.data.find((item) => item.id === id) : undefined;
  const install = useInstall();
  const switching = useSwitchVersion();
  const progress = useAppProgress(id);
  const result = app ? switching.data : install.data;
  const refused = result && !result.ok ? result.error : undefined;
  const start = useJobStart(progress);
  // An install looks up the release before its job reports; a switch starts its job, or is done, at once
  const waiting = start.waiting || install.isPending || switching.isPending;
  const busy = waiting || progress?.phase === "download" || progress?.phase === "setup";
  // `asset`: the file chosen when the release has several for this machine (`AssetChoice`)
  const run = (asset?: string) => {
    if (app) {
      switching.mutate({ id, version: tag, asset });
      return;
    }
    start.begin();
    install.mutate({ app: id, version: tag, asset }, { onSettled: start.settle });
  };
  if (app?.activeVersion === tag)
    return <span className="text-[13px] text-success">{m.release_active()}</span>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        aria-busy={waiting}
        aria-label={`${app ? m.release_switch() : m.release_install()} ${displayVersion(tag)}`}
        onClick={() => run()}
      >
        {waiting && <Spinner />}
        {app ? m.release_switch() : m.release_install()}
      </Button>
      <span aria-live="polite" className={`text-[13px] ${refused ? "text-danger" : "text-muted-foreground"}`}>
        {refused ? errorText(refused) : waiting && !app ? m.install_looking_up() : ""}
      </span>
      <AssetChoice error={refused} onChoose={run} />
    </div>
  );
}

/** The releases with their notes, each with the way to install it */
export function ReleasesView({ id, query }: { id: string; query: UseQueryResult<Answer<ReleasesResult>> }) {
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
          {source === "api" && <ReleaseAction id={id} tag={release.tag} />}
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
