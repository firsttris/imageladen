import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Eraser, History, Shield, ShieldOff, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ScanBanner } from "@/components/adopt-dialog";
import { AppName } from "@/components/app-name";
import { AssetChoice } from "@/components/asset-choice";
import { ErrorNotice, errorText } from "@/components/error-notice";
import { progressText } from "@/components/install-control";
import { InstalledIcon } from "@/components/installed-icon";
import { modeOptions } from "@/components/mode";
import { OpenButton } from "@/components/open-button";
import { useAppProgress, useServiceLost } from "@/components/progress-provider";
import { RemoveConfirm } from "@/components/remove-button";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { VersionDialog } from "@/components/version-dialog";
import { WhatsNew } from "@/components/whats-new";
import { formatRelative, formatSize } from "@/lib/format";
import {
  installedQuery,
  useCancel,
  useCheckUpdates,
  useDropOldVersions,
  useSetMode,
  useSetSandbox,
  useUpdate,
  useUpdateAll,
} from "@/lib/installed";
import { useJobStart } from "@/lib/job-start";
import { usePageTitle } from "@/lib/page-title";
import { m } from "@/paraglide/messages.js";
import type { ApiError } from "../../shared/errors.ts";
import {
  diskUse,
  type InstalledApp,
  newerVersion,
  oldVersions,
  type Progress,
  pendingUpdate,
  pinnedVersion,
} from "../../shared/installed.ts";
import { SELF } from "../../shared/self.ts";
import { displayVersion } from "../../shared/tag.ts";

/** The status line of the mockup: an update, up to date, or pinned with a newer version waiting */
function statusOf(app: InstalledApp): { text: string; tone: string } {
  const latest = newerVersion(app);
  const newer = latest && displayVersion(latest);
  const version = displayVersion(app.activeVersion);
  if (pinnedVersion(app))
    return {
      text: newer ? m.status_pinned_newer({ version, newer }) : m.status_pinned({ version }),
      tone: "text-warning",
    };
  if (newer) return { text: m.status_update({ from: version, to: newer }), tone: "text-success" };
  if (app.checkedAt) return { text: m.status_current({ version }), tone: "text-muted-foreground" };
  return {
    text: m.installed_status({ version, when: formatRelative(app.updatedAt) }),
    tone: "text-muted-foreground",
  };
}

function ModeSelect({ app }: { app: InstalledApp }) {
  const setMode = useSetMode();
  if (pinnedVersion(app))
    return (
      <span className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
        {m.mode_pinned()}
      </span>
    );
  return (
    <Select
      label={m.mode_label({ name: app.name })}
      value={app.mode}
      options={modeOptions()}
      disabled={setMode.isPending}
      onChange={(mode) => setMode.mutate({ id: app.id, mode })}
    />
  );
}

const isRunning = (progress: Progress | undefined) =>
  progress?.phase === "download" || progress?.phase === "setup";

/** The status line under the name: a running job, a refusal, the wait for the job, its error, else the status */
function rowText(app: InstalledApp, progress: Progress | undefined, waiting: boolean, refused?: ApiError) {
  if (progress && isRunning(progress)) return { text: progressText(progress), tone: "text-muted-foreground" };
  if (refused) return { text: errorText(refused), tone: "text-danger" };
  if (waiting) return { text: m.update_looking_up(), tone: "text-muted-foreground" };
  if (progress && progress.phase !== "done")
    return {
      text: progressText(progress),
      tone: progress.phase === "error" ? "text-danger" : "text-muted-foreground",
    };
  return statusOf(app);
}

