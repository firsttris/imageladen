import { Link } from "@tanstack/react-router";
import { createContext, type ReactNode, useContext, useEffect, useId, useRef, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { errorText } from "@/components/error-notice";
import { progressText } from "@/components/install-control";
import { useAppProgress } from "@/components/progress-provider";
import { Button } from "@/components/ui/button";
import { formatNumber, formatRelative } from "@/lib/format";
import { useInstall } from "@/lib/installed";
import { usePreview } from "@/lib/sources";
import { m } from "@/paraglide/messages.js";
import type { ApiError } from "../../shared/errors.ts";
import type { GithubPreview } from "../../shared/sources.ts";
import { displayVersion } from "../../shared/tag.ts";

/** Opens the dialog "Add from GitHub" from the navigation and from a link pasted into the search */
const AddContext = createContext<(url?: string) => void>(() => {});
export const useAddFromGithub = () => useContext(AddContext);

export function AddFromGithubProvider({ children }: { children: ReactNode }) {
  const [url, setUrl] = useState<string>();
  return (
    <AddContext.Provider value={(next = "") => setUrl(next)}>
      {children}
      {url !== undefined && <AddDialog initialUrl={url} onClose={() => setUrl(undefined)} />}
    </AddContext.Provider>
  );
}

const megabytes = (bytes: number | null) => formatNumber(Math.round((bytes ?? 0) / 1024 / 1024));

function Checks({ preview }: { preview: GithubPreview }) {
  const found = preview.assets.length > 0;
  const lines: [boolean, string][] = [
    [found, preview.release ? (found ? m.add_found() : m.add_not_found()) : m.add_no_release()],
    [preview.hasReadme, preview.hasReadme ? m.add_readme() : m.add_no_readme()],
    ...(found ? [[true, m.add_updates()] as [boolean, string]] : []),
    [false, m.add_unchecked()],
  ];
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
      {lines.map(([good, text]) => (
        <li key={text} className={good ? "text-success" : "text-warning"}>
          <span aria-hidden="true">{good ? "✓ " : "! "}</span>
          {text}
        </li>
      ))}
    </ul>
  );
}

function Files({
  preview,
  chosen,
  onChoose,
}: {
  preview: GithubPreview;
  chosen?: string;
  onChoose: (name: string) => void;
}) {
  if (!preview.release || preview.assets.length === 0) return null;
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="pb-2 text-[13px] font-medium">
        {m.add_files({ tag: displayVersion(preview.release.tag) })}
      </legend>
      {preview.assets.map((asset) => (
        <label
          key={asset.name}
          className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-3 ${asset.name === chosen ? "border-muted bg-card" : "border-border text-muted-foreground"}`}
        >
          <input
            type="radio"
            name="asset"
            checked={asset.name === chosen}
            onChange={() => onChoose(asset.name)}
          />
          <span className="flex-1 break-all">{asset.name}</span>
          <span className="text-xs text-muted-foreground">
            {asset.fits
              ? m.add_fits({ size: megabytes(asset.size) })
              : m.add_other_arch({ size: megabytes(asset.size), arch: asset.arches.join(", ") })}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function PreviewCard({
  preview,
  chosen,
  onChoose,
}: {
  preview: GithubPreview;
  chosen?: string;
  onChoose: (name: string) => void;
}) {
  const stars = preview.stars ?? 0;
  return (
    <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-background p-[18px]">
      <div className="flex items-center gap-3.5">
        <AppIcon id={preview.repo} name={preview.name} icon="" />
        <div className="min-w-0">
          <div className="text-base font-semibold">{preview.name}</div>
          <div className="text-[13px] text-muted-foreground">
            {preview.release?.publishedAt
              ? m.add_meta_release({
                  repo: preview.repo,
                  stars,
                  when: formatRelative(preview.release.publishedAt),
                })
              : m.add_meta({ repo: preview.repo, stars })}
          </div>
        </div>
      </div>
      <Checks preview={preview} />
      <Files preview={preview} chosen={chosen} onChoose={onChoose} />
    </div>
  );
}

/** The dialog of the mockup "Hinzufuegen": link, what the repository offers, the file, then install */
function AddDialog({ initialUrl, onClose }: { initialUrl: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const inputId = useId();
  const [url, setUrl] = useState(initialUrl);
  const [chosen, setChosen] = useState<string>();
  const preview = usePreview();
  const install = useInstall();
  const started = install.data?.ok ? install.data.data.app : undefined;
  const recognised = install.data?.ok ? install.data.data.recognised : undefined;
  const progress = useAppProgress(started ?? "");
  const shown = preview.data?.ok ? preview.data.data : undefined;
  const refused = [preview.data, install.data].find((answer) => answer && !answer.ok);
  const { mutate } = preview;
  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    if (initialUrl !== "")
      mutate(initialUrl, {
        onSuccess: (answer) => answer.ok && setChosen(answer.data.suggested ?? undefined),
      });
  }, [initialUrl, mutate]);
  const check = () => {
    install.reset();
    mutate(url, { onSuccess: (answer) => answer.ok && setChosen(answer.data.suggested ?? undefined) });
  };
  const error = refused && !refused.ok ? (refused.error as ApiError) : undefined;
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-32px)] max-w-[600px] rounded-2xl border border-border bg-card p-7 text-foreground backdrop:bg-black/60"
    >
      <form
        className="flex flex-col gap-[18px]"
        onSubmit={(event) => {
          event.preventDefault();
          check();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <h2 id={titleId} className="m-0 text-xl font-semibold">
            {m.add_title()}
          </h2>
          <p className="m-0 leading-normal text-muted-foreground">{m.add_intro()}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-[13px] font-medium">
            {m.add_url_label()}
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              // Not `url`, whose check refuses the short forms the service takes (owner/repo, github.com/owner/repo)
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                // What was found belongs to the link before
                preview.reset();
                install.reset();
              }}
              className="h-11 min-w-0 flex-[1_1_280px] rounded-lg border border-muted bg-background px-3.5 text-foreground"
            />
            <Button type="submit" variant="outline" disabled={preview.isPending || url.trim() === ""}>
              {m.add_check()}
            </Button>
          </div>
        </div>
        {shown?.catalogId ? (
          <p className="m-0">
            {m.add_in_catalog({ name: shown.name })}{" "}
            <Link to="/apps/$id" params={{ id: shown.catalogId }} onClick={() => dialog.current?.close()}>
              {m.add_open_page()}
            </Link>
          </p>
        ) : (
          shown && <PreviewCard preview={shown} chosen={chosen} onChoose={setChosen} />
        )}
        <div aria-live="polite" className="text-[13px]">
          {error && (
            <span className="text-danger">
              {error.code === "invalid_input" ? m.add_invalid() : errorText(error)}
            </span>
          )}
          {!error && shown?.installedId && !started && (
            <span className="text-muted-foreground">{m.add_installed()}</span>
          )}
          {!error && recognised && (
            <span className="block text-muted-foreground">{m.install_recognised(recognised)}</span>
          )}
          {!error && started && progress && (
            <span className={progress.phase === "error" ? "text-danger" : "text-muted-foreground"}>
              {progressText(progress)}
            </span>
          )}
        </div>
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>
            {started ? m.close() : m.cancel()}
          </Button>
          {!started && (
            <Button
              type="button"
              disabled={!shown || shown.catalogId !== null || !chosen || install.isPending}
              onClick={() => shown && chosen && install.mutate({ app: shown.repo, asset: chosen })}
            >
              {m.add_install()}
            </Button>
          )}
        </div>
      </form>
    </dialog>
  );
}
