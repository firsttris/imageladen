import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { errorText } from "@/components/error-notice";
import { progressText } from "@/components/install-control";
import { useAppProgress } from "@/components/progress-provider";
import { versionQuery } from "@/lib/api";
import { useUpdate } from "@/lib/installed";
import { selfQuery, useRestart } from "@/lib/self";
import { m } from "@/paraglide/messages.js";
import { SELF, selfOffer } from "../../shared/self.ts";

const button =
  "mt-1.5 w-full cursor-pointer rounded-lg border-0 bg-primary px-3 py-2 text-left text-sm font-medium text-primary-foreground disabled:cursor-default disabled:opacity-60";

/** The window waits a moment for the new one, then closes; a browser tab that may not close keeps the note */
const CLOSE_AFTER_MS = 1500;

function Restarted() {
  useEffect(() => {
    const timer = setTimeout(() => window.close(), CLOSE_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return <p className="m-0 text-xs text-muted-foreground">{m.self_restarting()}</p>;
}

/**
 * Imageladen keeping itself up to date, at the foot of the sidebar: its version, the update to a newer release
 * with its progress, and the restart that runs the installed version (server/self/update.ts).
 */
export function SelfUpdate() {
  const client = useQueryClient();
  // The version shows at once; the status waits for a check of the releases
  const version = useQuery(versionQuery).data;
  const status = useQuery(selfQuery).data;
  const progress = useAppProgress(SELF.id);
  const update = useUpdate();
  const restart = useRestart();
  const done = progress?.phase === "done";
  // A finished update makes the restart the next step
  useEffect(() => {
    if (done) client.invalidateQueries({ queryKey: selfQuery.queryKey });
  }, [done, client]);
  if (!version) return null;
  const offer = status?.ok ? selfOffer(status.data) : undefined;
  const running = progress?.phase === "download" || progress?.phase === "setup";
  // A refusal of the click, or the update job failing in the background (download, checksum, disk)
  const failed = progress?.phase === "error" ? progressText(progress) : undefined;
  const refused =
    (update.data && !update.data.ok && update.data.error) ||
    (restart.data && !restart.data.ok && restart.data.error);
  const error = refused ? errorText(refused) : failed;
  return (
    <div className="px-3 pt-4 text-xs text-muted-foreground">
      <p className="m-0">{m.app_version({ version: version.version })}</p>
      {restart.data?.ok ? (
        <Restarted />
      ) : offer?.kind === "update" ? (
        <button
          type="button"
          className={button}
          disabled={running || update.isPending}
          onClick={() => update.mutate({ id: SELF.id })}
        >
          {running ? m.self_updating() : m.self_update({ version: offer.version })}
        </button>
      ) : (
        offer?.kind === "restart" && (
          <button
            type="button"
            className={button}
            disabled={restart.isPending}
            onClick={() => restart.mutate()}
          >
            {m.self_restart({ version: offer.version })}
          </button>
        )
      )}
      {error && (
        <p role="alert" className="m-0 mt-1 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
