import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { AssetChoice } from "@/components/asset-choice";
import { ErrorNotice, errorText } from "@/components/error-notice";
import { progressText } from "@/components/install-control";
import { InstalledIcon } from "@/components/installed-icon";
import { useAppProgress } from "@/components/progress-provider";
import { Button } from "@/components/ui/button";
import { releasesQuery } from "@/lib/api";
import { formatNumber, formatRelative } from "@/lib/format";
import { useSwitchVersion } from "@/lib/installed";
import { type VersionRow, versionRows } from "@/lib/versions";
import { m } from "@/paraglide/messages.js";
import { type InstalledApp, pinnedVersion } from "../../shared/installed.ts";
import { displayVersion } from "../../shared/tag.ts";

const NOTE_CLASS: Record<VersionRow["note"], string> = {
  active: "text-warning",
  on_disk: "text-success",
  latest: "text-accent",
  download: "text-muted-foreground",
};

function noteOf(row: VersionRow, pinned: boolean): string {
  switch (row.note) {
    case "active":
      return pinned ? m.version_installed_pinned() : m.version_installed();
    case "on_disk":
      return m.version_on_disk();
    case "latest":
      return m.version_latest();
    case "download":
      return row.size
        ? m.version_download_size({ size: formatNumber(Math.round(row.size / 1024 / 1024)) })
        : m.version_download();
  }
}

const ACTION = {
  switch_back: m.switch_back,
  switch_to: m.switch_to,
  install: m.install,
  download: m.download,
} as const;

/** The dialog "Switch version" (mockup: Versionen): versions with what switching to them costs, and the pin */
export function VersionDialog({ app, onClose }: { app: InstalledApp; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const releases = useQuery(releasesQuery(app.id));
  const switching = useSwitchVersion();
  const progress = useAppProgress(app.id);
  // While the change is on its way the box shows what was asked, not the state before
  const [asked, setAsked] = useState<boolean>();
  const pinned = asked ?? pinnedVersion(app) !== undefined;
  const pin = (value: boolean) => {
    setAsked(value);
    switching.mutate(
      { id: app.id, version: app.activeVersion, pin: value },
      { onSettled: () => setAsked(undefined) },
    );
  };
  const answer = releases.data;
  const rows = versionRows(app, answer?.ok && answer.data.source === "api" ? answer.data.releases : []);
  const refused = switching.data && !switching.data.ok ? switching.data.error : undefined;
  const busy = switching.isPending || progress?.phase === "download" || progress?.phase === "setup";
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-32px)] max-w-[600px] rounded-2xl border border-border bg-card p-7 text-foreground backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-[18px]">
        <div className="flex items-center gap-3.5">
          <InstalledIcon app={app} />
          <div>
            <h2 id={titleId} className="m-0 text-xl font-semibold">
              {m.switch_version()}
            </h2>
            <div className="text-[13px] text-muted-foreground">
              {m.versions_current({ name: app.name, version: displayVersion(app.activeVersion) })}
            </div>
          </div>
        </div>
        {answer && !answer.ok && <ErrorNotice error={answer.error} onRetry={() => releases.refetch()} />}
        {!answer && <p className="m-0 text-[13px] text-muted-foreground">{m.loading()}</p>}
        {answer?.ok && answer.data.source === "feed" && (
          <p role="note" className="m-0 text-[13px] text-warning">
            {m.releases_from_feed()}
          </p>
        )}
        <ul className="m-0 flex max-h-[50vh] list-none flex-col gap-2 overflow-y-auto p-0">
          {rows.map((row) => (
            <li
              key={row.version}
              className={`flex flex-wrap items-center gap-3 rounded-[10px] border bg-background px-3.5 py-3 ${row.note === "active" && pinned ? "border-warning/60" : "border-border"}`}
            >
              <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
                <div className="font-semibold">
                  {displayVersion(row.version)}
                  {row.publishedAt && (
                    <span className="text-[13px] font-normal text-muted-foreground">
                      {" "}
                      · {formatRelative(row.publishedAt)}
                    </span>
                  )}
                </div>
                <div className={`text-[13px] ${NOTE_CLASS[row.note]}`}>{noteOf(row, pinned)}</div>
              </div>
              {row.action !== "none" && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  aria-label={`${ACTION[row.action]()} ${displayVersion(row.version)}`}
                  onClick={() => switching.mutate({ id: app.id, version: row.version })}
                >
                  {ACTION[row.action]()}
                </Button>
              )}
            </li>
          ))}
        </ul>
        <div aria-live="polite" className="text-[13px]">
          {refused && <span className="text-danger">{errorText(refused)}</span>}
          {!refused && progress && progress.phase !== "done" && (
            <span className={progress.phase === "error" ? "text-danger" : "text-muted-foreground"}>
              {progressText(progress)}
            </span>
          )}
        </div>
        <AssetChoice
          error={refused}
          onChoose={(asset) =>
            switching.mutate({ id: app.id, version: String(refused?.params?.version ?? ""), asset })
          }
        />
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            checked={pinned}
            disabled={busy}
            onChange={(event) => pin(event.target.checked)}
          />
          <span>{m.pin_label({ version: displayVersion(app.activeVersion) })}</span>
        </label>
        <p className="m-0 text-[13px] leading-normal text-muted-foreground">{m.versions_hint()}</p>
        <div className="flex justify-end">
          <Button onClick={() => dialog.current?.close()}>{m.done()}</Button>
        </div>
      </div>
    </dialog>
  );
}
