import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Folder, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { ErrorNotice, errorText } from "@/components/error-notice";
import { modeOptions } from "@/components/mode";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { applicationsFolder, folderToAdd, tildePath, typedFolder } from "@/lib/paths";
import { type SavedSettings, settingsQuery, useSaveSettings } from "@/lib/settings";
import { m } from "@/paraglide/messages.js";
import type { Settings } from "../../shared/settings.ts";

/** The settings page (PLAN.md, "Part 4: Interface" 8); each section saves on its own and says so */

type Save = ReturnType<typeof useSaveSettings>;

function Outcome({ save, saved }: { save: Save; saved?: (data: SavedSettings) => string }) {
  const result = save.isPending ? undefined : save.data;
  if (!result) return null;
  return (
    <span role="status" className={`text-[13px] ${result.ok ? "text-success" : "text-danger"}`}>
      {result.ok ? (saved?.(result.data) ?? m.settings_saved()) : errorText(result.error)}
    </span>
  );
}

function Section({
  title,
  hint,
  id,
  children,
}: {
  title: string;
  hint?: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-2.5 border-b border-border pb-6">
      <h2 className="m-0 text-lg font-semibold">{title}</h2>
      {hint && <p className="m-0 max-w-[640px] text-sm text-muted-foreground">{hint}</p>}
      {children}
    </section>
  );
}

const field = "h-10 rounded-lg border border-border bg-card px-3 text-foreground";

function TokenSection({ token }: { token: Settings["githubToken"] }) {
  const save = useSaveSettings();
  const [value, setValue] = useState("");
  const id = useId();
  const submit = () => save.mutate({ githubToken: value.trim() }, { onSuccess: () => setValue("") });
  return (
    <Section title={m.settings_token()} hint={m.settings_token_hint()}>
      {token.fromEnvironment && <p className="m-0 text-sm">{m.settings_token_env()}</p>}
      {!token.fromEnvironment && token.set && (
        <p className="m-0 text-sm text-success">{m.settings_token_set()}</p>
      )}
      <form
        className="flex flex-wrap items-center gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) submit();
        }}
      >
        <label htmlFor={id} className="sr-only">
          {m.settings_token()}
        </label>
        <input
          id={id}
          type="password"
          autoComplete="off"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className={`${field} flex-[1_1_280px]`}
        />
        <Button type="submit" size="sm" disabled={save.isPending || !value.trim()}>
          {m.settings_save()}
        </Button>
        {token.set && (
          <Button type="button" variant="danger" size="sm" onClick={() => save.mutate({ githubToken: null })}>
            {m.settings_token_remove()}
          </Button>
        )}
        <Outcome save={save} />
      </form>
    </Section>
  );
}

function ModeSection({ mode }: { mode: Settings["defaultMode"] }) {
  const save = useSaveSettings();
  const shown = save.isPending ? (save.variables.defaultMode ?? mode) : mode;
  return (
    <Section title={m.settings_default_mode()}>
      <div className="flex flex-wrap items-center gap-2.5">
        <Select
          label={m.settings_default_mode()}
          value={shown}
          options={modeOptions()}
          onChange={(mode) => save.mutate({ defaultMode: mode })}
        />
        <Outcome save={save} />
      </div>
    </Section>
  );
}

/** Where new apps go; saved on its own, shown as ~/… */
function InstallFolderSection({ folder, home }: { folder: string; home: string }) {
  const save = useSaveSettings();
  const [typed, setTyped] = useState(tildePath(folder, home));
  const id = useId();
  const path = typedFolder(typed, home);
  return (
    <Section id="install-folder" title={m.settings_install_folder()} hint={m.settings_install_folder_hint()}>
      <form
        className="flex max-w-[640px] flex-wrap items-center gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (path) save.mutate({ installFolder: path });
        }}
      >
        <label htmlFor={id} className="sr-only">
          {m.settings_install_folder()}
        </label>
        <input
          id={id}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className={`${field} flex-[1_1_280px] font-mono text-sm`}
        />
        <Button type="submit" size="sm" disabled={save.isPending || !path || path === folder}>
          {m.settings_save()}
        </Button>
        <Outcome save={save} />
      </form>
    </Section>
  );
}

