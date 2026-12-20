import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { ErrorNotice, errorText } from "@/components/error-notice";
import { Button } from "@/components/ui/button";
import { formatRelative } from "@/lib/format";
import { installedQuery, useOpen, useRemove } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";
import type { InstalledApp } from "../../shared/installed.ts";

const modeName = { auto: m.mode_auto, notify: m.mode_notify, manual: m.mode_manual };

/** Removing asks once more in place: the first click arms the button, the second removes */
function RemoveButton({ app }: { app: InstalledApp }) {
  const [armed, setArmed] = useState(false);
  const remove = useRemove();
  const refused = remove.data && !remove.data.ok ? remove.data.error : undefined;
  return (
    <>
      <Button
        variant="danger"
        size="sm"
        disabled={remove.isPending}
        onClick={() => (armed ? remove.mutate(app.id) : setArmed(true))}
        onBlur={() => setArmed(false)}
      >
        {armed ? m.remove_confirm({ name: app.name }) : m.remove()}
      </Button>
      {refused && (
        <span role="alert" className="text-[13px] text-danger">
          {errorText(refused)}
        </span>
      )}
    </>
  );
}

function Row({ app }: { app: InstalledApp }) {
  const open = useOpen();
  return (
    <li className="flex flex-wrap items-center gap-4 border-b border-border py-4">
      <AppIcon id={app.id} name={app.name} icon="" />
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
        <Link to="/apps/$id" params={{ id: app.id }} className="text-[15px] font-semibold text-foreground">
          {app.name}
        </Link>
        <div className="text-[13px] text-muted-foreground">
          {m.installed_status({ version: app.activeVersion, when: formatRelative(app.updatedAt) })}
        </div>
      </div>
      <div className="text-[13px] text-muted-foreground">{modeName[app.mode]()}</div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => open.mutate(app.id)}>
          {m.open()}
        </Button>
        <RemoveButton app={app} />
      </div>
    </li>
  );
}

function Installed() {
  const installed = useQuery(installedQuery);
  const answer = installed.data;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] font-semibold">{m.installed_title()}</h1>
        {answer?.ok && (
          <p className="m-0 text-muted-foreground">{m.installed_count({ count: answer.data.length })}</p>
        )}
      </div>
      {answer && !answer.ok && <ErrorNotice error={answer.error} onRetry={() => installed.refetch()} />}
      {answer?.ok && answer.data.length === 0 && (
        <p className="text-muted-foreground">
          {m.installed_empty()} <Link to="/">{m.nav_discover()}</Link>
        </p>
      )}
      {answer?.ok && answer.data.length > 0 && (
        <ul className="m-0 list-none p-0">
          {answer.data.map((app) => (
            <Row key={app.id} app={app} />
          ))}
        </ul>
      )}
    </>
  );
}

export const Route = createFileRoute("/installed")({ component: Installed });
