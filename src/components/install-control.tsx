import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { AssetChoice } from "@/components/asset-choice";
import { errorText } from "@/components/error-notice";
import { OpenButton } from "@/components/open-button";
import { useAppProgress } from "@/components/progress-provider";
import { RemoveButton } from "@/components/remove-button";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { WhatsNew } from "@/components/whats-new";
import { formatNumber } from "@/lib/format";
import { installedQuery, useCancel, useInstall, useUpdate } from "@/lib/installed";
import { useJobStart } from "@/lib/job-start";
import { m } from "@/paraglide/messages.js";
import type { ApiError } from "../../shared/errors.ts";
import { type InstalledApp, type Progress, pendingUpdate } from "../../shared/installed.ts";
import { displayVersion } from "../../shared/tag.ts";

const megabytes = (bytes: number) => formatNumber(Math.round(bytes / 1024 / 1024));

/** The status line under the app's name while installing (mockup: Installation) */
export function progressText(progress: Progress): string {
  switch (progress.phase) {
    case "download":
      return progress.total
        ? m.install_downloading({ received: megabytes(progress.received), total: megabytes(progress.total) })
        : m.install_starting();
    case "setup":
      return progress.step === "integrate" ? m.install_integrating() : m.install_checking();
    case "done":
      return m.install_done({ version: displayVersion(progress.version) });
    case "error":
      return errorText({ code: progress.code, params: progress.params } as ApiError);
  }
}

function Bar({ progress }: { progress: Progress }) {
  const value = progress.phase === "download" && progress.total ? progress.received / progress.total : 1;
  return (
    <div
      role="progressbar"
      aria-label={m.install_progress()}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className="h-1.5 w-full max-w-[360px] overflow-hidden rounded-full bg-muted"
    >
      <div className="h-full bg-accent transition-[width]" style={{ width: `${value * 100}%` }} />
    </div>
  );
}

/** The version of an installed app, or the update waiting for it */
function InstalledStatus({ app }: { app: InstalledApp }) {
  const newer = pendingUpdate(app);
  const version = displayVersion(app.activeVersion);
  return newer ? (
    <span className="text-success">{m.status_update({ from: version, to: displayVersion(newer) })}</span>
  ) : (
    <span className="text-muted-foreground">{m.installed_version({ version })}</span>
  );
}

/** Install, progress, then open, update and remove: the button and status of the detail page's header */
export function InstallControl({ id }: { id: string }) {
  const installed = useQuery(installedQuery).data;
  const app = installed?.ok ? installed.data.find((item) => item.id === id) : undefined;
  const progress = useAppProgress(id);
  const install = useInstall();
  const update = useUpdate();
  const cancel = useCancel();
  const job = app ? update : install;
  const refused = job.data && !job.data.ok ? job.data.error : undefined;
  const recognised = install.data?.ok ? install.data.data.recognised : undefined;
  const start = useJobStart(progress);
  // From the click on: the service looks up the release before the download's first event
  const waiting = start.waiting || install.isPending || update.isPending;
  const running = !waiting && (progress?.phase === "download" || progress?.phase === "setup");
  const failed = progress?.phase === "error";
  // A refusal is old news once another job of the app runs, such as one of "Update all"
  const { reset } = job;
  useEffect(() => {
    if (running && refused) reset();
  }, [running, refused, reset]);
  // A refusal of this click outranks how an earlier job of the app ended
  // A finished job is news until the app is removed or a newer version waits
  const ended = progress?.phase === "done" && (!app || pendingUpdate(app) !== undefined);
  const shown = (refused && !running) || ended ? undefined : progress;
  // `asset`: the file chosen when the release has several for this machine (`AssetChoice`)
  const run = (asset?: string) => {
    start.begin();
    if (app) update.mutate({ id, asset }, { onSettled: start.settle });
    else install.mutate({ app: id, asset }, { onSettled: start.settle });
  };
  return (
    <div className="flex flex-[1_1_260px] flex-col items-end gap-2">
      {running ? (
        <Button variant="outline" onClick={() => cancel.mutate(id)}>
          {m.install_cancel()}
        </Button>
      ) : app ? (
        // Whatever went wrong with an update, the installed version still opens
        <div className="flex flex-wrap justify-end gap-2.5">
          {(pendingUpdate(app) || waiting) && (
            <Button onClick={() => run()} disabled={waiting} aria-busy={waiting}>
              {waiting && <Spinner />}
              {m.update()}
            </Button>
          )}
          <OpenButton id={id} variant={pendingUpdate(app) ? "outline" : "primary"} />
          <RemoveButton app={app} size="md" />
        </div>
      ) : (
        <Button
          variant={failed || refused ? "outline" : "primary"}
          onClick={() => run()}
          disabled={waiting}
          aria-busy={waiting}
        >
          {waiting && <Spinner />}
          {failed ? m.retry() : m.install()}
        </Button>
      )}
      <div aria-live="polite" className="flex w-full flex-col items-end gap-1.5 text-right text-[13px]">
        {waiting && (
          <span className="text-muted-foreground">
            {app ? m.update_looking_up() : m.install_looking_up()}
          </span>
        )}
        {recognised && <span className="text-muted-foreground">{m.install_recognised(recognised)}</span>}
        {!waiting && shown && (
          <>
            <span
              className={
                failed ? "text-danger" : shown.phase === "done" ? "text-success" : "text-muted-foreground"
              }
            >
              {progressText(shown)}
            </span>
            {running && <Bar progress={shown} />}
          </>
        )}
        {!waiting && !shown && refused && <span className="text-danger">{errorText(refused)}</span>}
        <AssetChoice error={refused} onChoose={run} />
        {!waiting && !shown && !refused && app && (
          <>
            <InstalledStatus app={app} />
            <WhatsNew app={app} onUpdate={() => run()} />
          </>
        )}
      </div>
    </div>
  );
}
