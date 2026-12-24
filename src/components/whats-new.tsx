import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { ErrorNotice } from "@/components/error-notice";
import { ReleaseNotes } from "@/components/release-notes";
import { Button } from "@/components/ui/button";
import { releasesQuery } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { releasesSince } from "@/lib/versions";
import { m } from "@/paraglide/messages.js";
import { type InstalledApp, pendingUpdate } from "../../shared/installed.ts";
import { displayVersion } from "../../shared/tag.ts";

type Props = { app: InstalledApp; onUpdate: () => void };

/** "What's new" beside a waiting update: the notes of the releases it brings, and the update from there */
export function WhatsNew({ app, onUpdate }: Props) {
  const [open, setOpen] = useState(false);
  if (!pendingUpdate(app)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={m.whats_new_in({ name: app.name })}
        className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-accent underline underline-offset-2"
      >
        {m.whats_new()}
      </button>
      {open && <NotesDialog app={app} onUpdate={onUpdate} onClose={() => setOpen(false)} />}
    </>
  );
}

function NotesDialog({ app, onUpdate, onClose }: Props & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const releases = useQuery(releasesQuery(app.id));
  const answer = releases.data;
  const latest = pendingUpdate(app) ?? app.activeVersion;
  const shown = answer?.ok ? releasesSince(answer.data.releases, app.activeVersion, latest) : [];
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-32px)] max-w-[680px] rounded-2xl border border-border bg-card p-7 text-foreground backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-[18px]">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="m-0 text-xl font-semibold">
            {m.whats_new_in({ name: app.name })}
          </h2>
          <p className="m-0 text-[13px] text-muted-foreground">
            {`${displayVersion(app.activeVersion)} → ${displayVersion(latest)}`}
          </p>
        </div>
        {!answer && <p className="m-0 text-muted-foreground">{m.loading()}</p>}
        {answer && !answer.ok && <ErrorNotice error={answer.error} onRetry={() => releases.refetch()} />}
        {answer?.ok && (
          // biome-ignore lint/a11y/noNoninteractiveTabindex: long notes scroll here, which the keyboard needs the focus for
          <section aria-labelledby={titleId} tabIndex={0} className="max-h-[55vh] overflow-y-auto pr-2">
            {shown.length === 0 && <p className="m-0 text-muted-foreground">{m.notes_empty()}</p>}
            <ul className="m-0 flex list-none flex-col gap-5 p-0">
              {shown.map((release) => (
                <li key={release.tag} className="flex flex-col gap-1.5">
                  <h3 className="m-0 text-[15px] font-semibold">
                    {displayVersion(release.tag)}
                    {release.publishedAt && (
                      <span className="text-[13px] font-normal text-muted-foreground">
                        {" "}
                        · {formatRelative(release.publishedAt)}
                      </span>
                    )}
                  </h3>
                  <ReleaseNotes release={release} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" onClick={() => dialog.current?.close()}>
            {m.close()}
          </Button>
          <Button
            onClick={() => {
              dialog.current?.close();
              onUpdate();
            }}
          >
            {m.update()}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
