import { useQuery } from "@tanstack/react-query";
import { type ChangeEvent, useRef } from "react";
import { AppName } from "@/components/app-name";
import { errorText } from "@/components/error-notice";
import { useAppProgress } from "@/components/progress-provider";
import { Section } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useExportApps, useImportApps } from "@/lib/app-list";
import { installedQuery } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import type { ImportStarted } from "../../shared/app-list.ts";
import type { ApiError } from "../../shared/errors.ts";
import type { Progress } from "../../shared/installed.ts";

function stateText(progress: Progress | undefined): string {
  if (progress?.phase === "done") return m.apps_import_done();
  if (progress?.phase === "error") return errorText(progress as unknown as ApiError);
  if (progress?.phase === "setup") return m.apps_import_setup();
  if (!progress?.total || progress.received === 0) return m.apps_import_waiting();
  return m.apps_import_percent({ percent: Math.round((progress.received / progress.total) * 100) });
}

const row = "flex justify-between gap-4 py-1.5 text-sm";

function Started({ id, name }: { id: string; name: string }) {
  const progress = useAppProgress(id);
  const installed = useQuery(installedQuery).data;
  const app = installed?.ok ? installed.data.find((item) => item.id === id) : undefined;
  return (
    <li className={row}>
      {/* Until the app is there nothing says whether it has a page here or a repository on GitHub */}
      {app ? <AppName app={app} /> : <span>{name}</span>}
      <span className={`text-right ${progress?.phase === "error" ? "text-danger" : "text-muted-foreground"}`}>
        {stateText(progress)}
      </span>
    </li>
  );
}

/** What became of a list: each app being installed with its progress, those that failed, and how many were there */
function Imported({ data }: { data: ImportStarted }) {
  const { started, failed, present } = data;
  return (
    <div className="flex max-w-[640px] flex-col gap-1.5">
      <p role="status" className="m-0 text-sm">
        {m.apps_import_result({ count: started.length })}
        {present.length > 0 && ` ${m.apps_import_present({ count: present.length })}`}
      </p>
      <ul className="m-0 list-none divide-y divide-border p-0">
        {started.map((app) => (
          <Started key={app.id} {...app} />
        ))}
        {failed.map(({ name, error }) => (
          <li key={name} className={row}>
            <span>{name}</span>
            <span className="text-right text-danger">{errorText(error as ApiError)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The installed apps as a file and back, to have the same ones on another computer (PLAN.md, "Taking the apps along") */
export function AppListSection() {
  const saving = useExportApps();
  const loading = useImportApps();
  const picker = useRef<HTMLInputElement>(null);
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) loading.mutate(file);
    // The same file can be chosen again
    event.target.value = "";
  };
  const saved = saving.data;
  const imported = loading.isPending ? undefined : loading.data;
  return (
    <Section title={m.apps_list()} hint={m.apps_list_hint()}>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="outline" size="sm" disabled={saving.isPending} onClick={() => saving.mutate()}>
          {m.apps_export()}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={loading.isPending}
          aria-busy={loading.isPending}
          onClick={() => picker.current?.click()}
        >
          {loading.isPending && <Spinner />}
          {m.apps_import()}
        </Button>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          aria-label={m.apps_import()}
          onChange={pick}
          className="hidden"
        />
      </div>
      {saved?.ok && saved.data.left.length > 0 && (
        <p role="status" className="m-0 max-w-[640px] text-sm text-muted-foreground">
          {m.apps_export_left({ names: saved.data.left.join(", ") })}
        </p>
      )}
      {saved && !saved.ok && <p className="m-0 text-sm text-danger">{errorText(saved.error)}</p>}
      {imported?.ok && <Imported data={imported.data} />}
      {imported && !imported.ok && (
        <p role="alert" className="m-0 text-sm text-danger">
          {imported.error === "no_list" ? m.apps_import_no_list() : errorText(imported.error)}
        </p>
      )}
    </Section>
  );
}