/** The scanned folders as a list: each removed on its own, a new one added by its path; every change saves */
function FoldersSection({ folders, home }: { folders: string[]; home: string }) {
  const save = useSaveSettings();
  const [typed, setTyped] = useState("");
  const id = useId();
  const shown = save.isPending ? (save.variables.scanFolders ?? folders) : folders;
  const adding = folderToAdd(typed, home, shown);
  return (
    <Section id="folders" title={m.settings_scan_folders()} hint={m.settings_scan_hint()}>
      <ul className="m-0 flex max-w-[640px] list-none flex-col gap-2 p-0">
        <li className="flex h-11 items-center gap-3 rounded-lg border border-border bg-card px-3 text-sm">
          <Folder aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
          <span className="flex-auto truncate font-mono">{tildePath(applicationsFolder(home), home)}</span>
          <span className="text-xs text-muted-foreground">{m.settings_scan_always()}</span>
        </li>
        {shown.map((folder) => (
          <li
            key={folder}
            className="flex h-11 items-center gap-3 rounded-lg border border-border bg-card pr-1.5 pl-3 text-sm"
          >
            <Folder aria-hidden="true" className="size-4 flex-none text-muted-foreground" />
            <span className="flex-auto truncate font-mono">{tildePath(folder, home)}</span>
            <Button
              variant="ghost"
              size="sm"
              aria-label={m.settings_scan_remove({ folder: tildePath(folder, home) })}
              disabled={save.isPending}
              onClick={() => save.mutate({ scanFolders: shown.filter((other) => other !== folder) })}
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="flex max-w-[640px] flex-wrap items-center gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (adding) save.mutate({ scanFolders: [...shown, adding] }, { onSuccess: () => setTyped("") });
        }}
      >
        <label htmlFor={id} className="sr-only">
          {m.settings_scan_new()}
        </label>
        <input
          id={id}
          value={typed}
          placeholder={m.settings_scan_placeholder()}
          onChange={(event) => setTyped(event.target.value)}
          className={`${field} flex-[1_1_280px] font-mono text-sm`}
        />
        <Button type="submit" size="sm" disabled={save.isPending || !adding}>
          {m.settings_scan_add()}
        </Button>
        <Outcome save={save} />
      </form>
    </Section>
  );
}

/** A switch that saves at once; while saving it shows the value asked for */
function Toggle({
  label,
  hint,
  name,
  value,
}: {
  label: string;
  hint?: string;
  name: "notifications" | "dailyCheck" | "ownWindow" | "openAppImages";
  value: boolean;
}) {
  const save = useSaveSettings();
  // The box follows the click at once; the stored value takes over once the page has been read again
  const [asked, setAsked] = useState<boolean>();
  const change = (checked: boolean) => {
    setAsked(checked);
    save.mutate({ [name]: checked }, { onSettled: () => setAsked(undefined) });
  };
  return (
    <div className="flex flex-col gap-1">
      <label className="flex cursor-pointer items-center gap-2.5">
        <input
          type="checkbox"
          checked={asked ?? value}
          disabled={save.isPending}
          onChange={(event) => change(event.target.checked)}
          className="size-4 accent-[var(--color-primary)]"
        />
        {label}
      </label>
      {hint && <p className="m-0 pl-6.5 text-sm text-muted-foreground">{hint}</p>}
      <div className="pl-6.5">
        <Outcome
          save={save}
          saved={(data) => (data.running === false ? m.settings_not_running() : m.settings_saved())}
        />
      </div>
    </div>
  );
}

/** Language and colours, both at once in effect (src/components/appearance-provider.tsx) */
function AppearanceSection({ language, theme }: Pick<Settings, "language" | "theme">) {
  const save = useSaveSettings();
  const asked = save.isPending ? save.variables : {};
  return (
    <Section title={m.settings_appearance()}>
      <div className="flex flex-wrap items-center gap-2.5">
        <Select
          label={m.settings_language()}
          value={asked.language ?? language}
          options={[
            { value: "system", label: m.settings_language_system() },
            // Each by its own name in every translation, so it can be found from any other
            { value: "en", label: m.settings_language_en() },
            { value: "de", label: m.settings_language_de() },
          ]}
          onChange={(value) => save.mutate({ language: value })}
        />
        <Select
          label={m.settings_theme()}
          value={asked.theme ?? theme}
          options={[
            { value: "system", label: m.settings_theme_system() },
            { value: "light", label: m.settings_theme_light() },
            { value: "dark", label: m.settings_theme_dark() },
          ]}
          onChange={(value) => save.mutate({ theme: value })}
        />
        <Outcome save={save} />
      </div>
    </Section>
  );
}

function SettingsPage() {
  const query = useQuery(settingsQuery);
  const answer = query.data;
  return (
    <>
      <h1 className="m-0 text-[28px] font-semibold">{m.settings_title()}</h1>
      {answer && !answer.ok && <ErrorNotice error={answer.error} onRetry={() => query.refetch()} />}
      {answer?.ok && (
        <div className="flex flex-col gap-6">
          <TokenSection token={answer.data.githubToken} />
          <ModeSection mode={answer.data.defaultMode} />
          <InstallFolderSection folder={answer.data.installFolder} home={answer.data.home} />
          <FoldersSection folders={answer.data.scanFolders} home={answer.data.home} />
          <Section title={m.settings_updates()}>
            <Toggle
              label={m.settings_daily_check()}
              hint={m.settings_daily_check_hint()}
              name="dailyCheck"
              value={answer.data.dailyCheck}
            />
            <Toggle
              label={m.settings_notifications()}
              name="notifications"
              value={answer.data.notifications}
            />
          </Section>
          <AppearanceSection language={answer.data.language} theme={answer.data.theme} />
          <Section title={m.settings_window()}>
            <Toggle
              label={m.settings_own_window()}
              hint={m.settings_own_window_hint()}
              name="ownWindow"
              value={answer.data.ownWindow}
            />
          </Section>
          {answer.data.openAppImages !== null && (
            <Section title={m.settings_files()}>
              <Toggle
                label={m.settings_open_appimages()}
                hint={m.settings_open_appimages_hint()}
                name="openAppImages"
                value={answer.data.openAppImages}
              />
            </Section>
          )}
        </div>
      )}
    </>
  );
}

export const Route = createFileRoute("/settings")({ component: SettingsPage });
