import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { type ReactNode, useId, useState } from "react";
import { ErrorNotice, errorText } from "@/components/error-notice";
import { modeName } from "@/components/mode";
import { Button } from "@/components/ui/button";
import { type SavedSettings, settingsQuery, useSaveSettings } from "@/lib/settings";
import { m } from "@/paraglide/messages.js";
import { updateModeSchema, updateModes } from "../../shared/installed.ts";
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

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-b border-border pb-6">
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
  const id = useId();
  const shown = save.isPending ? (save.variables.defaultMode ?? mode) : mode;
  return (
    <Section title={m.settings_default_mode()}>
      <div className="flex flex-wrap items-center gap-2.5">
        <label htmlFor={id} className="sr-only">
          {m.settings_default_mode()}
        </label>
        <select
          id={id}
          value={shown}
          onChange={(event) => {
            const next = updateModeSchema.safeParse(event.target.value);
            if (next.success) save.mutate({ defaultMode: next.data });
          }}
          className={field}
        >
          {updateModes.map((item) => (
            <option key={item} value={item}>
              {modeName[item]()}
            </option>
          ))}
        </select>
        <Outcome save={save} />
      </div>
    </Section>
  );
}

function FoldersSection({ folders }: { folders: string[] }) {
  const save = useSaveSettings();
  const [text, setText] = useState(folders.join("\n"));
  const id = useId();
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return (
    <Section title={m.settings_scan_folders()} hint={m.settings_scan_hint()}>
      <label htmlFor={id} className="sr-only">
        {m.settings_scan_folders()}
      </label>
      <textarea
        id={id}
        rows={Math.max(3, lines.length + 1)}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="max-w-[640px] rounded-lg border border-border bg-card p-3 font-mono text-sm text-foreground"
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate({ scanFolders: lines })}>
          {m.settings_save()}
        </Button>
        <Outcome save={save} />
      </div>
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
  name: "notifications" | "dailyCheck" | "ownWindow";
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
          <FoldersSection folders={answer.data.scanFolders} />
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
          <Section title={m.settings_window()}>
            <Toggle
              label={m.settings_own_window()}
              hint={m.settings_own_window_hint()}
              name="ownWindow"
              value={answer.data.ownWindow}
            />
          </Section>
        </div>
      )}
    </>
  );
}

export const Route = createFileRoute("/settings")({ component: SettingsPage });