/** What is rarely needed for an app */
function RowMenu({
  app,
  onSwitch,
  onDropOld,
  onSandbox,
  onRemove,
}: {
  app: InstalledApp;
  onSwitch: () => void;
  onDropOld: () => void;
  onSandbox: () => void;
  onRemove: () => void;
}) {
  const old = oldVersions(app).reduce((sum, version) => sum + version.size, 0);
  const dropOld = {
    label: m.drop_old_versions({ size: formatSize(old) }),
    icon: <Eraser aria-hidden="true" />,
    onSelect: onDropOld,
  };
  const sandbox = app.sandbox
    ? { label: m.sandbox_off(), icon: <ShieldOff aria-hidden="true" />, onSelect: onSandbox }
    : { label: m.sandbox_on(), icon: <Shield aria-hidden="true" />, onSelect: onSandbox };
  return (
    <Menu
      label={m.more_actions({ name: app.name })}
      items={[
        { label: m.switch_version(), icon: <History aria-hidden="true" />, onSelect: onSwitch },
        ...(old > 0 ? [dropOld] : []),
        // Imageladen itself manages files all over the home folder
        ...(app.id === SELF.id ? [] : [sandbox]),
        { label: m.remove(), icon: <Trash2 aria-hidden="true" />, danger: true, onSelect: onRemove },
      ]}
    />
  );
}

/** What the app takes on disk, and how much of it the versions kept for going back do */
function DiskUse({ app }: { app: InstalledApp }) {
  const old = app.versions.filter((version) => version.version !== app.activeVersion);
  const size = formatSize(diskUse(app));
  const kept = formatSize(old.reduce((sum, version) => sum + version.size, 0));
  return (
    <div className="text-[13px] text-muted-foreground">
      {old.length > 0 ? m.disk_use_with_old({ size, old: kept }) : size}
    </div>
  );
}

const refusal = (result: { ok: true } | { ok: false; error: ApiError } | undefined) =>
  result && !result.ok ? result.error : undefined;

function Row({ app, onSwitch }: { app: InstalledApp; onSwitch: () => void }) {
  const [removing, setRemoving] = useState(false);
  const update = useUpdate();
  const cancel = useCancel();
  const dropOld = useDropOldVersions();
  const sandbox = useSetSandbox();
  const progress = useAppProgress(app.id);
  const start = useJobStart(progress);
  const running = isRunning(progress);
  // From the click on: the service looks up the newest release before the download's first event
  const busy = start.waiting || update.isPending;
  const refused = refusal(update.data) ?? refusal(dropOld.data) ?? refusal(sandbox.data);
  const status = rowText(app, progress, busy, refused);
  // What an action before was refused for says nothing about the next one. One still on its way stays: reset, its
  // answer would reach nobody and the row would wait for it forever
  const forget = () => {
    for (const action of [update, dropOld, sandbox]) if (!action.isPending) action.reset();
  };
  // Nor is it news once another job of the app runs, such as one of "Update all"
  useEffect(() => {
    if (running && refused) forget();
  });
  // `asset`: the file chosen when the release has several for this machine (`AssetChoice`)
  const run = (asset?: string) => {
    forget();
    start.begin();
    update.mutate({ id: app.id, asset }, { onSettled: start.settle });
  };
  return (
    <li className="flex flex-wrap items-center gap-4 border-b border-border py-4">
      <InstalledIcon app={app} />
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
        <AppName app={app} className="text-[15px] font-semibold text-foreground" />
        <div aria-live="polite" className={`text-[13px] ${status.tone}`}>
          {status.text}
        </div>
        {!running && !busy && <DiskUse app={app} />}
        {app.sandbox && <div className="text-[13px] text-muted-foreground">{m.sandbox_active()}</div>}
        {!running && !busy && (
          <div>
            <WhatsNew app={app} onUpdate={() => run()} />
          </div>
        )}
      </div>
      <ModeSelect app={app} />
      <div className="flex flex-wrap items-center gap-2">
        {running && (
          <Button
            variant="outline"
            size="sm"
            aria-label={m.update_cancel({ name: app.name })}
            onClick={() => cancel.mutate(app.id)}
          >
            {m.cancel()}
          </Button>
        )}
        {!running && !removing && pendingUpdate(app) && (
          <Button size="sm" disabled={busy} aria-busy={busy} onClick={() => run()}>
            {busy && <Spinner />}
            {m.update()}
          </Button>
        )}
        {removing ? (
          <RemoveConfirm app={app} onCancel={() => setRemoving(false)} />
        ) : (
          <>
            <OpenButton id={app.id} size="sm" />
            <RowMenu
              app={app}
              onSwitch={onSwitch}
              onDropOld={() => {
                forget();
                dropOld.mutate(app.id);
              }}
              onSandbox={() => {
                forget();
                sandbox.mutate({ id: app.id, on: !app.sandbox });
              }}
              onRemove={() => setRemoving(true)}
            />
          </>
        )}
      </div>
      <AssetChoice error={refused} onChoose={run} />
    </li>
  );
}

