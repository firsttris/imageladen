import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/components/error-notice";
import { useAppProgress } from "@/components/progress-provider";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { installedQuery, useCancel, useInstall, useOpen } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import type { ApiError } from "../../shared/errors.ts";
import type { Progress } from "../../shared/installed.ts";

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
      return m.install_done({ version: progress.version });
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

/** Install, progress, open: the button and status of the detail page's header */
export function InstallControl({ id }: { id: string }) {
  const installed = useQuery(installedQuery).data;
  const app = installed?.ok ? installed.data.find((item) => item.id === id) : undefined;
  const progress = useAppProgress(id);
  const install = useInstall();
  const cancel = useCancel();
  const open = useOpen();
  const refused = install.data && !install.data.ok ? install.data.error : undefined;
  const running = progress && (progress.phase === "download" || progress.phase === "setup");
  const failed = progress?.phase === "error";
  const start = () => install.mutate({ app: id });
  return (
    <div className="flex flex-[1_1_260px] flex-col items-end gap-2">
      {running ? (
        <Button variant="outline" onClick={() => cancel.mutate(id)}>
          {m.install_cancel()}
        </Button>
      ) : app && !failed ? (
        <Button onClick={() => open.mutate(id)}>{m.open()}</Button>
      ) : (
        <Button variant={failed ? "outline" : "primary"} onClick={start} disabled={install.isPending}>
          {failed ? m.retry() : m.install()}
        </Button>
      )}
      <div aria-live="polite" className="flex w-full flex-col items-end gap-1.5 text-right text-[13px]">
        {progress && (
          <>
            <span
              className={
                failed ? "text-danger" : progress.phase === "done" ? "text-success" : "text-muted-foreground"
              }
            >
              {progressText(progress)}
            </span>
            {running && <Bar progress={progress} />}
          </>
        )}
        {!progress && refused && <span className="text-danger">{errorText(refused)}</span>}
        {!progress && !refused && app && (
          <span className="text-muted-foreground">{m.installed_version({ version: app.activeVersion })}</span>
        )}
      </div>
    </div>
  );
}
