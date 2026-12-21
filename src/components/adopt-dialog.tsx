import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { errorText } from "@/components/error-notice";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { applicationsFolder, tildePath } from "@/lib/paths";
import { settingsQuery } from "@/lib/settings";
import { scanQuery, useAdopt } from "@/lib/sources";
import { m } from "@/paraglide/messages.js";
import type { ScanItem } from "../../shared/scan.ts";

const whatItGets = (item: ScanItem) =>
  item.app
    ? m.adopt_catalog({ name: item.app.name })
    : item.repo
      ? m.adopt_repo({ repo: item.repo })
      : m.adopt_local();

function Item({ item }: { item: ScanItem }) {
  const adopt = useAdopt();
  const refused = adopt.data && !adopt.data.ok ? adopt.data.error : undefined;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[10px] border border-border bg-background px-3.5 py-3">
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-0.5">
        <div className="break-all font-semibold">{item.name}</div>
        <div className="break-all text-[13px] text-muted-foreground">{item.path}</div>
        <div className={`text-[13px] ${item.repo ? "text-success" : "text-warning"}`}>
          {whatItGets(item)}
          {item.version && ` · ${item.version}`} ·{" "}
          {m.size_mb({ size: formatNumber(Math.round(item.size / 1024 / 1024)) })}
        </div>
        {item.duplicate && (
          <div className="text-[13px] text-muted-foreground">
            {m.adopt_duplicate({ name: item.duplicate.name, version: item.duplicate.version })}
          </div>
        )}
        {refused && <div className="text-[13px] text-danger">{errorText(refused)}</div>}
      </div>
      {!item.duplicate && (
        <Button
          variant="outline"
          size="sm"
          disabled={adopt.isPending}
          aria-label={`${m.adopt()} ${item.name}`}
          onClick={() => adopt.mutate(item.path)}
        >
          {m.adopt()}
        </Button>
      )}
    </li>
  );
}

/** Adopting AppImages that are on disk already (PLAN.md, "Part 4: Interface" 8; no mockup) */
export function AdoptDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const scan = useQuery(scanQuery).data;
  const items = scan?.ok ? scan.data : [];
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-32px)] max-w-[680px] rounded-2xl border border-border bg-card p-7 text-foreground backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-[18px]">
        <h2 id={titleId} className="m-0 text-xl font-semibold">
          {m.adopt_title()}
        </h2>
        <p className="m-0 text-[13px] leading-normal text-muted-foreground">{m.scan_hint()}</p>
        {items.length === 0 ? (
          <p className="m-0 text-muted-foreground">{m.adopt_none()}</p>
        ) : (
          <ul className="m-0 flex max-h-[55vh] list-none flex-col gap-2 overflow-y-auto p-0">
            {items.map((item) => (
              <Item key={item.path} item={item} />
            ))}
          </ul>
        )}
        <div className="flex justify-end">
          <Button onClick={() => dialog.current?.close()}>{m.done()}</Button>
        </div>
      </div>
    </dialog>
  );
}

/** The note under the installed apps when the scan found something (mockup: Installiert) */
/** Where the scan looks, "~/Applications, ~/AppImages and ~/Downloads", with a link to change it */
function ScanFolders() {
  const settings = useQuery(settingsQuery).data;
  if (!settings?.ok) return null;
  const { home, scanFolders } = settings.data;
  const folders = [applicationsFolder(home), ...scanFolders]
    .map((folder) => tildePath(folder, home))
    .join(", ");
  return (
    <span>
      {m.scan_folders({ folders })}{" "}
      <Link to="/settings" hash="folders" className="text-accent underline underline-offset-2">
        {m.scan_change_folders()}
      </Link>
    </span>
  );
}

/**
 * On "Installed": the AppImages the scan found, or, when it found none, a quiet line that says where it looked,
 * so a folder it does not know can be added.
 */
export function ScanBanner({ startOpen = false }: { startOpen?: boolean }) {
  const scan = useQuery(scanQuery).data;
  // A copy of an installed app is listed in the dialog, but is nothing left to adopt
  const count = scan?.ok ? scan.data.filter((item) => !item.duplicate).length : 0;
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      {count > 0 ? (
        <section className="flex flex-wrap items-center justify-between gap-3.5 rounded-xl border border-dashed border-muted p-[22px]">
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1">
            <h2 className="m-0 text-base font-semibold">{m.scan_found({ count })}</h2>
            <p className="m-0 text-[13px] leading-normal text-muted-foreground">
              <ScanFolders /> {m.scan_hint()}
            </p>
          </div>
          <Button variant="outline" onClick={() => setOpen(true)}>
            {m.scan_review()}
          </Button>
        </section>
      ) : (
        scan?.ok && (
          <p className="m-0 text-[13px] text-muted-foreground">
            {m.scan_none()} <ScanFolders />
          </p>
        )
      )}
      {open && <AdoptDialog onClose={() => setOpen(false)} />}
    </>
  );
}
