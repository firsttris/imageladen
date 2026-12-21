import { useQuery } from "@tanstack/react-query";
import { FileBox } from "lucide-react";
import { useState } from "react";
import { ErrorNotice } from "@/components/error-notice";
import { Button } from "@/components/ui/button";
import { settingsQuery, useSaveSettings } from "@/lib/settings";
import { m } from "@/paraglide/messages.js";

/** Set once the hint was answered either way: it asks only once, the switch in the settings stays */
const KEY = "imageladen.handlerHint";

const answered = () => localStorage.getItem(KEY) !== null;

/**
 * Asks once whether AppImage files should open with Imageladen, while they do not: taking another app's file
 * association is the user's choice (PLAN.md, "Opening `.AppImage` files"). Hidden while Imageladen is not set up.
 */
export function HandlerHint() {
  const settings = useQuery(settingsQuery);
  const save = useSaveSettings();
  const [done, setDone] = useState(answered);
  const close = () => {
    localStorage.setItem(KEY, "1");
    setDone(true);
  };
  const failed = save.data && !save.data.ok ? save.data.error : undefined;
  if (failed) return <ErrorNotice error={failed} />;
  if (done || !settings.data?.ok || settings.data.data.openAppImages !== false) return null;
  return (
    <section
      aria-label={m.settings_open_appimages()}
      className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-5 py-4"
    >
      <FileBox aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      <p className="m-0 min-w-0 flex-1 text-sm">{m.handler_hint()}</p>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={save.isPending}
          onClick={() => save.mutate({ openAppImages: true }, { onSuccess: (data) => data.ok && close() })}
        >
          {m.handler_hint_on()}
        </Button>
        <Button size="sm" variant="ghost" onClick={close}>
          {m.handler_hint_later()}
        </Button>
      </div>
    </section>
  );
}