/** The apps the last check got no answer for, with the reason of the first: "up to date" is not known for them */
function Unchecked({ check, apps }: { check: ReturnType<typeof useCheckUpdates>; apps: InstalledApp[] }) {
  const answer = check.data;
  if (!answer || check.isPending) return null;
  if (!answer.ok) return <ErrorNotice error={answer.error} onRetry={() => check.mutate(true)} />;
  const failed = answer.data.filter((status) => status.error);
  const [first] = failed;
  if (!first) return null;
  const names = failed.map((status) => apps.find((app) => app.id === status.app)?.name ?? status.app);
  return (
    <p role="status" className="m-0 text-[13px] text-warning">
      {m.updates_unchecked({ names: names.join(", "), reason: errorText({ code: first.error } as ApiError) })}
    </p>
  );
}

/** The oldest check among the apps: what "last checked" can promise for all of them */
const lastChecked = (apps: InstalledApp[]) =>
  apps.every((app) => app.checkedAt) ? apps.map((app) => app.checkedAt ?? "").sort()[0] : undefined;

function Installed() {
  usePageTitle(m.installed_title());
  const installed = useQuery(installedQuery);
  const check = useCheckUpdates();
  const updateAll = useUpdateAll();
  const [switching, setSwitching] = useState<string>();
  const { mutate } = check;
  // Opening the page checks; the service answers from the last check when it is younger than a day
  const forced = Route.useSearch().check === 1;
  // Without the service there is no answer; once it is back the page asks again
  const lost = useServiceLost();
  useEffect(() => {
    if (!lost) mutate(forced);
  }, [mutate, forced, lost]);
  const retry = () => {
    installed.refetch();
    check.mutate(forced);
  };
  const answer = installed.data;
  const apps = answer?.ok ? answer.data : [];
  const due = apps.filter((app) => pendingUpdate(app) !== undefined);
  const checked = lastChecked(apps);
  const dialogApp = apps.find((app) => app.id === switching);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-semibold">{m.installed_title()}</h1>
          {answer?.ok && (
            <p className="m-0 text-muted-foreground">
              {checked
                ? m.installed_checked({ count: apps.length, when: formatRelative(checked) })
                : m.installed_count({ count: apps.length })}
              {apps.length > 0 &&
                ` · ${m.disk_total({ size: formatSize(apps.reduce((sum, app) => sum + diskUse(app), 0)) })}`}
            </p>
          )}
        </div>
        {apps.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" disabled={check.isPending} onClick={() => check.mutate(true)}>
              {m.updates_check()}
            </Button>
            {due.length > 0 && (
              <Button disabled={updateAll.isPending} onClick={() => updateAll.mutate()}>
                {m.update_all({ count: due.length })}
              </Button>
            )}
          </div>
        )}
      </div>
      {answer && !answer.ok && <ErrorNotice error={answer.error} onRetry={retry} />}
      {answer?.ok && <Unchecked check={check} apps={apps} />}
      {answer?.ok && apps.length === 0 && (
        <p className="text-muted-foreground">
          {m.installed_empty()} <Link to="/">{m.nav_discover()}</Link>
        </p>
      )}
      {apps.length > 0 && (
        <ul className="m-0 list-none p-0">
          {apps.map((app) => (
            <Row key={app.id} app={app} onSwitch={() => setSwitching(app.id)} />
          ))}
        </ul>
      )}
      <ScanBanner startOpen={Route.useSearch().adopt === 1} />
      {dialogApp && <VersionDialog app={dialogApp} onClose={() => setSwitching(undefined)} />}
    </>
  );
}

/** `?adopt=1`: an AppImage was opened with Imageladen (`laden open <file>`); the adopt dialog opens at once */
const searchSchema = z.object({
  adopt: z.coerce.number().optional().catch(undefined),
  /** `?check=1`: "Check for updates" from the start menu entry checks now, not from the day's last check */
  check: z.coerce.number().optional().catch(undefined),
});

export const Route = createFileRoute("/installed")({ validateSearch: searchSchema, component: Installed });
